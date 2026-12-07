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
var import_node_fs3 = __toESM(require("node:fs"), 1);
var import_node_net3 = __toESM(require("node:net"), 1);

// src/config.ts
var import_node_fs = __toESM(require("node:fs"), 1);
var import_node_os = __toESM(require("node:os"), 1);
var import_node_path = __toESM(require("node:path"), 1);
function getBuildInfo() {
  const buildId = true ? "0.1.0-83be2b31" : "dev";
  const buildTs = true ? 1796664080377 : 0;
  return { buildId, buildTs };
}
var VALID_ANIMATION_STYLES = /* @__PURE__ */ new Set([
  "spinner",
  "kaomoji",
  "ascii-bar",
  "none"
]);
var DEFAULT_CLIENT_ID = "1579529336346771537";
var DEFAULT_LARGE_IMAGE = "https://antigravity.google/assets/image/brand/antigravity-icon__full-color.png";
var PLUGIN_REPO_URL = "https://github.com/SatriaBaktiWijaya/antigravity-discord-rpc";
var MODEL_BADGE_BASE = "https://raw.githubusercontent.com/SatriaBaktiWijaya/antigravity-discord-rpc/main/assets/models";
var DEFAULT_MODEL_BADGES = {
  gemini: `${MODEL_BADGE_BASE}/gemini.png`,
  claude: `${MODEL_BADGE_BASE}/claude.png`,
  openai: `${MODEL_BADGE_BASE}/openai.png`,
  deepseek: `${MODEL_BADGE_BASE}/deepseek.png`,
  llama: `${MODEL_BADGE_BASE}/llama.png`,
  qwen: `${MODEL_BADGE_BASE}/qwen.png`,
  mistral: `${MODEL_BADGE_BASE}/mistral.png`,
  grok: `${MODEL_BADGE_BASE}/grok.png`
};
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
    showModelBadge: true,
    showGitBranch: true,
    showGetPluginButton: false,
    showRepoButton: false,
    customButtonLabel: "",
    customButtonUrl: "",
    privateWorkspaces: [],
    idleText: "Idle",
    animationStyle: "spinner",
    largeImage: DEFAULT_LARGE_IMAGE,
    smallImageActive: "",
    smallImageIdle: "",
    smallImageGemini: DEFAULT_MODEL_BADGES.gemini,
    smallImageClaude: DEFAULT_MODEL_BADGES.claude,
    smallImageOpenai: DEFAULT_MODEL_BADGES.openai,
    smallImageDeepseek: DEFAULT_MODEL_BADGES.deepseek,
    smallImageLlama: DEFAULT_MODEL_BADGES.llama,
    smallImageQwen: DEFAULT_MODEL_BADGES.qwen,
    smallImageMistral: DEFAULT_MODEL_BADGES.mistral,
    smallImageGrok: DEFAULT_MODEL_BADGES.grok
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
function pickBool(val, fallback) {
  return typeof val === "boolean" ? val : fallback;
}
function pickTrimmedString(val, fallback) {
  return typeof val === "string" ? val.trim() : fallback;
}
function normalizeConfig(stored, envClientId) {
  const defaults = getDefaultConfig();
  const storedClientId = typeof stored.clientId === "string" && stored.clientId.trim().length > 0 ? stored.clientId.trim() : defaults.clientId;
  const effectiveClientId = envClientId && envClientId.trim().length > 0 ? envClientId.trim() : storedClientId;
  return {
    clientId: effectiveClientId,
    enabled: pickBool(stored.enabled, defaults.enabled),
    hideWorkspace: pickBool(stored.hideWorkspace, defaults.hideWorkspace),
    customWorkspaceLabel: pickTrimmedString(
      stored.customWorkspaceLabel,
      defaults.customWorkspaceLabel
    ),
    showModel: pickBool(stored.showModel, defaults.showModel),
    showModelBadge: pickBool(stored.showModelBadge, defaults.showModelBadge),
    showGitBranch: pickBool(stored.showGitBranch, defaults.showGitBranch),
    showGetPluginButton: pickBool(
      stored.showGetPluginButton,
      defaults.showGetPluginButton
    ),
    showRepoButton: pickBool(stored.showRepoButton, defaults.showRepoButton),
    customButtonLabel: pickTrimmedString(
      stored.customButtonLabel,
      defaults.customButtonLabel
    ),
    customButtonUrl: pickTrimmedString(stored.customButtonUrl, defaults.customButtonUrl),
    privateWorkspaces: Array.isArray(stored.privateWorkspaces) ? stored.privateWorkspaces.filter((item) => typeof item === "string").map((item) => item.trim()).filter((item) => item.length > 0) : defaults.privateWorkspaces,
    idleText: typeof stored.idleText === "string" && stored.idleText.trim().length > 0 ? stored.idleText.trim() : defaults.idleText,
    animationStyle: typeof stored.animationStyle === "string" && VALID_ANIMATION_STYLES.has(stored.animationStyle) ? stored.animationStyle : defaults.animationStyle,
    largeImage: pickTrimmedString(stored.largeImage, defaults.largeImage),
    smallImageActive: pickTrimmedString(
      stored.smallImageActive,
      defaults.smallImageActive
    ),
    smallImageIdle: pickTrimmedString(stored.smallImageIdle, defaults.smallImageIdle),
    smallImageGemini: pickTrimmedString(
      stored.smallImageGemini,
      defaults.smallImageGemini
    ),
    smallImageClaude: pickTrimmedString(
      stored.smallImageClaude,
      defaults.smallImageClaude
    ),
    smallImageOpenai: pickTrimmedString(
      stored.smallImageOpenai,
      defaults.smallImageOpenai
    ),
    smallImageDeepseek: pickTrimmedString(
      stored.smallImageDeepseek,
      defaults.smallImageDeepseek
    ),
    smallImageLlama: pickTrimmedString(stored.smallImageLlama, defaults.smallImageLlama),
    smallImageQwen: pickTrimmedString(stored.smallImageQwen, defaults.smallImageQwen),
    smallImageMistral: pickTrimmedString(
      stored.smallImageMistral,
      defaults.smallImageMistral
    ),
    smallImageGrok: pickTrimmedString(stored.smallImageGrok, defaults.smallImageGrok)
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

// src/git_info.ts
var import_node_fs2 = __toESM(require("node:fs"), 1);
var import_node_path4 = __toESM(require("node:path"), 1);
var CACHE_TTL_MS = 1e4;
var gitCache = /* @__PURE__ */ new Map();
function findGitDir(startPath) {
  let current = import_node_path4.default.resolve(startPath);
  for (let depth = 0; depth < 6; depth++) {
    const candidate = import_node_path4.default.join(current, ".git");
    try {
      const stat = import_node_fs2.default.statSync(candidate);
      if (stat.isDirectory()) {
        return candidate;
      }
      if (stat.isFile()) {
        const content = import_node_fs2.default.readFileSync(candidate, "utf8");
        const match = content.match(/^gitdir:\s*(.+)$/im);
        if (match?.[1]) {
          return import_node_path4.default.resolve(current, match[1].trim());
        }
      }
    } catch {
    }
    const parent = import_node_path4.default.dirname(current);
    if (parent === current) {
      break;
    }
    current = parent;
  }
  return null;
}
function parseGitHead(gitDir) {
  try {
    const head = import_node_fs2.default.readFileSync(import_node_path4.default.join(gitDir, "HEAD"), "utf8").trim();
    const refMatch = head.match(/^ref:\s*refs\/heads\/(.+)$/);
    if (refMatch?.[1]) {
      return refMatch[1].trim();
    }
    if (/^[0-9a-f]{7,64}$/i.test(head)) {
      return head.slice(0, 7);
    }
  } catch {
    return void 0;
  }
  return void 0;
}
function normalizePublicRepoUrl(rawUrl) {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return void 0;
  }
  const sshMatch = trimmed.match(/^git@([a-z0-9.-]+):([^/]+\/[^/]+?)(?:\.git)?\/?$/i);
  if (sshMatch?.[1] && sshMatch[2]) {
    const host = sshMatch[1].toLowerCase();
    if (host === "github.com" || host === "gitlab.com" || host === "bitbucket.org") {
      return `https://${host}/${sshMatch[2]}`;
    }
    return void 0;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:" && parsed.protocol !== "ssh:") {
      return void 0;
    }
    const host = parsed.hostname.toLowerCase();
    if (!host) {
      return void 0;
    }
    const cleanPath = parsed.pathname.replace(/\.git\/?$/i, "").replace(/\/+$/, "");
    if (!cleanPath || cleanPath === "/") {
      return void 0;
    }
    if (host === "github.com" || host === "gitlab.com" || host === "bitbucket.org" || host === "codeberg.org") {
      return `https://${host}${cleanPath}`;
    }
  } catch {
    return void 0;
  }
  return void 0;
}
function parseOriginRemoteUrl(gitDir) {
  try {
    const cfg = import_node_fs2.default.readFileSync(import_node_path4.default.join(gitDir, "config"), "utf8");
    const originSection = cfg.match(/\[remote\s+"origin"\]([\s\S]*?)(?:\n\[|$)/i);
    if (!originSection?.[1]) {
      return void 0;
    }
    const urlMatch = originSection[1].match(/^\s*url\s*=\s*(.+)$/im);
    if (!urlMatch?.[1]) {
      return void 0;
    }
    return normalizePublicRepoUrl(urlMatch[1]);
  } catch {
    return void 0;
  }
}
function readGitRepoInfo(workspacePath, now = Date.now()) {
  if (!workspacePath || workspacePath.trim().length === 0) {
    return {};
  }
  const key = import_node_path4.default.resolve(workspacePath.trim());
  const cached = gitCache.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.info;
  }
  const gitDir = findGitDir(key);
  if (!gitDir) {
    const empty = {};
    gitCache.set(key, { info: empty, expiresAt: now + CACHE_TTL_MS });
    return empty;
  }
  const info = {
    branch: parseGitHead(gitDir),
    repoUrl: parseOriginRemoteUrl(gitDir)
  };
  gitCache.set(key, { info, expiresAt: now + CACHE_TTL_MS });
  return info;
}

// src/tool_mapper.ts
var TOOL_PHASE_MAP = {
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
  read_browser_page: { phase: "Browsing web", phaseKey: "browsing" }
};
var ANIMATION_FRAMES = {
  spinner: {
    thinking: ["\u280B Thinking.", "\u2819 Thinking..", "\u2839 Thinking...", "\u2838 Thinking..."],
    planning: ["[\u25A0\u25A1\u25A1] Plan.", "[\u25A1\u25A0\u25A1] Plan..", "[\u25A1\u25A1\u25A0] Plan...", "[\u25A0\u25A1\u25A0] Plan..."],
    editing: ["\u270E Editing.", "\u270E Editing..", "\u270E Editing..."],
    running: [">_ Running.", ">_ Running..", ">_ Running..."],
    reading: ["\u25C8 Reading.", "\u25C7 Reading..", "\u25C8 Reading..."],
    orchestrating: ["\u280B Agents.", "\u2819 Agents..", "\u2839 Agents..."],
    browsing: ["\u25D0 Browsing.", "\u25D3 Browsing..", "\u25D1 Browsing...", "\u25D2 Browsing..."],
    tools: ["\u280B Tools.", "\u2819 Tools..", "\u2839 Tools..."]
  },
  kaomoji: {
    thinking: [
      "(\u30FB_\u30FB) Thinking.",
      "(\u30FB_\u30FB;) Thinking..",
      "( \u2022\u0300_\u2022\u0301 )\u2727 Thinking..."
    ],
    planning: ["(\u30FB\u03C9\u30FB)\u03C6 Plan.", "(\uFFE3^\uFFE3)\u309E Plan..", "(\u2728\uFF65\u03C9\uFF65) Plan..."],
    editing: [
      "(\uFF89\u25D5\u30EE\u25D5)\uFF89 Edit.",
      "(\uFF89\u25D5\u30EE\u25D5)\uFF89*:\uFF65 Edit..",
      "(\uFF89\u25D5\u30EE\u25D5)\uFF89*:\uFF65\uFF9F Edit..."
    ],
    running: ["(\u0E07'\u0300-'\u0301)\u0E07 Run.", "(\u0E07'\u0300-'\u0301)\u0E07 Run..", "(\u0E07'\u0300-'\u0301)\u0E07 Run..."],
    reading: ["( \u30FB\u25C7\u30FB) Read.", "( \uFF65\u03C9\uFF65) Read..", "( \uFF65\u03C9\uFF65)b Read..."],
    orchestrating: [
      "(\uFF40\uFF65\u03C9\uFF65\xB4) Agents.",
      "(\uFF40\uFF65\u03C9\uFF65\xB4)\u309E Agents..",
      "( \u2022\u0300 \u03C9 \u2022\u0301 ) Agents..."
    ],
    browsing: ["( \u25C9_\u25C9) Browse.", "( \u25C9_\u25C9) Browse..", "( \u25C9_\u25C9) Browse..."],
    tools: ["(\u2022\u0300\u1D17\u2022\u0301)\u0648 Tools.", "(\u2022\u0300\u1D17\u2022\u0301)\u0648 Tools..", "(\u2022\u0300\u1D17\u2022\u0301)\u0648 Tools..."]
  },
  "ascii-bar": {
    thinking: [
      "[=   ] Thinking",
      "[==  ] Thinking",
      "[ ===] Thinking",
      "[  ==] Thinking"
    ],
    planning: ["[#--] Plan", "[-#-] Plan", "[--#] Plan"],
    editing: ["[=  ] Editing", "[== ] Editing", "[===] Editing"],
    running: ["[$  ] Running", "[>$ ] Running", "[>> ] Running"],
    reading: ["[o  ] Reading", "[oo ] Reading", "[ooo] Reading"],
    orchestrating: ["[*  ] Agents", "[** ] Agents", "[***] Agents"],
    browsing: ["[~  ] Browsing", "[~~ ] Browsing", "[~~~] Browsing"],
    tools: ["[+  ] Tools", "[++ ] Tools", "[+++] Tools"]
  }
};
var PROVIDER_KEYWORDS = [
  { provider: "gemini", terms: ["gemini"] },
  { provider: "claude", terms: ["claude"] },
  { provider: "deepseek", terms: ["deepseek"] },
  { provider: "llama", terms: ["llama"] },
  { provider: "qwen", terms: ["qwen", "qwq"] },
  { provider: "mistral", terms: ["mistral", "mixtral", "codestral", "devstral"] },
  { provider: "grok", terms: ["grok", "xai"] },
  { provider: "openai", terms: ["gpt", "chatgpt", "openai"] }
];
var BADGE_CONFIG_KEYS = {
  gemini: "smallImageGemini",
  claude: "smallImageClaude",
  openai: "smallImageOpenai",
  deepseek: "smallImageDeepseek",
  llama: "smallImageLlama",
  qwen: "smallImageQwen",
  mistral: "smallImageMistral",
  grok: "smallImageGrok"
};
var BRAND_TOKEN_CASING = {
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
  v3: "V3"
};
var EFFORT_SUFFIXES = /* @__PURE__ */ new Set(["xhigh", "high", "medium", "low"]);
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
function mapToolNameToPhaseInfo(toolName) {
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
function mapEventToPhase(event, config) {
  switch (event.hookEventName) {
    case "SessionStart":
      return { phase: "Ready", phaseKey: "ready", active: false };
    case "PreInvocation":
    case "PostInvocation":
      return { phase: "Thinking...", phaseKey: "thinking", active: true };
    case "PreToolUse":
    case "PostToolUse":
      return event.toolName ? { ...mapToolNameToPhaseInfo(event.toolName), active: true } : { phase: "Thinking...", phaseKey: "thinking", active: true };
    case "Stop":
      return {
        phase: config.idleText || "Idle",
        phaseKey: "idle",
        active: false
      };
  }
}
function formatAnimatedPhase(session, style, frameIndex) {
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
function detectModelProvider(modelName) {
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
function formatModelDisplayName(modelName) {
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
  const parts = rawParts[0]?.toLowerCase() === "meta" && rawParts[1]?.toLowerCase().startsWith("llama") ? rawParts.slice(1) : rawParts;
  if (parts.length > 2 && EFFORT_SUFFIXES.has(parts[parts.length - 1].toLowerCase())) {
    parts.pop();
  }
  const formatted = [];
  for (let i = 0; i < parts.length; i++) {
    const token = parts[i];
    const lowerToken = token.toLowerCase();
    const next = parts[i + 1];
    if (BRAND_TOKEN_CASING[lowerToken]) {
      formatted.push(BRAND_TOKEN_CASING[lowerToken]);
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
function resolveModelBadgeImage(provider, config) {
  if (!provider) {
    return "";
  }
  const key = BADGE_CONFIG_KEYS[provider];
  const value = config[key];
  return typeof value === "string" ? value : "";
}
function isWorkspaceNamePrivate(workspaceName, workspacePath, privateWorkspaces) {
  if (privateWorkspaces.length === 0 || !workspaceName && !workspacePath) {
    return false;
  }
  const lowerName = workspaceName.toLowerCase();
  const lowerPath = workspacePath.toLowerCase();
  return privateWorkspaces.some((entry) => {
    const target = entry.toLowerCase();
    return target === lowerName || target === lowerPath || lowerPath.length > 0 && lowerPath.endsWith(`/${target}`) || lowerPath.length > 0 && lowerPath.endsWith(`\\${target}`);
  });
}
function isSafeHttpUrl(url) {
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
function clampButtonLabel(label) {
  const trimmed = label.trim();
  if (trimmed.length <= 32) {
    return trimmed;
  }
  return `${trimmed.slice(0, 29)}...`;
}
function buildButtons(config, repoUrl, hidden) {
  const buttons = [];
  if (config.customButtonLabel && isSafeHttpUrl(config.customButtonUrl)) {
    buttons.push({
      label: clampButtonLabel(config.customButtonLabel),
      url: config.customButtonUrl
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
function formatWorkspaceDetails(workspaceName, gitBranch, config, hidden) {
  if (config.customWorkspaceLabel) {
    return config.customWorkspaceLabel;
  }
  if (!workspaceName || hidden) {
    return "Coding in Antigravity";
  }
  if (config.showGitBranch && gitBranch) {
    const shortBranch = gitBranch.length > 14 ? `${gitBranch.slice(0, 11)}...` : gitBranch;
    const withBranch = `Working on ${workspaceName} (${shortBranch})`;
    if (withBranch.length <= 38) {
      return withBranch;
    }
  }
  return `Working on ${workspaceName}`;
}
function formatActivity(session, config, startTimestampSec, override, frameIndex = 0, ideState = null) {
  const useIdeState = Boolean(ideState) && !session?.active && (!session || (ideState?.timestamp ?? 0) >= session.updatedAt);
  const activeWorkspaceName = (useIdeState ? ideState?.workspaceName : session?.workspaceName) || session?.workspaceName || ideState?.workspaceName || "";
  const activeWorkspacePath = (useIdeState ? ideState?.workspacePath : session?.workspacePath) || session?.workspacePath || ideState?.workspacePath || "";
  const activeBranch = useIdeState ? ideState?.gitBranch ?? session?.gitBranch : session?.gitBranch ?? ideState?.gitBranch;
  const activeRepoUrl = useIdeState ? ideState?.gitRepoUrl ?? session?.gitRepoUrl : session?.gitRepoUrl ?? ideState?.gitRepoUrl;
  const hidden = config.hideWorkspace || isWorkspaceNamePrivate(
    activeWorkspaceName,
    activeWorkspacePath,
    config.privateWorkspaces
  );
  const modelDisplay = config.showModel ? formatModelDisplayName(session?.modelName) : "";
  const modelProvider = detectModelProvider(session?.modelName);
  const detailsText = override?.details && override.details.trim().length > 0 ? override.details : formatWorkspaceDetails(activeWorkspaceName, activeBranch, config, hidden);
  let stateText;
  if (override?.state && override.state.trim().length > 0) {
    stateText = override.state;
  } else if (useIdeState && ideState) {
    const baseIde = ideState.fileName ? `${ideState.isEditing ? "Editing" : "Viewing"} ${ideState.fileName}` : config.idleText || "Idle";
    const suffix = modelDisplay || ideState.languageId || "";
    stateText = suffix ? `${baseIde} \u2022 ${suffix}` : baseIde;
  } else {
    const baseState = session ? formatAnimatedPhase(session, config.animationStyle, frameIndex) : config.idleText || "Idle";
    stateText = modelDisplay ? `${baseState} \u2022 ${modelDisplay}` : baseState;
  }
  const isActive = Boolean(session?.active) || Boolean(useIdeState && ideState?.isEditing);
  const largeText = modelDisplay ? `Google Antigravity \u2022 ${modelDisplay}` : "Google Antigravity";
  const assets = {};
  if (config.largeImage) {
    assets.large_image = config.largeImage;
    assets.large_text = clampDiscordText(largeText, "Google Antigravity");
  }
  const explicitSmallImage = isActive ? config.smallImageActive : config.smallImageIdle;
  const modelBadgeImage = config.showModelBadge ? resolveModelBadgeImage(modelProvider, config) : "";
  const smallImage = explicitSmallImage || modelBadgeImage;
  if (smallImage) {
    assets.small_image = smallImage;
    const smallLabel = modelDisplay || (isActive ? "Active" : config.idleText || "Idle");
    assets.small_text = clampDiscordText(smallLabel, "Antigravity");
  }
  const buttons = buildButtons(config, activeRepoUrl, hidden);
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
  if (buttons.length > 0) {
    activity.buttons = buttons;
  }
  return activity;
}

// src/daemon_core.ts
var RECONNECT_DELAYS_MS = [1e3, 2e3, 5e3, 1e4, 3e4];
var HOOK_FALLBACK_TTL_MS = 5 * 60 * 1e3;
var HOOK_FALLBACK_LEASE_ID = -1;
var LEASE_CHECK_INTERVAL_MS = 5e3;
var MAX_SESSION_AGE_MS = 60 * 60 * 1e3;
var DEFAULT_ANIMATION_INTERVAL_MS = 4500;
var DEFAULT_MIN_PUBLISH_GAP_MS = 4e3;
var MAX_RECENT_EVENTS = 15;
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
  animationIntervalMs;
  minPublishGapMs;
  buildId;
  buildTs;
  config;
  paused = false;
  sessions = /* @__PURE__ */ new Map();
  ideState = null;
  recentEvents = [];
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
  lastSetActivityAt = 0;
  currentActivity = null;
  animationFrame = 0;
  reconnectTimer = null;
  publishTimer = null;
  leaseTimer = null;
  animationTimer = null;
  stopped = false;
  restarting = false;
  constructor(options = {}) {
    this.dataDir = resolveDataDir(options.dataDir);
    this.pipePath = getControlPipePath(this.dataDir);
    this.createDiscordClient = options.createDiscordClient ?? (() => new DiscordIpcClient());
    this.onExitRequested = options.onExitRequested;
    this.leaseCheckIntervalMs = options.leaseCheckIntervalMs ?? LEASE_CHECK_INTERVAL_MS;
    this.hookFallbackTtlMs = options.hookFallbackTtlMs ?? HOOK_FALLBACK_TTL_MS;
    this.animationIntervalMs = options.animationIntervalMs ?? DEFAULT_ANIMATION_INTERVAL_MS;
    this.minPublishGapMs = options.minPublishGapMs ?? DEFAULT_MIN_PUBLISH_GAP_MS;
    const defaultBuild = getBuildInfo();
    this.buildId = options.buildId ?? defaultBuild.buildId;
    this.buildTs = options.buildTs ?? defaultBuild.buildTs;
    this.config = loadConfig(this.dataDir);
  }
  async start() {
    this.stopped = false;
    import_node_fs3.default.mkdirSync(this.dataDir, { recursive: true });
    if (process.platform !== "win32" && import_node_fs3.default.existsSync(this.pipePath)) {
      try {
        await sendControlRequest({ type: "get_status" }, this.dataDir, 150);
        throw new Error(`Presence daemon already running at ${this.pipePath}`);
      } catch (err) {
        if (err instanceof Error && err.message.startsWith("Presence daemon already")) {
          throw err;
        }
        import_node_fs3.default.rmSync(this.pipePath, { force: true });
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
    this.stopAnimationTimer();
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
    if (process.platform !== "win32" && import_node_fs3.default.existsSync(this.pipePath)) {
      import_node_fs3.default.rmSync(this.pipePath, { force: true });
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
      recentEvents: this.recentEvents,
      buildId: this.buildId,
      buildTs: this.buildTs,
      config: this.config
    };
  }
  scheduleOutdatedRestart() {
    if (!this.restarting) {
      this.restarting = true;
      const timer = setTimeout(() => {
        void this.shutdownFromZeroLeases();
      }, 25);
      timer.unref();
    }
    return { ok: false, outdated: true, error: "DAEMON_UPDATING" };
  }
  isNewerClientBuild(req) {
    if (req.type !== "hook_event" && req.type !== "ide_event" && req.type !== "register_lease" && req.type !== "heartbeat") {
      return false;
    }
    return this.buildTs > 0 && typeof req.buildTs === "number" && req.buildTs > this.buildTs;
  }
  async handleRequest(req) {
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
    this.recentEvents.push({
      hookEventName: event.hookEventName,
      toolName: event.toolName,
      timestamp: event.timestamp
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
      updatedAt: event.timestamp
    });
    this.activeConversationId = event.conversationId;
    this.pruneOldSessions(event.timestamp);
    this.touchHookFallbackLease();
    const immediate = event.hookEventName === "SessionStart" || event.hookEventName === "Stop";
    this.schedulePublish(immediate ? 50 : 400);
  }
  onIdeEvent(event) {
    this.config = loadConfig(this.dataDir);
    const gitInfo = event.workspacePath ? readGitRepoInfo(event.workspacePath, event.timestamp) : {};
    this.ideState = {
      ...event,
      gitBranch: gitInfo.branch,
      gitRepoUrl: gitInfo.repoUrl
    };
    this.touchHookFallbackLease();
    this.schedulePublish(350);
  }
  touchHookFallbackLease() {
    if (!this.hasSeenMcpLease && this.leases.size === 0) {
      this.leases.set(HOOK_FALLBACK_LEASE_ID, {
        pid: HOOK_FALLBACK_LEASE_ID,
        expiresAt: Date.now() + this.hookFallbackTtlMs,
        lastSeenAt: Date.now()
      });
    } else if (this.leases.has(HOOK_FALLBACK_LEASE_ID)) {
      this.leases.get(HOOK_FALLBACK_LEASE_ID).expiresAt = Date.now() + this.hookFallbackTtlMs;
    }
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
      this.stopAnimationTimer();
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
  stopAnimationTimer() {
    if (this.animationTimer) {
      clearInterval(this.animationTimer);
      this.animationTimer = null;
    }
  }
  syncAnimationTimer(activeSession) {
    const shouldAnimate = !this.stopped && Boolean(this.discord?.isConnected()) && this.config.enabled && !this.paused && !this.manualOverride?.state && Boolean(activeSession?.active) && this.config.animationStyle !== "none";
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
  async publishCurrentActivity() {
    if (this.stopped || !this.discord?.isConnected()) {
      this.stopAnimationTimer();
      return;
    }
    const activeSession = this.activeConversationId ? this.sessions.get(this.activeConversationId) ?? null : null;
    this.syncAnimationTimer(activeSession);
    const activity = formatActivity(
      activeSession,
      this.config,
      this.sessionStartTimestampSec,
      this.manualOverride,
      this.animationFrame,
      this.ideState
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
      this.lastError = void 0;
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
      this.lastPublishedJson = null;
      this.schedulePublish(Math.max(this.minPublishGapMs, 200));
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
