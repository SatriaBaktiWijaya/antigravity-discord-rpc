import { PresenceDaemon } from "./daemon_core.js";

async function main(): Promise<void> {
  const daemon = new PresenceDaemon({
    onExitRequested: () => {
      process.exit(0);
    },
  });

  const shutdown = async () => {
    await daemon.stop();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());

  try {
    await daemon.start();
  } catch (err) {
    // Exit quietly if another daemon already holds the control socket.
    if (
      err instanceof Error &&
      (err.message.includes("already running") ||
        (err as NodeJS.ErrnoException).code === "EADDRINUSE")
    ) {
      process.exit(0);
    }
    if (process.env.ANTIGRAVITY_DISCORD_DEBUG === "1") {
      console.error("[antigravity-discord-rpc daemon]", err);
    }
    process.exit(1);
  }
}

void main();
