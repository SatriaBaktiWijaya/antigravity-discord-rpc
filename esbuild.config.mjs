import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { build } from "esbuild";
import { buildIdeVsix } from "./scripts/build_vsix.mjs";

const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
const hash = crypto.createHash("sha256");
hash.update(pkg.version ?? "0.1.0");
for (const dir of ["src", "ide-extension/src"]) {
  if (!fs.existsSync(dir)) continue;
  for (const file of fs.readdirSync(dir).sort()) {
    if (file.endsWith(".ts")) {
      hash.update(`${dir}/${file}`);
      hash.update(fs.readFileSync(path.join(dir, file)));
    }
  }
}

const buildId = `${pkg.version ?? "0.1.0"}-${hash.digest("hex").slice(0, 8)}`;
const buildTs = Date.now();
const define = {
  __PLUGIN_BUILD_ID__: JSON.stringify(buildId),
  __PLUGIN_BUILD_TS__: String(buildTs),
};

await build({
  entryPoints: ["src/mcp_entry.ts", "src/daemon.ts", "src/hook.ts"],
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node20",
  outdir: "dist",
  outExtension: { ".js": ".cjs" },
  define,
  logLevel: "info",
});

await build({
  entryPoints: ["ide-extension/src/extension.ts"],
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node20",
  external: ["vscode"],
  outdir: "ide-extension/dist",
  outExtension: { ".js": ".cjs" },
  define,
  logLevel: "info",
});

fs.mkdirSync("ide-extension/dist", { recursive: true });
fs.copyFileSync("dist/daemon.cjs", "ide-extension/dist/daemon.cjs");
buildIdeVsix();
