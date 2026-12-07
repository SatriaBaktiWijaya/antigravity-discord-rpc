export type HookEventName =
  | "SessionStart"
  | "PreInvocation"
  | "PreToolUse"
  | "PostToolUse"
  | "PostInvocation"
  | "Stop";

export interface RawHookToolCall {
  id?: string;
  name?: string;
}

/**
 * Subset of Antigravity hook stdin payload used for presence derivation.
 * Sensitive fields such as `lastUserInput` and `toolCall.args` are never stored or forwarded.
 */
export interface RawHookInput {
  conversationId?: string;
  workspacePaths?: string[];
  modelName?: string;
  hookEventName?: string;
  cwd?: string;
  toolCall?: RawHookToolCall;
  error?: string;
  terminationReason?: string;
  fullyIdle?: boolean;
}

export interface SanitizedHookEvent {
  conversationId: string;
  workspacePath: string;
  workspaceName: string;
  modelName: string;
  hookEventName: HookEventName;
  toolName?: string;
  hasError?: boolean;
  timestamp: number;
}

export interface IdeEventPayload {
  workspacePath: string;
  workspaceName: string;
  fileName?: string;
  languageId?: string;
  isEditing: boolean;
  timestamp: number;
}

export interface IdeSessionState extends IdeEventPayload {
  gitBranch?: string;
  gitRepoUrl?: string;
}

export type AnimationStyle = "spinner" | "kaomoji" | "ascii-bar" | "none";

export type PhaseKey =
  | "ready"
  | "thinking"
  | "planning"
  | "editing"
  | "running"
  | "reading"
  | "orchestrating"
  | "browsing"
  | "tools"
  | "idle";

export type ModelProvider =
  | "gemini"
  | "claude"
  | "openai"
  | "deepseek"
  | "llama"
  | "qwen"
  | "mistral"
  | "grok";

export interface PluginConfig {
  clientId: string;
  enabled: boolean;
  hideWorkspace: boolean;
  customWorkspaceLabel: string;
  showModel: boolean;
  showModelBadge: boolean;
  showGitBranch: boolean;
  showGetPluginButton: boolean;
  showRepoButton: boolean;
  customButtonLabel: string;
  customButtonUrl: string;
  privateWorkspaces: string[];
  idleText: string;
  animationStyle: AnimationStyle;
  largeImage: string;
  smallImageActive: string;
  smallImageIdle: string;
  smallImageGemini: string;
  smallImageClaude: string;
  smallImageOpenai: string;
  smallImageDeepseek: string;
  smallImageLlama: string;
  smallImageQwen: string;
  smallImageMistral: string;
  smallImageGrok: string;
}

export type PartialPluginConfig = Partial<PluginConfig>;

export interface SessionState {
  conversationId: string;
  workspacePath: string;
  workspaceName: string;
  gitBranch?: string;
  gitRepoUrl?: string;
  phase: string;
  phaseKey: PhaseKey;
  active: boolean;
  modelName: string;
  updatedAt: number;
}

export interface ManualOverride {
  details?: string;
  state?: string;
}

export interface DiscordActivityAssets {
  large_image?: string;
  large_text?: string;
  small_image?: string;
  small_text?: string;
}

export interface DiscordActivityButton {
  label: string;
  url: string;
}

export interface DiscordActivity {
  details?: string;
  state?: string;
  timestamps?: {
    start?: number;
  };
  assets?: DiscordActivityAssets;
  buttons?: DiscordActivityButton[];
}

export type ConnectionState =
  | "connected"
  | "connecting"
  | "discord_not_running"
  | "client_id_missing"
  | "paused"
  | "disabled";

export interface RecentHookEvent {
  hookEventName: HookEventName;
  toolName?: string;
  timestamp: number;
}

export interface PresenceStatus {
  connectionState: ConnectionState;
  paused: boolean;
  discordUser?: string;
  lastError?: string;
  activeSessionCount: number;
  leaseCount: number;
  currentActivity: DiscordActivity | null;
  manualOverride: ManualOverride | null;
  recentEvents?: RecentHookEvent[];
  buildId?: string;
  buildTs?: number;
  config: PluginConfig;
}

export type ControlRequest =
  | {
      type: "hook_event";
      event: SanitizedHookEvent;
      leasePid?: number;
      buildId?: string;
      buildTs?: number;
    }
  | {
      type: "ide_event";
      event: IdeEventPayload;
      buildId?: string;
      buildTs?: number;
    }
  | {
      type: "register_lease";
      pid: number;
      ppid?: number;
      buildId?: string;
      buildTs?: number;
    }
  | { type: "unregister_lease"; pid: number }
  | { type: "heartbeat"; pid: number; buildId?: string; buildTs?: number }
  | { type: "configure"; patch: PartialPluginConfig }
  | { type: "set_override"; override: ManualOverride | null }
  | { type: "pause" }
  | { type: "resume" }
  | { type: "get_status" };

export interface ControlResponse {
  ok: boolean;
  outdated?: boolean;
  error?: string;
  status?: PresenceStatus;
}
