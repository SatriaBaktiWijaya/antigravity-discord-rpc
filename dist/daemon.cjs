"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// src/daemon_core.ts
var import_node_fs2 = __toESM(require("node:fs"), 1);
var import_node_net3 = __toESM(require("node:net"), 1);

// src/config.ts
var import_node_fs = __toESM(require("node:fs"), 1);
var import_node_os = __toESM(require("node:os"), 1);
var import_node_path = __toESM(require("node:path"), 1);
var DEFAULT_CLIENT_ID = "1579529336346771537";
var DEFAULT_LARGE_IMAGE = "https://antigravity.google/assets/image/brand/antigravity-icon__full-color.png";
function resolveDataDir(explicitDir) {
  const candidates = [
    explicitDir,
    process.env.ANTIGRAVITY_DISCORD_DATA_DIR,
    process.env.PLUGIN_DATA
  ];
  for (const candidate of candidates) {
    if (candidate && candidate.trim().length > 0) {
      return import_node_path.default.resolve(candidate.trim());
    }
  }
  return import_node_path.default.join(import_node_os.default.homedir(), ".gemini", "antigravity-discord-rpc");
}
function resolveConfigPath(dataDir) {
  return import_node_path.default.join(resolveDataDir(dataDir), "config.json");
}
function getDefaultConfig() {
  return {
    clientId: DEFAULT_CLIENT_ID,
    enabled: true,
    hideWorkspace: false,
    customWorkspaceLabel: "",
    showModel: true,
    privateWorkspaces: [],
    idleText: "Idle",
    largeImage: DEFAULT_LARGE_IMAGE,
    smallImageActive: "",
    smallImageIdle: ""
  };
}
function readStoredConfig(configPath) {
  try {
    if (!import_node_fs.default.existsSync(configPath)) {
      return {};
    }
    const raw = import_node_fs.default.readFileSync(configPath, "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    return parsed;
  } catch {
    return {};
  }
}
function normalizeConfig(stored, envClientId) {
  const defaults = getDefaultConfig();
  const storedClientId = typeof stored.clientId === "string" && stored.clientId.trim().length > 0 ? stored.clientId.trim() : defaults.clientId;
  const effectiveClientId = envClientId && envClientId.trim().length > 0 ? envClientId.trim() : storedClientId;
  return {
    clientId: effectiveClientId,
    enabled: typeof stored.enabled === "boolean" ? stored.enabled : defaults.enabled,
    hideWorkspace: typeof stored.hideWorkspace === "boolean" ? stored.hideWorkspace : defaults.hideWorkspace,
    customWorkspaceLabel: typeof stored.customWorkspaceLabel === "string" ? stored.customWorkspaceLabel.trim() : defaults.customWorkspaceLabel,
    showModel: typeof stored.showModel === "boolean" ? stored.showModel : defaults.showModel,
    privateWorkspaces: Array.isArray(stored.privateWorkspaces) ? stored.privateWorkspaces.filter((item) => typeof item === "string").map((item) => item.trim()).filter((item) => item.length > 0) : defaults.privateWorkspaces,
    idleText: typeof stored.idleText === "string" && stored.idleText.trim().length > 0 ? stored.idleText.trim() : defaults.idleText,
    largeImage: typeof stored.largeImage === "string" ? stored.largeImage.trim() : defaults.largeImage,
    smallImageActive: typeof stored.smallImageActive === "string" ? stored.smallImageActive.trim() : defaults.smallImageActive,
    smallImageIdle: typeof stored.smallImageIdle === "string" ? stored.smallImageIdle.trim() : defaults.smallImageIdle
  };
}
function loadConfig(dataDir) {
  const configPath = resolveConfigPath(dataDir);
  const stored = readStoredConfig(configPath);
  const envClientId = process.env.ANTIGRAVITY_DISCORD_CLIENT_ID || process.env.DISCORD_CLIENT_ID;
  return normalizeConfig(stored, envClientId);
}
function saveConfigPatch(patch, dataDir) {
  const dir = resolveDataDir(dataDir);
  const configPath = resolveConfigPath(dir);
  import_node_fs.default.mkdirSync(dir, { recursive: true });
  const existing = readStoredConfig(configPath);
  const merged = {
    ...existing,
    ...patch
  };
  if (typeof merged.clientId === "string" && merged.clientId.trim().length === 0) {
    delete merged.clientId;
  }
  const tmpPath = `${configPath}.${process.pid}.${Date.now()}.tmp`;
  import_node_fs.default.writeFileSync(tmpPath, JSON.stringify(merged, null, 2), "utf8");
  import_node_fs.default.renameSync(tmpPath, configPath);
  const envClientId = process.env.ANTIGRAVITY_DISCORD_CLIENT_ID || process.env.DISCORD_CLIENT_ID;
  return normalizeConfig(merged, envClientId);
}

// src/control_ipc.ts
var import_node_crypto = __toESM(require("node:crypto"), 1);
var import_node_net = __toESM(require("node:net"), 1);
var import_node_path2 = __toESM(require("node:path"), 1);
function getControlPipePath(dataDir, platform = process.platform) {
  const hash = import_node_crypto.default.createHash("sha256").update(import_node_path2.default.resolve(dataDir)).digest("hex").slice(0, 12);
  if (platform === "win32") {
    return `\\\\.\\pipe\\antigravity-discord-rpc-${hash}`;
  }
  return import_node_path2.default.posix.join(dataDir, "control.sock");
}
function sendControlRequest(req, dataDir, timeoutMs = 1500) {
  const pipePath = getControlPipePath(dataDir);
  return new Promise((resolve, reject) => {
    const socket = import_node_net.default.createConnection(pipePath);
    let settled = false;
    let raw = "";
    const finishError = (err) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      reject(err);
    };
    const timer = setTimeout(() => {
      finishError(new Error(`Control IPC request timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    socket.on("error", (err) => finishError(err));
    socket.on("connect", () => {
      socket.write(`${JSON.stringify(req)}
`);
    });
    socket.on("data", (chunk) => {
      raw += chunk.toString("utf8");
      const newlineIdx = raw.indexOf("\n");
      if (newlineIdx === -1) {
        return;
      }
      const line = raw.slice(0, newlineIdx);
      settled = true;
      clearTimeout(timer);
      socket.end();
      try {
        resolve(JSON.parse(line));
      } catch (err) {
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
    socket.on("end", () => {
      if (!settled) {
        finishError(new Error("Control IPC closed before sending a response"));
      }
    });
  });
}

// src/discord_ipc.ts
var import_node_crypto2 = __toESM(require("node:crypto"), 1);
var import_node_events = require("node:events");
var import_node_net2 = __toESM(require("node:net"), 1);
var import_node_path3 = __toESM(require("node:path"), 1);
var IPC_OP = {
  HANDSHAKE: 0,
  FRAME: 1,
  CLOSE: 2,
  PING: 3,
  PONG: 4
};
function encodeIpcFrame(opcode, payload) {
  const json = JSON.stringify(payload);
  const body = Buffer.from(json, "utf8");
  const packet = Buffer.allocUnsafe(8 + body.length);
  packet.writeUInt32LE(opcode, 0);
  packet.writeUInt32LE(body.length, 4);
  body.copy(packet, 8);
  return packet;
}
function decodeIpcFrames(buffer) {
  const frames = [];
  let offset = 0;
  while (offset + 8 <= buffer.length) {
    const opcode = buffer.readUInt32LE(offset);
    const length = buffer.readUInt32LE(offset + 4);
    if (offset + 8 + length > buffer.length) {
      break;
    }
    const slice = buffer.subarray(offset + 8, offset + 8 + length).toString("utf8");
    let data = slice;
    try {
      data = JSON.parse(slice);
    } catch {
    }
    frames.push({ opcode, data });
    offset += 8 + length;
  }
  return {
    frames,
    remainder: offset === 0 ? buffer : buffer.subarray(offset)
  };
}
function getDiscordIpcCandidates(platform = process.platform, env = process.env) {
  const candidates = [];
  if (platform === "win32") {
    for (let i = 0; i < 10; i++) {
      candidates.push(`\\\\.\\pipe\\discord-ipc-${i}`);
    }
    return candidates;
  }
  const dirs = /* @__PURE__ */ new Set();
  for (const key of ["XDG_RUNTIME_DIR", "TMPDIR", "TMP", "TEMP"]) {
    const value = env[key];
    if (value && value.trim().length > 0) {
      dirs.add(value.trim());
    }
  }
  dirs.add("/tmp");
  const baseDirs = Array.from(dirs);
  const subDirs = ["", "app/com.discordapp.Discord", "snap.discord"];
  for (let i = 0; i < 10; i++) {
    for (const dir of baseDirs) {
      for (const sub of subDirs) {
        const targetDir = sub ? import_node_path3.default.posix.join(dir, sub) : dir;
        candidates.push(import_node_path3.default.posix.join(targetDir, `discord-ipc-${i}`));
      }
    }
  }
  return candidates;
}
var DiscordIpcClient = class extends import_node_events.EventEmitter {
  socket = null;
  buffer = Buffer.alloc(0);
  pending = /* @__PURE__ */ new Map();
  ready = false;
  userTag;
  isConnected() {
    return this.ready && this.socket !== null && !this.socket.destroyed;
  }
  getUserTag() {
    return this.userTag;
  }
  async connect(clientId, timeoutMs = 4e3) {
    this.close();
    const candidates = getDiscordIpcCandidates();
    let lastError = new Error("Discord desktop IPC pipe not found");
    let nonEnoentError = null;
    for (const pipePath of candidates) {
      try {
        await this.tryConnectSingle(pipePath, clientId, timeoutMs);
        return;
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        const code = error.code;
        if (code && code !== "ENOENT" && !nonEnoentError) {
          nonEnoentError = error;
        } else if (!code && !nonEnoentError) {
          nonEnoentError = error;
        }
        lastError = error;
      }
    }
    throw nonEnoentError ?? lastError;
  }
  tryConnectSingle(pipePath, clientId, timeoutMs) {
    return new Promise((resolve, reject) => {
      const socket = import_node_net2.default.createConnection(pipePath);
      let settled = false;
      const fail = (err) => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timer);
        socket.removeAllListeners();
        socket.destroy();
        reject(err);
      };
      const timer = setTimeout(() => {
        fail(new Error(`Discord IPC handshake timed out on ${pipePath}`));
      }, timeoutMs);
      let chunkBuffer = Buffer.alloc(0);
      socket.once("error", (err) => fail(err));
      socket.once("connect", () => {
        socket.write(
          encodeIpcFrame(IPC_OP.HANDSHAKE, {
            v: 1,
            client_id: clientId
          })
        );
      });
      const onHandshakeData = (chunk) => {
        chunkBuffer = Buffer.concat([chunkBuffer, chunk]);
        const { frames, remainder } = decodeIpcFrames(chunkBuffer);
        chunkBuffer = remainder;
        for (const frame of frames) {
          if (frame.opcode === IPC_OP.CLOSE) {
            const reason = typeof frame.data === "object" && frame.data && "message" in frame.data ? String(frame.data.message) : "Discord closed IPC connection during handshake";
            fail(new Error(reason));
            return;
          }
          if (frame.opcode === IPC_OP.FRAME && typeof frame.data === "object" && frame.data !== null) {
            const msg = frame.data;
            if (msg.evt === "ERROR") {
              fail(new Error(msg.data?.message || "Discord handshake error"));
              return;
            }
            if (msg.cmd === "DISPATCH" && msg.evt === "READY") {
              settled = true;
              clearTimeout(timer);
              socket.off("data", onHandshakeData);
              socket.off("error", fail);
              this.attachSocket(socket, chunkBuffer);
              this.userTag = msg.data?.user?.username;
              this.ready = true;
              resolve();
              return;
            }
          }
        }
      };
      socket.on("data", onHandshakeData);
    });
  }
  attachSocket(socket, leftover) {
    this.socket = socket;
    this.buffer = leftover;
    socket.on("data", (chunk) => {
      this.buffer = Buffer.concat([this.buffer, chunk]);
      const { frames, remainder } = decodeIpcFrames(this.buffer);
      this.buffer = remainder;
      for (const frame of frames) {
        this.handleFrame(frame);
      }
    });
    socket.on("close", () => {
      this.handleDisconnect(new Error("Discord IPC socket closed"));
    });
    socket.on("error", (err) => {
      this.handleDisconnect(err);
    });
  }
  handleFrame(frame) {
    if (frame.opcode === IPC_OP.PING) {
      this.socket?.write(encodeIpcFrame(IPC_OP.PONG, frame.data ?? {}));
      return;
    }
    if (frame.opcode === IPC_OP.CLOSE) {
      this.handleDisconnect(new Error("Discord sent CLOSE frame"));
      return;
    }
    if (frame.opcode === IPC_OP.FRAME && typeof frame.data === "object" && frame.data !== null) {
      const msg = frame.data;
      if (msg.nonce && this.pending.has(msg.nonce)) {
        const req = this.pending.get(msg.nonce);
        this.pending.delete(msg.nonce);
        clearTimeout(req.timer);
        if (msg.evt === "ERROR") {
          req.reject(new Error(msg.data?.message || "Discord RPC command error"));
        } else {
          req.resolve(msg.data);
        }
      }
    }
  }
  handleDisconnect(err) {
    const wasReady = this.ready;
    this.ready = false;
    this.socket = null;
    this.buffer = Buffer.alloc(0);
    for (const [nonce, req] of this.pending.entries()) {
      clearTimeout(req.timer);
      req.reject(err);
      this.pending.delete(nonce);
    }
    if (wasReady) {
      this.emit("disconnect", err);
    }
  }
  async setActivity(pid, activity, timeoutMs = 3e3) {
    if (!this.isConnected() || !this.socket) {
      throw new Error("Discord IPC is not connected");
    }
    const nonce = import_node_crypto2.default.randomUUID();
    const payload = {
      cmd: "SET_ACTIVITY",
      args: activity ? { pid, activity } : { pid },
      nonce
    };
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(nonce);
        reject(new Error("SET_ACTIVITY timed out"));
      }, timeoutMs);
      this.pending.set(nonce, { resolve, reject, timer });
      this.socket.write(encodeIpcFrame(IPC_OP.FRAME, payload));
    });
  }
  close() {
    const socket = this.socket;
    this.ready = false;
    this.socket = null;
    this.buffer = Buffer.alloc(0);
    for (const [nonce, req] of this.pending.entries()) {
      clearTimeout(req.timer);
      req.reject(new Error("Client closed"));
      this.pending.delete(nonce);
    }
    if (socket && !socket.destroyed) {
      try {
        socket.end(encodeIpcFrame(IPC_OP.CLOSE, {}));
      } catch {
        socket.destroy();
      }
    }
  }
};

// src/tool_mapper.ts
var TOOL_PHASE_MAP = {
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
  read_browser_page: "Browsing web"
};
function clampDiscordText(text, fallback = "Antigravity") {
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
function mapToolNameToPhase(toolName) {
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
function mapEventToPhase(event, config) {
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
        active: true
      };
    case "Stop":
      return { phase: config.idleText || "Idle", active: false };
  }
}
function isPrivateWorkspace(session, privateWorkspaces) {
  if (!session || privateWorkspaces.length === 0) {
    return false;
  }
  const lowerName = session.workspaceName.toLowerCase();
  const lowerPath = session.workspacePath.toLowerCase();
  return privateWorkspaces.some((entry) => {
    const target = entry.toLowerCase();
    return target === lowerName || target === lowerPath || lowerPath.length > 0 && lowerPath.endsWith(`/${target}`) || lowerPath.length > 0 && lowerPath.endsWith(`\\${target}`);
  });
}
function formatActivity(session, config, startTimestampSec, override) {
  const hidden = config.hideWorkspace || isPrivateWorkspace(session, config.privateWorkspaces);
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
  const showModelTooltip = config.showModel && session?.modelName && session.modelName.length > 0 && session.modelName.toLowerCase() !== "auto";
  const largeText = showModelTooltip ? `Google Antigravity \u2022 ${session.modelName}` : "Google Antigravity";
  const assets = {};
  if (config.largeImage) {
    assets.large_image = config.largeImage;
    assets.large_text = clampDiscordText(largeText, "Google Antigravity");
  }
  const smallImage = isActive ? config.smallImageActive : config.smallImageIdle;
  if (smallImage) {
    assets.small_image = smallImage;
    assets.small_text = clampDiscordText(isActive ? "Active" : config.idleText || "Idle");
  }
  const activity = {
    details: clampDiscordText(detailsText, "Coding in Antigravity"),
    state: clampDiscordText(stateText, "Idle"),
    timestamps: {
      start: startTimestampSec
    }
  };
  if (Object.keys(assets).length > 0) {
    activity.assets = assets;
  }
  return activity;
}

// src/daemon_core.ts
var RECONNECT_DELAYS_MS = [1e3, 2e3, 5e3, 1e4, 3e4];
var HOOK_FALLBACK_TTL_MS = 5 * 60 * 1e3;
var HOOK_FALLBACK_LEASE_ID = -1;
var LEASE_CHECK_INTERVAL_MS = 5e3;
var MAX_SESSION_AGE_MS = 60 * 60 * 1e3;
function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) {
    return false;
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === "EPERM";
  }
}
var PresenceDaemon = class {
  dataDir;
  pipePath;
  createDiscordClient;
  onExitRequested;
  leaseCheckIntervalMs;
  hookFallbackTtlMs;
  config;
  paused = false;
  sessions = /* @__PURE__ */ new Map();
  activeConversationId = null;
  sessionStartTimestampSec = Math.floor(Date.now() / 1e3);
  manualOverride = null;
  leases = /* @__PURE__ */ new Map();
  hasSeenMcpLease = false;
  server = null;
  discord = null;
  connecting = false;
  reconnectAttempt = 0;
  lastError;
  lastPublishedJson = null;
  currentActivity = null;
  reconnectTimer = null;
  publishTimer = null;
  leaseTimer = null;
  stopped = false;
  constructor(options = {}) {
    this.dataDir = resolveDataDir(options.dataDir);
    this.pipePath = getControlPipePath(this.dataDir);
    this.createDiscordClient = options.createDiscordClient ?? (() => new DiscordIpcClient());
    this.onExitRequested = options.onExitRequested;
    this.leaseCheckIntervalMs = options.leaseCheckIntervalMs ?? LEASE_CHECK_INTERVAL_MS;
    this.hookFallbackTtlMs = options.hookFallbackTtlMs ?? HOOK_FALLBACK_TTL_MS;
    this.config = loadConfig(this.dataDir);
  }
  async start() {
    this.stopped = false;
    import_node_fs2.default.mkdirSync(this.dataDir, { recursive: true });
    if (process.platform !== "win32" && import_node_fs2.default.existsSync(this.pipePath)) {
      try {
        await sendControlRequest({ type: "get_status" }, this.dataDir, 150);
        throw new Error(`Presence daemon already running at ${this.pipePath}`);
      } catch (err) {
        if (err instanceof Error && err.message.startsWith("Presence daemon already")) {
          throw err;
        }
        import_node_fs2.default.rmSync(this.pipePath, { force: true });
      }
    }
    await new Promise((resolve, reject) => {
      const server = import_node_net3.default.createServer((socket) => this.handleControlSocket(socket));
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
  async stop() {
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
    if (this.discord?.isConnected()) {
      try {
        await this.discord.setActivity(process.pid, null, 800);
      } catch {
      }
    }
    this.discord?.close();
    this.discord = null;
    this.currentActivity = null;
    this.lastPublishedJson = null;
    if (this.server) {
      const srv = this.server;
      this.server = null;
      await new Promise((resolve) => {
        srv.close(() => resolve());
      });
    }
    if (process.platform !== "win32" && import_node_fs2.default.existsSync(this.pipePath)) {
      import_node_fs2.default.rmSync(this.pipePath, { force: true });
    }
  }
  getStatus() {
    return {
      connectionState: this.computeConnectionState(),
      paused: this.paused,
      discordUser: this.discord?.getUserTag(),
      lastError: this.lastError,
      activeSessionCount: this.sessions.size,
      leaseCount: this.leases.size,
      currentActivity: this.currentActivity,
      manualOverride: this.manualOverride,
      config: this.config
    };
  }
  async handleRequest(req) {
    switch (req.type) {
      case "hook_event":
        this.onHookEvent(req.event);
        return { ok: true, status: this.getStatus() };
      case "register_lease":
        this.hasSeenMcpLease = true;
        this.leases.delete(HOOK_FALLBACK_LEASE_ID);
        this.leases.set(req.pid, {
          pid: req.pid,
          ppid: req.ppid,
          lastSeenAt: Date.now()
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
  handleControlSocket(socket) {
    let raw = "";
    socket.on("data", (chunk) => {
      raw += chunk.toString("utf8");
      const idx = raw.indexOf("\n");
      if (idx === -1) {
        return;
      }
      const line = raw.slice(0, idx);
      void this.processControlLine(line, socket);
    });
    socket.on("error", () => {
    });
  }
  async processControlLine(line, socket) {
    let response;
    try {
      const req = JSON.parse(line);
      response = await this.handleRequest(req);
    } catch (err) {
      response = {
        ok: false,
        error: err instanceof Error ? err.message : String(err)
      };
    }
    if (!socket.destroyed) {
      socket.end(`${JSON.stringify(response)}
`);
    }
  }
  onHookEvent(event) {
    this.config = loadConfig(this.dataDir);
    const { phase, active } = mapEventToPhase(event, this.config);
    const previous = this.sessions.get(event.conversationId);
    this.sessions.set(event.conversationId, {
      conversationId: event.conversationId,
      workspacePath: event.workspacePath || previous?.workspacePath || "",
      workspaceName: event.workspaceName || previous?.workspaceName || "",
      phase,
      active,
      modelName: event.modelName || previous?.modelName || "",
      updatedAt: event.timestamp
    });
    this.activeConversationId = event.conversationId;
    this.pruneOldSessions(event.timestamp);
    if (!this.hasSeenMcpLease && this.leases.size === 0) {
      this.leases.set(HOOK_FALLBACK_LEASE_ID, {
        pid: HOOK_FALLBACK_LEASE_ID,
        expiresAt: Date.now() + this.hookFallbackTtlMs,
        lastSeenAt: Date.now()
      });
    } else if (this.leases.has(HOOK_FALLBACK_LEASE_ID)) {
      this.leases.get(HOOK_FALLBACK_LEASE_ID).expiresAt = Date.now() + this.hookFallbackTtlMs;
    }
    const immediate = event.hookEventName === "SessionStart" || event.hookEventName === "Stop";
    this.schedulePublish(immediate ? 50 : 400);
  }
  pruneOldSessions(now) {
    if (this.sessions.size <= 50) {
      return;
    }
    for (const [id, session] of this.sessions.entries()) {
      if (id !== this.activeConversationId && now - session.updatedAt > MAX_SESSION_AGE_MS) {
        this.sessions.delete(id);
      }
    }
  }
  async pruneDeadLeases() {
    if (this.stopped || this.leases.size === 0) {
      return;
    }
    const now = Date.now();
    for (const [key, lease] of this.leases.entries()) {
      if (lease.expiresAt !== void 0) {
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
  async shutdownFromZeroLeases() {
    await this.stop();
    this.onExitRequested?.();
  }
  async applyConfigPatch(patch) {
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
        }
      }
      this.discord?.close();
      this.discord = null;
    }
    await this.ensureDiscordState();
  }
  computeConnectionState() {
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
  schedulePublish(delayMs) {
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
  async ensureDiscordState() {
    if (this.stopped) {
      return;
    }
    const shouldBeActive = this.config.enabled && !this.paused && this.config.clientId.length > 0;
    if (!shouldBeActive) {
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      if (this.discord?.isConnected()) {
        try {
          await this.discord.setActivity(process.pid, null, 800);
        } catch {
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
  async connectToDiscord() {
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
      this.lastError = void 0;
      await this.publishCurrentActivity();
    } catch (err) {
      client.close();
      this.connecting = false;
      this.lastError = err instanceof Error ? err.message : String(err);
      this.scheduleReconnect();
    }
  }
  scheduleReconnect() {
    if (this.stopped || this.reconnectTimer) {
      return;
    }
    const shouldBeActive = this.config.enabled && !this.paused && this.config.clientId.length > 0;
    if (!shouldBeActive) {
      return;
    }
    const idx = Math.min(this.reconnectAttempt, RECONNECT_DELAYS_MS.length - 1);
    const delay = RECONNECT_DELAYS_MS[idx] ?? 3e4;
    this.reconnectAttempt += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.ensureDiscordState();
    }, delay);
    this.reconnectTimer.unref();
  }
  async publishCurrentActivity() {
    if (this.stopped || !this.discord?.isConnected()) {
      return;
    }
    const activeSession = this.activeConversationId ? this.sessions.get(this.activeConversationId) ?? null : null;
    const activity = formatActivity(
      activeSession,
      this.config,
      this.sessionStartTimestampSec,
      this.manualOverride
    );
    this.currentActivity = activity;
    const serialized = JSON.stringify(activity);
    if (serialized === this.lastPublishedJson) {
      return;
    }
    try {
      await this.discord.setActivity(process.pid, activity);
      this.lastPublishedJson = serialized;
      this.lastError = void 0;
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
      this.lastPublishedJson = null;
    }
  }
};

// src/daemon.ts
async function main() {
  const daemon = new PresenceDaemon({
    onExitRequested: () => {
      process.exit(0);
    }
  });
  const shutdown = async () => {
    await daemon.stop();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());
  try {
    await daemon.start();
  } catch (err) {
    if (err instanceof Error && (err.message.includes("already running") || err.code === "EADDRINUSE")) {
      process.exit(0);
    }
    if (process.env.ANTIGRAVITY_DISCORD_DEBUG === "1") {
      console.error("[antigravity-discord-rpc daemon]", err);
    }
    process.exit(1);
  }
}
void main();
