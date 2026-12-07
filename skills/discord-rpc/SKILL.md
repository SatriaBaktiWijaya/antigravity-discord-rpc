---
name: discord-rpc
description: >-
  Manage, configure, customize, and troubleshoot Discord Rich Presence for Antigravity.
  Use when the user asks to check Discord Rich Presence status, set a custom Discord
  Application ID, hide or mask workspace names for privacy, customize status or idle
  text, or pause and resume Discord activity display.
---

# Discord Rich Presence Control

Use the `antigravity_discord_rpc` MCP tools to inspect and configure how Antigravity displays activity on the user's Discord profile.

## Tools Available

- `discord_rpc_status`: Inspect connection state (`connected`, `discord_not_running`, `client_id_missing`, `paused`, `disabled`), active Rich Presence payload, session count, and config path.
- `discord_rpc_configure`: Update persisted settings (`clientId`, `hideWorkspace`, `privateWorkspaces`, `customWorkspaceLabel`, `showModel`, `showModelBadge`, `showGitBranch`, `showGetPluginButton`, `showRepoButton`, `customButtonLabel`, `customButtonUrl`, `idleText`, `animationStyle`, `largeImage`, `enabled`).
  - Supported `animationStyle` presets: `"spinner"` (default), `"kaomoji"`, `"ascii-bar"`, or `"none"`.
  - Supported auto model badges (`showModelBadge`): Gemini, Claude, ChatGPT/OpenAI, DeepSeek, Llama, Qwen, Mistral, and Grok.
- `discord_rpc_set_presence`: Temporarily override `details` / `state`, or pass `clearOverride: true` to return to automatic hook-based updates.
- `discord_rpc_pause` / `discord_rpc_resume`: Clear and pause Rich Presence or resume updates immediately.

## Common Workflows

### 1. Check Status & Troubleshoot
1. Call `discord_rpc_status`.
2. If `connectionState` is `discord_not_running`:
   - Check `lastError`. If it reports `EPERM` or `EACCES` on `discord-ipc-0`:
     - On Windows, this typically happens if Discord Desktop is running **as Administrator** while Antigravity is running as a standard user (restart Discord normally without elevation), or if executed inside a restricted terminal sandbox.
   - Otherwise, confirm the Discord Desktop app (not browser-only Discord) is open on the same machine.
   - Confirm Discord **Settings -> Activity Privacy -> Display current activity as a status message** is enabled.
   - Note that the daemon automatically retries and connects once Discord is accessible.
3. If `connectionState` is `client_id_missing`:
   - Guide the user to create an application at https://discord.com/developers/applications, copy the **Application ID** (no bot token needed), and apply it with `discord_rpc_configure`.

### 2. Configure Privacy
- To hide all project names globally: call `discord_rpc_configure` with `{ "hideWorkspace": true }`.
- To mask only specific repositories/folders: call `discord_rpc_configure` with `{ "privateWorkspaces": ["secret-project"] }` (read existing `privateWorkspaces` from `discord_rpc_status` first so existing entries are preserved).
- To display a custom generic label instead of folder names: set `customWorkspaceLabel` (pass `""` to clear).

### 3. Customizing Discord App Branding
If the user wants a custom title or uploaded Rich Presence art asset:
1. Have them create an application at https://discord.com/developers/applications (its **Name** becomes `"Playing <Name>"` on Discord).
2. Optionally upload `assets/antigravity-icon.png` (`540x540`) under **Rich Presence -> Art Assets** (for example as key `antigravity`).
3. Call `discord_rpc_configure` with `{ "clientId": "<app-id>", "largeImage": "antigravity" }` (or keep the default official URL).
