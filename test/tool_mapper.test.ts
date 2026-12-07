import assert from "node:assert/strict";
import test from "node:test";
import { getDefaultConfig } from "../src/config.js";
import {
  clampDiscordText,
  detectModelProvider,
  formatActivity,
  formatModelDisplayName,
  mapEventToPhase,
  sanitizeHookInput,
} from "../src/tool_mapper.js";
import type { SessionState } from "../src/types.js";

test("sanitizeHookInput strips lastUserInput and toolCall.args", () => {
  const sanitized = sanitizeHookInput({
    conversationId: "conv-123",
    workspacePaths: ["E:\\Coding\\Discord Plugin"],
    modelName: "gemini-pro",
    hookEventName: "PreToolUse",
    toolCall: {
      id: "call_1",
      name: "run_command",
      ...({ args: { CommandLine: "echo secret-token-123" } } as object),
    },
    ...({ lastUserInput: "my private secret prompt" } as object),
  });

  assert.ok(sanitized);
  assert.equal(sanitized.conversationId, "conv-123");
  assert.equal(sanitized.workspaceName, "Discord Plugin");
  assert.equal(sanitized.toolName, "run_command");
  const serialized = JSON.stringify(sanitized);
  assert.equal(serialized.includes("secret-token-123"), false);
  assert.equal(serialized.includes("my private secret prompt"), false);
});

test("sanitizeHookInput rejects unknown hookEventName", () => {
  assert.equal(sanitizeHookInput({ hookEventName: "UnknownEvent" }), null);
});

test("mapEventToPhase maps tool calls and lifecycle events", () => {
  const cfg = getDefaultConfig();
  const base = {
    conversationId: "c1",
    workspacePath: "/app",
    workspaceName: "app",
    modelName: "auto",
    timestamp: 1000,
  };

  assert.deepEqual(
    mapEventToPhase({ ...base, hookEventName: "SessionStart" }, cfg),
    { phase: "Ready", phaseKey: "ready", active: false },
  );
  assert.deepEqual(
    mapEventToPhase({ ...base, hookEventName: "PreInvocation" }, cfg),
    { phase: "Thinking...", phaseKey: "thinking", active: true },
  );
  assert.deepEqual(
    mapEventToPhase({ ...base, hookEventName: "PreToolUse", toolName: "edit_file" }, cfg),
    { phase: "Editing code", phaseKey: "editing", active: true },
  );
  assert.deepEqual(
    mapEventToPhase({ ...base, hookEventName: "PostToolUse", toolName: "run_command" }, cfg),
    { phase: "Running command", phaseKey: "running", active: true },
  );
  assert.deepEqual(
    mapEventToPhase({ ...base, hookEventName: "PreToolUse", toolName: "read_file" }, cfg),
    { phase: "Reading & researching", phaseKey: "reading", active: true },
  );
  assert.deepEqual(
    mapEventToPhase({ ...base, hookEventName: "PreToolUse", toolName: "browser_click" }, cfg),
    { phase: "Browsing web", phaseKey: "browsing", active: true },
  );
  assert.deepEqual(
    mapEventToPhase({ ...base, hookEventName: "Stop" }, { ...cfg, idleText: "Standing by" }),
    { phase: "Standing by", phaseKey: "idle", active: false },
  );
});

test("formatActivity enforces hideWorkspace and privateWorkspaces", () => {
  const cfg = getDefaultConfig();
  const session: SessionState = {
    conversationId: "c1",
    workspacePath: "E:\\Work\\top-secret",
    workspaceName: "top-secret",
    phase: "Editing code",
    phaseKey: "editing",
    active: true,
    modelName: "gemini-3-pro",
    updatedAt: 1000,
  };

  const visible = formatActivity(session, cfg, 1700000000, null);
  assert.equal(visible.details, "Working on top-secret");
  assert.equal(visible.state, "✎ Editing. • Gemini 3 Pro");
  assert.equal(visible.assets?.large_image, cfg.largeImage);
  assert.equal(visible.assets?.large_text, "Google Antigravity • Gemini 3 Pro");
  assert.equal(visible.assets?.small_image, cfg.smallImageGemini);
  assert.equal(visible.assets?.small_text, "Gemini 3 Pro");

  const staticActivity = formatActivity(
    session,
    { ...cfg, animationStyle: "none" },
    1700000000,
    null,
    2,
  );
  assert.equal(staticActivity.state, "Editing code • Gemini 3 Pro");

  const hiddenGlobal = formatActivity(
    session,
    { ...cfg, hideWorkspace: true },
    1700000000,
    null,
  );
  assert.equal(hiddenGlobal.details, "Coding in Antigravity");
  assert.equal(hiddenGlobal.state, "✎ Editing. • Gemini 3 Pro");

  const hiddenByList = formatActivity(
    session,
    { ...cfg, privateWorkspaces: ["top-secret"] },
    1700000000,
    null,
  );
  assert.equal(hiddenByList.details, "Coding in Antigravity");

  const noModelActivity = formatActivity(
    session,
    { ...cfg, showModel: false, showModelBadge: false },
    1700000000,
    null,
  );
  assert.equal(noModelActivity.details, "Working on top-secret");
  assert.equal(noModelActivity.state, "✎ Editing.");
  assert.equal(noModelActivity.assets?.small_image, undefined);

  const overridden = formatActivity(session, cfg, 1700000000, {
    details: "Custom Title",
    state: "Custom State",
  });
  assert.equal(overridden.details, "Custom Title");
  assert.equal(overridden.state, "Custom State");
});

test("formatActivity cycles animation presets for thinking and planning", () => {
  const cfg = getDefaultConfig();
  const thinking: SessionState = {
    conversationId: "c1",
    workspacePath: "/app",
    workspaceName: "app",
    phase: "Thinking...",
    phaseKey: "thinking",
    active: true,
    modelName: "auto",
    updatedAt: 1000,
  };
  const planning: SessionState = {
    ...thinking,
    phase: "Planning & updating",
    phaseKey: "planning",
  };

  assert.equal(formatActivity(thinking, cfg, 100, null, 0).state, "⠋ Thinking.");
  assert.equal(formatActivity(thinking, cfg, 100, null, 1).state, "⠙ Thinking..");
  assert.equal(formatActivity(planning, cfg, 100, null, 0).state, "[■□□] Plan.");
  assert.equal(formatActivity(planning, cfg, 100, null, 1).state, "[□■□] Plan..");
  assert.equal(
    formatActivity(thinking, { ...cfg, animationStyle: "kaomoji" }, 100, null, 0).state,
    "(・_・) Thinking.",
  );
  assert.equal(
    formatActivity(planning, { ...cfg, animationStyle: "ascii-bar" }, 100, null, 1).state,
    "[-#-] Plan",
  );
});

test("detectModelProvider and formatModelDisplayName handle Gemini, Claude, and OpenAI models", () => {
  assert.equal(detectModelProvider("gemini-4-hydrogen-xhigh"), "gemini");
  assert.equal(detectModelProvider("claude-sonnet-4-5"), "claude");
  assert.equal(detectModelProvider("gpt-4o"), "openai");
  assert.equal(detectModelProvider("o3-mini"), "openai");
  assert.equal(detectModelProvider("auto"), null);

  assert.equal(formatModelDisplayName("gemini-4-hydrogen-xhigh"), "Gemini 4 Hydrogen");
  assert.equal(formatModelDisplayName("claude-sonnet-4-5"), "Claude Sonnet 4.5");
  assert.equal(formatModelDisplayName("gpt-4o"), "GPT-4o");
  assert.equal(formatModelDisplayName("o3-mini"), "o3-mini");
  assert.equal(formatModelDisplayName("auto"), "");

  const cfg = getDefaultConfig();
  const claudeSession: SessionState = {
    conversationId: "c2",
    workspacePath: "/app",
    workspaceName: "app",
    phase: "Thinking...",
    phaseKey: "thinking",
    active: true,
    modelName: "claude-sonnet-4-5",
    updatedAt: 1000,
  };
  const claudeActivity = formatActivity(claudeSession, cfg, 100, null, 0);
  assert.equal(claudeActivity.details, "Working on app");
  assert.equal(claudeActivity.state, "⠋ Thinking. • Claude Sonnet 4.5");
  assert.equal(claudeActivity.assets?.small_image, cfg.smallImageClaude);

  const gptActivity = formatActivity(
    { ...claudeSession, modelName: "gpt-4o" },
    cfg,
    100,
    null,
    0,
  );
  assert.equal(gptActivity.details, "Working on app");
  assert.equal(gptActivity.state, "⠋ Thinking. • GPT-4o");
  assert.equal(gptActivity.assets?.small_image, cfg.smallImageOpenai);
});

test("clampDiscordText respects 2..128 character limits", () => {
  assert.equal(clampDiscordText("a"), "a ");
  assert.equal(clampDiscordText("   ", "Fallback"), "Fallback");
  assert.equal(clampDiscordText("x".repeat(200)).length, 128);
});
