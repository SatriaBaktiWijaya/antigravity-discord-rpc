import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import {
  getBuildInfo,
  loadConfig,
  resolveDataDir,
  saveConfigPatch,
} from "./config.js";
import { getControlPipePath, sendControlRequest } from "./control_ipc.js";
import { DiscordIpcClient } from "./discord_ipc.js";
import { readGitRepoInfo } from "./git_info.js";
import { formatActivity, mapEventToPhase } from "./tool_mapper.js";
import type {
  ConnectionState,
  ControlRequest,
  ControlResponse,
  DiscordActivity,
  IdeEventPayload,
  IdeSessionState,
  ManualOverride,
  PartialPluginConfig,
  PluginConfig,
  PresenceStatus,
  RecentHookEvent,
  SanitizedHookEvent,
  SessionState,
} from "./types.js";

const RECONNECT_DELAYS_MS = [1000, 2000, 5000, 10000, 30000];
const HOOK_FALLBACK_TTL_MS = 5 * 60 * 1000;
const HOOK_FALLBACK_LEASE_ID = -1;
const LEASE_CHECK_INTERVAL_MS = 5000;
const MAX_SESSION_AGE_MS = 60 * 60 * 1000;
const DEFAULT_ANIMATION_INTERVAL_MS = 4500;
const DEFAULT_MIN_PUBLISH_GAP_MS = 4000;
const MAX_RECENT_EVENTS = 15;

export interface DiscordClientLike {
  isConnected(): boolean;
  getUserTag(): string | undefined;
  connect(clientId: string, timeoutMs?: number): Promise<void>;
  setActivity(
    pid: number,
    activity: DiscordActivity | null,
    timeoutMs?: number,
  ): Promise<void>;
  close(): void;
  on(event: "disconnect", listener: (err: Error) => void): this;
}

export interface PresenceDaemonOptions {
  dataDir?: string;
  createDiscordClient?: () => DiscordClientLike;
  onExitRequested?: () => void;
  leaseCheckIntervalMs?: number;
  hookFallbackTtlMs?: number;
  animationIntervalMs?: number;
  minPublishGapMs?: number;
  buildId?: string;
  buildTs?: number;
}

interface LeaseEntry {
  pid: number;
  ppid?: number;
  expiresAt?: number;
  lastSeenAt: number;
}

function isPidAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) {
    return false;
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    // EPERM means the process exists even if signaling is restricted.
    return (err as NodeJS.ErrnoException).code === "EPERM";
  }
}

/**
 * Coordinates Antigravity session state, local control IPC, and the persistent Discord Rich Presence socket.
 */
export class PresenceDaemon {
  private readonly dataDir: string;
  private readonly pipePath: string;
  private readonly createDiscordClient: () => DiscordClientLike;
  private readonly onExitRequested?: () => void;
  private readonly leaseCheckIntervalMs: number;
  private readonly hookFallbackTtlMs: number;
  private readonly animationIntervalMs: number;
  private readonly minPublishGapMs: number;
  private readonly buildId: string;
  private readonly buildTs: number;

  private config: PluginConfig;
  private paused = false;
  private sessions = new Map<string, SessionState>();
  private ideState: IdeSessionState | null = null;
  private recentEvents: RecentHookEvent[] = [];
  private activeConversationId: string | null = null;
  private sessionStartTimestampSec = Math.floor(Date.now() / 1000);
  private manualOverride: ManualOverride | null = null;
  private leases = new Map<number, LeaseEntry>();
  private hasSeenMcpLease = false;

  private server: net.Server | null = null;
  private discord: DiscordClientLike | null = null;
  private connecting = false;
  private reconnectAttempt = 0;
  private lastError: string | undefined;
  private lastPublishedJson: string | null = null;
  private lastSetActivityAt = 0;
  private currentActivity: DiscordActivity | null = null;
  private animationFrame = 0;

  private reconnectTimer: NodeJS.Timeout | null = null;
  private publishTimer: NodeJS.Timeout | null = null;
  private leaseTimer: NodeJS.Timeout | null = null;
  private animationTimer: NodeJS.Timeout | null = null;
  private stopped = false;
  private restarting = false;

  constructor(options: PresenceDaemonOptions = {}) {
    this.dataDir = resolveDataDir(options.dataDir);
    this.pipePath = getControlPipePath(this.dataDir);
    this.createDiscordClient =
      options.createDiscordClient ?? (() => new DiscordIpcClient());
    this.onExitRequested = options.onExitRequested;
    this.leaseCheckIntervalMs =
      options.leaseCheckIntervalMs ?? LEASE_CHECK_INTERVAL_MS;
    this.hookFallbackTtlMs = options.hookFallbackTtlMs ?? HOOK_FALLBACK_TTL_MS;
    this.animationIntervalMs =
      options.animationIntervalMs ?? DEFAULT_ANIMATION_INTERVAL_MS;
    this.minPublishGapMs = options.minPublishGapMs ?? DEFAULT_MIN_PUBLISH_GAP_MS;
    const defaultBuild = getBuildInfo();
    this.buildId = options.buildId ?? defaultBuild.buildId;
    this.buildTs = options.buildTs ?? defaultBuild.buildTs;
    this.config = loadConfig(this.dataDir);
  }

  public async start(): Promise<void> {
    this.stopped = false;
    fs.mkdirSync(this.dataDir, { recursive: true });

    if (process.platform !== "win32" && fs.existsSync(this.pipePath)) {
      try {
        await sendControlRequest({ type: "get_status" }, this.dataDir, 150);
        throw new Error(`Presence daemon already running at ${this.pipePath}`);
      } catch (err) {
        if (err instanceof Error && err.message.startsWith("Presence daemon already")) {
          throw err;
        }
        fs.rmSync(this.pipePath, { force: true });
      }
    }

    await new Promise<void>((resolve, reject) => {
      const server = net.createServer((socket) => this.handleControlSocket(socket));
      server.once("error", (err) => reject(err));
      server.listen(this.pipePath, () => {
        server.removeAllListeners("error");
        server.on("error", (err) => {
          this.lastError = err.message;
        });
        this.server = server;
        resolve();
      });
    });

    this.leaseTimer = setInterval(() => {
      void this.pruneDeadLeases();
    }, this.leaseCheckIntervalMs);
    this.leaseTimer.unref();

    void this.ensureDiscordState();
  }

  public async stop(): Promise<void> {
    if (this.stopped) {
      return;
    }
    this.stopped = true;

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.publishTimer) {
      clearTimeout(this.publishTimer);
      this.publishTimer = null;
    }
    if (this.leaseTimer) {
      clearInterval(this.leaseTimer);
      this.leaseTimer = null;
    }
    this.stopAnimationTimer();

    if (this.discord?.isConnected()) {
      try {
        await this.discord.setActivity(process.pid, null, 800);
      } catch {
        // Best-effort clear on shutdown.
      }
    }
    this.discord?.close();
    this.discord = null;
    this.currentActivity = null;
    this.lastPublishedJson = null;

    if (this.server) {
      const srv = this.server;
      this.server = null;
      await new Promise<void>((resolve) => {
        srv.close(() => resolve());
      });
    }

    if (process.platform !== "win32" && fs.existsSync(this.pipePath)) {
      fs.rmSync(this.pipePath, { force: true });
    }
  }

  public getStatus(): PresenceStatus {
    return {
      connectionState: this.computeConnectionState(),
      paused: this.paused,
      discordUser: this.discord?.getUserTag(),
      lastError: this.lastError,
      activeSessionCount: this.sessions.size,
      leaseCount: this.leases.size,
      currentActivity: this.currentActivity,
      manualOverride: this.manualOverride,
      recentEvents: this.recentEvents,
      buildId: this.buildId,
      buildTs: this.buildTs,
      config: this.config,
    };
  }

  private scheduleOutdatedRestart(): ControlResponse {
    if (!this.restarting) {
      this.restarting = true;
      const timer = setTimeout(() => {
        void this.shutdownFromZeroLeases();
      }, 25);
      timer.unref();
    }
    return { ok: false, outdated: true, error: "DAEMON_UPDATING" };
  }

  private isNewerClientBuild(req: ControlRequest): boolean {
    if (
      req.type !== "hook_event" &&
      req.type !== "ide_event" &&
      req.type !== "register_lease" &&
      req.type !== "heartbeat"
    ) {
      return false;
    }
    return (
      this.buildTs > 0 &&
      typeof req.buildTs === "number" &&
      req.buildTs > this.buildTs
    );
  }

  public async handleRequest(req: ControlRequest): Promise<ControlResponse> {
    if (this.isNewerClientBuild(req)) {
      return this.scheduleOutdatedRestart();
    }

    switch (req.type) {
      case "hook_event":
        this.onHookEvent(req.event);
        return { ok: true, status: this.getStatus() };

      case "ide_event":
        this.onIdeEvent(req.event);
        return { ok: true, status: this.getStatus() };

      case "register_lease":
        this.hasSeenMcpLease = true;
        this.leases.delete(HOOK_FALLBACK_LEASE_ID);
        this.leases.set(req.pid, {
          pid: req.pid,
          ppid: req.ppid,
          lastSeenAt: Date.now(),
        });
        return { ok: true, status: this.getStatus() };

      case "heartbeat": {
        const existing = this.leases.get(req.pid);
        if (existing) {
          existing.lastSeenAt = Date.now();
        } else {
          this.hasSeenMcpLease = true;
          this.leases.delete(HOOK_FALLBACK_LEASE_ID);
          this.leases.set(req.pid, { pid: req.pid, lastSeenAt: Date.now() });
        }
        return { ok: true, status: this.getStatus() };
      }

      case "unregister_lease":
        this.leases.delete(req.pid);
        if (this.leases.size === 0 && this.hasSeenMcpLease) {
          void this.shutdownFromZeroLeases();
        }
        return { ok: true, status: this.getStatus() };

      case "configure":
        await this.applyConfigPatch(req.patch);
        return { ok: true, status: this.getStatus() };

      case "set_override":
        this.manualOverride = req.override;
        this.schedulePublish(50);
        return { ok: true, status: this.getStatus() };

      case "pause":
        this.paused = true;
        await this.ensureDiscordState();
        return { ok: true, status: this.getStatus() };

      case "resume":
        this.paused = false;
        this.reconnectAttempt = 0;
        await this.ensureDiscordState();
        return { ok: true, status: this.getStatus() };

      case "get_status":
        return { ok: true, status: this.getStatus() };
    }
  }

  private handleControlSocket(socket: net.Socket): void {
    let raw = "";
    socket.on("data", (chunk: Buffer) => {
      raw += chunk.toString("utf8");
      const idx = raw.indexOf("\n");
      if (idx === -1) {
        return;
      }
      const line = raw.slice(0, idx);
      void this.processControlLine(line, socket);
    });
    socket.on("error", () => {
      // Ignore transient client disconnects.
    });
  }

  private async processControlLine(line: string, socket: net.Socket): Promise<void> {
    let response: ControlResponse;
    try {
      const req = JSON.parse(line) as ControlRequest;
      response = await this.handleRequest(req);
    } catch (err) {
      response = {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      };
    }

    if (!socket.destroyed) {
      socket.end(`${JSON.stringify(response)}\n`);
    }
  }

  private onHookEvent(event: SanitizedHookEvent): void {
    this.config = loadConfig(this.dataDir);
    this.recentEvents.push({
      hookEventName: event.hookEventName,
      toolName: event.toolName,
      timestamp: event.timestamp,
    });
    if (this.recentEvents.length > MAX_RECENT_EVENTS) {
      this.recentEvents.shift();
    }

    const { phase, phaseKey, active } = mapEventToPhase(event, this.config);
    const previous = this.sessions.get(event.conversationId);
    const workspacePath = event.workspacePath || previous?.workspacePath || "";
    const gitInfo = workspacePath ? readGitRepoInfo(workspacePath, event.timestamp) : {};

    if (previous?.phaseKey !== phaseKey) {
      this.animationFrame = 0;
    }

    this.sessions.set(event.conversationId, {
      conversationId: event.conversationId,
      workspacePath,
      workspaceName: event.workspaceName || previous?.workspaceName || "",
      gitBranch: gitInfo.branch ?? previous?.gitBranch,
      gitRepoUrl: gitInfo.repoUrl ?? previous?.gitRepoUrl,
      phase,
      phaseKey,
      active,
      modelName: event.modelName || previous?.modelName || "",
      updatedAt: event.timestamp,
    });
    this.activeConversationId = event.conversationId;
    this.pruneOldSessions(event.timestamp);

    this.touchHookFallbackLease();

    const immediate =
      event.hookEventName === "SessionStart" || event.hookEventName === "Stop";
    this.schedulePublish(immediate ? 50 : 400);
  }

  private onIdeEvent(event: IdeEventPayload): void {
    this.config = loadConfig(this.dataDir);
    const gitInfo = event.workspacePath
      ? readGitRepoInfo(event.workspacePath, event.timestamp)
      : {};
    this.ideState = {
      ...event,
      gitBranch: gitInfo.branch,
      gitRepoUrl: gitInfo.repoUrl,
    };
    this.touchHookFallbackLease();
    this.schedulePublish(350);
  }

  private touchHookFallbackLease(): void {
    if (!this.hasSeenMcpLease && this.leases.size === 0) {
      this.leases.set(HOOK_FALLBACK_LEASE_ID, {
        pid: HOOK_FALLBACK_LEASE_ID,
        expiresAt: Date.now() + this.hookFallbackTtlMs,
        lastSeenAt: Date.now(),
      });
    } else if (this.leases.has(HOOK_FALLBACK_LEASE_ID)) {
      this.leases.get(HOOK_FALLBACK_LEASE_ID)!.expiresAt =
        Date.now() + this.hookFallbackTtlMs;
    }
  }

  private pruneOldSessions(now: number): void {
    if (this.sessions.size <= 50) {
      return;
    }
    for (const [id, session] of this.sessions.entries()) {
      if (id !== this.activeConversationId && now - session.updatedAt > MAX_SESSION_AGE_MS) {
        this.sessions.delete(id);
      }
    }
  }

  private async pruneDeadLeases(): Promise<void> {
    if (this.stopped || this.leases.size === 0) {
      return;
    }

    const now = Date.now();
    for (const [key, lease] of this.leases.entries()) {
      if (lease.expiresAt !== undefined) {
        if (now >= lease.expiresAt) {
          this.leases.delete(key);
        }
        continue;
      }
      if (!isPidAlive(lease.pid)) {
        this.leases.delete(key);
      }
    }

    if (this.leases.size === 0) {
      await this.shutdownFromZeroLeases();
    }
  }

  private async shutdownFromZeroLeases(): Promise<void> {
    await this.stop();
    this.onExitRequested?.();
  }

  private async applyConfigPatch(patch: PartialPluginConfig): Promise<void> {
    const prevClientId = this.config.clientId;
    const prevEnabled = this.config.enabled;
    this.config = saveConfigPatch(patch, this.dataDir);

    if (this.config.clientId !== prevClientId || this.config.enabled !== prevEnabled) {
      this.reconnectAttempt = 0;
      this.lastPublishedJson = null;
      if (this.discord?.isConnected()) {
        try {
          await this.discord.setActivity(process.pid, null, 800);
        } catch {
          // Ignore clear failure on client ID switch.
        }
      }
      this.discord?.close();
      this.discord = null;
    }

    await this.ensureDiscordState();
  }

  private computeConnectionState(): ConnectionState {
    if (!this.config.enabled) {
      return "disabled";
    }
    if (this.paused) {
      return "paused";
    }
    if (!this.config.clientId) {
      return "client_id_missing";
    }
    if (this.discord?.isConnected()) {
      return "connected";
    }
    if (this.connecting) {
      return "connecting";
    }
    return "discord_not_running";
  }

  private schedulePublish(delayMs: number): void {
    if (this.stopped) {
      return;
    }
    if (this.publishTimer) {
      clearTimeout(this.publishTimer);
    }
    this.publishTimer = setTimeout(() => {
      this.publishTimer = null;
      void this.ensureDiscordState();
    }, delayMs);
    this.publishTimer.unref();
  }

  private async ensureDiscordState(): Promise<void> {
    if (this.stopped) {
      return;
    }

    const shouldBeActive =
      this.config.enabled && !this.paused && this.config.clientId.length > 0;

    if (!shouldBeActive) {
      this.stopAnimationTimer();
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      if (this.discord?.isConnected()) {
        try {
          await this.discord.setActivity(process.pid, null, 800);
        } catch {
          // Ignore clear failure when pausing/disabling.
        }
      }
      this.discord?.close();
      this.discord = null;
      this.currentActivity = null;
      this.lastPublishedJson = null;
      return;
    }

    if (!this.discord?.isConnected()) {
      await this.connectToDiscord();
      return;
    }

    await this.publishCurrentActivity();
  }

  private async connectToDiscord(): Promise<void> {
    if (this.stopped || this.connecting || !this.config.clientId) {
      return;
    }

    this.connecting = true;
    const client = this.createDiscordClient();
    client.on("disconnect", (err) => {
      if (this.discord === client) {
        this.discord = null;
        this.lastPublishedJson = null;
        this.lastError = err.message;
        this.scheduleReconnect();
      }
    });

    try {
      await client.connect(this.config.clientId);
      if (this.stopped) {
        client.close();
        return;
      }
      this.discord = client;
      this.connecting = false;
      this.reconnectAttempt = 0;
      this.lastError = undefined;
      await this.publishCurrentActivity();
    } catch (err) {
      client.close();
      this.connecting = false;
      this.lastError = err instanceof Error ? err.message : String(err);
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.stopped || this.reconnectTimer) {
      return;
    }
    const shouldBeActive =
      this.config.enabled && !this.paused && this.config.clientId.length > 0;
    if (!shouldBeActive) {
      return;
    }

    const idx = Math.min(this.reconnectAttempt, RECONNECT_DELAYS_MS.length - 1);
    const delay = RECONNECT_DELAYS_MS[idx] ?? 30000;
    this.reconnectAttempt += 1;

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.ensureDiscordState();
    }, delay);
    this.reconnectTimer.unref();
  }

  private stopAnimationTimer(): void {
    if (this.animationTimer) {
      clearInterval(this.animationTimer);
      this.animationTimer = null;
    }
  }

  private syncAnimationTimer(activeSession: SessionState | null): void {
    const shouldAnimate =
      !this.stopped &&
      Boolean(this.discord?.isConnected()) &&
      this.config.enabled &&
      !this.paused &&
      !this.manualOverride?.state &&
      Boolean(activeSession?.active) &&
      this.config.animationStyle !== "none";

    if (!shouldAnimate) {
      this.stopAnimationTimer();
      return;
    }

    if (!this.animationTimer) {
      this.animationTimer = setInterval(() => {
        this.animationFrame += 1;
        void this.publishCurrentActivity();
      }, this.animationIntervalMs);
      this.animationTimer.unref();
    }
  }

  private async publishCurrentActivity(): Promise<void> {
    if (this.stopped || !this.discord?.isConnected()) {
      this.stopAnimationTimer();
      return;
    }

    const activeSession = this.activeConversationId
      ? this.sessions.get(this.activeConversationId) ?? null
      : null;

    this.syncAnimationTimer(activeSession);

    const activity = formatActivity(
      activeSession,
      this.config,
      this.sessionStartTimestampSec,
      this.manualOverride,
      this.animationFrame,
      this.ideState,
    );
    this.currentActivity = activity;

    const serialized = JSON.stringify(activity);
    if (serialized === this.lastPublishedJson) {
      return;
    }

    const elapsedSinceSend = Date.now() - this.lastSetActivityAt;
    if (this.lastSetActivityAt > 0 && elapsedSinceSend < this.minPublishGapMs) {
      this.schedulePublish(this.minPublishGapMs - elapsedSinceSend + 20);
      return;
    }

    try {
      this.lastSetActivityAt = Date.now();
      await this.discord.setActivity(process.pid, activity);
      this.lastPublishedJson = serialized;
      this.lastError = undefined;
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
      this.lastPublishedJson = null;
      this.schedulePublish(Math.max(this.minPublishGapMs, 200));
    }
  }
}
