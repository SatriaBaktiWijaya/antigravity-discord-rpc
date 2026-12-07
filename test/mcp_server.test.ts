import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { PresenceDaemon, type DiscordClientLike } from "../src/daemon_core.js";
import { EventEmitter } from "node:events";
import type { DiscordActivity } from "../src/types.js";

class NoopDiscordClient extends EventEmitter implements DiscordClientLike {
  isConnected() {
    return true;
  }
  getUserTag() {
    return "mcp-tester";
  }
  async connect() {}
  async setActivity(_pid: number, _activity: DiscordActivity | null) {}
  close() {}
}

test("dist/mcp_entry.cjs responds to initialize, tools/list, and discord_rpc_status", async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-mcp-test-"));
  const mcpPath = path.resolve("dist/mcp_entry.cjs");
  assert.equal(fs.existsSync(mcpPath), true, "dist/mcp_entry.cjs must be built before test");

  const daemon = new PresenceDaemon({
    dataDir: tempDir,
    createDiscordClient: () => new NoopDiscordClient(),
  });
  await daemon.start();

  const child = spawn(process.execPath, [mcpPath], {
    stdio: ["pipe", "pipe", "pipe"],
    env: { ...process.env, ANTIGRAVITY_DISCORD_DATA_DIR: tempDir },
  });

  let stdoutBuf = "";
  const responses = new Map<number, unknown>();
  const waiters = new Map<number, (val: unknown) => void>();

  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (chunk: string) => {
    stdoutBuf += chunk;
    const lines = stdoutBuf.split("\n");
    stdoutBuf = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.trim()) continue;
      const msg = JSON.parse(line) as { id?: number };
      if (typeof msg.id === "number") {
        responses.set(msg.id, msg);
        const resolve = waiters.get(msg.id);
        if (resolve) {
          waiters.delete(msg.id);
          resolve(msg);
        }
      }
    }
  });

  const rpcCall = (id: number, method: string, params?: unknown) => {
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    return new Promise<Record<string, unknown>>((resolve, reject) => {
      if (responses.has(id)) {
        resolve(responses.get(id) as Record<string, unknown>);
        return;
      }
      const t = setTimeout(() => reject(new Error(`RPC ${method} timed out`)), 4000);
      waiters.set(id, (val) => {
        clearTimeout(t);
        resolve(val as Record<string, unknown>);
      });
    });
  };

  try {
    const init = await rpcCall(1, "initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "test-client", version: "1.0.0" },
    });
    assert.ok(init.result);
    child.stdin.write(
      JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n",
    );

    const toolsRes = (await rpcCall(2, "tools/list", {})) as {
      result: { tools: Array<{ name: string }> };
    };
    const names = toolsRes.result.tools.map((t) => t.name);
    assert.ok(names.includes("discord_rpc_status"));
    assert.ok(names.includes("discord_rpc_configure"));
    assert.ok(names.includes("discord_rpc_set_presence"));
    assert.ok(names.includes("discord_rpc_pause"));
    assert.ok(names.includes("discord_rpc_resume"));

    const statusRes = (await rpcCall(3, "tools/call", {
      name: "discord_rpc_status",
      arguments: {},
    })) as {
      result: { content: Array<{ text: string }> };
    };
    const parsed = JSON.parse(statusRes.result.content[0]!.text) as {
      connectionState: string;
      discordUser: string;
    };
    assert.equal(parsed.connectionState, "connected");
    assert.equal(parsed.discordUser, "mcp-tester");
  } finally {
    child.stdin.end();
    await new Promise<void>((resolve) => {
      child.once("exit", () => resolve());
      setTimeout(() => {
        child.kill();
        resolve();
      }, 1000);
    });
    await daemon.stop();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
