import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { build } from "esbuild";

const outDir = path.resolve("build/test");
fs.rmSync(outDir, { recursive: true, force: true });

await build({
  entryPoints: [
    "test/tool_mapper.test.ts",
    "test/discord_ipc.test.ts",
    "test/daemon_hook.test.ts",
    "test/mcp_server.test.ts",
  ],
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node20",
  outdir: outDir,
  outExtension: { ".js": ".cjs" },
  logLevel: "silent",
});

const testFiles = fs
  .readdirSync(outDir)
  .filter((name) => name.endsWith(".cjs"))
  .map((name) => path.join(outDir, name));

const result = spawnSync(process.execPath, ["--test", ...testFiles], {
  stdio: "inherit",
});

process.exit(result.status ?? 1);
