# Contributing to Antigravity Discord RPC

Thanks for helping improve **Antigravity Discord RPC**! Whether you want to add a new AI model provider badge, improve animations, or refine the Antigravity IDE companion extension, this guide covers everything you need to get started.

## Repository Structure

```text
├── plugin.json                # Antigravity plugin manifest (Marketplace schema)
├── mcp_config.json            # Stdio MCP server definition
├── hooks.json                 # Antigravity lifecycle hooks
├── skills/discord-rpc/        # Agent skill instructions
├── assets/                    # Plugin icon (logo.svg), Antigravity mark, & 512x512 model badges
├── src/                       # Core TypeScript sources (daemon, hook, MCP server, IPC, Git, mapper)
├── ide-extension/             # Companion Antigravity IDE (VS Code) extension + VSIX output
├── scripts/build_vsix.mjs     # Cross-platform VSIX packager
├── test/                      # Unit & integration tests (node:test)
├── dist/                      # Pre-built standalone CJS bundles committed for zero-install users
├── install.ps1 / install.sh   # One-line user installers
└── .github/workflows/ci.yml   # CI matrix (Ubuntu, Windows, macOS on Node 20 & 22)
```

## Development Setup

### Prerequisites

- **Node.js 20+** and **npm**
- **Git**
- **Discord Desktop** (only needed for live end-to-end verification; unit and integration tests use mock IPC pipes)

### Setup & Verification

```bash
git clone https://github.com/SatriaBaktiWijaya/antigravity-discord-rpc.git
cd antigravity-discord-rpc
npm install
npm run typecheck
npm run build
npm test
```

What `npm run build` produces:
- `dist/mcp_entry.cjs`, `dist/daemon.cjs`, `dist/hook.cjs` (bundled with `buildId` and `buildTs`)
- `ide-extension/dist/extension.cjs` and `ide-extension/dist/daemon.cjs`
- `ide-extension/antigravity-discord-rpc-ide-0.1.0.vsix`

## Testing Locally in Antigravity

1. Copy the built plugin assets (`plugin.json`, `mcp_config.json`, `hooks.json`, `README.md`, `LICENSE`, `assets/`, `dist/`, `skills/`) to `~/.gemini/config/plugins/antigravity-discord-rpc`, or run `install.ps1` / `install.sh` from your local checkout.
2. When you rebuild and sync updated `dist/*.cjs` files, running `hook.cjs` or `mcp_entry.cjs` with a newer `buildTs` automatically triggers the running daemon to restart cleanly.
3. To test the companion IDE extension in Antigravity IDE:

```bash
antigravity-ide --install-extension ./ide-extension/antigravity-discord-rpc-ide-0.1.0.vsix --force
```

## Contributor Guidelines

### 1. Commit Rebuilt Bundles
End users install this repository directly without running `npm install` or `npm run build`. Whenever you modify files under `src/`, `ide-extension/src/`, or `package.json`, run `npm run build` and include the updated `dist/*.cjs` and `ide-extension/` artifacts in your commit.

### 2. Preserve Privacy & Fail-Open Guarantees
- **Never** log, store, or transmit `lastUserInput`, `toolCall.args`, credentials, or embedded Git remote tokens.
- Respect `hideWorkspace` and `privateWorkspaces` in every new display field (including Git branches and repository URLs).
- `src/hook.ts` must always fail open (exit `0` with valid JSON on `stdout`) so hooks never interrupt the user's Antigravity loop.
- Avoid adding `PreToolUse` to `hooks.json` unless strictly gated, as missing or incorrect `decision` fields can block tool execution or override permission prompts.

### 3. Adding a New AI Model Provider Badge
1. Add a `512×512` PNG badge with generous circular-safe padding (`~96px` margin on `512×512`) under `assets/models/<provider>.png`.
2. Add the provider to `ModelProvider`, `PluginConfig`, `DEFAULT_MODEL_BADGES`, and `normalizeConfig` in `src/types.ts` and `src/config.ts`.
3. Add detection keywords and display formatting in `src/tool_mapper.ts`.
4. Add unit tests in `test/git_and_ide.test.ts` (or `test/tool_mapper.test.ts`).

### 4. Antigravity Marketplace Compatibility
- Keep `plugin.json` valid against `https://antigravity.google/schemas/v1/plugin.json`.
- Do not prefix `plugin.json`'s `name` or `displayName` with `"Antigravity"`, `"Gemini"`, `"Claude"`, or `"Cursor"`.
- Keep `repository` as a string URL and `logo` pointing to a bundled `1:1` square asset (`>= 128×128`).

## Submitting a Pull Request

1. Create a feature branch (`feat/...` or `fix/...`).
2. Ensure all checks pass locally:
   - `npm run typecheck`
   - `npm run build`
   - `npm test`
3. Open a Pull Request targeting `main` describing what changed and how it was tested. GitHub Actions CI will verify builds and tests across Ubuntu, Windows, and macOS.
