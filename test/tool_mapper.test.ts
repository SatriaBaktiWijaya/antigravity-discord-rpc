import assert from "node:assert/strict";
import test from "node:test";
import { getDefaultConfig } from "../src/config.js";
import {
  clampDiscordText,
  formatActivity,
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
  assert.equal(visible.state, "✎ Editing code.");
  assert.equal(visible.assets?.large_image, cfg.largeImage);
  assert.equal(visible.assets?.large_text, "Google Antigravity • gemini-3-pro");

  const staticActivity = formatActivity(
    session,
    { ...cfg, animationStyle: "none" },
    1700000000,
    null,
    2,
  );
  assert.equal(staticActivity.state, "Editing code");

  const hiddenGlobal = formatActivity(
    session,
    { ...cfg, hideWorkspace: true },
    1700000000,
    null,
  );
  assert.equal(hiddenGlobal.details, "Coding in Antigravity");

  const hiddenByList = formatActivity(
    session,
    { ...cfg, privateWorkspaces: ["top-secret"] },
    1700000000,
    null,
  );
  assert.equal(hiddenByList.details, "Coding in Antigravity");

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
  assert.equal(formatActivity(planning, cfg, 100, null, 0).state, "[■□□] Planning.");
  assert.equal(formatActivity(planning, cfg, 100, null, 1).state, "[□■□] Planning..");
  assert.equal(
    formatActivity(thinking, { ...cfg, animationStyle: "kaomoji" }, 100, null, 0).state,
    "(・_・) Thinking.",
  );
  assert.equal(
    formatActivity(planning, { ...cfg, animationStyle: "ascii-bar" }, 100, null, 1).state,
    "[-#-] Planning...",
  );
});

test("clampDiscordText respects 2..128 character limits", () => {
  assert.equal(clampDiscordText("a"), "a ");
  assert.equal(clampDiscordText("   ", "Fallback"), "Fallback");
  assert.equal(clampDiscordText("x".repeat(200)).length, 128);
});
