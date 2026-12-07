import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { loadConfig, resolveConfigPath, resolveDataDir } from "./config.js";
import { ensureDaemonAndSend } from "./control_ipc.js";
import type { ControlRequest, ControlResponse, PartialPluginConfig } from "./types.js";

export interface McpServerDeps {
  daemonPath: string;
  dataDir?: string;
  sendControl?: (req: ControlRequest) => Promise<ControlResponse>;
}

function formatJsonResult(payload: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}

/**
 * Creates the Antigravity Discord Rich Presence MCP server and registers its control tools.
 */
export function createDiscordRpcMcpServer(deps: McpServerDeps): McpServer {
  const dataDir = resolveDataDir(deps.dataDir);
  const sendControl =
    deps.sendControl ??
    ((req: ControlRequest) =>
      ensureDaemonAndSend(req, deps.daemonPath, dataDir, 2000));

  const server = new McpServer({
    name: "antigravity_discord_rpc",
    version: "0.1.0",
  });

  server.registerTool(
    "discord_rpc_status",
    {
      title: "Discord Rich Presence Status",
      description:
        "Inspect the current Discord Rich Presence connection state, active displayed activity, and configuration.",
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async () => {
      try {
        const res = await sendControl({ type: "get_status" });
        return formatJsonResult({
          ...(res.status ?? {}),
          configPath: resolveConfigPath(dataDir),
        });
      } catch (err) {
        return formatJsonResult({
          connectionState: "daemon_unreachable",
          error: err instanceof Error ? err.message : String(err),
          config: loadConfig(dataDir),
          configPath: resolveConfigPath(dataDir),
        });
      }
    },
  );

  server.registerTool(
    "discord_rpc_configure",
    {
      title: "Configure Discord Rich Presence",
      description:
        "Update Discord Rich Presence settings such as clientId, privacy toggles (hideWorkspace, privateWorkspaces), customWorkspaceLabel, showModel, idleText, or largeImage.",
      inputSchema: {
        clientId: z
          .string()
          .optional()
          .describe("Discord Application Client ID (empty string resets to default)"),
        enabled: z
          .boolean()
          .optional()
          .describe("Enable or disable Discord Rich Presence globally"),
        hideWorkspace: z
          .boolean()
          .optional()
          .describe("Hide all workspace folder names on Discord"),
        customWorkspaceLabel: z
          .string()
          .optional()
          .describe("Custom details label replacing the workspace name"),
        showModel: z
          .boolean()
          .optional()
          .describe("Show active AI model name on the Rich Presence card and tooltip"),
        showModelBadge: z
          .boolean()
          .optional()
          .describe(
            "Show model family corner badge (Gemini, Claude, ChatGPT, DeepSeek, Llama, Qwen, Mistral, Grok)",
          ),
        showGitBranch: z
          .boolean()
          .optional()
          .describe("Show active Git branch beside workspace name when not private"),
        showGetPluginButton: z
          .boolean()
          .optional()
          .describe("Show an optional 'Get Plugin' link button on the Discord card"),
        showRepoButton: z
          .boolean()
          .optional()
          .describe("Show an optional 'View Repo' button for public GitHub/GitLab/Bitbucket repos"),
        customButtonLabel: z
          .string()
          .optional()
          .describe("Optional custom button label (max 32 chars)"),
        customButtonUrl: z
          .string()
          .optional()
          .describe("Optional custom button https:// URL"),
        privateWorkspaces: z
          .array(z.string())
          .optional()
          .describe("Workspace folder names or paths to mask as private"),
        idleText: z
          .string()
          .optional()
          .describe("Status text shown when the agent is idle"),
        animationStyle: z
          .enum(["spinner", "kaomoji", "ascii-bar", "none"])
          .optional()
          .describe("ASCII animation style for active Thinking/Planning/Tool phases"),
        largeImage: z
          .string()
          .optional()
          .describe("Discord Rich Presence large_image URL or Developer Portal asset key"),
      },
      annotations: {
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args) => {
      const patch: PartialPluginConfig = {};
      if (args.clientId !== undefined) patch.clientId = args.clientId;
      if (args.enabled !== undefined) patch.enabled = args.enabled;
      if (args.hideWorkspace !== undefined) patch.hideWorkspace = args.hideWorkspace;
      if (args.customWorkspaceLabel !== undefined)
        patch.customWorkspaceLabel = args.customWorkspaceLabel;
      if (args.showModel !== undefined) patch.showModel = args.showModel;
      if (args.showModelBadge !== undefined) patch.showModelBadge = args.showModelBadge;
      if (args.showGitBranch !== undefined) patch.showGitBranch = args.showGitBranch;
      if (args.showGetPluginButton !== undefined)
        patch.showGetPluginButton = args.showGetPluginButton;
      if (args.showRepoButton !== undefined) patch.showRepoButton = args.showRepoButton;
      if (args.customButtonLabel !== undefined)
        patch.customButtonLabel = args.customButtonLabel;
      if (args.customButtonUrl !== undefined)
        patch.customButtonUrl = args.customButtonUrl;
      if (args.privateWorkspaces !== undefined)
        patch.privateWorkspaces = args.privateWorkspaces;
      if (args.idleText !== undefined) patch.idleText = args.idleText;
      if (args.animationStyle !== undefined) patch.animationStyle = args.animationStyle;
      if (args.largeImage !== undefined) patch.largeImage = args.largeImage;

      const res = await sendControl({ type: "configure", patch });
      return formatJsonResult(res);
    },
  );

  server.registerTool(
    "discord_rpc_set_presence",
    {
      title: "Override Discord Rich Presence Text",
      description:
        "Temporarily override the Rich Presence details/state text, or clear the override to resume automatic hook tracking.",
      inputSchema: {
        details: z
          .string()
          .optional()
          .describe("First line text (e.g. 'Building a Discord plugin')"),
        state: z
          .string()
          .optional()
          .describe("Second line text (e.g. 'Pair programming')"),
        clearOverride: z
          .boolean()
          .optional()
          .describe("Set true to return to automatic workspace and hook phase tracking"),
      },
      annotations: {
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args) => {
      const override = args.clearOverride
        ? null
        : {
            details: args.details,
            state: args.state,
          };
      const res = await sendControl({ type: "set_override", override });
      return formatJsonResult(res);
    },
  );

  server.registerTool(
    "discord_rpc_pause",
    {
      title: "Pause Discord Rich Presence",
      description:
        "Pause Discord Rich Presence and clear the current activity from your Discord profile.",
      annotations: {
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async () => {
      const res = await sendControl({ type: "pause" });
      return formatJsonResult(res);
    },
  );

  server.registerTool(
    "discord_rpc_resume",
    {
      title: "Resume Discord Rich Presence",
      description:
        "Resume Discord Rich Presence updates and reconnect to the Discord desktop client.",
      annotations: {
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async () => {
      const res = await sendControl({ type: "resume" });
      return formatJsonResult(res);
    },
  );

  return server;
}
