import { execFile as execFileCb } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { SwarmError, SWARM_ERROR_CODES } from '../shared/errors.js';
import { validateWorkerName } from '../shared/validation.js';

const execFile = promisify(execFileCb);

function makeAbortError(signal) {
  if (signal?.reason instanceof Error) return signal.reason;
  const err = new Error('The operation was aborted.');
  err.name = 'AbortError';
  err.code = 'ABORT_ERR';
  return err;
}

function isAbortError(err) {
  return Boolean(err && (err.name === 'AbortError' || err.code === 'ABORT_ERR'));
}

function sanitizeSegment(value) {
  return String(value || 'swarm')
    .trim()
    .replace(/[^A-Za-z0-9._-]/g, '_')
    .replace(/\.{2,}/g, '_') || 'swarm';
}

async function pathExists(targetPath) {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

async function runGit(args, { cwd, signal, allowFail = false } = {}) {
  if (signal?.aborted) {
    throw makeAbortError(signal);
  }
  try {
    const res = await execFile('git', args, {
      cwd,
      signal,
      windowsHide: true,
      maxBuffer: 8 * 1024 * 1024,
    });
    return { ok: true, stdout: res.stdout || '', stderr: res.stderr || '' };
  } catch (err) {
    if (isAbortError(err) || signal?.aborted) {
      throw makeAbortError(signal);
    }
    if (allowFail) {
      return {
        ok: false,
        stdout: err?.stdout || '',
        stderr: err?.stderr || err?.message || '',
        error: err,
      };
    }
    const detail = (err?.stderr || err?.stdout || err?.message || String(err)).trim();
    throw new SwarmError(
      `Git command failed (git ${args.join(' ')}): ${detail}`,
      SWARM_ERROR_CODES.SWARM_WORKSPACE_ERROR,
      { cause: err },
    );
  }
}

async function copyDirectoryFallback(sourceDir, targetDir, signal) {
  if (signal?.aborted) throw makeAbortError(signal);
  const skipNames = new Set(['.git', 'node_modules']);
  await fs.mkdir(path.dirname(targetDir), { recursive: true });
  await fs.cp(sourceDir, targetDir, {
    recursive: true,
    filter: (src) => {
      if (signal?.aborted) {
        throw makeAbortError(signal);
      }
      if (path.resolve(src) === path.resolve(sourceDir)) return true;
      const base = path.basename(src);
      return !skipNames.has(base);
    },
  });
}

/**
 * Provisions and cleans up isolated worker workspaces (`inherit`, `share`, `branch`).
 * Uses git worktrees for `share`, local clones for `branch`, and non-git directory copies when enabled.
 */
export function WorkspaceManager({ dataDir, allowNonGitCopy, allowNonGitWorkspaceCopy } = {}) {
  if (!new.target) return new WorkspaceManager({ dataDir, allowNonGitCopy, allowNonGitWorkspaceCopy });
  if (typeof dataDir !== 'string' || dataDir.trim().length === 0) {
    throw new SwarmError('WorkspaceManager requires a valid dataDir path.', SWARM_ERROR_CODES.SWARM_WORKSPACE_ERROR);
  }
  this.dataDir = path.resolve(dataDir);
  this.allowNonGitCopy = allowNonGitCopy !== undefined
    ? Boolean(allowNonGitCopy)
    : (allowNonGitWorkspaceCopy !== undefined ? Boolean(allowNonGitWorkspaceCopy) : true);
}

WorkspaceManager.prototype._detectGit = async function _detectGit(cwd, signal) {
  const res = await runGit(['rev-parse', '--show-toplevel'], { cwd, signal, allowFail: true });
  if (!res.ok) {
    return { isGit: false, repoRoot: null, relSubdir: '' };
  }
  const repoRoot = path.resolve(res.stdout.trim());
  const rel = path.relative(repoRoot, cwd);
  const relSubdir = rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? rel : '';
  return { isGit: true, repoRoot, relSubdir };
};

WorkspaceManager.prototype._pickUniqueBranch = async function _pickUniqueBranch(repoRoot, baseBranch, signal) {
  let candidate = baseBranch;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const check = await runGit(['show-ref', '--verify', '--quiet', `refs/heads/${candidate}`], {
      cwd: repoRoot,
      signal,
      allowFail: true,
    });
    if (!check.ok) return candidate;
    candidate = `${baseBranch}-${attempt + 2}`;
  }
  return `${baseBranch}-${Date.now().toString(36)}`;
};

WorkspaceManager.prototype.prepareWorkspace = async function prepareWorkspace({
  rootSessionId,
  workerName,
  baseCwd,
  mode = 'inherit',
  signal,
} = {}) {
  if (signal?.aborted) throw makeAbortError(signal);
  validateWorkerName(workerName);
  if (!['inherit', 'share', 'branch'].includes(mode)) {
    throw new SwarmError(
      `Invalid workspace mode "${mode}": expected inherit, share, or branch.`,
      SWARM_ERROR_CODES.SWARM_WORKSPACE_ERROR,
    );
  }

  const resolvedBaseCwd = path.resolve(baseCwd || process.cwd());
  const gitInfo = await this._detectGit(resolvedBaseCwd, signal);

  if (mode === 'inherit') {
    return {
      workspaceMode: 'inherit',
      workspacePath: resolvedBaseCwd,
      ownedPath: null,
      repoRoot: gitInfo.repoRoot,
      branchName: null,
      isGit: gitInfo.isGit,
    };
  }

  const safeRootId = sanitizeSegment(rootSessionId);
  const shortId = safeRootId.slice(0, 8) || 'swarm';
  const targetRoot = path.join(this.dataDir, safeRootId, 'workspaces', workerName);

  if (await pathExists(targetRoot)) {
    await fs.rm(targetRoot, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    if (gitInfo.isGit && gitInfo.repoRoot) {
      await runGit(['worktree', 'prune'], { cwd: gitInfo.repoRoot, signal, allowFail: true });
    }
  }
  await fs.mkdir(path.dirname(targetRoot), { recursive: true });

  if (!gitInfo.isGit) {
    if (!this.allowNonGitCopy) {
      throw new SwarmError(
        `Workspace mode "${mode}" requires a git repository when allowNonGitWorkspaceCopy is disabled.`,
        SWARM_ERROR_CODES.SWARM_WORKSPACE_ERROR,
      );
    }
    await copyDirectoryFallback(resolvedBaseCwd, targetRoot, signal);
    return {
      workspaceMode: mode,
      workspacePath: targetRoot,
      ownedPath: targetRoot,
      repoRoot: null,
      branchName: null,
      isGit: false,
    };
  }

  // Ensure repo has at least one commit so HEAD resolves cleanly.
  const headCheck = await runGit(['rev-parse', '--verify', 'HEAD'], {
    cwd: gitInfo.repoRoot,
    signal,
    allowFail: true,
  });
  if (!headCheck.ok) {
    throw new SwarmError(
      'Cannot create isolated git workspace because repository HEAD has no commits yet.',
      SWARM_ERROR_CODES.SWARM_WORKSPACE_ERROR,
    );
  }

  const baseBranch = `swarm/${shortId}/${workerName}`;

  if (mode === 'share') {
    const branchName = await this._pickUniqueBranch(gitInfo.repoRoot, baseBranch, signal);
    await runGit(['worktree', 'add', '-b', branchName, targetRoot, 'HEAD'], {
      cwd: gitInfo.repoRoot,
      signal,
    });
    const candidateSubdir = gitInfo.relSubdir ? path.join(targetRoot, gitInfo.relSubdir) : targetRoot;
    const workspacePath = (await pathExists(candidateSubdir)) ? candidateSubdir : targetRoot;
    return {
      workspaceMode: 'share',
      workspacePath,
      ownedPath: targetRoot,
      repoRoot: gitInfo.repoRoot,
      branchName,
      isGit: true,
    };
  }

  // mode === 'branch': independent local clone on a dedicated branch
  await runGit(['clone', '--local', gitInfo.repoRoot, targetRoot], {
    cwd: gitInfo.repoRoot,
    signal,
  });
  await runGit(['checkout', '-b', baseBranch], {
    cwd: targetRoot,
    signal,
  });
  const candidateSubdir = gitInfo.relSubdir ? path.join(targetRoot, gitInfo.relSubdir) : targetRoot;
  const workspacePath = (await pathExists(candidateSubdir)) ? candidateSubdir : targetRoot;
  return {
    workspaceMode: 'branch',
    workspacePath,
    ownedPath: targetRoot,
    repoRoot: gitInfo.repoRoot,
    branchName: baseBranch,
    isGit: true,
  };
};

WorkspaceManager.prototype.cleanupWorkspace = async function cleanupWorkspace(member, { signal } = {}) {
  if (signal?.aborted) throw makeAbortError(signal);
  if (!member || member.workspaceMode === 'inherit' || !member.ownedPath) {
    return { cleaned: false, removedPath: null, warning: null };
  }

  const ownedPath = path.resolve(member.ownedPath);
  const relToData = path.relative(this.dataDir, ownedPath);
  if (!relToData || relToData.startsWith('..') || path.isAbsolute(relToData)) {
    throw new SwarmError(
      `Refusing to delete workspace outside dataDir: ${ownedPath}`,
      SWARM_ERROR_CODES.SWARM_WORKSPACE_ERROR,
    );
  }

  const warnings = [];
  const exists = await pathExists(ownedPath);

  if (exists && member.isGit) {
    const statusRes = await runGit(['status', '--porcelain'], {
      cwd: ownedPath,
      signal,
      allowFail: true,
    });
    if (statusRes.ok && statusRes.stdout.trim().length > 0) {
      warnings.push(`Workspace for ${member.name} had uncommitted changes`);
    }

    if (member.workspaceMode === 'share' && member.repoRoot && member.branchName) {
      const unmerged = await runGit(['log', `HEAD..${member.branchName}`, '--oneline'], {
        cwd: member.repoRoot,
        signal,
        allowFail: true,
      });
      if (unmerged.ok && unmerged.stdout.trim().length > 0) {
        warnings.push(`Branch ${member.branchName} has unmerged commits`);
      }
    } else if (member.workspaceMode === 'branch' && member.branchName) {
      let hasUnmerged = false;
      const originAhead = await runGit(['log', 'origin/HEAD..HEAD', '--oneline'], {
        cwd: ownedPath,
        signal,
        allowFail: true,
      });
      if (originAhead.ok) {
        hasUnmerged = originAhead.stdout.trim().length > 0;
      } else {
        const localAhead = await runGit(['log', '--branches', '--not', '--remotes', '--oneline'], {
          cwd: ownedPath,
          signal,
          allowFail: true,
        });
        if (localAhead.ok) {
          hasUnmerged = localAhead.stdout.trim().length > 0;
        } else if (member.repoRoot) {
          const headSha = await runGit(['rev-parse', 'HEAD'], { cwd: ownedPath, signal, allowFail: true });
          const baseSha = await runGit(['rev-parse', 'HEAD'], { cwd: member.repoRoot, signal, allowFail: true });
          if (headSha.ok && baseSha.ok && headSha.stdout.trim() !== baseSha.stdout.trim()) {
            const ahead = await runGit(['log', `${baseSha.stdout.trim()}..HEAD`, '--oneline'], {
              cwd: ownedPath,
              signal,
              allowFail: true,
            });
            hasUnmerged = ahead.ok && ahead.stdout.trim().length > 0;
          }
        }
      }
      if (hasUnmerged) {
        warnings.push(`Branch ${member.branchName} has unmerged commits`);
      }
    }
  }

  if (member.workspaceMode === 'share' && member.isGit && member.repoRoot) {
    if (exists) {
      const removeRes = await runGit(['worktree', 'remove', '--force', ownedPath], {
        cwd: member.repoRoot,
        signal,
        allowFail: true,
      });
      if (!removeRes.ok) {
        await fs.rm(ownedPath, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
      }
    }
    await runGit(['worktree', 'prune'], {
      cwd: member.repoRoot,
      signal,
      allowFail: true,
    });
  } else if (exists) {
    await fs.rm(ownedPath, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  }

  return {
    cleaned: true,
    removedPath: ownedPath,
    warning: warnings.length > 0 ? warnings.join('; ') : null,
  };
};
