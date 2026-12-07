# Antigravity Discord Rich Presence (IDE Companion)

Companion extension for **Antigravity IDE** (and VS Code) that connects to the shared `antigravity-discord-rpc` daemon so your Discord Rich Presence continues showing your active file and language even while coding manually without invoking the agent.

## Installation in Antigravity IDE

Copy the `ide-extension/` directory (or run `install.ps1` / `install.sh` from the repository root) into your Antigravity IDE extensions folder (`~/.antigravity-ide/extensions/satriabaktiwijaya.antigravity-discord-rpc-ide-0.1.0`), then reload Antigravity IDE.

## Extension Settings

- `antigravityDiscordRpc.enabled`: Enable/disable IDE file tracking (default: `true`).
- `antigravityDiscordRpc.hideFileName`: Mask open file names while keeping language/workspace (default: `false`).
- `antigravityDiscordRpc.dataDir`: Override the shared daemon state directory (auto-detects `~/.gemini/antigravity/plugin_data/antigravity-discord-rpc`).
