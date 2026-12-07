import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { build } from "esbuild";

const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
const hash = crypto.createHash("sha256");
hash.update(pkg.version ?? "0.1.0");
for (const file of fs.readdirSync("src").sort()) {
  if (file.endsWith(".ts")) {
    hash.update(file);
    hash.update(fs.readFileSync(path.join("src", file)));
  }
}

const buildId = `${pkg.version ?? "0.1.0"}-${hash.digest("hex").slice(0, 8)}`;
const buildTs = Date.now();

await build({
  entryPoints: ["src/mcp_entry.ts", "src/daemon.ts", "src/hook.ts"],
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node20",
  outdir: "dist",
  outExtension: { ".js": ".cjs" },
  define: {
    __PLUGIN_BUILD_ID__: JSON.stringify(buildId),
    __PLUGIN_BUILD_TS__: String(buildTs),
  },
  logLevel: "info",
});
