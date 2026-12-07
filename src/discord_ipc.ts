import crypto from "node:crypto";
import { EventEmitter } from "node:events";
import net from "node:net";
import path from "node:path";
import type { DiscordActivity } from "./types.js";

export const IPC_OP = {
  HANDSHAKE: 0,
  FRAME: 1,
  CLOSE: 2,
  PING: 3,
  PONG: 4,
} as const;

export interface DecodedFrame {
  opcode: number;
  data: unknown;
}

/**
 * Encodes a Discord local IPC binary packet: [4B opcode LE][4B length LE][UTF-8 JSON].
 */
export function encodeIpcFrame(opcode: number, payload: unknown): Buffer {
  const json = JSON.stringify(payload);
  const body = Buffer.from(json, "utf8");
  const packet = Buffer.allocUnsafe(8 + body.length);
  packet.writeUInt32LE(opcode, 0);
  packet.writeUInt32LE(body.length, 4);
  body.copy(packet, 8);
  return packet;
}

/**
 * Decodes as many complete Discord IPC frames as possible from a chunk buffer.
 */
export function decodeIpcFrames(buffer: Buffer): {
  frames: DecodedFrame[];
  remainder: Buffer;
} {
  const frames: DecodedFrame[] = [];
  let offset = 0;

  while (offset + 8 <= buffer.length) {
    const opcode = buffer.readUInt32LE(offset);
    const length = buffer.readUInt32LE(offset + 4);
    if (offset + 8 + length > buffer.length) {
      break;
    }

    const slice = buffer.subarray(offset + 8, offset + 8 + length).toString("utf8");
    let data: unknown = slice;
    try {
      data = JSON.parse(slice);
    } catch {
      // Preserve raw string if payload is not valid JSON.
    }

    frames.push({ opcode, data });
    offset += 8 + length;
  }

  return {
    frames,
    remainder: offset === 0 ? buffer : buffer.subarray(offset),
  };
}

/**
 * Returns candidate Discord desktop IPC socket/pipe paths for the current OS.
 */
export function getDiscordIpcCandidates(
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
): string[] {
  const candidates: string[] = [];

  if (platform === "win32") {
    for (let i = 0; i < 10; i++) {
      candidates.push(`\\\\.\\pipe\\discord-ipc-${i}`);
    }
    return candidates;
  }

  const dirs = new Set<string>();
  for (const key of ["XDG_RUNTIME_DIR", "TMPDIR", "TMP", "TEMP"]) {
    const value = env[key];
    if (value && value.trim().length > 0) {
      dirs.add(value.trim());
    }
  }
  dirs.add("/tmp");

  const baseDirs = Array.from(dirs);
  const subDirs = ["", "app/com.discordapp.Discord", "snap.discord"];

  for (let i = 0; i < 10; i++) {
    for (const dir of baseDirs) {
      for (const sub of subDirs) {
        const targetDir = sub ? path.posix.join(dir, sub) : dir;
        candidates.push(path.posix.join(targetDir, `discord-ipc-${i}`));
      }
    }
  }

  return candidates;
}

interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (reason: Error) => void;
  timer: NodeJS.Timeout;
}

/**
 * Persistent local IPC client talking directly to the Discord desktop application.
 */
export class DiscordIpcClient extends EventEmitter {
  private socket: net.Socket | null = null;
  private buffer: Buffer = Buffer.alloc(0);
  private pending = new Map<string, PendingRequest>();
  private ready = false;
  private userTag: string | undefined;

  public isConnected(): boolean {
    return this.ready && this.socket !== null && !this.socket.destroyed;
  }

  public getUserTag(): string | undefined {
    return this.userTag;
  }

  public async connect(clientId: string, timeoutMs = 4000): Promise<void> {
    this.close();

    const candidates = getDiscordIpcCandidates();
    let lastError: Error = new Error("Discord desktop IPC pipe not found");
    let nonEnoentError: Error | null = null;

    for (const pipePath of candidates) {
      try {
        await this.tryConnectSingle(pipePath, clientId, timeoutMs);
        return;
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        const code = (error as NodeJS.ErrnoException).code;
        if (code && code !== "ENOENT" && !nonEnoentError) {
          nonEnoentError = error;
        } else if (!code && !nonEnoentError) {
          nonEnoentError = error;
        }
        lastError = error;
      }
    }

    throw nonEnoentError ?? lastError;
  }

  private tryConnectSingle(
    pipePath: string,
    clientId: string,
    timeoutMs: number,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      const socket = net.createConnection(pipePath);
      let settled = false;

      const fail = (err: Error) => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timer);
        socket.removeAllListeners();
        socket.destroy();
        reject(err);
      };

      const timer = setTimeout(() => {
        fail(new Error(`Discord IPC handshake timed out on ${pipePath}`));
      }, timeoutMs);

      let chunkBuffer: Buffer = Buffer.alloc(0);

      socket.once("error", (err) => fail(err));

      socket.once("connect", () => {
        socket.write(
          encodeIpcFrame(IPC_OP.HANDSHAKE, {
            v: 1,
            client_id: clientId,
          }),
        );
      });

      const onHandshakeData = (chunk: Buffer) => {
        chunkBuffer = Buffer.concat([chunkBuffer, chunk]);
        const { frames, remainder } = decodeIpcFrames(chunkBuffer);
        chunkBuffer = remainder;

        for (const frame of frames) {
          if (frame.opcode === IPC_OP.CLOSE) {
            const reason =
              typeof frame.data === "object" && frame.data && "message" in frame.data
                ? String((frame.data as { message: unknown }).message)
                : "Discord closed IPC connection during handshake";
            fail(new Error(reason));
            return;
          }

          if (
            frame.opcode === IPC_OP.FRAME &&
            typeof frame.data === "object" &&
            frame.data !== null
          ) {
            const msg = frame.data as {
              cmd?: string;
              evt?: string;
              data?: { message?: string; user?: { username?: string } };
            };
            if (msg.evt === "ERROR") {
              fail(new Error(msg.data?.message || "Discord handshake error"));
              return;
            }
            if (msg.cmd === "DISPATCH" && msg.evt === "READY") {
              settled = true;
              clearTimeout(timer);
              socket.off("data", onHandshakeData);
              socket.off("error", fail);
              this.attachSocket(socket, chunkBuffer);
              this.userTag = msg.data?.user?.username;
              this.ready = true;
              resolve();
              return;
            }
          }
        }
      };

      socket.on("data", onHandshakeData);
    });
  }

  private attachSocket(socket: net.Socket, leftover: Buffer): void {
    this.socket = socket;
    this.buffer = leftover;

    socket.on("data", (chunk: Buffer) => {
      this.buffer = Buffer.concat([this.buffer, chunk]);
      const { frames, remainder } = decodeIpcFrames(this.buffer);
      this.buffer = remainder;

      for (const frame of frames) {
        this.handleFrame(frame);
      }
    });

    socket.on("close", () => {
      this.handleDisconnect(new Error("Discord IPC socket closed"));
    });

    socket.on("error", (err) => {
      this.handleDisconnect(err);
    });
  }

  private handleFrame(frame: DecodedFrame): void {
    if (frame.opcode === IPC_OP.PING) {
      this.socket?.write(encodeIpcFrame(IPC_OP.PONG, frame.data ?? {}));
      return;
    }
    if (frame.opcode === IPC_OP.CLOSE) {
      this.handleDisconnect(new Error("Discord sent CLOSE frame"));
      return;
    }
    if (
      frame.opcode === IPC_OP.FRAME &&
      typeof frame.data === "object" &&
      frame.data !== null
    ) {
      const msg = frame.data as {
        nonce?: string;
        evt?: string;
        data?: { message?: string };
      };
      if (msg.nonce && this.pending.has(msg.nonce)) {
        const req = this.pending.get(msg.nonce)!;
        this.pending.delete(msg.nonce);
        clearTimeout(req.timer);
        if (msg.evt === "ERROR") {
          req.reject(new Error(msg.data?.message || "Discord RPC command error"));
        } else {
          req.resolve(msg.data);
        }
      }
    }
  }

  private handleDisconnect(err: Error): void {
    const wasReady = this.ready;
    this.ready = false;
    this.socket = null;
    this.buffer = Buffer.alloc(0);

    for (const [nonce, req] of this.pending.entries()) {
      clearTimeout(req.timer);
      req.reject(err);
      this.pending.delete(nonce);
    }

    if (wasReady) {
      this.emit("disconnect", err);
    }
  }

  public async setActivity(
    pid: number,
    activity: DiscordActivity | null,
    timeoutMs = 3000,
  ): Promise<void> {
    if (!this.isConnected() || !this.socket) {
      throw new Error("Discord IPC is not connected");
    }

    const nonce = crypto.randomUUID();
    const payload = {
      cmd: "SET_ACTIVITY",
      args: activity ? { pid, activity } : { pid },
      nonce,
    };

    await new Promise<unknown>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(nonce);
        reject(new Error("SET_ACTIVITY timed out"));
      }, timeoutMs);

      this.pending.set(nonce, { resolve, reject, timer });
      this.socket!.write(encodeIpcFrame(IPC_OP.FRAME, payload));
    });
  }

  public close(): void {
    const socket = this.socket;
    this.ready = false;
    this.socket = null;
    this.buffer = Buffer.alloc(0);

    for (const [nonce, req] of this.pending.entries()) {
      clearTimeout(req.timer);
      req.reject(new Error("Client closed"));
      this.pending.delete(nonce);
    }

    if (socket && !socket.destroyed) {
      try {
        socket.end(encodeIpcFrame(IPC_OP.CLOSE, {}));
      } catch {
        socket.destroy();
      }
    }
  }
}
