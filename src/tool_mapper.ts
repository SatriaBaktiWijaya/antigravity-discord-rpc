import path from "node:path";
import type {
  DiscordActivity,
  HookEventName,
  ManualOverride,
  PluginConfig,
  RawHookInput,
  SanitizedHookEvent,
  SessionState,
} from "./types.js";

const VALID_HOOK_EVENTS = new Set<HookEventName>([
  "SessionStart",
  "PreInvocation",
  "PreToolUse",
  "PostToolUse",
  "PostInvocation",
  "Stop",
]);

const TOOL_PHASE_MAP: Record<string, string> = {
  read_file: "Reading & researching",
  view_file: "Reading & researching",
  view_file_outline: "Reading & researching",
  view_code_item: "Reading & researching",
  list_dir: "Reading & researching",
  find_by_name: "Reading & researching",
  grep_search: "Reading & researching",
  search_web: "Reading & researching",
  read_url_content: "Reading & researching",
  list_resources: "Reading & researching",
  read_resource: "Reading & researching",

  edit_file: "Editing code",
  write_file: "Editing code",
  replace_file_content: "Editing code",
  multi_replace_file_content: "Editing code",

  run_command: "Running command",
  command_status: "Running command",
  send_command_input: "Running command",
  manage_task: "Running command",

  invoke_subagent: "Orchestrating agents",
  send_message: "Orchestrating agents",
  manage_subagents: "Orchestrating agents",
  run_workflow: "Orchestrating agents",
  swarm: "Orchestrating agents",

  ask_question: "Planning & updating",
  update_steps: "Planning & updating",
  update_focus: "Planning & updating",

  browser: "Browsing web",
  browser_subagent: "Browsing web",
  read_browser_page: "Browsing web",
};

/**
 * Clamps text to Discord's Rich Presence length constraints (2..128 chars).
 */
export function clampDiscordText(text: string, fallback = "Antigravity"): string {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return fallback;
  }
  const padded = trimmed.length === 1 ? `${trimmed} ` : trimmed;
  if (padded.length <= 128) {
    return padded;
  }
  return `${padded.slice(0, 125)}...`;
}

export function extractWorkspaceName(workspacePath: string): string {
  const cleaned = workspacePath.trim().replace(/[\\/]+$/, "");
  if (!cleaned) {
    return "";
  }
  return path.basename(cleaned) || cleaned;
}

/**
 * Strips sensitive fields (`lastUserInput`, `toolCall.args`) from raw hook stdin input.
 */
export function sanitizeHookInput(
  raw: RawHookInput,
  now = Date.now(),
): SanitizedHookEvent | null {
  if (!raw.hookEventName || !VALID_HOOK_EVENTS.has(raw.hookEventName as HookEventName)) {
    return null;
  }

  const workspacePath =
    (Array.isArray(raw.workspacePaths) && typeof raw.workspacePaths[0] === "string"
      ? raw.workspacePaths[0]
      : raw.cwd) ?? "";

  const conversationId =
    typeof raw.conversationId === "string" && raw.conversationId.trim().length > 0
      ? raw.conversationId.trim()
      : "default";

  return {
    conversationId,
    workspacePath: workspacePath.trim(),
    workspaceName: extractWorkspaceName(workspacePath),
    modelName: typeof raw.modelName === "string" ? raw.modelName.trim() : "",
    hookEventName: raw.hookEventName as HookEventName,
    toolName:
      raw.toolCall && typeof raw.toolCall.name === "string"
        ? raw.toolCall.name.trim()
        : undefined,
    hasError: Boolean(raw.error),
    timestamp: now,
  };
}

export function mapToolNameToPhase(toolName?: string): string {
  if (!toolName) {
    return "Using tools";
  }
  const normalized = toolName.trim().toLowerCase();
  const mapped = TOOL_PHASE_MAP[normalized];
  if (mapped) {
    return mapped;
  }
  if (normalized.startsWith("browser_")) {
    return "Browsing web";
  }
  if (normalized.startsWith("mcp_")) {
    return "Using external tools";
  }
  return "Using tools";
}

export function mapEventToPhase(
  event: SanitizedHookEvent,
  config: PluginConfig,
): { phase: string; active: boolean } {
  switch (event.hookEventName) {
    case "SessionStart":
      return { phase: "Ready", active: false };
    case "PreInvocation":
    case "PostInvocation":
      return { phase: "Thinking...", active: true };
    case "PreToolUse":
    case "PostToolUse":
      return {
        phase: event.toolName ? mapToolNameToPhase(event.toolName) : "Thinking...",
        active: true,
      };
    case "Stop":
      return { phase: config.idleText || "Idle", active: false };
  }
}

function isPrivateWorkspace(
  session: SessionState | null,
  privateWorkspaces: string[],
): boolean {
  if (!session || privateWorkspaces.length === 0) {
    return false;
  }
  const lowerName = session.workspaceName.toLowerCase();
  const lowerPath = session.workspacePath.toLowerCase();
  return privateWorkspaces.some((entry) => {
    const target = entry.toLowerCase();
    return (
      target === lowerName ||
      target === lowerPath ||
      (lowerPath.length > 0 && lowerPath.endsWith(`/${target}`)) ||
      (lowerPath.length > 0 && lowerPath.endsWith(`\\${target}`))
    );
  });
}

/**
 * Formats the current session state, user overrides, and privacy configuration into a Discord Rich Presence payload.
 */
export function formatActivity(
  session: SessionState | null,
  config: PluginConfig,
  startTimestampSec: number,
  override: ManualOverride | null,
): DiscordActivity {
  const hidden =
    config.hideWorkspace || isPrivateWorkspace(session, config.privateWorkspaces);

  let detailsText = "Coding in Antigravity";
  if (override?.details && override.details.trim().length > 0) {
    detailsText = override.details;
  } else if (config.customWorkspaceLabel) {
    detailsText = config.customWorkspaceLabel;
  } else if (session && session.workspaceName && !hidden) {
    detailsText = `Working on ${session.workspaceName}`;
  }

  let stateText = config.idleText || "Idle";
  if (override?.state && override.state.trim().length > 0) {
    stateText = override.state;
  } else if (session) {
    stateText = session.phase;
  }

  const isActive = Boolean(session?.active);
  const showModelTooltip =
    config.showModel &&
    session?.modelName &&
    session.modelName.length > 0 &&
    session.modelName.toLowerCase() !== "auto";

  const largeText = showModelTooltip
    ? `Google Antigravity • ${session.modelName}`
    : "Google Antigravity";

  const assets: DiscordActivity["assets"] = {};
  if (config.largeImage) {
    assets.large_image = config.largeImage;
    assets.large_text = clampDiscordText(largeText, "Google Antigravity");
  }
  const smallImage = isActive ? config.smallImageActive : config.smallImageIdle;
  if (smallImage) {
    assets.small_image = smallImage;
    assets.small_text = clampDiscordText(isActive ? "Active" : config.idleText || "Idle");
  }

  const activity: DiscordActivity = {
    details: clampDiscordText(detailsText, "Coding in Antigravity"),
    state: clampDiscordText(stateText, "Idle"),
    timestamps: {
      start: startTimestampSec,
    },
  };
  if (Object.keys(assets).length > 0) {
    activity.assets = assets;
  }

  return activity;
}
