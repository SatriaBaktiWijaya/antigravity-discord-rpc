"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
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
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// ide-extension/src/extension.ts
var extension_exports = {};
__export(extension_exports, {
  activate: () => activate,
  deactivate: () => deactivate
});
module.exports = __toCommonJS(extension_exports);
var vscode = __toESM(require("vscode"));

// src/config.ts
function getBuildInfo() {
  const buildId = true ? "0.1.0-33aec06c" : "dev";
  const buildTs = true ? 1796664376814 : 0;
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

// src/control_ipc.ts
var import_node_child_process = require("node:child_process");
var import_node_crypto = __toESM(require("node:crypto"), 1);
var import_node_fs = __toESM(require("node:fs"), 1);
var import_node_net = __toESM(require("node:net"), 1);
var import_node_path = __toESM(require("node:path"), 1);
function getControlPipePath(dataDir, platform = process.platform) {
  const hash = import_node_crypto.default.createHash("sha256").update(import_node_path.default.resolve(dataDir)).digest("hex").slice(0, 12);
  if (platform === "win32") {
    return `\\\\.\\pipe\\antigravity-discord-rpc-${hash}`;
  }
  return import_node_path.default.posix.join(dataDir, "control.sock");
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

// ide-extension/src/ide_mapper.ts
var import_node_fs2 = __toESM(require("node:fs"));
var import_node_os = __toESM(require("node:os"));
var import_node_path2 = __toESM(require("node:path"));
var LANGUAGE_LABELS = {
  typescript: "TypeScript",
  typescriptreact: "TypeScript React",
  javascript: "JavaScript",
  javascriptreact: "React JSX",
  python: "Python",
  rust: "Rust",
  go: "Go",
  java: "Java",
  c: "C",
  cpp: "C++",
  csharp: "C#",
  html: "HTML",
  css: "CSS",
  scss: "SCSS",
  json: "JSON",
  jsonc: "JSONC",
  markdown: "Markdown",
  yaml: "YAML",
  toml: "TOML",
  shellscript: "Shell",
  powershell: "PowerShell",
  sql: "SQL",
  dart: "Dart",
  kotlin: "Kotlin",
  swift: "Swift",
  php: "PHP",
  ruby: "Ruby",
  plaintext: "Text"
};
var PLUGIN_DIR_CANDIDATES = ["discord-rpc", "antigravity-discord-rpc"];
function resolveIdeDataDir(explicitDir, homeDir = import_node_os.default.homedir(), existsSync = import_node_fs2.default.existsSync) {
  const explicit = [
    explicitDir,
    process.env.ANTIGRAVITY_DISCORD_DATA_DIR,
    process.env.PLUGIN_DATA
  ].find((item) => item && item.trim().length > 0);
  if (explicit) {
    return import_node_path2.default.resolve(explicit.trim());
  }
  for (const name of PLUGIN_DIR_CANDIDATES) {
    const pluginDataDir = import_node_path2.default.join(homeDir, ".gemini", "antigravity", "plugin_data", name);
    const installedPluginDir = import_node_path2.default.join(homeDir, ".gemini", "config", "plugins", name);
    if (existsSync(pluginDataDir) || existsSync(installedPluginDir)) {
      return pluginDataDir;
    }
  }
  return import_node_path2.default.join(homeDir, ".gemini", "antigravity-discord-rpc");
}
function resolveDaemonPath(extensionRoot, homeDir = import_node_os.default.homedir(), existsSync = import_node_fs2.default.existsSync) {
  for (const name of PLUGIN_DIR_CANDIDATES) {
    const pluginDaemon = import_node_path2.default.join(
      homeDir,
      ".gemini",
      "config",
      "plugins",
      name,
      "dist",
      "daemon.cjs"
    );
    if (existsSync(pluginDaemon)) {
      return pluginDaemon;
    }
  }
  return import_node_path2.default.join(extensionRoot, "dist", "daemon.cjs");
}
function formatLanguageLabel(languageId) {
  if (!languageId) {
    return void 0;
  }
  const normalized = languageId.trim().toLowerCase();
  if (!normalized) {
    return void 0;
  }
  return LANGUAGE_LABELS[normalized] ?? normalized.charAt(0).toUpperCase() + normalized.slice(1);
}
function buildIdeEvent(input) {
  const wsPath = (input.workspacePath ?? "").trim();
  const cleanedWs = wsPath.replace(/[\\/]+$/, "");
  const wsName = cleanedWs ? import_node_path2.default.basename(cleanedWs) || cleanedWs : "";
  const fileName = !input.hideFileName && input.filePath && input.filePath.trim().length > 0 ? import_node_path2.default.basename(input.filePath.trim()) : void 0;
  return {
    workspacePath: wsPath,
    workspaceName: wsName,
    fileName,
    languageId: formatLanguageLabel(input.languageId),
    isEditing: input.isEditing,
    timestamp: input.timestamp ?? Date.now()
  };
}

// ide-extension/src/extension.ts
var HEARTBEAT_INTERVAL_MS = 15e3;
var EDIT_DEBOUNCE_MS = 750;
function readExtensionConfig() {
  const cfg = vscode.workspace.getConfiguration("antigravityDiscordRpc");
  return {
    enabled: cfg.get("enabled", true),
    hideFileName: cfg.get("hideFileName", false),
    dataDir: cfg.get("dataDir", "")
  };
}
function getWorkspacePathForEditor(editor) {
  if (editor) {
    const folder = vscode.workspace.getWorkspaceFolder(editor.document.uri);
    if (folder) {
      return folder.uri.fsPath;
    }
  }
  return vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? "";
}
var activeContextRoot = "";
var heartbeatTimer = null;
var editDebounceTimer = null;
var leaseRegistered = false;
async function syncLeaseAndEditor(isEditing) {
  const extCfg = readExtensionConfig();
  const dataDir = resolveIdeDataDir(extCfg.dataDir);
  const daemonPath = resolveDaemonPath(activeContextRoot);
  const { buildId, buildTs } = getBuildInfo();
  if (!extCfg.enabled) {
    if (leaseRegistered) {
      leaseRegistered = false;
      await sendControlRequest(
        { type: "unregister_lease", pid: process.pid },
        dataDir,
        600
      ).catch(() => void 0);
    }
    return;
  }
  try {
    if (!leaseRegistered) {
      await ensureDaemonAndSend(
        {
          type: "register_lease",
          pid: process.pid,
          ppid: process.ppid,
          buildId,
          buildTs
        },
        daemonPath,
        dataDir,
        1500
      );
      leaseRegistered = true;
    }
    const editor = vscode.window.activeTextEditor;
    const isRealFile = editor && editor.document.uri.scheme === "file";
    const event = buildIdeEvent({
      workspacePath: getWorkspacePathForEditor(editor),
      filePath: isRealFile ? editor.document.uri.fsPath : void 0,
      languageId: isRealFile ? editor.document.languageId : void 0,
      isEditing,
      hideFileName: extCfg.hideFileName
    });
    await ensureDaemonAndSend(
      { type: "ide_event", event, buildId, buildTs },
      daemonPath,
      dataDir,
      1e3
    );
  } catch {
  }
}
function activate(context) {
  activeContextRoot = context.extensionPath;
  const toggleCmd = vscode.commands.registerCommand(
    "antigravityDiscordRpc.toggle",
    async () => {
      const cfg = vscode.workspace.getConfiguration("antigravityDiscordRpc");
      const current = cfg.get("enabled", true);
      await cfg.update("enabled", !current, vscode.ConfigurationTarget.Global);
      void vscode.window.showInformationMessage(
        `Antigravity Discord RPC IDE tracking ${!current ? "enabled" : "disabled"}.`
      );
    }
  );
  const onEditorChange = vscode.window.onDidChangeActiveTextEditor(() => {
    void syncLeaseAndEditor(false);
  });
  const onDocChange = vscode.workspace.onDidChangeTextDocument((ev) => {
    const active = vscode.window.activeTextEditor;
    if (!active || ev.document !== active.document || ev.document.uri.scheme !== "file") {
      return;
    }
    if (editDebounceTimer) {
      clearTimeout(editDebounceTimer);
    }
    editDebounceTimer = setTimeout(() => {
      editDebounceTimer = null;
      void syncLeaseAndEditor(true);
    }, EDIT_DEBOUNCE_MS);
  });
  const onWindowState = vscode.window.onDidChangeWindowState((state) => {
    if (state.focused) {
      void syncLeaseAndEditor(false);
    }
  });
  const onConfigChange = vscode.workspace.onDidChangeConfiguration((ev) => {
    if (ev.affectsConfiguration("antigravityDiscordRpc")) {
      void syncLeaseAndEditor(false);
    }
  });
  heartbeatTimer = setInterval(() => {
    const extCfg = readExtensionConfig();
    if (!extCfg.enabled) {
      return;
    }
    const dataDir = resolveIdeDataDir(extCfg.dataDir);
    const daemonPath = resolveDaemonPath(activeContextRoot);
    const { buildId, buildTs } = getBuildInfo();
    void ensureDaemonAndSend(
      { type: "heartbeat", pid: process.pid, buildId, buildTs },
      daemonPath,
      dataDir,
      1e3
    ).catch(() => void 0);
  }, HEARTBEAT_INTERVAL_MS);
  heartbeatTimer.unref();
  context.subscriptions.push(
    toggleCmd,
    onEditorChange,
    onDocChange,
    onWindowState,
    onConfigChange
  );
  void syncLeaseAndEditor(false);
}
async function deactivate() {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
  if (editDebounceTimer) {
    clearTimeout(editDebounceTimer);
    editDebounceTimer = null;
  }
  if (!leaseRegistered) {
    return;
  }
  leaseRegistered = false;
  const extCfg = readExtensionConfig();
  const dataDir = resolveIdeDataDir(extCfg.dataDir);
  await sendControlRequest(
    { type: "unregister_lease", pid: process.pid },
    dataDir,
    500
  ).catch(() => void 0);
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  activate,
  deactivate
});
