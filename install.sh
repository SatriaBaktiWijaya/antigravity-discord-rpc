#!/usr/bin/env bash
set -euo pipefail

REPO_URL="https://github.com/SatriaBaktiWijaya/antigravity-discord-rpc.git"
PLUGINS_ROOT="${HOME}/.gemini/config/plugins"
TARGET_DIR="${PLUGINS_ROOT}/antigravity-discord-rpc"

if ! command -v git >/dev/null 2>&1; then
  echo "Error: git is required to install antigravity-discord-rpc." >&2
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "Warning: Node.js ('node') was not found on PATH. Install Node.js 20+ before enabling the plugin." >&2
fi

mkdir -p "${PLUGINS_ROOT}"

if [ -d "${TARGET_DIR}/.git" ]; then
  echo "Updating antigravity-discord-rpc in ${TARGET_DIR} ..."
  git -C "${TARGET_DIR}" pull --ff-only origin main
elif [ -d "${TARGET_DIR}" ]; then
  echo "Replacing non-git directory at ${TARGET_DIR} ..."
  rm -rf "${TARGET_DIR}"
  git clone --depth 1 "${REPO_URL}" "${TARGET_DIR}"
else
  echo "Installing antigravity-discord-rpc to ${TARGET_DIR} ..."
  git clone --depth 1 "${REPO_URL}" "${TARGET_DIR}"
fi

VSIX_PATH="${TARGET_DIR}/ide-extension/antigravity-discord-rpc-ide-0.1.0.vsix"
if command -v antigravity-ide >/dev/null 2>&1 && [ -f "${VSIX_PATH}" ]; then
  echo "Installing companion Antigravity IDE extension..."
  antigravity-ide --install-extension "${VSIX_PATH}" --force || true
fi

echo ""
echo "Done! Open Antigravity -> Customizations -> antigravity-discord-rpc (or start a new chat) to use it."
echo "If using Antigravity IDE, reload the IDE window to activate file-level tracking."
echo "Make sure Discord Desktop is open with Activity Privacy enabled."
