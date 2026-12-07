import path from "node:path";
import { resolveDataDir } from "./config.js";
import { ensureDaemonAndSend } from "./control_ipc.js";
import { sanitizeHookInput } from "./tool_mapper.js";
import type { RawHookInput } from "./types.js";

function readStdin(timeoutMs = 250): Promise<string> {
  return new Promise((resolve) => {
    let data = "";
    let finished = false;

    const done = () => {
      if (finished) {
        return;
      }
      finished = true;
      clearTimeout(timer);
      process.stdin.removeAllListeners();
      resolve(data);
    };

    const timer = setTimeout(done, timeoutMs);
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk: string) => {
      data += chunk;
    });
    process.stdin.on("end", done);
    process.stdin.on("error", done);
  });
}

async function main(): Promise<void> {
  try {
    const rawText = await readStdin();
    if (rawText.trim().length > 0) {
      const parsed = JSON.parse(rawText) as RawHookInput;
      const sanitized = sanitizeHookInput(parsed);
      if (sanitized) {
        const daemonPath = path.resolve(__dirname, "daemon.cjs");
        const dataDir = resolveDataDir();
        await ensureDaemonAndSend(
          { type: "hook_event", event: sanitized },
          daemonPath,
          dataDir,
          450,
        );
      }
    }
  } catch (err) {
    if (process.env.ANTIGRAVITY_DISCORD_DEBUG === "1") {
      console.error("[antigravity-discord-rpc hook]", err);
    }
  } finally {
    // Always fail open so hooks never block or break the agent loop.
    process.stdout.write("{}\n");
  }
}

void main();
