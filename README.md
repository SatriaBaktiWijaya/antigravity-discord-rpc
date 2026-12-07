# Antigravity Discord RPC

An Antigravity plugin that displays your active workspace and agent activity as **Discord Rich Presence** on your Discord profile.

> **Status:** Initial repository scaffold (`v0.1.0`). Implementation of the MCP server, lifecycle hooks, and skill is in progress.

## Planned Architecture

- **`plugin.json`** — Plugin manifest and metadata.
- **`mcp_config.json`** — Local Stdio MCP server maintaining a persistent IPC connection to the local Discord desktop client and exposing Rich Presence control tools.
- **`hooks.json`** — Antigravity lifecycle hooks (`SessionStart`, `PreInvocation`, `PreToolUse`, `PostToolUse`, `Stop`) to automatically update Rich Presence when the agent starts, runs tools, or finishes a turn.
- **`skills/`** — Skill instructions for configuring your Discord Application ID, privacy toggles (e.g. hiding workspace names), and manual presence overrides.

## Prerequisites (Planned)

- [Discord Desktop Client](https://discord.com/download) running locally (IPC socket/pipe).
- A Discord Application created in the [Discord Developer Portal](https://discord.com/developers/applications) for the Client ID and Rich Presence assets.
- Node.js (for the local RPC bridge and MCP server).

## License

TBD
