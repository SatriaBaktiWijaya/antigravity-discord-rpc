import { build } from "esbuild";

await build({
  entryPoints: ["src/mcp_entry.ts", "src/daemon.ts", "src/hook.ts"],
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node20",
  outdir: "dist",
  outExtension: { ".js": ".cjs" },
  logLevel: "info",
});
