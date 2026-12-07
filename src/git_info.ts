import fs from "node:fs";
import path from "node:path";

export interface GitRepoInfo {
  branch?: string;
  repoUrl?: string;
}

const CACHE_TTL_MS = 10_000;
const gitCache = new Map<string, { info: GitRepoInfo; expiresAt: number }>();

function findGitDir(startPath: string): string | null {
  let current = path.resolve(startPath);
  for (let depth = 0; depth < 6; depth++) {
    const candidate = path.join(current, ".git");
    try {
      const stat = fs.statSync(candidate);
      if (stat.isDirectory()) {
        return candidate;
      }
      if (stat.isFile()) {
        const content = fs.readFileSync(candidate, "utf8");
        const match = content.match(/^gitdir:\s*(.+)$/im);
        if (match?.[1]) {
          return path.resolve(current, match[1].trim());
        }
      }
    } catch {
      // Continue walking upward.
    }
    const parent = path.dirname(current);
    if (parent === current) {
      break;
    }
    current = parent;
  }
  return null;
}

function parseGitHead(gitDir: string): string | undefined {
  try {
    const head = fs.readFileSync(path.join(gitDir, "HEAD"), "utf8").trim();
    const refMatch = head.match(/^ref:\s*refs\/heads\/(.+)$/);
    if (refMatch?.[1]) {
      return refMatch[1].trim();
    }
    if (/^[0-9a-f]{7,64}$/i.test(head)) {
      return head.slice(0, 7);
    }
  } catch {
    return undefined;
  }
  return undefined;
}

/**
 * Converts a Git remote URL (SSH or HTTPS) into a safe public HTTPS repository link,
 * stripping embedded credentials and rejecting non-public or unparseable remotes.
 */
export function normalizePublicRepoUrl(rawUrl: string): string | undefined {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return undefined;
  }

  // Handle SCP-like SSH format: git@github.com:owner/repo.git
  const sshMatch = trimmed.match(/^git@([a-z0-9.-]+):([^/]+\/[^/]+?)(?:\.git)?\/?$/i);
  if (sshMatch?.[1] && sshMatch[2]) {
    const host = sshMatch[1].toLowerCase();
    if (host === "github.com" || host === "gitlab.com" || host === "bitbucket.org") {
      return `https://${host}/${sshMatch[2]}`;
    }
    return undefined;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:" && parsed.protocol !== "ssh:") {
      return undefined;
    }
    // Strip any embedded username/password/token before building the public link.
    const host = parsed.hostname.toLowerCase();
    if (!host) {
      return undefined;
    }
    const cleanPath = parsed.pathname.replace(/\.git\/?$/i, "").replace(/\/+$/, "");
    if (!cleanPath || cleanPath === "/") {
      return undefined;
    }
    if (host === "github.com" || host === "gitlab.com" || host === "bitbucket.org" || host === "codeberg.org") {
      return `https://${host}${cleanPath}`;
    }
  } catch {
    return undefined;
  }

  return undefined;
}

function parseOriginRemoteUrl(gitDir: string): string | undefined {
  try {
    const cfg = fs.readFileSync(path.join(gitDir, "config"), "utf8");
    const originSection = cfg.match(/\[remote\s+"origin"\]([\s\S]*?)(?:\n\[|$)/i);
    if (!originSection?.[1]) {
      return undefined;
    }
    const urlMatch = originSection[1].match(/^\s*url\s*=\s*(.+)$/im);
    if (!urlMatch?.[1]) {
      return undefined;
    }
    return normalizePublicRepoUrl(urlMatch[1]);
  } catch {
    return undefined;
  }
}

/**
 * Reads the active Git branch and sanitized public origin repository URL for a workspace.
 */
export function readGitRepoInfo(workspacePath: string, now = Date.now()): GitRepoInfo {
  if (!workspacePath || workspacePath.trim().length === 0) {
    return {};
  }
  const key = path.resolve(workspacePath.trim());
  const cached = gitCache.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.info;
  }

  const gitDir = findGitDir(key);
  if (!gitDir) {
    const empty: GitRepoInfo = {};
    gitCache.set(key, { info: empty, expiresAt: now + CACHE_TTL_MS });
    return empty;
  }

  const info: GitRepoInfo = {
    branch: parseGitHead(gitDir),
    repoUrl: parseOriginRemoteUrl(gitDir),
  };
  gitCache.set(key, { info, expiresAt: now + CACHE_TTL_MS });
  return info;
}
