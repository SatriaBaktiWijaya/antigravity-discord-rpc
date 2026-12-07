import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { EventEmitter } from "node:events";
import { sendControlRequest } from "../src/control_ipc.js";
import { PresenceDaemon, type DiscordClientLike } from "../src/daemon_core.js";
import type { DiscordActivity } from "../src/types.js";

class MockDiscordClient extends EventEmitter implements DiscordClientLike {
  public connected = false;
  public activities: Array<DiscordActivity | null> = [];
  public lastClientId = "";

  isConnected(): boolean {
    return this.connected;
  }

  getUserTag(): string | undefined {
    return this.connected ? "mock-user" : undefined;
  }

  async connect(clientId: string): Promise<void> {
    this.lastClientId = clientId;
    this.connected = true;
  }

  async setActivity(_pid: number, activity: DiscordActivity | null): Promise<void> {
    this.activities.push(activity);
  }

  close(): void {
    this.connected = false;
  }
}

test("PresenceDaemon handles hook events, pause/resume, and lease shutdown", async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-discord-test-"));
  const mockClient = new MockDiscordClient();
  let exitRequested = false;

  const daemon = new PresenceDaemon({
    dataDir: tempDir,
    minPublishGapMs: 0,
    createDiscordClient: () => mockClient,
    onExitRequested: () => {
      exitRequested = true;
    },
  });

  try {
    await daemon.start();
    await sendControlRequest(
      { type: "register_lease", pid: process.pid },
      tempDir,
    );

    const hookRes = await sendControlRequest(
      {
        type: "hook_event",
        event: {
          conversationId: "conv-1",
          workspacePath: "E:\\Coding\\Discord Plugin",
          workspaceName: "Discord Plugin",
          modelName: "gemini-pro",
          hookEventName: "PreToolUse",
          toolName: "edit_file",
          timestamp: Date.now(),
        },
      },
      tempDir,
    );
    assert.equal(hookRes.ok, true);

    await new Promise((r) => setTimeout(r, 500));
    assert.ok(mockClient);
    assert.equal(mockClient.connected, true);
    const latest = mockClient.activities.at(-1);
    assert.equal(latest?.details, "Working on Discord Plugin (main)");
    assert.equal(latest?.state, "✎ Editing. • Gemini Pro");

    await sendControlRequest({ type: "pause" }, tempDir);
    const pausedStatus = await sendControlRequest({ type: "get_status" }, tempDir);
    assert.equal(pausedStatus.status?.connectionState, "paused");

    await sendControlRequest({ type: "resume" }, tempDir);
    const resumedStatus = await sendControlRequest({ type: "get_status" }, tempDir);
    assert.equal(resumedStatus.status?.connectionState, "connected");

    await sendControlRequest({ type: "unregister_lease", pid: process.pid }, tempDir);
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(exitRequested, true);
  } finally {
    await daemon.stop();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test("PresenceDaemon animates active Thinking phases and stops animating on Idle", async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-anim-test-"));
  const mockClient = new MockDiscordClient();

  const daemon = new PresenceDaemon({
    dataDir: tempDir,
    animationIntervalMs: 80,
    minPublishGapMs: 0,
    createDiscordClient: () => mockClient,
  });

  try {
    await daemon.start();
    await sendControlRequest({ type: "register_lease", pid: process.pid }, tempDir);
    await sendControlRequest(
      {
        type: "hook_event",
        event: {
          conversationId: "conv-anim",
          workspacePath: "E:\\Coding\\Discord Plugin",
          workspaceName: "Discord Plugin",
          modelName: "auto",
          hookEventName: "PreInvocation",
          timestamp: Date.now(),
        },
      },
      tempDir,
    );

    await new Promise((r) => setTimeout(r, 650));
    const states = mockClient.activities
      .filter((a): a is DiscordActivity => a !== null)
      .map((a) => a.state);
    assert.ok(states.includes("⠋ Thinking."));
    assert.ok(states.includes("⠙ Thinking.."));

    await sendControlRequest(
      {
        type: "hook_event",
        event: {
          conversationId: "conv-anim",
          workspacePath: "E:\\Coding\\Discord Plugin",
          workspaceName: "Discord Plugin",
          modelName: "auto",
          hookEventName: "Stop",
          timestamp: Date.now(),
        },
      },
      tempDir,
    );

    await new Promise((r) => setTimeout(r, 120));
    const countAtStop = mockClient.activities.length;
    assert.equal(mockClient.activities.at(-1)?.state, "Idle");

    await new Promise((r) => setTimeout(r, 200));
    assert.equal(mockClient.activities.length, countAtStop);
  } finally {
    await daemon.stop();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test("PresenceDaemon paces rapid bursts and retries Idle delivery on transient error", async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-pace-test-"));
  let failIdleOnce = true;
  class FlakyIdleClient extends MockDiscordClient {
    override async setActivity(pid: number, activity: DiscordActivity | null): Promise<void> {
      if (activity?.state === "Idle" && failIdleOnce) {
        failIdleOnce = false;
        throw new Error("Simulated transient RPC rate limit");
      }
      await super.setActivity(pid, activity);
    }
  }
  const mockClient = new FlakyIdleClient();

  const daemon = new PresenceDaemon({
    dataDir: tempDir,
    minPublishGapMs: 120,
    createDiscordClient: () => mockClient,
  });

  try {
    await daemon.start();
    await sendControlRequest({ type: "register_lease", pid: process.pid }, tempDir);
    await sendControlRequest(
      {
        type: "hook_event",
        event: {
          conversationId: "conv-pace",
          workspacePath: "E:\\Coding\\Discord Plugin",
          workspaceName: "Discord Plugin",
          modelName: "auto",
          hookEventName: "PreInvocation",
          timestamp: Date.now(),
        },
      },
      tempDir,
    );
    await new Promise((r) => setTimeout(r, 450));
    assert.equal(mockClient.activities.at(-1)?.state, "⠋ Thinking.");

    await sendControlRequest(
      {
        type: "hook_event",
        event: {
          conversationId: "conv-pace",
          workspacePath: "E:\\Coding\\Discord Plugin",
          workspaceName: "Discord Plugin",
          modelName: "auto",
          hookEventName: "Stop",
          timestamp: Date.now(),
        },
      },
      tempDir,
    );

    // Wait for cooldown + retry on transient failure
    await new Promise((r) => setTimeout(r, 600));
    assert.equal(mockClient.activities.at(-1)?.state, "Idle");

    const statusRes = await sendControlRequest({ type: "get_status" }, tempDir);
    assert.deepEqual(
      statusRes.status?.recentEvents?.map((e) => e.hookEventName),
      ["PreInvocation", "Stop"],
    );
  } finally {
    await daemon.stop();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test("PresenceDaemon rejects older builds silently and restarts only on strictly newer buildTs", async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-buildts-test-"));
  const mockClient = new MockDiscordClient();
  let exitRequested = false;

  const daemon = new PresenceDaemon({
    dataDir: tempDir,
    buildId: "0.1.0-v2",
    buildTs: 2000,
    minPublishGapMs: 0,
    createDiscordClient: () => mockClient,
    onExitRequested: () => {
      exitRequested = true;
    },
  });

  try {
    await daemon.start();

    // Older client heartbeat (buildTs: 1000 < 2000) must NOT trigger restart
    const olderRes = await sendControlRequest(
      { type: "heartbeat", pid: process.pid, buildId: "0.1.0-v1", buildTs: 1000 },
      tempDir,
    );
    assert.equal(olderRes.ok, true);
    assert.equal(olderRes.outdated, undefined);
    assert.equal(exitRequested, false);

    // Newer client hook (buildTs: 3000 > 2000) MUST trigger outdated restart
    const newerRes = await sendControlRequest(
      {
        type: "hook_event",
        buildId: "0.1.0-v3",
        buildTs: 3000,
        event: {
          conversationId: "c-new",
          workspacePath: "/app",
          workspaceName: "app",
          modelName: "auto",
          hookEventName: "PreInvocation",
          timestamp: Date.now(),
        },
      },
      tempDir,
    );
    assert.equal(newerRes.ok, false);
    assert.equal(newerRes.outdated, true);

    await new Promise((r) => setTimeout(r, 120));
    assert.equal(exitRequested, true);
  } finally {
    await daemon.stop();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test("built dist/hook.cjs returns {} fail-open even on invalid or empty stdin", () => {
  const hookPath = path.resolve("dist/hook.cjs");
  assert.equal(fs.existsSync(hookPath), true, "dist/hook.cjs must be built before test");

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "agy-hook-test-"));
  try {
    const invalidRes = spawnSync(process.execPath, [hookPath], {
      input: "{not-valid-json",
      encoding: "utf8",
      env: { ...process.env, ANTIGRAVITY_DISCORD_DATA_DIR: tempDir },
    });
    assert.equal(invalidRes.status, 0);
    assert.equal(invalidRes.stdout.trim(), "{}");
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
