import assert from "node:assert/strict";
import net from "node:net";
import test from "node:test";
import {
  decodeIpcFrames,
  DiscordIpcClient,
  encodeIpcFrame,
  getDiscordIpcCandidates,
  IPC_OP,
} from "../src/discord_ipc.js";

test("encodeIpcFrame and decodeIpcFrames round-trip split chunks", () => {
  const frame1 = encodeIpcFrame(IPC_OP.HANDSHAKE, { v: 1, client_id: "123" });
  const frame2 = encodeIpcFrame(IPC_OP.FRAME, { cmd: "SET_ACTIVITY", nonce: "n1" });
  const combined = Buffer.concat([frame1, frame2]);

  const partA = combined.subarray(0, 12);
  const partB = combined.subarray(12);

  const firstPass = decodeIpcFrames(partA);
  assert.equal(firstPass.frames.length, 0);
  assert.equal(firstPass.remainder.length, 12);

  const secondPass = decodeIpcFrames(Buffer.concat([firstPass.remainder, partB]));
  assert.equal(secondPass.frames.length, 2);
  assert.equal(secondPass.remainder.length, 0);
  assert.equal(secondPass.frames[0]?.opcode, IPC_OP.HANDSHAKE);
  assert.deepEqual(secondPass.frames[0]?.data, { v: 1, client_id: "123" });
  assert.deepEqual(secondPass.frames[1]?.data, { cmd: "SET_ACTIVITY", nonce: "n1" });
});

test("getDiscordIpcCandidates returns platform-specific socket paths", () => {
  const win = getDiscordIpcCandidates("win32", {});
  assert.equal(win[0], "\\\\.\\pipe\\discord-ipc-0");
  assert.equal(win.length, 10);

  const linux = getDiscordIpcCandidates("linux", { XDG_RUNTIME_DIR: "/run/user/1000" });
  assert.ok(linux.includes("/run/user/1000/discord-ipc-0"));
  assert.ok(linux.includes("/tmp/discord-ipc-0"));
});

test("DiscordIpcClient handshakes and sends SET_ACTIVITY against a local pipe", async () => {
  const pipeName =
    process.platform === "win32"
      ? `\\\\.\\pipe\\test-discord-ipc-${process.pid}-${Date.now()}`
      : `/tmp/test-discord-ipc-${process.pid}-${Date.now()}.sock`;

  const receivedActivities: unknown[] = [];

  const mockDiscordServer = net.createServer((socket) => {
    let buf: Buffer = Buffer.alloc(0);
    socket.on("data", (chunk: Buffer) => {
      buf = Buffer.concat([buf, chunk]);
      const { frames, remainder } = decodeIpcFrames(buf);
      buf = remainder;

      for (const frame of frames) {
        if (frame.opcode === IPC_OP.HANDSHAKE) {
          socket.write(
            encodeIpcFrame(IPC_OP.FRAME, {
              cmd: "DISPATCH",
              evt: "READY",
              data: { user: { username: "tester" } },
            }),
          );
        } else if (frame.opcode === IPC_OP.FRAME) {
          const msg = frame.data as { cmd?: string; args?: unknown; nonce?: string };
          if (msg.cmd === "SET_ACTIVITY") {
            receivedActivities.push(msg.args);
            socket.write(
              encodeIpcFrame(IPC_OP.FRAME, {
                cmd: "SET_ACTIVITY",
                data: {},
                nonce: msg.nonce,
              }),
            );
          }
        }
      }
    });
  });

  await new Promise<void>((resolve) => mockDiscordServer.listen(pipeName, resolve));

  const client = new DiscordIpcClient();
  try {
    // Exercise private single-pipe connector to avoid scanning user's real Discord pipe.
    await (
      client as unknown as {
        tryConnectSingle: (p: string, id: string, t: number) => Promise<void>;
      }
    ).tryConnectSingle(pipeName, "1579529336346771537", 2000);

    assert.equal(client.isConnected(), true);
    assert.equal(client.getUserTag(), "tester");

    await client.setActivity(process.pid, {
      details: "Working on Discord Plugin",
      state: "Editing code",
    });

    assert.equal(receivedActivities.length, 1);
    assert.deepEqual(receivedActivities[0], {
      pid: process.pid,
      activity: {
        details: "Working on Discord Plugin",
        state: "Editing code",
      },
    });
  } finally {
    client.close();
    await new Promise<void>((resolve) => mockDiscordServer.close(() => resolve()));
  }
});
