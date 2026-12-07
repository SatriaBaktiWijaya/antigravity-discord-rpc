import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import type { ControlRequest, ControlResponse } from "./types.js";

/**
 * Derives a deterministic local control socket/pipe path scoped to `dataDir`.
 */
export function getControlPipePath(
  dataDir: string,
  platform: NodeJS.Platform = process.platform,
): string {
  const hash = crypto
    .createHash("sha256")
    .update(path.resolve(dataDir))
    .digest("hex")
    .slice(0, 12);

  if (platform === "win32") {
    return `\\\\.\\pipe\\antigravity-discord-rpc-${hash}`;
  }
  return path.posix.join(dataDir, "control.sock");
}

/**
 * Sends a single JSON-line control request to the running daemon.
 */
export function sendControlRequest(
  req: ControlRequest,
  dataDir: string,
  timeoutMs = 1500,
): Promise<ControlResponse> {
  const pipePath = getControlPipePath(dataDir);

  return new Promise((resolve, reject) => {
    const socket = net.createConnection(pipePath);
    let settled = false;
    let raw = "";

    const finishError = (err: Error) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      reject(err);
    };

    const timer = setTimeout(() => {
      finishError(new Error(`Control IPC request timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    socket.on("error", (err) => finishError(err));

    socket.on("connect", () => {
      socket.write(`${JSON.stringify(req)}\n`);
    });

    socket.on("data", (chunk: Buffer) => {
      raw += chunk.toString("utf8");
      const newlineIdx = raw.indexOf("\n");
      if (newlineIdx === -1) {
        return;
      }
      const line = raw.slice(0, newlineIdx);
      settled = true;
      clearTimeout(timer);
      socket.end();
      try {
        resolve(JSON.parse(line) as ControlResponse);
      } catch (err) {
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });

    socket.on("end", () => {
      if (!settled) {
        finishError(new Error("Control IPC closed before sending a response"));
      }
    });
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isConnectRefusedOrMissing(err: unknown): boolean {
  if (!(err instanceof Error)) {
    return false;
  }
  const code = (err as NodeJS.ErrnoException).code;
  return code === "ENOENT" || code === "ECONNREFUSED";
}

function spawnDetachedDaemon(daemonPath: string, dataDir: string): void {
  fs.mkdirSync(dataDir, { recursive: true });
  const child = spawn(process.execPath, [daemonPath], {
    detached: true,
    stdio: "ignore",
    windowsHide: true,
    env: {
      ...process.env,
      ANTIGRAVITY_DISCORD_DATA_DIR: dataDir,
    },
  });
  child.unref();
}

/**
 * Sends a request to the singleton presence daemon, spawning it in the background if not yet alive.
 */
export async function ensureDaemonAndSend(
  req: ControlRequest,
  daemonPath: string,
  dataDir: string,
  timeoutMs = 1500,
): Promise<ControlResponse> {
  let outdatedRetries = 0;

  try {
    const res = await sendControlRequest(req, dataDir, Math.min(timeoutMs, 400));
    if (!res.outdated) {
      return res;
    }
    outdatedRetries = 1;
    await sleep(90);
  } catch (err) {
    if (!isConnectRefusedOrMissing(err)) {
      throw err;
    }
  }

  if (outdatedRetries === 0) {
    spawnDetachedDaemon(daemonPath, dataDir);
  }

  const deadline = Date.now() + timeoutMs;
  let lastError: unknown;
  let spawnedAfterOutdated = outdatedRetries === 0;

  while (Date.now() < deadline) {
    await sleep(40);
    const remaining = Math.max(100, deadline - Date.now());
    try {
      const res = await sendControlRequest(req, dataDir, remaining);
      if (res.outdated) {
        await sleep(80);
        continue;
      }
      return res;
    } catch (err) {
      lastError = err;
      if (!isConnectRefusedOrMissing(err)) {
        throw err;
      }
      if (!spawnedAfterOutdated) {
        spawnDetachedDaemon(daemonPath, dataDir);
        spawnedAfterOutdated = true;
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Timed out waiting for presence daemon startup");
}
