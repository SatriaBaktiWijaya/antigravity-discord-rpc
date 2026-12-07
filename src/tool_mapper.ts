import path from "node:path";
import { PLUGIN_REPO_URL } from "./config.js";
import type {
  AnimationStyle,
  DiscordActivity,
  DiscordActivityButton,
  HookEventName,
  IdeSessionState,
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
    planning: ["[■□□] Plan.", "[□■□] Plan..", "[□□■] Plan...", "[■□■] Plan..."],
    editing: ["✎ Editing.", "✎ Editing..", "✎ Editing..."],
    running: [">_ Running.", ">_ Running..", ">_ Running..."],
    reading: ["◈ Reading.", "◇ Reading..", "◈ Reading..."],
    orchestrating: ["⠋ Agents.", "⠙ Agents..", "⠹ Agents..."],
    browsing: ["◐ Browsing.", "◓ Browsing..", "◑ Browsing...", "◒ Browsing..."],
    tools: ["⠋ Tools.", "⠙ Tools..", "⠹ Tools..."],
  },
  kaomoji: {
    thinking: [
      "(・_・) Thinking.",
      "(・_・;) Thinking..",
      "( •̀_•́ )✧ Thinking...",
    ],
    planning: ["(・ω・)φ Plan.", "(￣^￣)ゞ Plan..", "(✨･ω･) Plan..."],
    editing: [
      "(ﾉ◕ヮ◕)ﾉ Edit.",
      "(ﾉ◕ヮ◕)ﾉ*:･ Edit..",
      "(ﾉ◕ヮ◕)ﾉ*:･ﾟ Edit...",
    ],
    running: ["(ง'̀-'́)ง Run.", "(ง'̀-'́)ง Run..", "(ง'̀-'́)ง Run..."],
    reading: ["( ・◇・) Read.", "( ･ω･) Read..", "( ･ω･)b Read..."],
    orchestrating: [
      "(｀･ω･´) Agents.",
      "(｀･ω･´)ゞ Agents..",
      "( •̀ ω •́ ) Agents...",
    ],
    browsing: ["( ◉_◉) Browse.", "( ◉_◉) Browse..", "( ◉_◉) Browse..."],
    tools: ["(•̀ᴗ•́)و Tools.", "(•̀ᴗ•́)و Tools..", "(•̀ᴗ•́)و Tools..."],
  },
  "ascii-bar": {
    thinking: [
      "[=   ] Thinking",
      "[==  ] Thinking",
      "[ ===] Thinking",
      "[  ==] Thinking",
    ],
    planning: ["[#--] Plan", "[-#-] Plan", "[--#] Plan"],
    editing: ["[=  ] Editing", "[== ] Editing", "[===] Editing"],
    running: ["[$  ] Running", "[>$ ] Running", "[>> ] Running"],
    reading: ["[o  ] Reading", "[oo ] Reading", "[ooo] Reading"],
    orchestrating: ["[*  ] Agents", "[** ] Agents", "[***] Agents"],
    browsing: ["[~  ] Browsing", "[~~ ] Browsing", "[~~~] Browsing"],
    tools: ["[+  ] Tools", "[++ ] Tools", "[+++] Tools"],
  },
};

const PROVIDER_KEYWORDS: Array<{ provider: ModelProvider; terms: readonly string[] }> = [
  { provider: "gemini", terms: ["gemini"] },
  { provider: "claude", terms: ["claude"] },
  { provider: "deepseek", terms: ["deepseek"] },
  { provider: "llama", terms: ["llama"] },
  { provider: "qwen", terms: ["qwen", "qwq"] },
  { provider: "mistral", terms: ["mistral", "mixtral", "codestral", "devstral"] },
  { provider: "grok", terms: ["grok", "xai"] },
  { provider: "openai", terms: ["gpt", "chatgpt", "openai"] },
];

const BADGE_CONFIG_KEYS: Record<ModelProvider, keyof PluginConfig> = {
  gemini: "smallImageGemini",
  claude: "smallImageClaude",
  openai: "smallImageOpenai",
  deepseek: "smallImageDeepseek",
  llama: "smallImageLlama",
  qwen: "smallImageQwen",
  mistral: "smallImageMistral",
  grok: "smallImageGrok",
};

const BRAND_TOKEN_CASING: Record<string, string> = {
  deepseek: "DeepSeek",
  qwen: "Qwen",
  qwq: "QwQ",
  openai: "OpenAI",
  chatgpt: "ChatGPT",
  llama: "Llama",
  mistral: "Mistral",
  mixtral: "Mixtral",
  codestral: "Codestral",
  devstral: "Devstral",
  grok: "Grok",
  r1: "R1",
  v3: "V3",
};

const EFFORT_SUFFIXES = new Set(["xhigh", "high", "medium", "low"]);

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
  for (const rule of PROVIDER_KEYWORDS) {
    if (rule.terms.some((term) => lower.includes(term))) {
      return rule.provider;
    }
  }
  if (/^o[134]([-_\s]|$)/.test(lower)) {
    return "openai";
  }
  return null;
}

/**
 * Formats an internal model slug (e.g. `gemini-4-hydrogen-xhigh`, `deepseek-r1`) into a clean display name.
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

  const rawParts = trimmed.split("-").filter(Boolean);
  const parts =
    rawParts[0]?.toLowerCase() === "meta" &&
    rawParts[1]?.toLowerCase().startsWith("llama")
      ? rawParts.slice(1)
      : rawParts;

  if (
    parts.length > 2 &&
    EFFORT_SUFFIXES.has(parts[parts.length - 1]!.toLowerCase())
  ) {
    parts.pop();
  }

  const formatted: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    const token = parts[i]!;
    const lowerToken = token.toLowerCase();
    const next = parts[i + 1];

    if (BRAND_TOKEN_CASING[lowerToken]) {
      formatted.push(BRAND_TOKEN_CASING[lowerToken]!);
      continue;
    }
    if (/^\d+$/.test(token) && next && /^\d+$/.test(next) && i > 0) {
      formatted.push(`${token}.${next}`);
      i += 1;
      continue;
    }
    if (/^\d+(\.\d+)?$/.test(token)) {
      formatted.push(token);
      continue;
    }
    if (/^\d+[bm]$/i.test(token)) {
      formatted.push(token.toUpperCase());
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
  if (!provider) {
    return "";
  }
  const key = BADGE_CONFIG_KEYS[provider];
  const value = config[key];
  return typeof value === "string" ? value : "";
}

function isWorkspaceNamePrivate(
  workspaceName: string,
  workspacePath: string,
  privateWorkspaces: string[],
): boolean {
  if (privateWorkspaces.length === 0 || (!workspaceName && !workspacePath)) {
    return false;
  }
  const lowerName = workspaceName.toLowerCase();
  const lowerPath = workspacePath.toLowerCase();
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

function isSafeHttpUrl(url?: string): url is string {
  if (!url) {
    return false;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function clampButtonLabel(label: string): string {
  const trimmed = label.trim();
  if (trimmed.length <= 32) {
    return trimmed;
  }
  return `${trimmed.slice(0, 29)}...`;
}

function buildButtons(
  config: PluginConfig,
  repoUrl: string | undefined,
  hidden: boolean,
): DiscordActivityButton[] {
  const buttons: DiscordActivityButton[] = [];
  if (config.customButtonLabel && isSafeHttpUrl(config.customButtonUrl)) {
    buttons.push({
      label: clampButtonLabel(config.customButtonLabel),
      url: config.customButtonUrl,
    });
  }
  if (config.showRepoButton && !hidden && isSafeHttpUrl(repoUrl)) {
    buttons.push({ label: "View Repo", url: repoUrl });
  }
  if (config.showGetPluginButton) {
    buttons.push({ label: "Get Plugin", url: PLUGIN_REPO_URL });
  }
  return buttons.slice(0, 2);
}

function formatWorkspaceDetails(
  workspaceName: string,
  gitBranch: string | undefined,
  config: PluginConfig,
  hidden: boolean,
): string {
  if (config.customWorkspaceLabel) {
    return config.customWorkspaceLabel;
  }
  if (!workspaceName || hidden) {
    return "Coding in Antigravity";
  }
  if (config.showGitBranch && gitBranch) {
    const shortBranch =
      gitBranch.length > 14 ? `${gitBranch.slice(0, 11)}...` : gitBranch;
    const withBranch = `Working on ${workspaceName} (${shortBranch})`;
    if (withBranch.length <= 38) {
      return withBranch;
    }
  }
  return `Working on ${workspaceName}`;
}

/**
 * Formats the current agent/IDE state, animation frame, Git branch, buttons, and privacy settings into a Discord Rich Presence payload.
 */
export function formatActivity(
  session: SessionState | null,
  config: PluginConfig,
  startTimestampSec: number,
  override: ManualOverride | null,
  frameIndex = 0,
  ideState: IdeSessionState | null = null,
): DiscordActivity {
  const useIdeState =
    Boolean(ideState) &&
    !session?.active &&
    (!session || (ideState?.timestamp ?? 0) >= session.updatedAt);

  const activeWorkspaceName =
    (useIdeState ? ideState?.workspaceName : session?.workspaceName) ||
    session?.workspaceName ||
    ideState?.workspaceName ||
    "";
  const activeWorkspacePath =
    (useIdeState ? ideState?.workspacePath : session?.workspacePath) ||
    session?.workspacePath ||
    ideState?.workspacePath ||
    "";
  const activeBranch = useIdeState
    ? ideState?.gitBranch ?? session?.gitBranch
    : session?.gitBranch ?? ideState?.gitBranch;
  const activeRepoUrl = useIdeState
    ? ideState?.gitRepoUrl ?? session?.gitRepoUrl
    : session?.gitRepoUrl ?? ideState?.gitRepoUrl;

  const hidden =
    config.hideWorkspace ||
    isWorkspaceNamePrivate(
      activeWorkspaceName,
      activeWorkspacePath,
      config.privateWorkspaces,
    );

  const modelDisplay = config.showModel
    ? formatModelDisplayName(session?.modelName)
    : "";
  const modelProvider = detectModelProvider(session?.modelName);

  const detailsText =
    override?.details && override.details.trim().length > 0
      ? override.details
      : formatWorkspaceDetails(activeWorkspaceName, activeBranch, config, hidden);

  let stateText: string;
  if (override?.state && override.state.trim().length > 0) {
    stateText = override.state;
  } else if (useIdeState && ideState) {
    const baseIde = ideState.fileName
      ? `${ideState.isEditing ? "Editing" : "Viewing"} ${ideState.fileName}`
      : config.idleText || "Idle";
    const suffix = modelDisplay || ideState.languageId || "";
    stateText = suffix ? `${baseIde} • ${suffix}` : baseIde;
  } else {
    const baseState = session
      ? formatAnimatedPhase(session, config.animationStyle, frameIndex)
      : config.idleText || "Idle";
    stateText = modelDisplay ? `${baseState} • ${modelDisplay}` : baseState;
  }

  const isActive = Boolean(session?.active) || Boolean(useIdeState && ideState?.isEditing);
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

  const buttons = buildButtons(config, activeRepoUrl, hidden);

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
  if (buttons.length > 0) {
    activity.buttons = buttons;
  }

  return activity;
}
