import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import path from "node:path";
import { getBuildInfo, resolveDataDir } from "./config.js";
import { ensureDaemonAndSend, sendControlRequest } from "./control_ipc.js";
import { createDiscordRpcMcpServer } from "./mcp_server.js";

const HEARTBEAT_INTERVAL_MS = 15000;

async function main(): Promise<void> {
  const dataDir = resolveDataDir();
  const daemonPath = path.resolve(__dirname, "daemon.cjs");

  const server = createDiscordRpcMcpServer({ daemonPath, dataDir });
  const transport = new StdioServerTransport();
  await server.connect(transport);

  const register = async () => {
    const { buildId, buildTs } = getBuildInfo();
    try {
      await ensureDaemonAndSend(
        {
          type: "register_lease",
          pid: process.pid,
          ppid: process.ppid,
          buildId,
          buildTs,
        },
        daemonPath,
        dataDir,
        1500,
      );
    } catch (err) {
      if (process.env.ANTIGRAVITY_DISCORD_DEBUG === "1") {
        console.error("[antigravity-discord-rpc mcp] daemon registration error:", err);
      }
    }
  };

  void register();

  const heartbeatTimer = setInterval(() => {
    const { buildId, buildTs } = getBuildInfo();
    void ensureDaemonAndSend(
      { type: "heartbeat", pid: process.pid, buildId, buildTs },
      daemonPath,
      dataDir,
      1000,
    ).catch(() => register());
  }, HEARTBEAT_INTERVAL_MS);
  heartbeatTimer.unref();

  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    clearInterval(heartbeatTimer);

    try {
      await sendControlRequest(
        { type: "unregister_lease", pid: process.pid },
        dataDir,
        500,
      );
    } catch {
      // Daemon may already be down.
    }

    try {
      await server.close();
    } catch {
      // Ignore transport close errors on exit.
    }
    process.exit(0);
  };

  process.stdin.once("end", () => void shutdown());
  process.stdin.once("close", () => void shutdown());
  process.once("SIGINT", () => void shutdown());
  process.once("SIGTERM", () => void shutdown());
}

void main();
