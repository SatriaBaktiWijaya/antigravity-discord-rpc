import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { EventEmitter } from "node:events";
import { getDefaultConfig } from "../src/config.js";
import { sendControlRequest } from "../src/control_ipc.js";
import { PresenceDaemon, type DiscordClientLike } from "../src/daemon_core.js";
import { normalizePublicRepoUrl, readGitRepoInfo } from "../src/git_info.js";
import {
  detectModelProvider,
  formatActivity,
  formatModelDisplayName,
} from "../src/tool_mapper.js";
import type { DiscordActivity, IdeSessionState, SessionState } from "../src/types.js";
import {
  buildIdeEvent,
  formatLanguageLabel,
  resolveDaemonPath,
  resolveIdeDataDir,
} from "../ide-extension/src/ide_mapper.js";

class MockDiscordClient extends EventEmitter implements DiscordClientLike {
  public connected = true;
  public activities: Array<DiscordActivity | null> = [];
  isConnected() {
    return this.connected;
  }
  getUserTag() {
    return "tester";
  }
  async connect() {
    this.connected = true;
  }
  async setActivity(_pid: number, activity: DiscordActivity | null) {
    this.activities.push(activity);
  }
  close() {
    this.connected = false;
  }
}

test("detectModelProvider and formatModelDisplayName support DeepSeek, Llama, Qwen, Mistral, Grok", () => {
  const cases: Array<[string, string, string]> = [
    ["deepseek-r1", "deepseek", "DeepSeek R1"],
    ["meta-llama-3.3-70b", "llama", "Llama 3.3 70B"],
    ["qwen-2.5-coder-32b", "qwen", "Qwen 2.5 Coder 32B"],
    ["mistral-large", "mistral", "Mistral Large"],
    ["codestral-2501", "mistral", "Codestral 2501"],
    ["grok-3", "grok", "Grok 3"],
  ];

  const cfg = getDefaultConfig();
  for (const [slug, expectedProvider, expectedName] of cases) {
    assert.equal(detectModelProvider(slug), expectedProvider);
    assert.equal(formatModelDisplayName(slug), expectedName);
    const activity = formatActivity(
      {
        conversationId: "c1",
        workspacePath: "/app",
        workspaceName: "app",
        phase: "Thinking...",
        phaseKey: "thinking",
        active: true,
        modelName: slug,
        updatedAt: 1000,
      },
      cfg,
      100,
      null,
      0,
    );
    assert.equal(activity.state, `⠋ Thinking. • ${expectedName}`);
    assert.ok(activity.assets?.small_image?.includes(`${expectedProvider}.png`));
  }
});

test("normalizePublicRepoUrl sanitizes SSH/HTTPS remotes and strips credentials", () => {
  assert.equal(
    normalizePublicRepoUrl("git@github.com:SatriaBaktiWijaya/antigravity-discord-rpc.git"),
    "https://github.com/SatriaBaktiWijaya/antigravity-discord-rpc",
  );
  assert.equal(
    normalizePublicRepoUrl("https://ghp_secret@github.com/owner/repo.git"),
    "https://github.com/owner/repo",
  );
  assert.equal(normalizePublicRepoUrl("git@internal.corp:team/secret.git"), undefined);
});

test("readGitRepoInfo reads branch and origin URL from repository", () => {
  const info = readGitRepoInfo(process.cwd());
  assert.ok(info.branch && info.branch.length > 0);
  assert.equal(
    info.repoUrl,
    "https://github.com/SatriaBaktiWijaya/antigravity-discord-rpc",
  );
});

test("formatActivity includes Git branch and optional buttons only when enabled and non-private", () => {
  const cfg = getDefaultConfig();
  const session: SessionState = {
    conversationId: "c1",
    workspacePath: "E:\\Coding\\Discord Plugin",
    workspaceName: "Discord Plugin",
    gitBranch: "main",
    gitRepoUrl: "https://github.com/SatriaBaktiWijaya/antigravity-discord-rpc",
    phase: "Idle",
    phaseKey: "idle",
    active: false,
    modelName: "gemini-4-hydrogen-xhigh",
    updatedAt: 1000,
  };

  const withBranch = formatActivity(session, cfg, 100, null, 0);
  assert.equal(withBranch.details, "Working on Discord Plugin (main)");
  assert.equal(withBranch.buttons, undefined);

  const withButtons = formatActivity(
    session,
    { ...cfg, showRepoButton: true, showGetPluginButton: true },
    100,
    null,
    0,
  );
  assert.deepEqual(withButtons.buttons, [
    {
      label: "View Repo",
      url: "https://github.com/SatriaBaktiWijaya/antigravity-discord-rpc",
    },
    {
      label: "Get Plugin",
      url: "https://github.com/SatriaBaktiWijaya/antigravity-discord-rpc",
    },
  ]);

  const privateMasked = formatActivity(
    session,
    { ...cfg, hideWorkspace: true, showRepoButton: true, showGetPluginButton: true },
    100,
    null,
    0,
  );
  assert.equal(privateMasked.details, "Coding in Antigravity");
  assert.deepEqual(privateMasked.buttons, [
    {
      label: "Get Plugin",
      url: "https://github.com/SatriaBaktiWijaya/antigravity-discord-rpc",
    },
  ]);
});

test("ide_mapper resolves shared PLUGIN_DATA dir and builds clean IDE events", () => {
  const fakeHome = path.resolve(os.tmpdir(), "fake-home");
  const pluginData = path.join(
    fakeHome,
    ".gemini",
    "antigravity",
    "plugin_data",
    "antigravity-discord-rpc",
  );
  assert.equal(
    resolveIdeDataDir("", fakeHome, (p) => p === pluginData),
    pluginData,
  );

  const pluginDaemon = path.join(
    fakeHome,
    ".gemini",
    "config",
    "plugins",
    "antigravity-discord-rpc",
    "dist",
    "daemon.cjs",
  );
  assert.equal(
    resolveDaemonPath("/ext", fakeHome, (p) => p === pluginDaemon),
    pluginDaemon,
  );
  const marketplaceData = path.join(
    fakeHome,
    ".gemini",
    "antigravity",
    "plugin_data",
    "discord-rpc",
  );
  assert.equal(
    resolveIdeDataDir("", fakeHome, (p) => p === marketplaceData),
    marketplaceData,
  );
  assert.equal(formatLanguageLabel("typescriptreact"), "TypeScript React");

  const ev = buildIdeEvent({
    workspacePath: "E:\\Coding\\Discord Plugin",
    filePath: "E:\\Coding\\Discord Plugin\\src\\daemon_core.ts",
    languageId: "typescript",
    isEditing: true,
    timestamp: 5000,
  });
  assert.equal(ev.workspaceName, "Discord Plugin");
  assert.equal(ev.fileName, "daemon_core.ts");
  assert.equal(ev.languageId, "TypeScript");
});

test("plugin.json, hooks.json, mcp_config.json, and skills satisfy Antigravity Marketplace rules", () => {
  const manifest = JSON.parse(fs.readFileSync("plugin.json", "utf8")) as Record<string, unknown>;
  assert.equal(typeof manifest.name, "string");
  assert.match(String(manifest.name), /^[a-z0-9]+(-[a-z0-9]+)*$/);
  assert.equal(/^(antigravity|gemini|claude|cursor)/i.test(String(manifest.name)), false);
  assert.equal(
    /^(antigravity|gemini|claude|cursor)/i.test(String(manifest.displayName)),
    false,
  );
  assert.equal(typeof manifest.repository, "string");
  assert.equal(typeof manifest.logo, "string");
  assert.equal(fs.existsSync(String(manifest.logo)), true);
  assert.ok(Array.isArray(manifest.suggestedPrompts) && manifest.suggestedPrompts.length <= 3);

  const hooks = JSON.parse(fs.readFileSync("hooks.json", "utf8")) as Record<
    string,
    Record<string, unknown>
  >;
  assert.ok(hooks["discord-rpc"]);
  assert.equal("PreToolUse" in hooks["discord-rpc"]!, false);
  assert.ok(Array.isArray(hooks["discord-rpc"]!["Stop"]));

  const mcp = JSON.parse(fs.readFileSync("mcp_config.json", "utf8")) as {
    mcpServers: Record<string, { command: string; args: string[] }>;
  };
  assert.ok(mcp.mcpServers["antigravity_discord_rpc"]);
  assert.equal(fs.existsSync("skills/discord-rpc/SKILL.md"), true);
});

test("PresenceDaemon blends active Agent phases with manual IDE file editing when Idle", async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-ide-test-"));
  const mockClient = new MockDiscordClient();
  const daemon = new PresenceDaemon({
    dataDir: tempDir,
    minPublishGapMs: 0,
    createDiscordClient: () => mockClient,
  });

  try {
    await daemon.start();
    await sendControlRequest({ type: "register_lease", pid: process.pid }, tempDir);

    await sendControlRequest(
      {
        type: "ide_event",
        event: {
          workspacePath: process.cwd(),
          workspaceName: "Discord Plugin",
          fileName: "daemon_core.ts",
          languageId: "TypeScript",
          isEditing: true,
          timestamp: Date.now(),
        },
      },
      tempDir,
    );
    await new Promise((r) => setTimeout(r, 420));
    assert.equal(mockClient.activities.at(-1)?.state, "Editing daemon_core.ts • TypeScript");

    // Active Agent session takes priority over static IDE file state
    const activeTime = Date.now() + 10;
    await sendControlRequest(
      {
        type: "hook_event",
        event: {
          conversationId: "conv-ide",
          workspacePath: process.cwd(),
          workspaceName: "Discord Plugin",
          modelName: "claude-sonnet-4-5",
          hookEventName: "PreInvocation",
          timestamp: activeTime,
        },
      },
      tempDir,
    );
    await new Promise((r) => setTimeout(r, 420));
    assert.equal(mockClient.activities.at(-1)?.state, "⠋ Thinking. • Claude Sonnet 4.5");

    // Once Agent stops, new IDE activity updates state with model + file
    const stopTime = activeTime + 50;
    await sendControlRequest(
      {
        type: "hook_event",
        event: {
          conversationId: "conv-ide",
          workspacePath: process.cwd(),
          workspaceName: "Discord Plugin",
          modelName: "claude-sonnet-4-5",
          hookEventName: "Stop",
          timestamp: stopTime,
        },
      },
      tempDir,
    );
    await sendControlRequest(
      {
        type: "ide_event",
        event: {
          workspacePath: process.cwd(),
          workspaceName: "Discord Plugin",
          fileName: "tool_mapper.ts",
          languageId: "TypeScript",
          isEditing: true,
          timestamp: stopTime + 50,
        },
      },
      tempDir,
    );
    await new Promise((r) => setTimeout(r, 450));
    assert.equal(
      mockClient.activities.at(-1)?.state,
      "Editing tool_mapper.ts • Claude Sonnet 4.5",
    );
  } finally {
    await daemon.stop();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
