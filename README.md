# Antigravity Discord RPC

An Antigravity plugin that displays your active Antigravity workspace and agent activity as **Discord Rich Presence** on your Discord profile—across **Antigravity 2.0**, **Antigravity IDE**, and **Antigravity CLI**.

## Features

- **Automatic Agent Phase Tracking (`hooks.json`):** Updates Discord as Antigravity transitions between `Thinking...`, `Planning...`, `Reading & researching`, `Editing code`, `Running command`, `Orchestrating agents`, and `Idle`—with rate-safe ASCII spinner animations while active.
- **Zero-Config Default Branding:** Ships with a public default Discord Application ID, a Discord mark plugin icon (`assets/logo.svg`), the official Google Antigravity brand mark (`assets/antigravity-icon.png`), and automatic corner badges for **Gemini**, **Claude**, **ChatGPT/OpenAI**, **DeepSeek**, **Llama**, **Qwen**, **Mistral**, and **Grok** (`assets/models/`).
- **Git Branch & Optional Link Buttons:** Reads active `.git/HEAD` branch cleanly (e.g., `Working on Discord Plugin (main)`), and supports optional `View Repo` / `Get Plugin` Discord buttons when opted in.
- **Antigravity IDE Companion Extension (`ide-extension/`):** Optional VS Code extension for Antigravity IDE that reports active file and language (`Editing daemon_core.ts`) to the shared daemon whenever the agent is idle.
- **Privacy First:** Never forwards or stores user prompts (`lastUserInput`) or tool/command arguments (`toolCall.args`). Includes `hideWorkspace`, `privateWorkspaces`, and `customWorkspaceLabel` options.
- **Persistent Multi-Window Coordinator:** A singleton background daemon keeps your Discord IPC connection alive across idle turns and multi-window sessions, clearing Discord Rich Presence automatically when Antigravity exits.
- **MCP Controls & Skill (`mcp_config.json`, `skills/discord-rpc/`):** Inspect status, configure privacy, override text, or pause/resume right from chat.

## Prerequisites

- **Discord Desktop** running locally (not browser-only Discord) with **Activity Privacy -> Share my activity** enabled.
- **Node.js 20+** available on `PATH`.

## Included MCP Tools (`antigravity_discord_rpc`)

- `discord_rpc_status` — Inspect live connection state, active payload, and recent hook trace.
- `discord_rpc_configure` — Update privacy, model display, Git branch, button links, animation style, or custom `clientId`.
- `discord_rpc_set_presence` — Temporarily override Rich Presence text or clear back to automatic tracking.
- `discord_rpc_pause` / `discord_rpc_resume` — Clear/pause or resume Rich Presence updates.

## Installation

### Quick Install via Antigravity Chat (Easiest)

Paste this prompt directly into an **Antigravity** chat—your agent will download and register the plugin (and companion Antigravity IDE extension if installed) automatically:

```text
Install the Discord Rich Presence plugin from https://github.com/SatriaBaktiWijaya/antigravity-discord-rpc into my Antigravity plugins folder (using install.ps1 on Windows or install.sh on macOS/Linux, or git clone to ~/.gemini/config/plugins/antigravity-discord-rpc), verify the files, and give me the plugin customization link.
```

Then open a **new chat** (or restart Antigravity) with **Discord Desktop** running!

### Option A: One-Line Terminal Install / Update

Because `dist/*.cjs` bundles are pre-built with zero external runtime dependencies, no `npm install` is required:

**Windows (PowerShell):**

```powershell
irm https://raw.githubusercontent.com/SatriaBaktiWijaya/antigravity-discord-rpc/main/install.ps1 | iex
```

**macOS / Linux:**

```bash
curl -fsSL https://raw.githubusercontent.com/SatriaBaktiWijaya/antigravity-discord-rpc/main/install.sh | bash
```

### Option B: Manual Git Clone

```bash
git clone https://github.com/SatriaBaktiWijaya/antigravity-discord-rpc.git ~/.gemini/config/plugins/antigravity-discord-rpc
```

### Option C: Register an existing local checkout via `plugins.json`

Add the parent folder to `~/.gemini/config/plugins.json`:

```json
{
  "entries": [
    {
      "path": "E:/Coding",
      "include_only": ["Discord Plugin"]
    }
  ]
}
```

## Configuration

Settings can be updated in chat via the `discord_rpc_configure` MCP tool (or by editing `config.json` inside the plugin's persistent `PLUGIN_DATA` directory, defaulting to `~/.gemini/antigravity-discord-rpc/config.json`):

| Field | Default | Description |
| :--- | :--- | :--- |
| `clientId` | `1579529336346771537` | Discord Application ID (overridable via `ANTIGRAVITY_DISCORD_CLIENT_ID`) |
| `enabled` | `true` | Enable or disable Rich Presence |
| `hideWorkspace` | `false` | Mask all workspace names as `"Coding in Antigravity"` |
| `privateWorkspaces` | `[]` | Specific folder names or paths to mask |
| `customWorkspaceLabel` | `""` | Custom first-line details label |
| `showModel` | `true` | Display the active AI model name directly on the card and tooltip when non-`auto` |
| `showModelBadge` | `true` | Automatically display a corner badge for Gemini, Claude, ChatGPT, DeepSeek, Llama, Qwen, Mistral, or Grok |
| `showGitBranch` | `true` | Show the active Git branch beside the workspace name (hidden when workspace is private) |
| `showGetPluginButton` | `false` | Show an optional `"Get Plugin"` button on your Discord card |
| `showRepoButton` | `false` | Show an optional `"View Repo"` button for public GitHub/GitLab/Bitbucket/Codeberg origins |
| `customButtonLabel` | `""` | Optional custom Discord button label |
| `customButtonUrl` | `""` | Optional custom Discord button `https://` URL |
| `idleText` | `"Idle"` | Status shown after a turn finishes (`Stop` hook) |
| `animationStyle` | `"spinner"` | Active phase ASCII animation preset (`"spinner"`, `"kaomoji"`, `"ascii-bar"`, `"none"`) |
| `largeImage` | Official `antigravity.google` PNG URL | HTTPS image URL or Discord Developer Portal asset key |

### Using Your Own Discord Application (Optional)

1. Open the [Discord Developer Portal](https://discord.com/developers/applications) and click **New Application** (the application name is shown after `Playing ...`).
2. Under **General Information**, upload `assets/antigravity-icon.png` (`540x540`) as the **App Icon** and copy the **Application ID** (no bot token needed).
3. *(Optional)* Under **Rich Presence -> Art Assets**, upload `assets/antigravity-icon.png` (`540x540`) as `antigravity`.
4. Ask Antigravity to run `discord_rpc_configure` with your `clientId` (and `largeImage: "antigravity"` if uploaded).

## Development

```bash
npm install
npm run typecheck
npm run build
npm test
```

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) for development setup, build/bundle conventions, privacy guidelines, and PR checklists.

## License

[MIT](LICENSE)

