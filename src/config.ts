import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { AnimationStyle, PartialPluginConfig, PluginConfig } from "./types.js";

declare const __PLUGIN_BUILD_ID__: string | undefined;
declare const __PLUGIN_BUILD_TS__: number | undefined;

export function getBuildInfo(): { buildId: string; buildTs: number } {
  const buildId =
    typeof __PLUGIN_BUILD_ID__ === "string" ? __PLUGIN_BUILD_ID__ : "dev";
  const buildTs =
    typeof __PLUGIN_BUILD_TS__ === "number" ? __PLUGIN_BUILD_TS__ : 0;
  return { buildId, buildTs };
}

const VALID_ANIMATION_STYLES = new Set<AnimationStyle>([
  "spinner",
  "kaomoji",
  "ascii-bar",
  "none",
]);

/**
 * Public default Discord Application ID for Google Antigravity Rich Presence.
 * Users can override this via `ANTIGRAVITY_DISCORD_CLIENT_ID` / `DISCORD_CLIENT_ID`
 * or `discord_rpc_configure`.
 */
export const DEFAULT_CLIENT_ID = "1579529336346771537";

/** Official full-color Antigravity icon hosted on antigravity.google/press. */
export const DEFAULT_LARGE_IMAGE =
  "https://antigravity.google/assets/image/brand/antigravity-icon__full-color.png";

export const DEFAULT_MODEL_BADGES = {
  gemini:
    "https://raw.githubusercontent.com/SatriaBaktiWijaya/antigravity-discord-rpc/main/assets/models/gemini.png",
  claude:
    "https://raw.githubusercontent.com/SatriaBaktiWijaya/antigravity-discord-rpc/main/assets/models/claude.png",
  openai:
    "https://raw.githubusercontent.com/SatriaBaktiWijaya/antigravity-discord-rpc/main/assets/models/openai.png",
} as const;

export function resolveDataDir(explicitDir?: string): string {
  const candidates = [
    explicitDir,
    process.env.ANTIGRAVITY_DISCORD_DATA_DIR,
    process.env.PLUGIN_DATA,
  ];
  for (const candidate of candidates) {
    if (candidate && candidate.trim().length > 0) {
      return path.resolve(candidate.trim());
    }
  }
  return path.join(os.homedir(), ".gemini", "antigravity-discord-rpc");
}

export function resolveConfigPath(dataDir?: string): string {
  return path.join(resolveDataDir(dataDir), "config.json");
}

export function getDefaultConfig(): PluginConfig {
  return {
    clientId: DEFAULT_CLIENT_ID,
    enabled: true,
    hideWorkspace: false,
    customWorkspaceLabel: "",
    showModel: true,
    showModelBadge: true,
    privateWorkspaces: [],
    idleText: "Idle",
    animationStyle: "spinner",
    largeImage: DEFAULT_LARGE_IMAGE,
    smallImageActive: "",
    smallImageIdle: "",
    smallImageGemini: DEFAULT_MODEL_BADGES.gemini,
    smallImageClaude: DEFAULT_MODEL_BADGES.claude,
    smallImageOpenai: DEFAULT_MODEL_BADGES.openai,
  };
}

function readStoredConfig(configPath: string): PartialPluginConfig {
  try {
    if (!fs.existsSync(configPath)) {
      return {};
    }
    const raw = fs.readFileSync(configPath, "utf8");
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    return parsed as PartialPluginConfig;
  } catch {
    return {};
  }
}

function normalizeConfig(
  stored: PartialPluginConfig,
  envClientId?: string,
): PluginConfig {
  const defaults = getDefaultConfig();
  const storedClientId =
    typeof stored.clientId === "string" && stored.clientId.trim().length > 0
      ? stored.clientId.trim()
      : defaults.clientId;
  const effectiveClientId =
    envClientId && envClientId.trim().length > 0
      ? envClientId.trim()
      : storedClientId;

  return {
    clientId: effectiveClientId,
    enabled: typeof stored.enabled === "boolean" ? stored.enabled : defaults.enabled,
    hideWorkspace:
      typeof stored.hideWorkspace === "boolean"
        ? stored.hideWorkspace
        : defaults.hideWorkspace,
    customWorkspaceLabel:
      typeof stored.customWorkspaceLabel === "string"
        ? stored.customWorkspaceLabel.trim()
        : defaults.customWorkspaceLabel,
    showModel:
      typeof stored.showModel === "boolean" ? stored.showModel : defaults.showModel,
    showModelBadge:
      typeof stored.showModelBadge === "boolean"
        ? stored.showModelBadge
        : defaults.showModelBadge,
    privateWorkspaces: Array.isArray(stored.privateWorkspaces)
      ? stored.privateWorkspaces
          .filter((item): item is string => typeof item === "string")
          .map((item) => item.trim())
          .filter((item) => item.length > 0)
      : defaults.privateWorkspaces,
    idleText:
      typeof stored.idleText === "string" && stored.idleText.trim().length > 0
        ? stored.idleText.trim()
        : defaults.idleText,
    animationStyle:
      typeof stored.animationStyle === "string" &&
      VALID_ANIMATION_STYLES.has(stored.animationStyle as AnimationStyle)
        ? (stored.animationStyle as AnimationStyle)
        : defaults.animationStyle,
    largeImage:
      typeof stored.largeImage === "string"
        ? stored.largeImage.trim()
        : defaults.largeImage,
    smallImageActive:
      typeof stored.smallImageActive === "string"
        ? stored.smallImageActive.trim()
        : defaults.smallImageActive,
    smallImageIdle:
      typeof stored.smallImageIdle === "string"
        ? stored.smallImageIdle.trim()
        : defaults.smallImageIdle,
    smallImageGemini:
      typeof stored.smallImageGemini === "string"
        ? stored.smallImageGemini.trim()
        : defaults.smallImageGemini,
    smallImageClaude:
      typeof stored.smallImageClaude === "string"
        ? stored.smallImageClaude.trim()
        : defaults.smallImageClaude,
    smallImageOpenai:
      typeof stored.smallImageOpenai === "string"
        ? stored.smallImageOpenai.trim()
        : defaults.smallImageOpenai,
  };
}

/**
 * Loads the effective plugin configuration with precedence:
 * environment variable > persisted config.json > built-in defaults.
 */
export function loadConfig(dataDir?: string): PluginConfig {
  const configPath = resolveConfigPath(dataDir);
  const stored = readStoredConfig(configPath);
  const envClientId =
    process.env.ANTIGRAVITY_DISCORD_CLIENT_ID || process.env.DISCORD_CLIENT_ID;
  return normalizeConfig(stored, envClientId);
}

/**
 * Atomically merges and persists a partial config update to `config.json`.
 */
export function saveConfigPatch(
  patch: PartialPluginConfig,
  dataDir?: string,
): PluginConfig {
  const dir = resolveDataDir(dataDir);
  const configPath = resolveConfigPath(dir);
  fs.mkdirSync(dir, { recursive: true });

  const existing = readStoredConfig(configPath);
  const merged: PartialPluginConfig = {
    ...existing,
    ...patch,
  };
  if (typeof merged.clientId === "string" && merged.clientId.trim().length === 0) {
    delete merged.clientId;
  }

  const tmpPath = `${configPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(merged, null, 2), "utf8");
  fs.renameSync(tmpPath, configPath);

  const envClientId =
    process.env.ANTIGRAVITY_DISCORD_CLIENT_ID || process.env.DISCORD_CLIENT_ID;
  return normalizeConfig(merged, envClientId);
}
