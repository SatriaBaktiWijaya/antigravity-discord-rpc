$ErrorActionPreference = "Stop"

$RepoUrl = "https://github.com/SatriaBaktiWijaya/antigravity-discord-rpc.git"
$PluginsRoot = Join-Path $env:USERPROFILE ".gemini\config\plugins"
$TargetDir = Join-Path $PluginsRoot "antigravity-discord-rpc"

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  Write-Error "git is required to install antigravity-discord-rpc."
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Warning "Node.js ('node') was not found on PATH. Install Node.js 20+ before enabling the plugin."
}

New-Item -ItemType Directory -Force -Path $PluginsRoot | Out-Null

if (Test-Path (Join-Path $TargetDir ".git")) {
  Write-Host "Updating antigravity-discord-rpc in $TargetDir ..."
  git -C $TargetDir pull --ff-only origin main
} elseif (Test-Path $TargetDir) {
  Write-Host "Replacing non-git directory at $TargetDir ..."
  Remove-Item -Recurse -Force $TargetDir
  git clone --depth 1 $RepoUrl $TargetDir
} else {
  Write-Host "Installing antigravity-discord-rpc to $TargetDir ..."
  git clone --depth 1 $RepoUrl $TargetDir
}

$IdeExtRoot = Join-Path $env:USERPROFILE ".antigravity-ide\extensions"
if (Test-Path $IdeExtRoot) {
  $IdeExtDest = Join-Path $IdeExtRoot "satriabaktiwijaya.antigravity-discord-rpc-ide-0.1.0"
  Write-Host "Installing companion Antigravity IDE extension to $IdeExtDest ..."
  New-Item -ItemType Directory -Force -Path $IdeExtDest | Out-Null
  Copy-Item -Path (Join-Path $TargetDir "ide-extension\*") -Destination $IdeExtDest -Recurse -Force
}

Write-Host ""
Write-Host "Done! Open Antigravity -> Customizations -> antigravity-discord-rpc (or start a new chat) to use it."
Write-Host "If using Antigravity IDE, reload the IDE window to activate file-level tracking."
Write-Host "Make sure Discord Desktop is open with Activity Privacy enabled."
