import path from "node:path";
import { getBuildInfo, resolveDataDir } from "./config.js";
import { ensureDaemonAndSend } from "./control_ipc.js";
import { sanitizeHookInput } from "./tool_mapper.js";
import type { HookEventName, RawHookInput } from "./types.js";

function readStdin(timeoutMs = 1000): Promise<string> {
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

function formatHookStdout(eventName?: HookEventName): string {
  if (eventName === "Stop") {
    return '{"decision":"allow"}\n';
  }
  return "{}\n";
}

async function main(): Promise<void> {
  let hookEventName: HookEventName | undefined;
  try {
    const rawText = await readStdin();
    if (rawText.trim().length > 0) {
      const parsed = JSON.parse(rawText) as RawHookInput;
      const sanitized = sanitizeHookInput(parsed);
      if (sanitized) {
        hookEventName = sanitized.hookEventName;
        const daemonPath = path.resolve(__dirname, "daemon.cjs");
        const dataDir = resolveDataDir();
        const { buildId, buildTs } = getBuildInfo();
        await ensureDaemonAndSend(
          { type: "hook_event", event: sanitized, buildId, buildTs },
          daemonPath,
          dataDir,
          1500,
        );
      }
    }
  } catch (err) {
    if (process.env.ANTIGRAVITY_DISCORD_DEBUG === "1") {
      console.error("[antigravity-discord-rpc hook]", err);
    }
  } finally {
    // Always fail open so hooks never block or break the agent loop.
    process.stdout.write(formatHookStdout(hookEventName));
  }
}

void main();
