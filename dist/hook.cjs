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

// src/hook.ts
var import_node_path4 = __toESM(require("node:path"), 1);

// src/config.ts
var import_node_os = __toESM(require("node:os"), 1);
var import_node_path = __toESM(require("node:path"), 1);
function getBuildInfo() {
  const buildId = true ? "0.1.0-83be2b31" : "dev";
  const buildTs = true ? 1796664080377 : 0;
  return { buildId, buildTs };
}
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

// src/control_ipc.ts
var import_node_child_process = require("node:child_process");
var import_node_crypto = __toESM(require("node:crypto"), 1);
var import_node_fs = __toESM(require("node:fs"), 1);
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
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
function isConnectRefusedOrMissing(err) {
  if (!(err instanceof Error)) {
    return false;
  }
  const code = err.code;
  return code === "ENOENT" || code === "ECONNREFUSED";
}
function spawnDetachedDaemon(daemonPath, dataDir) {
  import_node_fs.default.mkdirSync(dataDir, { recursive: true });
  const child = (0, import_node_child_process.spawn)(process.execPath, [daemonPath], {
    detached: true,
    stdio: "ignore",
    windowsHide: true,
    env: {
      ...process.env,
      ANTIGRAVITY_DISCORD_DATA_DIR: dataDir
    }
  });
  child.unref();
}
async function ensureDaemonAndSend(req, daemonPath, dataDir, timeoutMs = 1500) {
  let outdatedRetries = 0;
  try {
    const res = await sendControlRequest(req, dataDir, Math.min(timeoutMs, 400));
    if (!res.outdated) {
      return res;
    }
    outdatedRetries = 1;
    await sleep(90);
  } catch (err) {
    if (!isConnectRefusedOrMissing(err)) {
      throw err;
    }
  }
  if (outdatedRetries === 0) {
    spawnDetachedDaemon(daemonPath, dataDir);
  }
  const deadline = Date.now() + timeoutMs;
  let lastError;
  let spawnedAfterOutdated = outdatedRetries === 0;
  while (Date.now() < deadline) {
    await sleep(40);
    const remaining = Math.max(100, deadline - Date.now());
    try {
      const res = await sendControlRequest(req, dataDir, remaining);
      if (res.outdated) {
        await sleep(80);
        continue;
      }
      return res;
    } catch (err) {
      lastError = err;
      if (!isConnectRefusedOrMissing(err)) {
        throw err;
      }
      if (!spawnedAfterOutdated) {
        spawnDetachedDaemon(daemonPath, dataDir);
        spawnedAfterOutdated = true;
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Timed out waiting for presence daemon startup");
}

// src/tool_mapper.ts
var import_node_path3 = __toESM(require("node:path"), 1);
var VALID_HOOK_EVENTS = /* @__PURE__ */ new Set([
  "SessionStart",
  "PreInvocation",
  "PreToolUse",
  "PostToolUse",
  "PostInvocation",
  "Stop"
]);
function extractWorkspaceName(workspacePath) {
  const cleaned = workspacePath.trim().replace(/[\\/]+$/, "");
  if (!cleaned) {
    return "";
  }
  return import_node_path3.default.basename(cleaned) || cleaned;
}
function sanitizeHookInput(raw, now = Date.now()) {
  if (!raw.hookEventName || !VALID_HOOK_EVENTS.has(raw.hookEventName)) {
    return null;
  }
  const workspacePath = (Array.isArray(raw.workspacePaths) && typeof raw.workspacePaths[0] === "string" ? raw.workspacePaths[0] : raw.cwd) ?? "";
  const conversationId = typeof raw.conversationId === "string" && raw.conversationId.trim().length > 0 ? raw.conversationId.trim() : "default";
  return {
    conversationId,
    workspacePath: workspacePath.trim(),
    workspaceName: extractWorkspaceName(workspacePath),
    modelName: typeof raw.modelName === "string" ? raw.modelName.trim() : "",
    hookEventName: raw.hookEventName,
    toolName: raw.toolCall && typeof raw.toolCall.name === "string" ? raw.toolCall.name.trim() : void 0,
    hasError: Boolean(raw.error),
    timestamp: now
  };
}

// src/hook.ts
function readStdin(timeoutMs = 1e3) {
  return new Promise((resolve) => {
    let data = "";
    let finished = false;
    const done = () => {
      if (finished) {
        return;
      }
      finished = true;
      clearTimeout(timer);
      process.stdin.removeAllListeners();
      resolve(data);
    };
    const timer = setTimeout(done, timeoutMs);
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => {
      data += chunk;
    });
    process.stdin.on("end", done);
    process.stdin.on("error", done);
  });
}
function formatHookStdout(eventName) {
  if (eventName === "Stop") {
    return '{"decision":"allow"}\n';
  }
  return "{}\n";
}
async function main() {
  let hookEventName;
  try {
    const rawText = await readStdin();
    if (rawText.trim().length > 0) {
      const parsed = JSON.parse(rawText);
      const sanitized = sanitizeHookInput(parsed);
      if (sanitized) {
        hookEventName = sanitized.hookEventName;
        const daemonPath = import_node_path4.default.resolve(__dirname, "daemon.cjs");
        const dataDir = resolveDataDir();
        const { buildId, buildTs } = getBuildInfo();
        await ensureDaemonAndSend(
          { type: "hook_event", event: sanitized, buildId, buildTs },
          daemonPath,
          dataDir,
          1500
        );
      }
    }
  } catch (err) {
    if (process.env.ANTIGRAVITY_DISCORD_DEBUG === "1") {
      console.error("[antigravity-discord-rpc hook]", err);
    }
  } finally {
    process.stdout.write(formatHookStdout(hookEventName));
  }
}
void main();
