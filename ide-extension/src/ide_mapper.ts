import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { IdeEventPayload } from "../../src/types.js";

const LANGUAGE_LABELS: Record<string, string> = {
  typescript: "TypeScript",
  typescriptreact: "TypeScript React",
  javascript: "JavaScript",
  javascriptreact: "React JSX",
  python: "Python",
  rust: "Rust",
  go: "Go",
  java: "Java",
  c: "C",
  cpp: "C++",
  csharp: "C#",
  html: "HTML",
  css: "CSS",
  scss: "SCSS",
  json: "JSON",
  jsonc: "JSONC",
  markdown: "Markdown",
  yaml: "YAML",
  toml: "TOML",
  shellscript: "Shell",
  powershell: "PowerShell",
  sql: "SQL",
  dart: "Dart",
  kotlin: "Kotlin",
  swift: "Swift",
  php: "PHP",
  ruby: "Ruby",
  plaintext: "Text",
};

const PLUGIN_DIR_CANDIDATES = ["discord-rpc", "antigravity-discord-rpc"];

/**
 * Resolves the shared daemon data directory, preferring Antigravity's installed PLUGIN_DATA folder
 * so the IDE extension and Antigravity plugin coordinate via the same daemon pipe.
 */
export function resolveIdeDataDir(
  explicitDir?: string,
  homeDir = os.homedir(),
  existsSync: (p: string) => boolean = fs.existsSync,
): string {
  const explicit = [
    explicitDir,
    process.env.ANTIGRAVITY_DISCORD_DATA_DIR,
    process.env.PLUGIN_DATA,
  ].find((item) => item && item.trim().length > 0);
  if (explicit) {
    return path.resolve(explicit.trim());
  }

  for (const name of PLUGIN_DIR_CANDIDATES) {
    const pluginDataDir = path.join(homeDir, ".gemini", "antigravity", "plugin_data", name);
    const installedPluginDir = path.join(homeDir, ".gemini", "config", "plugins", name);
    if (existsSync(pluginDataDir) || existsSync(installedPluginDir)) {
      return pluginDataDir;
    }
  }

  return path.join(homeDir, ".gemini", "antigravity-discord-rpc");
}

/**
 * Locates `daemon.cjs`, preferring the installed plugin bundle and falling back to the extension's bundled copy.
 */
export function resolveDaemonPath(
  extensionRoot: string,
  homeDir = os.homedir(),
  existsSync: (p: string) => boolean = fs.existsSync,
): string {
  for (const name of PLUGIN_DIR_CANDIDATES) {
    const pluginDaemon = path.join(
      homeDir,
      ".gemini",
      "config",
      "plugins",
      name,
      "dist",
      "daemon.cjs",
    );
    if (existsSync(pluginDaemon)) {
      return pluginDaemon;
    }
  }
  return path.join(extensionRoot, "dist", "daemon.cjs");
}

export function formatLanguageLabel(languageId?: string): string | undefined {
  if (!languageId) {
    return undefined;
  }
  const normalized = languageId.trim().toLowerCase();
  if (!normalized) {
    return undefined;
  }
  return (
    LANGUAGE_LABELS[normalized] ??
    normalized.charAt(0).toUpperCase() + normalized.slice(1)
  );
}

export interface BuildIdeEventInput {
  workspacePath?: string;
  filePath?: string;
  languageId?: string;
  isEditing: boolean;
  hideFileName?: boolean;
  timestamp?: number;
}

/**
 * Builds a sanitized `IdeEventPayload` from VS Code / Antigravity IDE editor metadata.
 */
export function buildIdeEvent(input: BuildIdeEventInput): IdeEventPayload {
  const wsPath = (input.workspacePath ?? "").trim();
  const cleanedWs = wsPath.replace(/[\\/]+$/, "");
  const wsName = cleanedWs ? path.basename(cleanedWs) || cleanedWs : "";

  const fileName =
    !input.hideFileName && input.filePath && input.filePath.trim().length > 0
      ? path.basename(input.filePath.trim())
      : undefined;

  return {
    workspacePath: wsPath,
    workspaceName: wsName,
    fileName,
    languageId: formatLanguageLabel(input.languageId),
    isEditing: input.isEditing,
    timestamp: input.timestamp ?? Date.now(),
  };
}
