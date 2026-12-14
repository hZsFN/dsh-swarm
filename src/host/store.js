import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { SwarmError, SWARM_ERROR_CODES } from '../shared/errors.js';

function sanitizeId(rootSessionId) {
  if (typeof rootSessionId !== 'string' || rootSessionId.trim().length === 0) {
    throw new SwarmError('Swarm rootSessionId must be a non-empty string.', SWARM_ERROR_CODES.SWARM_INVALID_NAME);
  }
  const trimmed = rootSessionId.trim();
  if (trimmed === '.' || trimmed === '..' || /[/\\:\0]/.test(trimmed) || trimmed.includes('..')) {
    throw new SwarmError(`Invalid rootSessionId "${rootSessionId}".`, SWARM_ERROR_CODES.SWARM_INVALID_NAME);
  }
  return trimmed;
}

function cloneJson(value) {
  if (value === undefined) return undefined;
  return JSON.parse(JSON.stringify(value));
}

function defaultMainChannel(createdAt) {
  return {
    name: 'main',
    topic: 'Main swarm coordination channel',
    creator: 'system',
    archived: false,
    createdAt,
  };
}

function normalizeMember(name, rawMember) {
  const createdAt = rawMember.createdAt || new Date().toISOString();
  return {
    ...rawMember,
    name: rawMember.name || name,
    lastActivityAt: rawMember.lastActivityAt ?? null,
    lastSettledAt: rawMember.lastSettledAt ?? null,
    lastSettledSeq: Number.isInteger(rawMember.lastSettledSeq) ? rawMember.lastSettledSeq : null,
    lastStopReason: typeof rawMember.lastStopReason === 'string' ? rawMember.lastStopReason : null,
    createdAt,
  };
}

function normalizeState(raw) {
  const now = new Date().toISOString();
  const createdAt = raw.createdAt || now;
  const channels = { ...(raw.channels || {}) };
  if (!channels.main) {
    channels.main = defaultMainChannel(createdAt);
  }
  const members = {};
  for (const [name, rawMember] of Object.entries(raw.members || {})) {
    if (!rawMember || typeof rawMember !== 'object') continue;
    members[name] = normalizeMember(name, rawMember);
  }
  return {
    swarmId: raw.swarmId || raw.rootSessionId,
    rootSessionId: raw.rootSessionId,
    title: typeof raw.title === 'string' ? raw.title : '',
    active: raw.active !== false,
    done: Boolean(raw.done),
    doneSummary: raw.doneSummary ?? null,
    createdAt,
    updatedAt: raw.updatedAt || createdAt,
    baseCwd: typeof raw.baseCwd === 'string' ? raw.baseCwd : '',
    latestSeq: Number.isInteger(raw.latestSeq) && raw.latestSeq >= 0 ? raw.latestSeq : 0,
    channels,
    members,
    plan: raw.plan ? cloneJson(raw.plan) : null,
    screenshots: Array.isArray(raw.screenshots) ? cloneJson(raw.screenshots) : [],
  };
}

function mapLiveMemberState(member, liveInfo) {
  if (!liveInfo || typeof liveInfo !== 'object') return member.state;
  const rawStatus = liveInfo.state ?? liveInfo.status;
  if (rawStatus === 'killed') return 'killed';
  if (liveInfo.busy === true || rawStatus === 'working' || rawStatus === 'running' || rawStatus === 'busy') {
    return 'working';
  }
  if (rawStatus === 'waiting' || rawStatus === 'parked') {
    return 'waiting';
  }
  if (rawStatus === 'stopped') {
    return 'stopped';
  }
  if (rawStatus === 'idle') {
    return member.state === 'working' ? 'waiting' : member.state;
  }
  return member.state;
}

/**
 * Persistent JSON/JSONL store for Swarm state snapshots and board message feeds.
 * Each Swarm lives under `<dataDir>/<rootSessionId>/` with `state.json` and `board.jsonl`.
 */
export function SwarmStore(dataDirOrOptions) {
  if (!new.target) return new SwarmStore(dataDirOrOptions);
  const dataDir = typeof dataDirOrOptions === 'string'
    ? dataDirOrOptions
    : dataDirOrOptions?.dataDir;
  if (typeof dataDir !== 'string' || dataDir.trim().length === 0) {
    throw new SwarmError('SwarmStore requires a valid dataDir path.', SWARM_ERROR_CODES.SWARM_WORKSPACE_ERROR);
  }
  this.dataDir = path.resolve(dataDir);
  this._queues = new Map();
  this._seqCache = new Map();
}

SwarmStore.prototype._swarmDir = function _swarmDir(rootSessionId) {
  return path.join(this.dataDir, sanitizeId(rootSessionId));
};

SwarmStore.prototype._statePath = function _statePath(rootSessionId) {
  return path.join(this._swarmDir(rootSessionId), 'state.json');
};

SwarmStore.prototype._boardPath = function _boardPath(rootSessionId) {
  return path.join(this._swarmDir(rootSessionId), 'board.jsonl');
};

SwarmStore.prototype._enqueue = function _enqueue(rootSessionId, fn) {
  const key = sanitizeId(rootSessionId);
  const prev = this._queues.get(key) || Promise.resolve();
  const next = prev.then(fn, fn);
  const tail = next.then(() => undefined, () => undefined);
  this._queues.set(key, tail);
  return next.finally(() => {
    if (this._queues.get(key) === tail) {
      this._queues.delete(key);
    }
  });
};

SwarmStore.prototype.createInitialState = function createInitialState({
  rootSessionId,
  title = '',
  baseCwd = '',
  coordinatorSessionId = rootSessionId,
  coordinatorModel = '',
  coordinatorProvider = '',
  coordinatorReasoningEffort = null,
} = {}) {
  const safeRootId = sanitizeId(rootSessionId);
  const now = new Date().toISOString();
  return normalizeState({
    swarmId: safeRootId,
    rootSessionId: safeRootId,
    title,
    active: true,
    done: false,
    doneSummary: null,
    createdAt: now,
    updatedAt: now,
    baseCwd,
    latestSeq: 0,
    channels: {
      main: defaultMainChannel(now),
    },
    members: {
      coordinator: {
        name: 'coordinator',
        role: 'coordinator',
        parentName: null,
        groupName: null,
        sessionId: coordinatorSessionId || safeRootId,
        state: 'working',
        model: coordinatorModel || '',
        provider: coordinatorProvider || '',
        reasoningEffort: coordinatorReasoningEffort ?? null,
        workspaceMode: 'inherit',
        workspacePath: baseCwd,
        ownedPath: null,
        repoRoot: null,
        branchName: null,
        isGit: false,
        channels: ['main'],
        parkedSince: null,
        mentionsOnly: true,
        lastReadSeq: 0,
        lastPostSeq: null,
        lastPostAt: null,
        lastActivityAt: null,
        lastSettledAt: null,
        lastSettledSeq: null,
        lastStopReason: null,
        createdAt: now,
        killedAt: null,
        briefPreview: title || '',
        helperDepth: 0,
      },
    },
    plan: null,
    screenshots: [],
  });
};

SwarmStore.prototype._readBoardRecords = async function _readBoardRecords(rootSessionId) {
  const boardPath = this._boardPath(rootSessionId);
  let raw;
  try {
    raw = await fs.readFile(boardPath, 'utf8');
  } catch (err) {
    if (err && err.code === 'ENOENT') return [];
    throw err;
  }
  const posts = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && Number.isInteger(parsed.seq)) {
        posts.push(parsed);
      }
    } catch {
      // Ignore incomplete/corrupt trailing line after crash recovery.
    }
  }
  posts.sort((a, b) => a.seq - b.seq);
  return posts;
};

SwarmStore.prototype.loadSwarm = async function loadSwarm(rootSessionId) {
  const statePath = this._statePath(rootSessionId);
  let raw;
  try {
    raw = await fs.readFile(statePath, 'utf8');
  } catch (err) {
    if (err && err.code === 'ENOENT') return null;
    throw err;
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new SwarmError(
      `Corrupt Swarm state file at ${statePath}: ${err instanceof Error ? err.message : String(err)}`,
      SWARM_ERROR_CODES.SWARM_WORKSPACE_ERROR,
      { cause: err },
    );
  }

  const state = normalizeState(parsed);
  const posts = await this._readBoardRecords(rootSessionId);
  if (posts.length > 0) {
    const maxBoardSeq = posts[posts.length - 1].seq;
    if (maxBoardSeq > state.latestSeq) {
      state.latestSeq = maxBoardSeq;
    }
  }
  this._seqCache.set(sanitizeId(rootSessionId), state.latestSeq);

  // Cold-load transitions any non-killed working/waiting member to stopped.
  for (const member of Object.values(state.members)) {
    if (!member || typeof member !== 'object') continue;
    if (member.state === 'working' || member.state === 'waiting') {
      member.state = 'stopped';
    }
  }
  return state;
};

SwarmStore.prototype.saveState = async function saveState(state) {
  if (!state || typeof state !== 'object') {
    throw new SwarmError('Cannot save empty Swarm state.', SWARM_ERROR_CODES.SWARM_NOT_ACTIVE);
  }
  const rootSessionId = sanitizeId(state.rootSessionId);
  return this._enqueue(rootSessionId, async () => {
    const dir = this._swarmDir(rootSessionId);
    const statePath = this._statePath(rootSessionId);
    await fs.mkdir(dir, { recursive: true });
    const normalized = normalizeState({
      ...state,
      updatedAt: new Date().toISOString(),
    });
    const cachedSeq = this._seqCache.get(rootSessionId) ?? 0;
    if (normalized.latestSeq < cachedSeq) {
      normalized.latestSeq = cachedSeq;
    } else {
      this._seqCache.set(rootSessionId, normalized.latestSeq);
    }

    const tmpPath = `${statePath}.tmp-${process.pid}-${crypto.randomBytes(6).toString('hex')}`;
    const payload = `${JSON.stringify(normalized, null, 2)}\n`;
    await fs.writeFile(tmpPath, payload, 'utf8');
    try {
      await fs.rename(tmpPath, statePath);
    } catch (err) {
      // Windows AV/indexing can transiently lock destination on atomic rename.
      if (err && (err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'EEXIST')) {
        await fs.copyFile(tmpPath, statePath);
        await fs.rm(tmpPath, { force: true }).catch(() => {});
      } else {
        await fs.rm(tmpPath, { force: true }).catch(() => {});
        throw err;
      }
    }
    return normalized;
  });
};

SwarmStore.prototype.appendPost = async function appendPost(rootSessionId, post) {
  const safeRootId = sanitizeId(rootSessionId);
  return this._enqueue(safeRootId, async () => {
    const dir = this._swarmDir(safeRootId);
    const boardPath = this._boardPath(safeRootId);
    await fs.mkdir(dir, { recursive: true });

    let currentSeq = this._seqCache.get(safeRootId);
    if (currentSeq === undefined) {
      let stateSeq = 0;
      try {
        const rawState = await fs.readFile(this._statePath(safeRootId), 'utf8');
        const parsed = JSON.parse(rawState);
        if (Number.isInteger(parsed?.latestSeq)) stateSeq = parsed.latestSeq;
      } catch {
        // state.json may not exist yet
      }
      const existingPosts = await this._readBoardRecords(safeRootId);
      const boardSeq = existingPosts.length > 0 ? existingPosts[existingPosts.length - 1].seq : 0;
      currentSeq = Math.max(stateSeq, boardSeq);
    }

    const seq = currentSeq + 1;
    const entry = {
      seq,
      ts: post?.ts || new Date().toISOString(),
      author: String(post?.author || 'system'),
      channel: String(post?.channel || 'main'),
      body: String(post?.body ?? ''),
      mentions: Array.isArray(post?.mentions) ? [...post.mentions] : [],
      channels: Array.isArray(post?.channels) ? [...post.channels] : [],
      all: Boolean(post?.all),
      screenshots: Array.isArray(post?.screenshots) ? cloneJson(post.screenshots) : [],
      ...(post?.kind ? { kind: String(post.kind) } : {}),
    };

    await fs.appendFile(boardPath, `${JSON.stringify(entry)}\n`, 'utf8');
    this._seqCache.set(safeRootId, seq);
    return entry;
  });
};

SwarmStore.prototype.readPosts = async function readPosts(
  rootSessionId,
  { since = 0, limit = 50, channel = null, visibleChannels = null } = {},
) {
  const posts = await this._readBoardRecords(rootSessionId);
  const afterSeq = Number.isFinite(Number(since)) && Number(since) > 0 ? Number(since) : 0;
  const maxItems = Number.isInteger(limit) && limit > 0 ? limit : 50;
  const visibleSet = visibleChannels
    ? new Set(visibleChannels instanceof Set ? visibleChannels : Array.from(visibleChannels))
    : null;

  const filtered = posts.filter((post) => {
    if (post.seq <= afterSeq) return false;
    const postChannel = post.channel || 'main';
    if (channel && channel !== '*') {
      return postChannel === channel;
    }
    if (visibleSet && !visibleSet.has(postChannel)) {
      return false;
    }
    return true;
  });

  if (afterSeq > 0) {
    return filtered.slice(0, maxItems);
  }
  return filtered.slice(-maxItems);
};

SwarmStore.prototype.listSwarmIds = async function listSwarmIds() {
  let entries;
  try {
    entries = await fs.readdir(this.dataDir, { withFileTypes: true });
  } catch (err) {
    if (err && err.code === 'ENOENT') return [];
    throw err;
  }
  const ids = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    try {
      await fs.access(path.join(this.dataDir, entry.name, 'state.json'));
      ids.push(entry.name);
    } catch {
      // Skip incomplete directories without state.json
    }
  }
  return ids;
};

SwarmStore.prototype.getStateSnapshot = function getStateSnapshot(state, liveAgentMap = null) {
  if (!state || typeof state !== 'object') return null;
  const normalized = normalizeState(state);

  const lookupLive = (member) => {
    if (!liveAgentMap) return null;
    if (liveAgentMap instanceof Map) {
      return liveAgentMap.get(member.sessionId) ?? liveAgentMap.get(member.name) ?? null;
    }
    if (typeof liveAgentMap === 'object') {
      return liveAgentMap[member.sessionId] ?? liveAgentMap[member.name] ?? null;
    }
    return null;
  };

  const membersOut = {};
  for (const [name, rawMember] of Object.entries(normalized.members)) {
    if (!rawMember || typeof rawMember !== 'object') continue;
    const liveInfo = lookupLive(rawMember);
    const effectiveState = rawMember.state === 'killed' ? 'killed' : mapLiveMemberState(rawMember, liveInfo);
    membersOut[name] = {
      name: rawMember.name || name,
      role: rawMember.role || (name === 'coordinator' ? 'coordinator' : 'worker'),
      parentName: rawMember.parentName ?? null,
      groupName: rawMember.groupName ?? null,
      sessionId: rawMember.sessionId || '',
      state: effectiveState,
      model: liveInfo?.model || rawMember.model || '',
      provider: liveInfo?.provider || rawMember.provider || '',
      reasoningEffort: liveInfo?.reasoningEffort ?? rawMember.reasoningEffort ?? null,
      workspaceMode: rawMember.workspaceMode || 'inherit',
      workspacePath: rawMember.workspacePath || normalized.baseCwd || '',
      branchName: rawMember.branchName ?? null,
      channels: Array.isArray(rawMember.channels) ? [...rawMember.channels] : ['main'],
      parkedSince: rawMember.parkedSince ?? null,
      mentionsOnly: rawMember.mentionsOnly !== false,
      lastReadSeq: Number.isInteger(rawMember.lastReadSeq) ? rawMember.lastReadSeq : 0,
      lastPostSeq: rawMember.lastPostSeq ?? null,
      lastPostAt: rawMember.lastPostAt ?? null,
      lastActivityAt: rawMember.lastActivityAt ?? null,
      lastSettledAt: rawMember.lastSettledAt ?? null,
      lastSettledSeq: Number.isInteger(rawMember.lastSettledSeq) ? rawMember.lastSettledSeq : null,
      lastStopReason: typeof rawMember.lastStopReason === 'string' ? rawMember.lastStopReason : null,
      createdAt: rawMember.createdAt || normalized.createdAt,
      killedAt: rawMember.killedAt ?? null,
      briefPreview: rawMember.briefPreview || '',
    };
  }

  return {
    swarmId: normalized.swarmId,
    rootSessionId: normalized.rootSessionId,
    title: normalized.title,
    active: normalized.active,
    done: normalized.done,
    doneSummary: normalized.doneSummary,
    createdAt: normalized.createdAt,
    updatedAt: normalized.updatedAt,
    baseCwd: normalized.baseCwd,
    latestSeq: normalized.latestSeq,
    channels: cloneJson(normalized.channels),
    members: membersOut,
    plan: normalized.plan ? cloneJson(normalized.plan) : null,
    screenshots: cloneJson(normalized.screenshots),
  };
};
