import path from "node:path";
import type {
  AnimationStyle,
  DiscordActivity,
  HookEventName,
  ManualOverride,
  ModelProvider,
  PhaseKey,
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

interface ToolPhaseInfo {
  phase: string;
  phaseKey: PhaseKey;
}

const TOOL_PHASE_MAP: Record<string, ToolPhaseInfo> = {
  read_file: { phase: "Reading & researching", phaseKey: "reading" },
  view_file: { phase: "Reading & researching", phaseKey: "reading" },
  view_file_outline: { phase: "Reading & researching", phaseKey: "reading" },
  view_code_item: { phase: "Reading & researching", phaseKey: "reading" },
  list_dir: { phase: "Reading & researching", phaseKey: "reading" },
  find_by_name: { phase: "Reading & researching", phaseKey: "reading" },
  grep_search: { phase: "Reading & researching", phaseKey: "reading" },
  search_web: { phase: "Reading & researching", phaseKey: "reading" },
  read_url_content: { phase: "Reading & researching", phaseKey: "reading" },
  list_resources: { phase: "Reading & researching", phaseKey: "reading" },
  read_resource: { phase: "Reading & researching", phaseKey: "reading" },

  edit_file: { phase: "Editing code", phaseKey: "editing" },
  write_file: { phase: "Editing code", phaseKey: "editing" },
  replace_file_content: { phase: "Editing code", phaseKey: "editing" },
  multi_replace_file_content: { phase: "Editing code", phaseKey: "editing" },

  run_command: { phase: "Running command", phaseKey: "running" },
  command_status: { phase: "Running command", phaseKey: "running" },
  send_command_input: { phase: "Running command", phaseKey: "running" },
  manage_task: { phase: "Running command", phaseKey: "running" },

  invoke_subagent: { phase: "Orchestrating agents", phaseKey: "orchestrating" },
  send_message: { phase: "Orchestrating agents", phaseKey: "orchestrating" },
  manage_subagents: { phase: "Orchestrating agents", phaseKey: "orchestrating" },
  run_workflow: { phase: "Orchestrating agents", phaseKey: "orchestrating" },
  swarm: { phase: "Orchestrating agents", phaseKey: "orchestrating" },

  ask_question: { phase: "Planning & updating", phaseKey: "planning" },
  update_steps: { phase: "Planning & updating", phaseKey: "planning" },
  update_focus: { phase: "Planning & updating", phaseKey: "planning" },

  browser: { phase: "Browsing web", phaseKey: "browsing" },
  browser_subagent: { phase: "Browsing web", phaseKey: "browsing" },
  read_browser_page: { phase: "Browsing web", phaseKey: "browsing" },
};

const ANIMATION_FRAMES: Record<
  Exclude<AnimationStyle, "none">,
  Partial<Record<PhaseKey, readonly string[]>>
> = {
  spinner: {
    thinking: ["⠋ Thinking.", "⠙ Thinking..", "⠹ Thinking...", "⠸ Thinking..."],
    planning: [
      "[■□□] Planning.",
      "[□■□] Planning..",
      "[□□■] Planning...",
      "[■□■] Planning...",
    ],
    editing: ["✎ Editing code.", "✎ Editing code..", "✎ Editing code..."],
    running: [">_ Running command.", ">_ Running command..", ">_ Running command..."],
    reading: [
      "◈ Reading & researching.",
      "◇ Reading & researching..",
      "◈ Reading & researching...",
    ],
    orchestrating: [
      "⠋ Orchestrating agents.",
      "⠙ Orchestrating agents..",
      "⠹ Orchestrating agents...",
    ],
    browsing: [
      "◐ Browsing web.",
      "◓ Browsing web..",
      "◑ Browsing web...",
      "◒ Browsing web...",
    ],
    tools: ["⠋ Using tools.", "⠙ Using tools..", "⠹ Using tools..."],
  },
  kaomoji: {
    thinking: [
      "(・_・) Thinking.",
      "(・_・;) Thinking..",
      "( •̀_•́ )✧ Thinking...",
    ],
    planning: [
      "(・ω・)φ Planning.",
      "(￣^￣)ゞ Planning..",
      "(✨･ω･) Planning...",
    ],
    editing: [
      "(ﾉ◕ヮ◕)ﾉ Editing.",
      "(ﾉ◕ヮ◕)ﾉ*:･ Editing..",
      "(ﾉ◕ヮ◕)ﾉ*:･ﾟ Editing...",
    ],
    running: ["(ง'̀-'́)ง Running.", "(ง'̀-'́)ง Running..", "(ง'̀-'́)ง Running..."],
    reading: ["( ・◇・) Reading.", "( ･ω･) Reading..", "( ･ω･)b Reading..."],
    orchestrating: [
      "(｀･ω･´) Agents.",
      "(｀･ω･´)ゞ Agents..",
      "( •̀ ω •́ ) Agents...",
    ],
    browsing: ["( ◉_◉) Browsing.", "( ◉_◉) Browsing..", "( ◉_◉) Browsing..."],
    tools: ["(•̀ᴗ•́)و Tools.", "(•̀ᴗ•́)و Tools..", "(•̀ᴗ•́)و Tools..."],
  },
  "ascii-bar": {
    thinking: [
      "[=   ] Thinking...",
      "[==  ] Thinking...",
      "[ ===] Thinking...",
      "[  ==] Thinking...",
    ],
    planning: ["[#--] Planning...", "[-#-] Planning...", "[--#] Planning..."],
    editing: ["[=  ] Editing code", "[== ] Editing code", "[===] Editing code"],
    running: [
      "[$  ] Running command",
      "[>$ ] Running command",
      "[>> ] Running command",
    ],
    reading: ["[o  ] Reading...", "[oo ] Reading...", "[ooo] Reading..."],
    orchestrating: ["[*  ] Agents...", "[** ] Agents...", "[***] Agents..."],
    browsing: ["[~  ] Browsing...", "[~~ ] Browsing...", "[~~~] Browsing..."],
    tools: ["[+  ] Using tools", "[++ ] Using tools", "[+++] Using tools"],
  },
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

export function mapToolNameToPhaseInfo(toolName?: string): ToolPhaseInfo {
  if (!toolName) {
    return { phase: "Using tools", phaseKey: "tools" };
  }
  const normalized = toolName.trim().toLowerCase();
  const mapped = TOOL_PHASE_MAP[normalized];
  if (mapped) {
    return mapped;
  }
  if (normalized.startsWith("browser_")) {
    return { phase: "Browsing web", phaseKey: "browsing" };
  }
  if (normalized.startsWith("mcp_")) {
    return { phase: "Using external tools", phaseKey: "tools" };
  }
  return { phase: "Using tools", phaseKey: "tools" };
}

export function mapToolNameToPhase(toolName?: string): string {
  return mapToolNameToPhaseInfo(toolName).phase;
}

export function mapEventToPhase(
  event: SanitizedHookEvent,
  config: PluginConfig,
): { phase: string; phaseKey: PhaseKey; active: boolean } {
  switch (event.hookEventName) {
    case "SessionStart":
      return { phase: "Ready", phaseKey: "ready", active: false };
    case "PreInvocation":
    case "PostInvocation":
      return { phase: "Thinking...", phaseKey: "thinking", active: true };
    case "PreToolUse":
    case "PostToolUse":
      return event.toolName
        ? { ...mapToolNameToPhaseInfo(event.toolName), active: true }
        : { phase: "Thinking...", phaseKey: "thinking", active: true };
    case "Stop":
      return {
        phase: config.idleText || "Idle",
        phaseKey: "idle",
        active: false,
      };
  }
}

export function formatAnimatedPhase(
  session: SessionState,
  style: AnimationStyle,
  frameIndex: number,
): string {
  if (!session.active || style === "none") {
    return session.phase;
  }
  const frames = ANIMATION_FRAMES[style]?.[session.phaseKey];
  if (!frames || frames.length === 0) {
    return session.phase;
  }
  const safeIdx = Math.abs(frameIndex) % frames.length;
  return frames[safeIdx] ?? session.phase;
}

const EFFORT_SUFFIXES = new Set(["xhigh", "high", "medium", "low"]);

/**
 * Identifies the model provider family for selecting an appropriate badge icon.
 */
export function detectModelProvider(modelName?: string): ModelProvider | null {
  if (!modelName) {
    return null;
  }
  const lower = modelName.trim().toLowerCase();
  if (!lower || lower === "auto") {
    return null;
  }
  if (lower.includes("gemini")) {
    return "gemini";
  }
  if (lower.includes("claude")) {
    return "claude";
  }
  if (
    lower.includes("gpt") ||
    lower.includes("chatgpt") ||
    lower.includes("openai") ||
    /^o[134]([-_\s]|$)/.test(lower)
  ) {
    return "openai";
  }
  return null;
}

/**
 * Formats an internal model slug (e.g. `gemini-4-hydrogen-xhigh`) into a clean display name.
 */
export function formatModelDisplayName(modelName?: string): string {
  if (!modelName) {
    return "";
  }
  const trimmed = modelName.trim();
  if (!trimmed || trimmed.toLowerCase() === "auto") {
    return "";
  }
  if (trimmed.includes(" ")) {
    return trimmed.replace(/\s+/g, " ");
  }

  const lower = trimmed.toLowerCase();
  if (lower.startsWith("gpt-")) {
    return `GPT-${trimmed.slice(4)}`;
  }
  if (/^o[134](-|$)/i.test(lower)) {
    return lower;
  }

  const parts = trimmed.split("-").filter(Boolean);
  if (
    parts.length > 2 &&
    EFFORT_SUFFIXES.has(parts[parts.length - 1]!.toLowerCase())
  ) {
    parts.pop();
  }

  const formatted: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    const token = parts[i]!;
    const next = parts[i + 1];
    if (/^\d+$/.test(token) && next && /^\d+$/.test(next) && i > 0) {
      formatted.push(`${token}.${next}`);
      i += 1;
      continue;
    }
    if (/^\d+(\.\d+)?$/.test(token)) {
      formatted.push(token);
      continue;
    }
    formatted.push(token.charAt(0).toUpperCase() + token.slice(1).toLowerCase());
  }

  return formatted.join(" ");
}

function resolveModelBadgeImage(
  provider: ModelProvider | null,
  config: PluginConfig,
): string {
  switch (provider) {
    case "gemini":
      return config.smallImageGemini;
    case "claude":
      return config.smallImageClaude;
    case "openai":
      return config.smallImageOpenai;
    case null:
      return "";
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
 * Formats the current session state, animation frame, user overrides, and privacy settings into a Discord Rich Presence payload.
 */
export function formatActivity(
  session: SessionState | null,
  config: PluginConfig,
  startTimestampSec: number,
  override: ManualOverride | null,
  frameIndex = 0,
): DiscordActivity {
  const hidden =
    config.hideWorkspace || isPrivateWorkspace(session, config.privateWorkspaces);

  const modelDisplay = config.showModel
    ? formatModelDisplayName(session?.modelName)
    : "";
  const modelProvider = detectModelProvider(session?.modelName);

  let detailsText = "Coding in Antigravity";
  if (override?.details && override.details.trim().length > 0) {
    detailsText = override.details;
  } else {
    const baseDetails = config.customWorkspaceLabel
      ? config.customWorkspaceLabel
      : session && session.workspaceName && !hidden
        ? `Working on ${session.workspaceName}`
        : "Coding in Antigravity";
    detailsText = modelDisplay ? `${baseDetails} • ${modelDisplay}` : baseDetails;
  }

  let stateText = config.idleText || "Idle";
  if (override?.state && override.state.trim().length > 0) {
    stateText = override.state;
  } else if (session) {
    stateText = formatAnimatedPhase(session, config.animationStyle, frameIndex);
  }

  const isActive = Boolean(session?.active);
  const largeText = modelDisplay
    ? `Google Antigravity • ${modelDisplay}`
    : "Google Antigravity";

  const assets: DiscordActivity["assets"] = {};
  if (config.largeImage) {
    assets.large_image = config.largeImage;
    assets.large_text = clampDiscordText(largeText, "Google Antigravity");
  }

  const explicitSmallImage = isActive ? config.smallImageActive : config.smallImageIdle;
  const modelBadgeImage = config.showModelBadge
    ? resolveModelBadgeImage(modelProvider, config)
    : "";
  const smallImage = explicitSmallImage || modelBadgeImage;

  if (smallImage) {
    assets.small_image = smallImage;
    const smallLabel = modelDisplay || (isActive ? "Active" : config.idleText || "Idle");
    assets.small_text = clampDiscordText(smallLabel, "Antigravity");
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
