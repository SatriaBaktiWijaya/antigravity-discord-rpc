import * as vscode from "vscode";
import { getBuildInfo } from "../../src/config.js";
import { ensureDaemonAndSend, sendControlRequest } from "../../src/control_ipc.js";
import { buildIdeEvent, resolveDaemonPath, resolveIdeDataDir } from "./ide_mapper.js";

const HEARTBEAT_INTERVAL_MS = 15_000;
const EDIT_DEBOUNCE_MS = 750;

interface ExtensionConfig {
  enabled: boolean;
  hideFileName: boolean;
  dataDir: string;
}

function readExtensionConfig(): ExtensionConfig {
  const cfg = vscode.workspace.getConfiguration("antigravityDiscordRpc");
  return {
    enabled: cfg.get<boolean>("enabled", true),
    hideFileName: cfg.get<boolean>("hideFileName", false),
    dataDir: cfg.get<string>("dataDir", ""),
  };
}

function getWorkspacePathForEditor(editor?: vscode.TextEditor): string {
  if (editor) {
    const folder = vscode.workspace.getWorkspaceFolder(editor.document.uri);
    if (folder) {
      return folder.uri.fsPath;
    }
  }
  return vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? "";
}

let activeContextRoot = "";
let heartbeatTimer: NodeJS.Timeout | null = null;
let editDebounceTimer: NodeJS.Timeout | null = null;
let leaseRegistered = false;

async function syncLeaseAndEditor(isEditing: boolean): Promise<void> {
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
        600,
      ).catch(() => undefined);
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
          buildTs,
        },
        daemonPath,
        dataDir,
        1500,
      );
      leaseRegistered = true;
    }

    const editor = vscode.window.activeTextEditor;
    const isRealFile = editor && editor.document.uri.scheme === "file";
    const event = buildIdeEvent({
      workspacePath: getWorkspacePathForEditor(editor),
      filePath: isRealFile ? editor.document.uri.fsPath : undefined,
      languageId: isRealFile ? editor.document.languageId : undefined,
      isEditing,
      hideFileName: extCfg.hideFileName,
    });

    await ensureDaemonAndSend(
      { type: "ide_event", event, buildId, buildTs },
      daemonPath,
      dataDir,
      1000,
    );
  } catch {
    // Never interrupt IDE editing if daemon IPC is temporarily unavailable.
  }
}

export function activate(context: vscode.ExtensionContext): void {
  activeContextRoot = context.extensionPath;

  const toggleCmd = vscode.commands.registerCommand(
    "antigravityDiscordRpc.toggle",
    async () => {
      const cfg = vscode.workspace.getConfiguration("antigravityDiscordRpc");
      const current = cfg.get<boolean>("enabled", true);
      await cfg.update("enabled", !current, vscode.ConfigurationTarget.Global);
      void vscode.window.showInformationMessage(
        `Antigravity Discord RPC IDE tracking ${!current ? "enabled" : "disabled"}.`,
      );
    },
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
      1000,
    ).catch(() => undefined);
  }, HEARTBEAT_INTERVAL_MS);
  heartbeatTimer.unref();

  context.subscriptions.push(
    toggleCmd,
    onEditorChange,
    onDocChange,
    onWindowState,
    onConfigChange,
  );

  void syncLeaseAndEditor(false);
}

export async function deactivate(): Promise<void> {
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
    500,
  ).catch(() => undefined);
}
