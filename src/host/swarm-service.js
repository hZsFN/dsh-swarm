import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { DEFAULT_CONFIG, Config, resolveConfig, resolveDataDir } from '../shared/config.js';
import { SwarmError, SWARM_ERROR_CODES } from '../shared/errors.js';
import { matchesWorkerMention, parseMentions, validateChannelName, validateWorkerName } from '../shared/validation.js';
import { BoardRouter, buildStatusSummary } from './board-router.js';
import { registerSwarmCommands } from './commands.js';
import { registerSwarmHttpApi } from './http-api.js';
import { ModelResolver } from './model-resolver.js';
import { registerSwarmPrompts } from './prompts.js';
import { SwarmStore } from './store.js';
import { registerSwarmTools } from './tools.js';
import { StallWatchdog, diagnoseStall } from './watchdog.js';
import { WorkspaceManager } from './workspace-manager.js';

let Service;
try {
  ({ Service } = await import('@deepseek-ai/cordis'));
} catch {
  Service = class Service {
    static init = Symbol.for('cordis.init');
    ctx;
    name;
    constructor(ctx, name) {
      this.ctx = ctx;
      this.name = name;
      if (ctx && typeof ctx === 'object' && name) {
        if (typeof ctx.reflect?.provide === 'function') {
          ctx.reflect.provide(name, this);
        } else if (typeof ctx.provide === 'function') {
          ctx.provide(name, this);
        } else {
          ctx[name] = this;
        }
      }
    }
  };
}

let createUserMessage;
try {
  ({ createUserMessage } = await import('@deepseek-ai/dsh-llm'));
} catch {
  createUserMessage = ({ content, source }) => ({
    id: crypto.randomUUID(),
    role: 'user',
    content: Array.isArray(content) ? content : [],
    source: source || { kind: 'user' },
  });
}

let brandString = (value) => value;
try {
  ({ brandString } = await import('@deepseek-ai/dsh-brand'));
} catch {
  // Standalone fallback.
}

const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.bmp']);
const DSH_SUBAGENT_NAME_RE = /^[a-z][a-z0-9-]{0,31}$/;

function isAbortError(err) {
  return Boolean(err && (err.name === 'AbortError' || err.code === 'ABORT_ERR'));
}

function throwIfAborted(signal) {
  if (!signal?.aborted) return;
  if (signal.reason instanceof Error) throw signal.reason;
  const err = new Error('The operation was aborted.');
  err.name = 'AbortError';
  err.code = 'ABORT_ERR';
  throw err;
}

function isMonitorName(name) {
  return name === 'monitor' || /^monitor-\d+$/.test(name);
}

function deriveTitleFromTask(task) {
  const firstLine = String(task || '').trim().split(/\r?\n/, 1)[0]?.trim() || '';
  if (!firstLine) return 'Swarm';
  return firstLine.length > 64 ? `${firstLine.slice(0, 61)}...` : firstLine;
}

function extractTextFromBlocks(content) {
  if (!Array.isArray(content)) return '';
  return content
    .filter((b) => b && b.type === 'text' && typeof b.text === 'string')
    .map((b) => b.text)
    .join('\n')
    .trim();
}

/**
 * Extract plain closing response text from DSH activation output or `lastAssistantMessage`.
 */
function extractClosingOutputText(payload) {
  if (!payload) return '';
  if (typeof payload === 'string') return payload.trim();
  if (Array.isArray(payload)) return extractTextFromBlocks(payload);
  if (typeof payload === 'object') {
    if (Array.isArray(payload.content)) return extractTextFromBlocks(payload.content);
    if (typeof payload.text === 'string') return payload.text.trim();
    if (typeof payload.content === 'string') return payload.content.trim();
  }
  return '';
}

/**
 * True when `text` already reaches `targetParent` — by naming it directly,
 * through one of its worker aliases (group names), or with `@all`.
 *
 * Channels deliberately do not count: the parent is not guaranteed to be
 * subscribed to whichever channel the worker happened to mention, so tagging
 * `@#some-channel` must not be treated as "the parent will see this".
 */
function mentionsTargetParent(text, targetParent, swarm) {
  if (!targetParent) return true;
  const { mentions, all } = parseMentions(text);
  if (all) return true;
  const parent = swarm?.members?.[targetParent];
  return mentions.some(
    (token) => token === targetParent || (parent && matchesWorkerMention(parent, token)),
  );
}

/**
 * Format an auto-bridged worker closing output so its parent is always woken.
 *
 * A worker that tags some *other* live member is not enough: the parent must be
 * reachable from this post, otherwise the deliverable is silently lost. The
 * `@parent` prefix is therefore added unless the parent itself is mentioned.
 */
function formatBridgedClosingBody(closingText, targetParent, swarm, _selfName) {
  const trimmed = String(closingText || '').trim();
  if (!trimmed) return '';
  const body = /^\[closing\]/i.test(trimmed) ? trimmed : `[closing] ${trimmed}`;
  if (mentionsTargetParent(trimmed, targetParent, swarm)) return body;
  return `@${targetParent} ${body}`;
}

function formatTranscriptFromEvents(events, targetName, maxChars = 12000) {
  const lines = [];
  for (const ev of events) {
    if (!ev || typeof ev !== 'object') continue;
    if (ev.type === 'user/message') {
      const kind = ev.data?.source?.kind;
      if (kind === 'runtime-context' || kind === 'system-prompt') continue;
      const text = extractTextFromBlocks(ev.data?.content);
      if (text) lines.push(`[user] ${text.slice(0, 600)}`);
    } else if (ev.type === 'assistant/message') {
      const msg = ev.data?.message ?? ev.data;
      const text = extractTextFromBlocks(msg?.content);
      const toolCalls = Array.isArray(msg?.content)
        ? msg.content.filter((b) => b && b.type === 'tool_use').map((b) => b.name).filter(Boolean)
        : [];
      const parts = [];
      if (text) parts.push(text.slice(0, 800));
      if (toolCalls.length > 0) parts.push(`(tools: ${toolCalls.join(', ')})`);
      if (parts.length > 0) lines.push(`[assistant] ${parts.join(' ')}`);
    }
  }
  if (lines.length === 0) return '';
  const joined = lines.join('\n');
  const trimmed = joined.length > maxChars ? `...\n${joined.slice(-maxChars)}` : joined;
  return `<forked_context source="@${targetName}">\n${trimmed}\n</forked_context>`;
}

function normalizeDshSubagentName(workerName, existingSubagentNames) {
  let candidate = String(workerName || '')
    .toLowerCase()
    .replace(/_/g, '-')
    .replace(/[^a-z0-9-]/g, '-');
  if (!/^[a-z]/.test(candidate)) {
    candidate = `w-${candidate}`;
  }
  candidate = candidate.slice(0, 32).replace(/-+$/g, '') || 'worker';
  if (candidate === 'lead') {
    candidate = 'w-lead';
  }
  if (!DSH_SUBAGENT_NAME_RE.test(candidate)) {
    return undefined;
  }
  if (!existingSubagentNames.has(candidate)) {
    return candidate;
  }
  for (let i = 2; i < 50; i += 1) {
    const suffix = `-${i}`;
    const next = `${candidate.slice(0, 32 - suffix.length)}${suffix}`;
    if (DSH_SUBAGENT_NAME_RE.test(next) && next !== 'lead' && !existingSubagentNames.has(next)) {
      return next;
    }
  }
  return undefined;
}

function isWithinBase(resolvedTarget, baseDir) {
  const rel = path.relative(
    process.platform === 'win32' ? baseDir.toLowerCase() : baseDir,
    process.platform === 'win32' ? resolvedTarget.toLowerCase() : resolvedTarget,
  );
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

/**
 * Cordis Host service (`ctx.swarm`) owning Swarm lifecycle, tools, `/swarm` command,
 * dynamic system prompts, stall watchdog, and SSE/HTTP state broadcasting.
 */
export class SwarmService extends Service {
  static inject = [
    'subagents',
    'agents',
    'tools',
    'commands',
    'systemPrompt',
    'llm',
    'workingDirectory',
  ];
  static Config = Config;

  config;
  dataDir;
  store;
  workspaceManager;
  modelResolver;
  boardRouter;
  watchdog;

  swarms = new Map();
  sessionToSwarm = new Map();
  _locks = new Map();
  _epochState = new Map();
  _activeSenders = new Map();
  _coordQueues = new Map();
  _systemNoticeRate = new Map();
  _sseClients = new Set();
  _fallbackDisposers = [];
  _lifecycle = new AbortController();

  constructor(ctx, config = {}) {
    super(ctx, 'swarm');
    this.config = resolveConfig(config ?? DEFAULT_CONFIG);
    this.dataDir = resolveDataDir(this.config);
    this.store = new SwarmStore(this.dataDir);
    this.workspaceManager = new WorkspaceManager({
      dataDir: this.dataDir,
      allowNonGitWorkspaceCopy: this.config.allowNonGitWorkspaceCopy,
    });
    this.modelResolver = new ModelResolver(ctx?.llm);
    this.boardRouter = new BoardRouter({
      store: this.store,
      config: this.config,
      onBoardChanged: async (state, post) => {
        this._broadcastSse(state, 'post', { post, snapshot: this._snapshotOf(state) });
      },
      onNotifyMember: async (targetMember, post, state) => {
        await this._notifyMember(targetMember, post, state);
      },
    });
    this.watchdog = new StallWatchdog({
      intervalSec: this.config.stallCheckIntervalSec,
      getActiveSwarms: () => [...this.swarms.values()].filter((s) => s && s.active && !s.done),
      getRecentPosts: (state) => this.store.readPosts(state.rootSessionId, { limit: 100 }),
      onAlert: async (state, diagnosis) => {
        await this._postSystemNotice(state, diagnosis.message, 'main', 'stall', {
          dedupKey: diagnosis.kind || 'stall',
        });
      },
      onWakeMonitor: async (state, monitorMember, diagnosis) => {
        const wakePost = {
          seq: state.latestSeq,
          channel: 'main',
          author: 'watchdog',
          body: `Potential stall detected (${diagnosis.reason}): ${diagnosis.message}\nInspect read_board({ status: true }) and recent posts. Only post [stall] if nobody is working and action is needed; otherwise park with swarm_wait({ since: ${state.latestSeq}, mentions_only: false }).`,
        };
        await this._notifyMember(monitorMember, wakePost, state);
      },
    });
  }

  async [Service.init]() {
    await this._preloadSwarms();

    registerSwarmPrompts(this.ctx, this);
    registerSwarmTools(this.ctx, this);
    registerSwarmCommands(this.ctx, this);

    if (typeof this.ctx?.inject === 'function') {
      this.ctx.inject(['webServer'], (webCtx) => {
        registerSwarmHttpApi(webCtx, this);
      });
    } else if (this.ctx?.webServer) {
      registerSwarmHttpApi(this.ctx, this);
    }

    this.ctx?.on?.('agent/status', ({ agent, status }) => {
      this._onAgentStatus(agent, status);
    });

    this.ctx?.on?.('agent/disposed', ({ agent }) => {
      this._onAgentDisposed(agent);
    });

    this.ctx?.on?.('subagent/end', (info) => {
      this._onSubagentEnd(info);
    });

    const registerEffect = typeof this.ctx?.effect === 'function'
      ? (fn, label) => this.ctx.effect(fn, label)
      : (fn) => {
          const dispose = fn();
          this._fallbackDisposers.push(dispose);
          return dispose;
        };

    if (this.config.autoStallWatchdog) {
      registerEffect(() => this.watchdog.start(), 'dsh-swarm.watchdog');
    }

    registerEffect(() => () => {
      this._lifecycle.abort(new SwarmError('SwarmService disposed.', SWARM_ERROR_CODES.SWARM_NOT_ACTIVE));
      for (const rootId of [...this._coordQueues.keys()]) {
        this._clearCoordinatorQueue(rootId);
      }
      this._systemNoticeRate.clear();
      for (const client of [...this._sseClients]) {
        this.unregisterSseClient(client);
      }
    }, 'dsh-swarm.lifecycle');
  }

  async _preloadSwarms() {
    let ids = [];
    try {
      ids = await this.store.listSwarmIds();
    } catch (err) {
      this.ctx?.logger?.warn?.(`dsh-swarm: failed to list persisted swarms: ${err instanceof Error ? err.message : String(err)}`);
      return;
    }
    for (const id of ids) {
      try {
        const loaded = await this.store.loadSwarm(id);
        if (loaded) {
          this._indexSwarm(loaded);
        }
      } catch (err) {
        this.ctx?.logger?.warn?.(`dsh-swarm: failed to load swarm "${id}": ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }

  _indexSwarm(swarm) {
    if (!swarm || !swarm.rootSessionId) return;
    this.swarms.set(swarm.rootSessionId, swarm);
    this.sessionToSwarm.set(swarm.rootSessionId, {
      rootSessionId: swarm.rootSessionId,
      memberName: 'coordinator',
    });
    for (const member of Object.values(swarm.members || {})) {
      if (member && member.sessionId) {
        this.sessionToSwarm.set(member.sessionId, {
          rootSessionId: swarm.rootSessionId,
          memberName: member.name,
        });
      }
    }
  }

  _epochFor(rootSessionId, memberName) {
    const key = `${rootSessionId}:${memberName}`;
    let rec = this._epochState.get(key);
    if (!rec) {
      rec = {
        postedSinceWake: false,
        parkedThisTurn: false,
        lastFailure: null,
        reportedRunIds: new Set(),
        currentWakeEpoch: 1,
        settledWakeEpoch: 0,
        lastWakeSeq: 0,
      };
      this._epochState.set(key, rec);
    }
    return rec;
  }

  _withSwarmLock(rootSessionId, fn) {
    const prev = this._locks.get(rootSessionId) || Promise.resolve();
    const next = prev.then(fn, fn);
    const tail = next.then(() => undefined, () => undefined);
    this._locks.set(rootSessionId, tail);
    return next.finally(() => {
      if (this._locks.get(rootSessionId) === tail) {
        this._locks.delete(rootSessionId);
      }
    });
  }

  _liveAgentMapFor(swarm) {
    const map = new Map();
    if (!swarm?.members || !this.ctx?.agents?.get) return map;
    for (const member of Object.values(swarm.members)) {
      if (!member?.sessionId) continue;
      const agent = this.ctx.agents.get(member.sessionId);
      if (!agent) continue;
      const sel = agent.model?.current?.() ?? agent.options;
      map.set(member.sessionId, {
        status: agent.status === 'running' ? 'working' : member.state,
        busy: agent.status === 'running',
        model: sel?.model || member.model || '',
        provider: sel?.provider || member.provider || '',
        reasoningEffort: sel?.reasoningEffort ?? member.reasoningEffort ?? null,
      });
    }
    return map;
  }

  _snapshotOf(swarm) {
    if (!swarm) return null;
    return this.store.getStateSnapshot(swarm, this._liveAgentMapFor(swarm));
  }

  registerSseClient(client) {
    if (client) this._sseClients.add(client);
  }

  unregisterSseClient(client) {
    this._sseClients.delete(client);
  }

  _broadcastSse(swarm, eventName, payload) {
    if (!swarm || this._sseClients.size === 0) return;
    const memberIds = new Set([swarm.rootSessionId]);
    for (const member of Object.values(swarm.members || {})) {
      if (member?.sessionId) memberIds.add(member.sessionId);
    }
    for (const client of [...this._sseClients]) {
      if (memberIds.has(client.sessionId)) {
        try {
          client.send(eventName, payload);
        } catch {
          this._sseClients.delete(client);
        }
      }
    }
  }

  _broadcastStateChange(swarm) {
    this._broadcastSse(swarm, 'state', { snapshot: this._snapshotOf(swarm) });
  }

  resolveSessionMemberSync(sessionId) {
    if (!sessionId) return null;
    const entry = this.sessionToSwarm.get(sessionId);
    if (entry) {
      const swarm = this.swarms.get(entry.rootSessionId);
      const member = swarm?.members?.[entry.memberName];
      if (swarm && member) return { swarm, member };
    }
    const directSwarm = this.swarms.get(sessionId);
    if (directSwarm?.members?.coordinator) {
      return { swarm: directSwarm, member: directSwarm.members.coordinator };
    }
    for (const swarm of this.swarms.values()) {
      for (const member of Object.values(swarm.members || {})) {
        if (member?.sessionId === sessionId) {
          this.sessionToSwarm.set(sessionId, {
            rootSessionId: swarm.rootSessionId,
            memberName: member.name,
          });
          return { swarm, member };
        }
      }
    }
    return null;
  }

  async resolveSwarmBySessionId(sessionId) {
    if (!sessionId) return null;
    const sync = this.resolveSessionMemberSync(sessionId);
    if (sync) return sync.swarm;

    const liveAgent = this.ctx?.agents?.get?.(sessionId);
    if (liveAgent && typeof this.ctx?.subagents?.rootOf === 'function') {
      try {
        const root = this.ctx.subagents.rootOf(liveAgent);
        if (root?.id) {
          const rootSync = this.resolveSessionMemberSync(root.id);
          if (rootSync) return rootSync.swarm;
          const loadedRoot = await this.store.loadSwarm(root.id);
          if (loadedRoot) {
            this._indexSwarm(loadedRoot);
            return loadedRoot;
          }
        }
      } catch {
        // Ignore UNAUTHORIZED when root is unavailable.
      }
    }

    try {
      const loaded = await this.store.loadSwarm(sessionId);
      if (loaded) {
        this._indexSwarm(loaded);
        return loaded;
      }
    } catch {
      // Ignore invalid id or corrupt read on unknown sessions.
    }
    return null;
  }

  async _requireMemberByAgent(agent) {
    if (!agent?.id) {
      throw new SwarmError('Swarm operation requires a live agent.', SWARM_ERROR_CODES.SWARM_NOT_ACTIVE);
    }
    let resolved = this.resolveSessionMemberSync(agent.id);
    if (!resolved && typeof this.ctx?.subagents?.rootOf === 'function') {
      try {
        const root = this.ctx.subagents.rootOf(agent);
        if (root?.id) {
          resolved = this.resolveSessionMemberSync(root.id);
          if (resolved) {
            const matched = Object.values(resolved.swarm.members || {}).find((m) => m?.sessionId === agent.id);
            if (matched) {
              resolved = { swarm: resolved.swarm, member: matched };
            } else {
              resolved = null;
            }
          }
        }
      } catch {
        // Ignore if agent is outside a subagent tree.
      }
    }
    if (!resolved) {
      throw new SwarmError('No active Swarm for this session. Start one with /swarm <task>.', SWARM_ERROR_CODES.SWARM_NOT_ACTIVE);
    }
    return resolved;
  }

  _agentCwd(agent) {
    try {
      if (agent?.session && typeof this.ctx?.workingDirectory?.get === 'function') {
        return this.ctx.workingDirectory.get(agent.session);
      }
    } catch {
      // Fall back to header/process cwd.
    }
    return agent?.session?.header?.cwd || this.ctx?.workingDirectory?.defaultDirectory || process.cwd();
  }

  _agentModelInfo(agent) {
    const sel = agent?.model?.current?.() ?? agent?.options ?? {};
    return {
      provider: sel?.provider || '',
      model: sel?.model || '',
      reasoningEffort: sel?.reasoningEffort ?? null,
    };
  }

  _onAgentStatus(agent, status) {
    if (!agent?.id) return;
    const resolved = this.resolveSessionMemberSync(agent.id);
    if (!resolved) return;
    const { swarm, member } = resolved;
    if (!swarm.active || member.state === 'killed') return;

    const epoch = this._epochFor(swarm.rootSessionId, member.name);
    const now = new Date().toISOString();
    let changed = false;

    if (status === 'running') {
      member.lastActivityAt = now;
      changed = true;
      if (member.state !== 'working') {
        member.state = 'working';
        member.parkedSince = null;
        if (epoch.currentWakeEpoch === epoch.settledWakeEpoch) {
          epoch.currentWakeEpoch += 1;
        }
        epoch.parkedThisTurn = false;
        epoch.postedSinceWake = false;
        epoch.lastFailure = null;
      }
    } else if (status === 'idle') {
      member.lastActivityAt = now;
      changed = true;
      if (member.role === 'coordinator') {
        if (member.state === 'working') {
          member.state = 'waiting';
        }
        this._flushCoordinatorQueue(swarm.rootSessionId);
      } else if (member.state === 'waiting' || epoch.parkedThisTurn) {
        if (member.state !== 'waiting') {
          member.state = 'waiting';
        }
      } else if (member.state === 'working') {
        member.state = 'stopped';
      }
    }

    if (changed) {
      void this.store.saveState(swarm).catch(() => {});
      this._broadcastStateChange(swarm);
    }
  }

  _onAgentDisposed(agent) {
    if (!agent?.id) return;
    const resolved = this.resolveSessionMemberSync(agent.id);
    if (!resolved) return;
    const { swarm, member } = resolved;
    if (member.state === 'killed') return;

    const epoch = this._epochFor(swarm.rootSessionId, member.name);
    let changed = false;

    if (member.role === 'worker') {
      if (member.state === 'waiting' || epoch.parkedThisTurn) {
        // Worker cleanly parked via swarm_wait; DSH disposes idle handle at zero cost.
        if (member.state !== 'waiting') {
          member.state = 'waiting';
          changed = true;
        }
      } else if (member.state === 'working') {
        member.state = 'stopped';
        changed = true;
      }
    } else if (member.state !== 'stopped') {
      member.state = 'stopped';
      changed = true;
    }

    if (changed) {
      member.lastActivityAt = new Date().toISOString();
      void this.store.saveState(swarm).catch(() => {});
      this._broadcastStateChange(swarm);
    }
  }

  _onSubagentEnd(info) {
    if (!info?.id) return;
    const resolved = this.resolveSessionMemberSync(info.id);
    if (!resolved) return;
    const { swarm, member } = resolved;
    void this._handleActivationSettlement(swarm, member, info.runId ?? null, {
      stopReason: info.stopReason,
      diagnostic: info.diagnostic,
      output: info.output ?? info.lastAssistantMessage ?? [],
    });
  }

  async _handleActivationSettlement(swarm, member, runId, result, wakeEpoch = null) {
    if (!swarm || !swarm.active || !member || member.state === 'killed') return;
    const epoch = this._epochFor(swarm.rootSessionId, member.name);
    if (runId) {
      if (epoch.reportedRunIds.has(runId)) return;
      epoch.reportedRunIds.add(runId);
    }

    // Deduplicate synchronously before any await because subagent/end fires just before activation.result settles.
    const targetWakeEpoch = Number.isInteger(wakeEpoch) ? wakeEpoch : epoch.currentWakeEpoch;
    if (targetWakeEpoch <= epoch.settledWakeEpoch) return;
    epoch.settledWakeEpoch = targetWakeEpoch;

    const now = new Date().toISOString();
    const stopReason = typeof result?.stopReason === 'string' && result.stopReason.trim()
      ? result.stopReason.trim()
      : null;

    member.lastActivityAt = now;
    member.lastSettledAt = now;
    if (stopReason) {
      member.lastStopReason = stopReason;
    }

    if (stopReason === 'error' || stopReason === 'max-tokens' || stopReason === 'refusal') {
      member.lastSettledSeq = swarm.latestSeq ?? member.lastSettledSeq ?? 0;
      const diagnostic = typeof result?.diagnostic === 'string' ? result.diagnostic.trim() : '';
      epoch.lastFailure = {
        stopReason,
        diagnostic,
        at: Date.now(),
      };
      if (member.state === 'working') {
        member.state = 'stopped';
      }
      await this.store.saveState(swarm).catch(() => {});
      this._broadcastStateChange(swarm);

      if (!epoch.postedSinceWake) {
        const targetParent = member.parentName || 'coordinator';
        const safeDiagnostic = diagnostic.replace(/(^|[^A-Za-z0-9._+-])@([a-z0-9])/g, '$1(at)$2');
        const detail = safeDiagnostic ? `: ${safeDiagnostic.slice(0, 240)}` : '';
        const notice = `@${targetParent} [error] Worker \`@${member.name}\` settled with stopReason="${stopReason}" without posting${detail}.`;
        try {
          await this._postSystemNotice(swarm, notice, member.channels?.[0] || 'main', 'error', {
            dedupKey: member.name,
            skipWakeup: !this.config.notifyCoordinatorOnWorkerError,
          });
        } catch {
          // Avoid crashing on settlement observer if swarm stopped concurrently.
        }
      }
      return;
    }

    const processedSeq = Math.max(
      member.lastSettledSeq ?? 0,
      member.lastPostSeq ?? 0,
      member.lastReadSeq ?? 0,
      epoch.lastWakeSeq ?? 0,
    );

    if (stopReason === 'completed') {
      const closingText = member.role !== 'coordinator' && !epoch.postedSinceWake
        ? extractClosingOutputText(result?.output ?? result?.lastAssistantMessage)
        : '';

      if (closingText) {
        const targetParent = member.parentName || 'coordinator';
        const bridgedBody = formatBridgedClosingBody(closingText, targetParent, swarm, member.name);
        const preferredChannel = member.channels?.[0] || 'main';
        const targetChannel = swarm.channels?.[preferredChannel] && !swarm.channels[preferredChannel].archived
          ? preferredChannel
          : 'main';

        epoch.postedSinceWake = true;
        epoch.parkedThisTurn = true;

        try {
          const postRes = await this._withSwarmLock(swarm.rootSessionId, async () => {
            if (!swarm.active || member.state === 'killed') return null;
            return this.boardRouter.post({
              state: swarm,
              author: member.name,
              body: bridgedBody,
              channel: targetChannel,
              kind: 'closing',
              validateScreenshotPath: (shotPath, st) => this._validateScreenshotCandidate(shotPath, st, member),
            });
          });

          if (postRes?.post) {
            const settledTs = postRes.post.ts || now;
            member.lastSettledSeq = postRes.post.seq;
            member.lastSettledAt = settledTs;
            member.lastActivityAt = settledTs;
            member.lastStopReason = 'completed';
            if (member.state !== 'killed') {
              member.state = 'waiting';
              member.parkedSince = member.lastSettledSeq;
            }
            await this.store.saveState(swarm).catch(() => {});
            this._broadcastStateChange(swarm);
            return;
          }
        } catch {
          // Persist settlement metadata even if concurrent stop prevented board posting.
        }
      }

      member.lastSettledSeq = processedSeq > 0 ? processedSeq : (swarm.latestSeq ?? 0);
      if (member.state === 'working') {
        member.state = epoch.parkedThisTurn ? 'waiting' : 'stopped';
        if (member.state === 'waiting') {
          member.parkedSince = member.lastSettledSeq;
        }
      }
      await this.store.saveState(swarm).catch(() => {});
      this._broadcastStateChange(swarm);
      return;
    }

    member.lastSettledSeq = processedSeq > 0 ? processedSeq : (swarm.latestSeq ?? 0);
    if (member.state === 'working') {
      member.state = epoch.parkedThisTurn ? 'waiting' : 'stopped';
    }
    await this.store.saveState(swarm).catch(() => {});
    this._broadcastStateChange(swarm);
  }

  _coordQueueFor(rootSessionId) {
    let q = this._coordQueues.get(rootSessionId);
    if (!q) {
      q = { items: [], timer: null };
      this._coordQueues.set(rootSessionId, q);
    }
    return q;
  }

  _clearCoordinatorQueue(rootSessionId) {
    const q = this._coordQueues.get(rootSessionId);
    if (!q) return;
    if (q.timer) {
      clearTimeout(q.timer);
      q.timer = null;
    }
    q.items = [];
    this._coordQueues.delete(rootSessionId);
  }

  _clearSystemNoticeRateFor(rootSessionId) {
    const prefix = `${rootSessionId}:`;
    for (const key of [...this._systemNoticeRate.keys()]) {
      if (key.startsWith(prefix)) {
        this._systemNoticeRate.delete(key);
      }
    }
  }

  _formatCoordinatorWakeText(posts) {
    if (posts.length === 1) {
      const post = posts[0];
      return [
        `[Swarm #${post.seq} | #${post.channel || 'main'} | from @${post.author}]`,
        post.body,
        '',
        `Use read_board({ since: ${Math.max(0, (post.seq || 1) - 1)} }) if you need surrounding context.`,
      ].join('\n');
    }
    const firstSeq = posts[0].seq || 1;
    const lastSeq = posts[posts.length - 1].seq || firstSeq;
    const entries = posts.map((post) => (
      `#${post.seq} [#${post.channel || 'main'} | @${post.author}]:\n${post.body}`
    ));
    return [
      `[Swarm batch: ${posts.length} updates | #${firstSeq}–#${lastSeq}]`,
      '',
      entries.join('\n\n---\n\n'),
      '',
      `Use read_board({ since: ${Math.max(0, firstSeq - 1)} }) if you need surrounding context.`,
    ].join('\n');
  }

  _deliverToCoordinator(coordAgent, wakeText) {
    const content = [{ type: 'text', text: wakeText }];
    const msg = createUserMessage({
      content,
      source: { kind: 'dsh-swarm', form: 'relay' },
    });
    if (coordAgent.status === 'idle' && typeof coordAgent.followup === 'function') {
      coordAgent.followup(msg);
      return true;
    }
    if (this.config.steerCoordinatorWhenWorking && typeof coordAgent.steer === 'function') {
      coordAgent.steer(msg);
      return true;
    }
    if (coordAgent.status !== 'running' && typeof coordAgent.followup === 'function') {
      coordAgent.followup(msg);
      return true;
    }
    return false;
  }

  _flushCoordinatorQueue(rootSessionId) {
    const q = this._coordQueues.get(rootSessionId);
    if (!q) return false;
    if (q.timer) {
      clearTimeout(q.timer);
      q.timer = null;
    }
    if (q.items.length === 0) return false;

    const swarm = this.swarms.get(rootSessionId);
    const coordinator = swarm?.members?.coordinator;
    if (!swarm || !swarm.active || !coordinator || coordinator.state === 'killed') {
      this._clearCoordinatorQueue(rootSessionId);
      return false;
    }

    const coordAgent = this.ctx?.agents?.get?.(coordinator.sessionId);
    if (!coordAgent) return false;
    if (coordAgent.status === 'running' && !this.config.steerCoordinatorWhenWorking) {
      return false;
    }

    const readSeq = coordinator.lastReadSeq ?? 0;
    const pending = q.items
      .filter((p) => !Number.isInteger(p?.seq) || p.seq > readSeq)
      .sort((a, b) => (a.seq || 0) - (b.seq || 0));
    q.items = [];

    if (pending.length === 0) return false;
    const wakeText = this._formatCoordinatorWakeText(pending);
    return this._deliverToCoordinator(coordAgent, wakeText);
  }

  _enqueueCoordinatorNotification(targetMember, post, state) {
    const q = this._coordQueueFor(state.rootSessionId);
    const seq = post?.seq;
    const existingIdx = Number.isInteger(seq) ? q.items.findIndex((p) => p.seq === seq) : -1;
    if (existingIdx >= 0) {
      q.items[existingIdx] = post;
    } else {
      q.items.push(post);
    }

    const coordAgent = this.ctx?.agents?.get?.(targetMember.sessionId);
    if (!coordAgent) return;

    const isBusy = coordAgent.status === 'running';
    if (isBusy && !this.config.steerCoordinatorWhenWorking) {
      // Wait for idle transition instead of interrupting coordinator mid-turn with steer().
      return;
    }

    const windowMs = Number(this.config.coordinatorBatchWindowMs) || 0;
    if (windowMs <= 0 || post?.kind === 'closing') {
      this._flushCoordinatorQueue(state.rootSessionId);
      return;
    }

    if (!q.timer) {
      q.timer = setTimeout(() => {
        q.timer = null;
        this._flushCoordinatorQueue(state.rootSessionId);
      }, windowMs);
      q.timer.unref?.();
    }
  }

  async _postSystemNotice(swarm, body, channel = 'main', kind = 'system', options = {}) {
    const { skipWakeup = false, dedupKey = '' } = options || {};
    let finalBody = body;
    if (kind === 'error' || kind === 'stall') {
      const cooldownSec = Number(this.config.systemNoticeCooldownSec) || 0;
      if (cooldownSec > 0) {
        const key = `${swarm.rootSessionId}:${kind}:${dedupKey || 'default'}`;
        const now = Date.now();
        const prev = this._systemNoticeRate.get(key);
        if (prev && now - prev.lastAt < cooldownSec * 1000) {
          prev.suppressedCount += 1;
          return null;
        }
        if (prev?.suppressedCount > 0) {
          finalBody = `[suppressed ${prev.suppressedCount} similar notice(s)] ${body}`;
        }
        this._systemNoticeRate.set(key, { lastAt: now, suppressedCount: 0 });
      }
    }
    return this._withSwarmLock(swarm.rootSessionId, async () => {
      if (!swarm.active) return null;
      const targetChannel = swarm.channels?.[channel] && !swarm.channels[channel].archived ? channel : 'main';
      return this.boardRouter.post({
        state: swarm,
        author: 'system',
        body: finalBody,
        channel: targetChannel,
        skipWakeup,
        kind,
      });
    });
  }

  async _notifyMember(targetMember, post, state) {
    if (!targetMember || targetMember.state === 'killed') return;
    const epoch = this._epochFor(state.rootSessionId, targetMember.name);
    epoch.currentWakeEpoch += 1;
    epoch.postedSinceWake = false;
    epoch.parkedThisTurn = false;
    epoch.lastFailure = null;
    if (Number.isInteger(post?.seq) && post.seq > (epoch.lastWakeSeq ?? 0)) {
      epoch.lastWakeSeq = post.seq;
    }
    targetMember.lastActivityAt = new Date().toISOString();

    const wakeText = [
      `[Swarm #${post.seq} | #${post.channel || 'main'} | from @${post.author}]`,
      post.body,
      '',
      `Use read_board({ since: ${Math.max(0, (post.seq || 1) - 1)} }) if you need surrounding context.`,
    ].join('\n');

    const content = [{ type: 'text', text: wakeText }];
    const senderAgent = this._activeSenders.get(state.rootSessionId) || null;
    const signal = this._lifecycle.signal;

    try {
      if (targetMember.role === 'coordinator') {
        const coordAgent = this.ctx?.agents?.get?.(targetMember.sessionId);
        if (!coordAgent) return;
        if (this.config.steerCoordinatorWhenWorking && (Number(this.config.coordinatorBatchWindowMs) || 0) === 0) {
          if (senderAgent && senderAgent.id !== coordAgent.id && typeof this.ctx?.subagents?.sendMessage === 'function') {
            await this.ctx.subagents.sendMessage(senderAgent, coordAgent.id, content, { signal });
            return;
          }
          const msg = createUserMessage({
            content,
            source: { kind: 'dsh-swarm', form: 'relay' },
          });
          if (coordAgent.status === 'idle' && typeof coordAgent.followup === 'function') {
            coordAgent.followup(msg);
          } else if (typeof coordAgent.steer === 'function') {
            coordAgent.steer(msg);
          } else if (typeof coordAgent.followup === 'function') {
            coordAgent.followup(msg);
          }
          return;
        }
        this._enqueueCoordinatorNotification(targetMember, post, state);
        return;
      }

      if (senderAgent && senderAgent.id !== targetMember.sessionId && typeof this.ctx?.subagents?.sendMessage === 'function') {
        await this.ctx.subagents.sendMessage(senderAgent, targetMember.sessionId, content, { signal });
        return;
      }

      if (typeof this.ctx?.subagents?.prompt === 'function') {
        await this.ctx.subagents.prompt({
          requestId: brandString(crypto.randomUUID()),
          childSessionId: targetMember.sessionId,
          delivery: 'steer',
          content,
        }, signal);
        return;
      }

      const rootAgent = this.ctx?.agents?.get?.(state.rootSessionId);
      if (rootAgent && rootAgent.id !== targetMember.sessionId && typeof this.ctx?.subagents?.sendMessage === 'function') {
        await this.ctx.subagents.sendMessage(rootAgent, targetMember.sessionId, content, { signal });
        return;
      }

      const liveTarget = this.ctx?.agents?.get?.(targetMember.sessionId);
      if (liveTarget) {
        const msg = createUserMessage({
          content,
          source: { kind: 'dsh-swarm', form: 'relay' },
        });
        if (liveTarget.status === 'idle' && typeof liveTarget.followup === 'function') {
          liveTarget.followup(msg);
        } else if (typeof liveTarget.steer === 'function') {
          liveTarget.steer(msg);
        }
      }
    } catch (err) {
      if (targetMember.role === 'worker' && targetMember.state === 'working') {
        targetMember.state = 'stopped';
        await this.store.saveState(state).catch(() => {});
        this._broadcastStateChange(state);
      }
      throw err;
    }
  }

  _validateScreenshotCandidate(shotPath, state, authorMember = null) {
    if (typeof shotPath !== 'string' || !shotPath.trim() || shotPath.includes('\0')) {
      return { valid: false, reason: 'invalid path' };
    }
    const ext = path.extname(shotPath.trim()).toLowerCase();
    if (!IMAGE_EXTENSIONS.has(ext)) {
      return { valid: false, reason: `unsupported image extension "${ext || '(none)'}"` };
    }
    const baseDir = path.resolve(authorMember?.workspacePath || state.baseCwd || process.cwd());
    if (!path.isAbsolute(shotPath.trim())) {
      const resolved = path.resolve(baseDir, shotPath.trim());
      if (!isWithinBase(resolved, baseDir)) {
        return { valid: false, reason: 'relative screenshot path escapes workspace' };
      }
      return { valid: true, resolvedPath: resolved };
    }
    return { valid: true, resolvedPath: path.resolve(shotPath.trim()) };
  }

  /**
   * `/swarm <task>` entry point on a root DSH session.
   */
  async startSwarm(rootAgent, { task, attachments = [], title = '' } = {}, signal) {
    throwIfAborted(signal);
    if (!rootAgent?.id) {
      throw new SwarmError('Cannot start Swarm without an active root agent.', SWARM_ERROR_CODES.SWARM_NOT_ACTIVE);
    }
    if (rootAgent.session?.header?.origin === 'subagent') {
      throw new SwarmError('Swarm must be started from a root conversation, not a subagent.', SWARM_ERROR_CODES.SWARM_PERMISSION_DENIED);
    }
    const taskText = String(task || '').trim();
    if (!taskText) {
      throw new SwarmError('Swarm task description cannot be empty.', SWARM_ERROR_CODES.SWARM_INVALID_NAME);
    }

    return this._withSwarmLock(rootAgent.id, async () => {
      throwIfAborted(signal);
      let swarm = this.swarms.get(rootAgent.id) || await this.store.loadSwarm(rootAgent.id);
      const modelInfo = this._agentModelInfo(rootAgent);
      const baseCwd = this._agentCwd(rootAgent);

      if (!swarm || !swarm.active || swarm.done) {
        if (swarm) {
          for (const m of Object.values(swarm.members || {})) {
            if (m?.sessionId && m.sessionId !== rootAgent.id) {
              this.sessionToSwarm.delete(m.sessionId);
            }
          }
          try {
            await fs.rm(this.store._boardPath(rootAgent.id), { force: true });
          } catch {
            // Ignore missing board file.
          }
          this.store._seqCache?.delete?.(rootAgent.id);
        }
        swarm = this.store.createInitialState({
          rootSessionId: rootAgent.id,
          title: title || deriveTitleFromTask(taskText),
          baseCwd,
          coordinatorSessionId: rootAgent.id,
          coordinatorModel: modelInfo.model,
          coordinatorProvider: modelInfo.provider,
          coordinatorReasoningEffort: modelInfo.reasoningEffort,
        });
      } else {
        swarm.active = true;
        if (title) swarm.title = title;
        if (swarm.members?.coordinator) {
          swarm.members.coordinator.state = 'working';
          swarm.members.coordinator.lastActivityAt = new Date().toISOString();
          swarm.members.coordinator.model = modelInfo.model || swarm.members.coordinator.model;
          swarm.members.coordinator.provider = modelInfo.provider || swarm.members.coordinator.provider;
        }
      }

      this._indexSwarm(swarm);
      await this.store.saveState(swarm);

      const postRes = await this.boardRouter.post({
        state: swarm,
        author: 'user',
        body: taskText,
        channel: 'main',
        skipWakeup: true,
        validateScreenshotPath: (shotPath, st) => this._validateScreenshotCandidate(shotPath, st),
      });

      this._broadcastStateChange(swarm);

      const kickoffMessage = createUserMessage({
        content: [
          ...(Array.isArray(attachments) ? attachments : []),
          {
            type: 'text',
            text: `Swarm "${swarm.title || swarm.swarmId}" is now active (Board #${postRes.post.seq}).\n\nTask:\n${taskText}\n\nDecompose the work, set a title/plan if helpful, add needed workers with \`swarm\`, and coordinate via the shared board.`,
          },
        ],
        source: { kind: 'user' },
      });

      if (typeof rootAgent.followup === 'function') {
        rootAgent.followup(kickoffMessage);
      } else if (typeof rootAgent.steer === 'function') {
        rootAgent.steer(kickoffMessage);
      }

      return {
        ok: true,
        rootSessionId: swarm.rootSessionId,
        title: swarm.title,
        seq: postRes.post.seq,
      };
    });
  }

  async getFormattedStatus(agentOrSessionId) {
    const swarm = typeof agentOrSessionId === 'string'
      ? await this.resolveSwarmBySessionId(agentOrSessionId)
      : (this.resolveSessionMemberSync(agentOrSessionId?.id)?.swarm
          || await this.resolveSwarmBySessionId(agentOrSessionId?.id));
    if (!swarm) {
      return 'No active Swarm for this session. Start one with `/swarm <task>`.';
    }
    return buildStatusSummary(this._snapshotOf(swarm)).text;
  }

  async postUserMessage(agent, body, channel = 'main', signal) {
    throwIfAborted(signal);
    const { swarm } = await this._requireMemberByAgent(agent);
    return this.postUserMessageBySessionId(swarm.rootSessionId, body, channel, signal);
  }

  async postUserMessageBySessionId(sessionId, body, channel = 'main', signal) {
    throwIfAborted(signal);
    const swarm = await this.resolveSwarmBySessionId(sessionId);
    if (!swarm || !swarm.active) {
      throw new SwarmError('No active Swarm for this session.', SWARM_ERROR_CODES.SWARM_NOT_ACTIVE);
    }
    return this._withSwarmLock(swarm.rootSessionId, async () => {
      throwIfAborted(signal);
      const res = await this.boardRouter.post({
        state: swarm,
        author: 'user',
        body: String(body),
        channel: channel || 'main',
        validateScreenshotPath: (shotPath, st) => this._validateScreenshotCandidate(shotPath, st),
      });
      this._broadcastStateChange(swarm);
      return {
        seq: res.post.seq,
        channel: res.post.channel,
        post: res.post,
        woken: res.woken,
        warnings: res.warnings,
        done: res.done,
      };
    });
  }

  async stopSwarm(agentOrSessionId, { reason = 'Stopped by user' } = {}, signal) {
    throwIfAborted(signal);
    const sessionId = typeof agentOrSessionId === 'string' ? agentOrSessionId : agentOrSessionId?.id;
    const swarm = await this.resolveSwarmBySessionId(sessionId);
    if (!swarm) {
      throw new SwarmError('No Swarm found for this session.', SWARM_ERROR_CODES.SWARM_NOT_ACTIVE);
    }

    return this._withSwarmLock(swarm.rootSessionId, async () => {
      throwIfAborted(signal);
      const interrupted = [];
      for (const member of Object.values(swarm.members || {})) {
        if (!member || member.state === 'killed') continue;
        if (member.role === 'worker' && member.state === 'working') {
          try {
            this.ctx?.subagents?.interrupt?.(member.sessionId, { kind: 'user' });
            interrupted.push(member.name);
          } catch {
            // Best-effort interrupt.
          }
        }
        if (member.state === 'working' || member.state === 'waiting') {
          member.state = 'stopped';
          member.parkedSince = null;
        }
      }

      if (swarm.active) {
        await this.boardRouter.post({
          state: swarm,
          author: 'system',
          body: `[stopped] ${reason}`,
          channel: 'main',
          skipWakeup: true,
          kind: 'system',
        });
      }

      swarm.active = false;
      this._clearCoordinatorQueue(swarm.rootSessionId);
      this._clearSystemNoticeRateFor(swarm.rootSessionId);
      await this.store.saveState(swarm);
      this._broadcastStateChange(swarm);

      return {
        ok: true,
        interrupted,
        latestSeq: swarm.latestSeq,
        reason,
      };
    });
  }

  async cleanupSwarm(agentOrSessionId, signal) {
    throwIfAborted(signal);
    const sessionId = typeof agentOrSessionId === 'string' ? agentOrSessionId : agentOrSessionId?.id;
    const swarm = await this.resolveSwarmBySessionId(sessionId);
    if (!swarm) {
      throw new SwarmError('No Swarm found for this session.', SWARM_ERROR_CODES.SWARM_NOT_ACTIVE);
    }

    return this._withSwarmLock(swarm.rootSessionId, async () => {
      throwIfAborted(signal);
      const cleaned = [];
      const warnings = [];
      for (const member of Object.values(swarm.members || {})) {
        if (!member || !member.ownedPath) continue;
        const canClean = !swarm.active || member.state === 'killed' || member.state === 'stopped';
        if (!canClean) continue;
        const res = await this.workspaceManager.cleanupWorkspace(member, { signal });
        if (res.cleaned) {
          cleaned.push(member.name);
          member.ownedPath = null;
        }
        if (res.warning) {
          warnings.push(`${member.name}: ${res.warning}`);
        }
      }
      await this.store.saveState(swarm);
      this._broadcastStateChange(swarm);
      return { ok: true, cleaned, warnings };
    });
  }

  async postBoardMessage(callerAgent, { body, channel = 'main' }, signal) {
    throwIfAborted(signal);
    const { swarm, member } = await this._requireMemberByAgent(callerAgent);
    if (!swarm.active) {
      throw new SwarmError('No active Swarm for this session.', SWARM_ERROR_CODES.SWARM_NOT_ACTIVE);
    }

    return this._withSwarmLock(swarm.rootSessionId, async () => {
      throwIfAborted(signal);
      const epoch = this._epochFor(swarm.rootSessionId, member.name);
      epoch.postedSinceWake = true;
      epoch.parkedThisTurn = false;
      member.lastActivityAt = new Date().toISOString();
      this._activeSenders.set(swarm.rootSessionId, callerAgent);
      try {
        const res = await this.boardRouter.post({
          state: swarm,
          author: member.name,
          body,
          channel: channel || 'main',
          validateScreenshotPath: (shotPath, st) => this._validateScreenshotCandidate(shotPath, st, member),
        });
        this._broadcastStateChange(swarm);
        const wokenText = res.woken.length > 0 ? ` (woken: ${res.woken.map((n) => `@${n}`).join(', ')})` : '';
        const warnText = res.warnings.length > 0 ? ` Warnings: ${res.warnings.join('; ')}` : '';
        return {
          ok: true,
          seq: res.post.seq,
          channel: res.post.channel,
          author: member.name,
          woken: res.woken,
          warnings: res.warnings,
          screenshotsCount: res.post.screenshots.length,
          text: `Posted #${res.post.seq} to #${res.post.channel}${wokenText}.${warnText}`,
        };
      } finally {
        this._activeSenders.delete(swarm.rootSessionId);
      }
    });
  }

  async readBoard(callerAgent, { since = 0, limit, channel = null, status = false } = {}, signal) {
    throwIfAborted(signal);
    const { swarm, member } = await this._requireMemberByAgent(callerAgent);
    if (status) {
      const snapshot = this._snapshotOf(swarm);
      const summary = buildStatusSummary(snapshot);
      return {
        ok: true,
        mode: 'status',
        latestSeq: summary.latestSeq,
        text: summary.text,
      };
    }

    const res = await this.boardRouter.read({
      state: swarm,
      readerName: member.name,
      since,
      limit,
      channel: channel || null,
    });

    const formattedPosts = res.posts.length === 0
      ? `No messages after #${since} (board head: #${res.latestSeq}).`
      : res.posts
          .map((p) => `#${p.seq} [@${p.author} in #${p.channel}] (${p.ts}):\n${p.body}`)
          .join('\n\n---\n\n');

    return {
      ok: true,
      mode: 'messages',
      latestSeq: res.latestSeq,
      ...(channel ? { channel } : {}),
      posts: res.posts,
      text: formattedPosts,
    };
  }

  async waitOnBoard(callerAgent, { since = 0, mentionsOnly = true, channels = null } = {}, signal) {
    throwIfAborted(signal);
    const { swarm, member } = await this._requireMemberByAgent(callerAgent);
    return this._withSwarmLock(swarm.rootSessionId, async () => {
      throwIfAborted(signal);
      member.lastActivityAt = new Date().toISOString();
      const res = await this.boardRouter.checkWait({
        state: swarm,
        memberName: member.name,
        since,
        mentionsOnly,
        channels: Array.isArray(channels) && channels.length > 0 ? channels : null,
      });

      const epoch = this._epochFor(swarm.rootSessionId, member.name);
      if (res.status === 'unread') {
        epoch.parkedThisTurn = false;
        const formatted = res.posts
          .map((p) => `#${p.seq} [@${p.author} in #${p.channel}] (${p.ts}):\n${p.body}`)
          .join('\n\n---\n\n');
        return {
          ok: true,
          status: 'unread',
          latestSeq: res.latestSeq,
          posts: res.posts,
          text: `Found ${res.posts.length} unread matching message(s) (head #${res.latestSeq}):\n\n${formatted}`,
        };
      }

      epoch.parkedThisTurn = true;
      this._broadcastStateChange(swarm);
      return {
        ok: true,
        status: 'parked',
        latestSeq: res.latestSeq,
        parkedSince: res.parkedSince,
        mentionsOnly: res.mentionsOnly,
        text: `Parked at #${res.parkedSince} (mentions_only=${res.mentionsOnly}, head #${res.latestSeq}). End your turn now to wait for board updates.`,
      };
    });
  }

  async updatePlan(callerAgent, plan, signal) {
    throwIfAborted(signal);
    const { swarm, member } = await this._requireMemberByAgent(callerAgent);
    if (!swarm.active) {
      throw new SwarmError('No active Swarm for this session.', SWARM_ERROR_CODES.SWARM_NOT_ACTIVE);
    }
    if (member.role !== 'coordinator') {
      throw new SwarmError('Only the Swarm coordinator can update the Swarm plan.', SWARM_ERROR_CODES.SWARM_PERMISSION_DENIED);
    }

    return this._withSwarmLock(swarm.rootSessionId, async () => {
      throwIfAborted(signal);
      const updatedAt = new Date().toISOString();
      swarm.plan = {
        goal: {
          title: plan.goal.title,
          line: plan.goal.line,
        },
        tasks: { ...(plan.tasks || {}) },
        threads: Array.isArray(plan.threads) ? plan.threads : [],
        updatedAt,
      };
      await this.store.saveState(swarm);
      this._broadcastStateChange(swarm);
      const threadCount = swarm.plan.threads.length;
      const taskCount = Object.keys(swarm.plan.tasks).length;
      return {
        ok: true,
        threadCount,
        taskCount,
        updatedAt,
        text: `Updated Swarm plan "${swarm.plan.goal.title}" (${threadCount} thread(s), ${taskCount} task(s)).`,
      };
    });
  }

  async executeSwarmAction(callerAgent, args, signal) {
    throwIfAborted(signal);
    const { swarm, member } = await this._requireMemberByAgent(callerAgent);

    switch (args.action) {
      case 'status': {
        const snapshot = this._snapshotOf(swarm);
        const summary = buildStatusSummary(snapshot);
        return {
          ok: true,
          action: 'status',
          swarm: snapshot,
          text: summary.text,
        };
      }

      case 'models': {
        const cur = this._agentModelInfo(callerAgent);
        const models = await this.modelResolver.listModels({
          all: Boolean(args.all),
          currentProvider: cur.provider || null,
          currentModel: cur.model || null,
        });
        const text = models.length === 0
          ? 'No LLM models available.'
          : models
              .map((m) => {
                const eff = m.reasoningEfforts?.length > 0 ? ` [efforts: ${m.reasoningEfforts.join(', ')}]` : '';
                const curTag = m.current ? ' *current*' : '';
                return `- ${m.id} (${m.displayName})${eff}${curTag}`;
              })
              .join('\n');
        return {
          ok: true,
          action: 'models',
          models,
          text,
        };
      }

      case 'title': {
        if (!swarm.active) {
          throw new SwarmError('No active Swarm for this session.', SWARM_ERROR_CODES.SWARM_NOT_ACTIVE);
        }
        if (member.role !== 'coordinator') {
          throw new SwarmError('Only the Swarm coordinator can set the Swarm title.', SWARM_ERROR_CODES.SWARM_PERMISSION_DENIED);
        }
        return this._setTitleLocked(swarm, args.title.trim(), signal);
      }

      case 'channel':
        return this._executeChannelAction(swarm, member, args, signal);

      case 'add':
        return this._executeAddAction(swarm, member, callerAgent, args, signal);

      case 'model':
        return this._executeModelAction(swarm, member, callerAgent, args, signal);

      case 'kill':
        return this._executeKillAction(swarm, member, callerAgent, args, signal);

      default:
        throw new SwarmError(`Unsupported swarm action "${String(args.action)}".`, SWARM_ERROR_CODES.SWARM_INVALID_NAME);
    }
  }

  async _setTitleLocked(swarm, title, signal) {
    return this._withSwarmLock(swarm.rootSessionId, async () => {
      throwIfAborted(signal);
      if (!title || !title.trim()) {
        throw new SwarmError('Swarm title must be a non-empty string.', SWARM_ERROR_CODES.SWARM_INVALID_NAME);
      }
      swarm.title = title.trim();
      await this.store.saveState(swarm);
      this._broadcastStateChange(swarm);
      return {
        ok: true,
        action: 'title',
        title: swarm.title,
        text: `Swarm title set to "${swarm.title}".`,
      };
    });
  }

  async _executeChannelAction(swarm, callerMember, args, signal) {
    if (!swarm.active && args.op !== 'list') {
      throw new SwarmError('No active Swarm for this session.', SWARM_ERROR_CODES.SWARM_NOT_ACTIVE);
    }
    return this._withSwarmLock(swarm.rootSessionId, async () => {
      throwIfAborted(signal);
      if (!swarm.channels) swarm.channels = {};

      switch (args.op) {
        case 'list': {
          const channels = Object.values(swarm.channels).map((ch) => ({
            ...ch,
            subscribers: Object.values(swarm.members || {})
              .filter((m) => m && m.state !== 'killed' && (m.channels || ['main']).includes(ch.name))
              .map((m) => m.name),
          }));
          const text = channels
            .map((ch) => `- #${ch.name}${ch.archived ? ' [archived]' : ''}${ch.topic ? ` — ${ch.topic}` : ''} (members: ${ch.subscribers.join(', ') || 'none'})`)
            .join('\n');
          return { ok: true, action: 'channel', op: 'list', channels, text };
        }

        case 'create': {
          const chName = validateChannelName(args.channel.trim());
          if (chName === 'main' || swarm.channels[chName]) {
            throw new SwarmError(`Channel "#${chName}" already exists.`, SWARM_ERROR_CODES.SWARM_DUPLICATE_MEMBER);
          }
          const created = {
            name: chName,
            topic: typeof args.topic === 'string' ? args.topic.trim() : '',
            creator: callerMember.name,
            archived: false,
            createdAt: new Date().toISOString(),
          };
          swarm.channels[chName] = created;
          if (!Array.isArray(callerMember.channels)) callerMember.channels = ['main'];
          if (!callerMember.channels.includes(chName)) callerMember.channels.push(chName);
          await this.store.saveState(swarm);
          this._broadcastStateChange(swarm);
          return {
            ok: true,
            action: 'channel',
            op: 'create',
            channel: chName,
            text: `Created channel #${chName}.`,
          };
        }

        case 'subscribe': {
          const chName = validateChannelName(args.channel.trim());
          const chRec = swarm.channels[chName];
          if (!chRec) {
            throw new SwarmError(`Channel "#${chName}" does not exist.`, SWARM_ERROR_CODES.SWARM_CHANNEL_DENIED);
          }
          if (chRec.archived) {
            throw new SwarmError(`Channel "#${chName}" is archived.`, SWARM_ERROR_CODES.SWARM_CHANNEL_ARCHIVED);
          }
          const targetName = args.target?.trim() || callerMember.name;
          const targetMember = swarm.members?.[targetName];
          if (!targetMember) {
            throw new SwarmError(`Swarm member "${targetName}" not found.`, SWARM_ERROR_CODES.SWARM_MEMBER_NOT_FOUND);
          }
          if (targetMember.state === 'killed') {
            throw new SwarmError(`Swarm member "${targetName}" has been killed.`, SWARM_ERROR_CODES.SWARM_MEMBER_KILLED);
          }
          if (
            callerMember.role !== 'coordinator'
            && targetName !== callerMember.name
            && targetMember.parentName !== callerMember.name
          ) {
            throw new SwarmError(
              `Member "${callerMember.name}" cannot modify channel subscriptions for "${targetName}".`,
              SWARM_ERROR_CODES.SWARM_PERMISSION_DENIED,
            );
          }
          if (!Array.isArray(targetMember.channels)) targetMember.channels = ['main'];
          if (!targetMember.channels.includes(chName)) targetMember.channels.push(chName);
          await this.store.saveState(swarm);
          this._broadcastStateChange(swarm);
          return {
            ok: true,
            action: 'channel',
            op: 'subscribe',
            channel: chName,
            name: targetName,
            text: `Subscribed @${targetName} to #${chName}.`,
          };
        }

        case 'unsubscribe': {
          const chName = validateChannelName(args.channel.trim());
          if (chName === 'main') {
            throw new SwarmError('Cannot unsubscribe from #main.', SWARM_ERROR_CODES.SWARM_CHANNEL_DENIED);
          }
          if (!swarm.channels[chName]) {
            throw new SwarmError(`Channel "#${chName}" does not exist.`, SWARM_ERROR_CODES.SWARM_CHANNEL_DENIED);
          }
          const targetName = args.target?.trim() || callerMember.name;
          const targetMember = swarm.members?.[targetName];
          if (!targetMember) {
            throw new SwarmError(`Swarm member "${targetName}" not found.`, SWARM_ERROR_CODES.SWARM_MEMBER_NOT_FOUND);
          }
          if (
            callerMember.role !== 'coordinator'
            && targetName !== callerMember.name
            && targetMember.parentName !== callerMember.name
          ) {
            throw new SwarmError(
              `Member "${callerMember.name}" cannot modify channel subscriptions for "${targetName}".`,
              SWARM_ERROR_CODES.SWARM_PERMISSION_DENIED,
            );
          }
          targetMember.channels = (targetMember.channels || ['main']).filter((c) => c !== chName);
          if (!targetMember.channels.includes('main')) targetMember.channels.unshift('main');
          await this.store.saveState(swarm);
          this._broadcastStateChange(swarm);
          return {
            ok: true,
            action: 'channel',
            op: 'unsubscribe',
            channel: chName,
            name: targetName,
            text: `Unsubscribed @${targetName} from #${chName}.`,
          };
        }

        case 'archive': {
          const chName = validateChannelName(args.channel.trim());
          if (chName === 'main') {
            throw new SwarmError('Cannot archive #main.', SWARM_ERROR_CODES.SWARM_CHANNEL_DENIED);
          }
          const chRec = swarm.channels[chName];
          if (!chRec) {
            throw new SwarmError(`Channel "#${chName}" does not exist.`, SWARM_ERROR_CODES.SWARM_CHANNEL_DENIED);
          }
          if (callerMember.role !== 'coordinator' && chRec.creator !== callerMember.name) {
            throw new SwarmError(
              `Only coordinator or channel creator "${chRec.creator}" can archive #${chName}.`,
              SWARM_ERROR_CODES.SWARM_PERMISSION_DENIED,
            );
          }
          chRec.archived = true;
          await this.store.saveState(swarm);
          this._broadcastStateChange(swarm);
          return {
            ok: true,
            action: 'channel',
            op: 'archive',
            channel: chName,
            text: `Archived channel #${chName}.`,
          };
        }

        default:
          throw new SwarmError(`Unsupported channel op "${String(args.op)}".`, SWARM_ERROR_CODES.SWARM_INVALID_NAME);
      }
    });
  }

  async _readForkTranscript(forkMember, signal) {
    throwIfAborted(signal);
    const targetId = forkMember.sessionId;
    if (!targetId) {
      throw new SwarmError(`Cannot fork "@${forkMember.name}": missing sessionId.`, SWARM_ERROR_CODES.SWARM_FORK_UNAVAILABLE);
    }

    const live = this.ctx?.agents?.get?.(targetId);
    if (live?.session?.snapshotEvents) {
      const events = live.session.snapshotEvents();
      return formatTranscriptFromEvents(events, forkMember.name);
    }

    const sessionQuery = this.ctx?.get?.('sessionQuery') ?? this.ctx?.sessionQuery;
    if (typeof sessionQuery?.observeSession === 'function') {
      let obs;
      try {
        obs = await sessionQuery.observeSession(targetId, { signal });
        const events = obs?.events || [];
        return formatTranscriptFromEvents(events, forkMember.name);
      } catch (err) {
        if (isAbortError(err)) throw err;
        throw new SwarmError(
          `Cannot fork "@${forkMember.name}": ${err instanceof Error ? err.message : String(err)}`,
          SWARM_ERROR_CODES.SWARM_FORK_UNAVAILABLE,
          { cause: err },
        );
      } finally {
        try { obs?.[Symbol.dispose]?.(); } catch {}
      }
    }

    const persistence = this.ctx?.get?.('sessionPersistence') ?? this.ctx?.sessionPersistence;
    if (typeof persistence?.open === 'function') {
      let stored;
      try {
        stored = await persistence.open(targetId, 'read');
        const { events = [] } = await stored.read(0, 500);
        return formatTranscriptFromEvents(events, forkMember.name);
      } catch (err) {
        if (isAbortError(err)) throw err;
        throw new SwarmError(
          `Cannot fork "@${forkMember.name}": ${err instanceof Error ? err.message : String(err)}`,
          SWARM_ERROR_CODES.SWARM_FORK_UNAVAILABLE,
          { cause: err },
        );
      } finally {
        try { await stored?.[Symbol.asyncDispose]?.(); } catch {}
      }
    }

    throw new SwarmError(
      `Cannot fork "@${forkMember.name}": session transcript is unavailable.`,
      SWARM_ERROR_CODES.SWARM_FORK_UNAVAILABLE,
    );
  }

  async _resolveWorkerModel(targetName, requestedModel, callerAgent) {
    const fallback = this._agentModelInfo(callerAgent);
    const trimmedReq = typeof requestedModel === 'string' ? requestedModel.trim() : '';
    if (trimmedReq) {
      const resolved = await this.modelResolver.resolveModel(trimmedReq, {
        fallbackProvider: fallback.provider || null,
        fallbackModel: fallback.model || null,
      });
      return { resolved, hasExplicitOverride: true };
    }

    const isVerifier = targetName === 'verifier' || targetName.startsWith('verifier-');
    const configuredQuery = isVerifier
      ? (this.config.defaultVerifierModel || '').trim()
      : (this.config.defaultWorkerModel || '').trim();

    if (configuredQuery) {
      const resolved = await this.modelResolver.resolveModel(configuredQuery, {
        fallbackProvider: fallback.provider || null,
        fallbackModel: fallback.model || null,
      });
      return { resolved, hasExplicitOverride: true };
    }

    return {
      resolved: {
        provider: fallback.provider,
        model: fallback.model,
        id: fallback.provider && fallback.model ? `${fallback.provider}/${fallback.model}` : fallback.model,
        displayName: fallback.model,
        reasoningEffort: fallback.reasoningEffort ?? null,
      },
      hasExplicitOverride: false,
    };
  }

  async _executeAddAction(swarm, callerMember, callerAgent, args, signal) {
    if (!swarm.active) {
      throw new SwarmError('No active Swarm for this session.', SWARM_ERROR_CODES.SWARM_NOT_ACTIVE);
    }
    if (callerMember.state === 'killed') {
      throw new SwarmError(`Killed member "${callerMember.name}" cannot add workers.`, SWARM_ERROR_CODES.SWARM_MEMBER_KILLED);
    }

    const baseName = args.name.trim();
    const baseBrief = args.brief.trim();
    const workspaceMode = args.workspace || 'inherit';
    const hasTasks = Array.isArray(args.tasks) && args.tasks.length > 0;
    const count = hasTasks ? args.tasks.length : (args.n ?? 1);

    let targets;
    let groupName = null;
    if (hasTasks) {
      validateWorkerName(baseName, { suffixMax: args.tasks.length });
      groupName = baseName;
      targets = args.tasks.map((slice, idx) => ({
        name: `${baseName}-${idx + 1}`,
        brief: `${baseBrief}\n\nAssigned slice (${idx + 1}/${args.tasks.length}): ${slice.trim()}`,
      }));
    } else if (count > 1) {
      validateWorkerName(baseName, { suffixMax: count });
      groupName = baseName;
      targets = Array.from({ length: count }, (_, idx) => ({
        name: `${baseName}-${idx + 1}`,
        brief: baseBrief,
      }));
    } else {
      validateWorkerName(baseName);
      targets = [{ name: baseName, brief: baseBrief }];
    }

    const callerDepth = Math.max(
      callerMember.role === 'coordinator' ? 0 : (callerMember.helperDepth ?? 1),
      callerAgent.session?.header?.delegationDepth ?? 0,
      callerAgent.options?.subagentDepth ?? 0,
    );
    const nextDepth = callerDepth + 1;
    if (nextDepth > this.config.maxHelperDepth) {
      throw new SwarmError(
        `Cannot spawn worker below "@${callerMember.name}": helper depth ${nextDepth} exceeds maxHelperDepth (${this.config.maxHelperDepth}).`,
        SWARM_ERROR_CODES.SWARM_PERMISSION_DENIED,
      );
    }

    // Validate target channels.
    const subscribedChannels = ['main'];
    if (Array.isArray(args.channels)) {
      for (const rawCh of args.channels) {
        const ch = validateChannelName(String(rawCh).trim());
        const chRec = swarm.channels?.[ch];
        if (!chRec) {
          throw new SwarmError(`Channel "#${ch}" does not exist.`, SWARM_ERROR_CODES.SWARM_CHANNEL_DENIED);
        }
        if (chRec.archived) {
          throw new SwarmError(`Channel "#${ch}" is archived.`, SWARM_ERROR_CODES.SWARM_CHANNEL_ARCHIVED);
        }
        if (!subscribedChannels.includes(ch)) subscribedChannels.push(ch);
      }
    }

    // Resolve fork strategy upfront before mutating state.
    let spawnProvider = 'spawn';
    let forkSeedText = '';
    if (typeof args.fork === 'string' && args.fork.trim()) {
      const forkTargetName = args.fork.trim() === 'coordinator' ? 'coordinator' : args.fork.trim();
      const forkMember = swarm.members?.[forkTargetName];
      if (!forkMember) {
        throw new SwarmError(
          `Cannot fork from unknown member "${args.fork}".`,
          SWARM_ERROR_CODES.SWARM_FORK_UNAVAILABLE,
        );
      }
      const hasForkProvider = typeof this.ctx?.subagents?.getProvider === 'function'
        ? Boolean(this.ctx.subagents.getProvider('fork'))
        : true;
      if (forkMember.sessionId === callerAgent.id && hasForkProvider) {
        spawnProvider = 'fork';
      } else {
        forkSeedText = await this._readForkTranscript(forkMember, signal);
        spawnProvider = 'spawn';
      }
    }

    return this._withSwarmLock(swarm.rootSessionId, async () => {
      throwIfAborted(signal);
      for (const target of targets) {
        if (swarm.members?.[target.name]) {
          throw new SwarmError(
            `Swarm member "@${target.name}" already exists.`,
            SWARM_ERROR_CODES.SWARM_DUPLICATE_MEMBER,
          );
        }
      }

      const activeWorkers = Object.values(swarm.members || {}).filter(
        (m) => m && m.role !== 'coordinator' && m.state !== 'killed',
      ).length;
      if (activeWorkers + targets.length > this.config.maxWorkers) {
        throw new SwarmError(
          `Cannot add ${targets.length} worker(s): active workers (${activeWorkers}) + ${targets.length} would exceed maxWorkers (${this.config.maxWorkers}).`,
          SWARM_ERROR_CODES.SWARM_MAX_WORKERS_REACHED,
        );
      }

      const usedSubagentNames = new Set(
        Object.values(swarm.members || {})
          .map((m) => m?.subagentName)
          .filter(Boolean),
      );
      const added = [];

      for (const target of targets) {
        throwIfAborted(signal);
        const { resolved, hasExplicitOverride } = await this._resolveWorkerModel(
          target.name,
          args.model,
          callerAgent,
        );
        const agentOptions = hasExplicitOverride
          ? {
              provider: resolved.provider,
              model: resolved.model,
              ...(resolved.reasoningEffort ? { reasoningEffort: resolved.reasoningEffort } : {}),
            }
          : undefined;

        const ws = await this.workspaceManager.prepareWorkspace({
          rootSessionId: swarm.rootSessionId,
          workerName: target.name,
          baseCwd: swarm.baseCwd || this._agentCwd(callerAgent),
          mode: workspaceMode,
          signal,
        });

        const dshSubagentName = normalizeDshSubagentName(target.name, usedSubagentNames);
        if (dshSubagentName) usedSubagentNames.add(dshSubagentName);

        const initialChannel = subscribedChannels[0] || 'main';
        const postRes = await this.boardRouter.post({
          state: swarm,
          author: callerMember.name,
          body: `@${target.name} ${target.brief}`,
          channel: initialChannel,
          skipWakeup: true,
        });

        const promptLines = [];
        if (forkSeedText) promptLines.push(forkSeedText, '');
        promptLines.push(
          `Assignment from @${callerMember.name} (Board #${postRes.post.seq} in #${initialChannel}):`,
          target.brief,
          '',
          `Roster name: @${target.name}`,
          `Workspace (${ws.workspaceMode}): ${ws.workspacePath}`,
          `When finished (or blocked), post results mentioning @${callerMember.name} (e.g. "@${callerMember.name} [done] ...") and call swarm_wait({ since: ${postRes.post.seq} }).`,
          `If board tools (\`post_message\` / \`swarm_wait\`) are absent from your tool list, return your complete final deliverable directly in your closing response and the Swarm host will publish it to @${callerMember.name}.`,
        );

        let activation;
        try {
          const activationSpec = {
            provider: spawnProvider,
            label: `swarm:${target.name}`,
            ...(dshSubagentName ? { name: dshSubagentName } : {}),
            prompt: [{ type: 'text', text: promptLines.join('\n') }],
            parent: callerAgent,
            cwd: ws.workspacePath,
            maxDepth: this.config.maxHelperDepth,
            ...(agentOptions ? { agentOptions } : {}),
            signal,
            delivery: 'caller',
          };
          try {
            activation = await this.ctx.subagents.startActivation(activationSpec);
          } catch (err) {
            if (err?.code === 'DUPLICATE_AGENT_NAME' && activationSpec.name) {
              const { name: _omitName, ...retrySpec } = activationSpec;
              activation = await this.ctx.subagents.startActivation(retrySpec);
            } else {
              throw err;
            }
          }
        } catch (err) {
          await this.workspaceManager.cleanupWorkspace({
            name: target.name,
            workspaceMode: ws.workspaceMode,
            ownedPath: ws.ownedPath,
            repoRoot: ws.repoRoot,
            branchName: ws.branchName,
            isGit: ws.isGit,
          }).catch(() => {});
          throw err;
        }

        const now = new Date().toISOString();
        const role = isMonitorName(target.name) ? 'monitor' : 'worker';
        const memberRecord = {
          name: target.name,
          role,
          parentName: callerMember.name,
          groupName,
          subagentName: dshSubagentName || activation.name || null,
          sessionId: activation.childId,
          state: 'working',
          model: resolved.model || '',
          provider: resolved.provider || '',
          reasoningEffort: resolved.reasoningEffort ?? null,
          workspaceMode: ws.workspaceMode,
          workspacePath: ws.workspacePath,
          ownedPath: ws.ownedPath,
          repoRoot: ws.repoRoot,
          branchName: ws.branchName,
          isGit: ws.isGit,
          channels: [...subscribedChannels],
          parkedSince: null,
          mentionsOnly: true,
          lastReadSeq: 0,
          lastPostSeq: null,
          lastPostAt: null,
          lastActivityAt: now,
          lastSettledAt: null,
          lastSettledSeq: null,
          lastStopReason: null,
          createdAt: now,
          killedAt: null,
          briefPreview: target.brief.slice(0, 120),
          helperDepth: nextDepth,
        };

        swarm.members[target.name] = memberRecord;
        this.sessionToSwarm.set(activation.childId, {
          rootSessionId: swarm.rootSessionId,
          memberName: target.name,
        });
        const epoch = this._epochFor(swarm.rootSessionId, target.name);
        epoch.lastWakeSeq = postRes.post.seq;

        if (activation.result && typeof activation.result.then === 'function') {
          const initialWakeEpoch = epoch.currentWakeEpoch;
          void activation.result.then(
            (res) => this._handleActivationSettlement(swarm, memberRecord, activation.runId ?? null, res, initialWakeEpoch),
            (err) => this._handleActivationSettlement(
              swarm,
              memberRecord,
              activation.runId ?? null,
              {
                stopReason: 'error',
                diagnostic: err instanceof Error ? err.message : String(err),
              },
              initialWakeEpoch,
            ),
          );
        }

        added.push({
          name: target.name,
          sessionId: activation.childId,
          workspaceMode: ws.workspaceMode,
          workspacePath: ws.workspacePath,
          branchName: ws.branchName,
          model: resolved.id || resolved.model || 'inherited',
          seq: postRes.post.seq,
        });
      }

      await this.store.saveState(swarm);
      this._broadcastStateChange(swarm);

      const summaryLines = added.map(
        (a) => `- @${a.name} (session=${a.sessionId}, mode=${a.workspaceMode}, model=${a.model}, post=#${a.seq})`,
      );
      return {
        ok: true,
        action: 'add',
        added,
        text: `Added ${added.length} worker(s):\n${summaryLines.join('\n')}`,
      };
    });
  }

  async _executeModelAction(swarm, callerMember, callerAgent, args, signal, { isUserAction = false } = {}) {
    const targetName = args.name?.trim() || callerMember.name;
    const targetMember = swarm.members?.[targetName];
    if (!targetMember) {
      throw new SwarmError(`Swarm member "@${targetName}" not found.`, SWARM_ERROR_CODES.SWARM_MEMBER_NOT_FOUND);
    }
    if (targetMember.state === 'killed') {
      throw new SwarmError(`Swarm member "@${targetName}" has been killed.`, SWARM_ERROR_CODES.SWARM_MEMBER_KILLED);
    }

    if (!isUserAction && callerMember.role !== 'coordinator') {
      if (targetName !== callerMember.name && targetMember.parentName !== callerMember.name) {
        throw new SwarmError(
          `Member "@${callerMember.name}" can only switch its own model or helpers it added.`,
          SWARM_ERROR_CODES.SWARM_PERMISSION_DENIED,
        );
      }
    }

    const isSelf = Boolean(callerAgent && targetMember.sessionId === callerAgent.id);
    if (!isSelf && targetMember.state === 'working') {
      throw new SwarmError(
        `Member "@${targetName}" is currently working; wait until it parks or stop it before switching models.`,
        SWARM_ERROR_CODES.SWARM_MEMBER_BUSY,
      );
    }

    const resolved = await this.modelResolver.resolveModel(args.model, {
      fallbackProvider: targetMember.provider || callerAgent?.model?.current?.()?.provider || null,
      fallbackModel: targetMember.model || callerAgent?.model?.current?.()?.model || null,
    });

    const selection = {
      provider: resolved.provider,
      model: resolved.model,
      ...(resolved.reasoningEffort ? { reasoningEffort: brandString(resolved.reasoningEffort) } : {}),
    };

    return this._withSwarmLock(swarm.rootSessionId, async () => {
      throwIfAborted(signal);
      if (isSelf || targetMember.role === 'coordinator') {
        const liveSelf = callerAgent || this.ctx?.agents?.get?.(targetMember.sessionId);
        if (!liveSelf?.model?.select) {
          throw new SwarmError(
            `Target "@${targetName}" is not live and cannot switch its model.`,
            SWARM_ERROR_CODES.SWARM_MEMBER_NOT_FOUND,
          );
        }
        await this.ctx?.llm?.resolveCallConfig?.(selection, signal);
        liveSelf.model.select(selection);
      } else {
        const authority = isUserAction
          ? { kind: 'user' }
          : { kind: 'ancestor', agent: callerAgent };
        await this.ctx.subagents.selectModel(targetMember.sessionId, selection, authority, signal);
      }

      targetMember.provider = resolved.provider;
      targetMember.model = resolved.model;
      targetMember.reasoningEffort = resolved.reasoningEffort ?? null;

      const epoch = this._epochFor(swarm.rootSessionId, targetMember.name);
      const hadFailedTurn = Boolean(epoch.lastFailure);
      epoch.lastFailure = null;

      await this.store.saveState(swarm);
      this._broadcastStateChange(swarm);

      if (hadFailedTurn && targetMember.role !== 'coordinator') {
        targetMember.state = 'working';
        await this.store.saveState(swarm);
        this._broadcastStateChange(swarm);
        await this._notifyMember(
          targetMember,
          {
            seq: swarm.latestSeq,
            channel: 'main',
            author: isUserAction ? 'user' : callerMember.name,
            body: `Model switched to ${resolved.id}${resolved.reasoningEffort ? `@${resolved.reasoningEffort}` : ''}. Your previous turn failed; please continue and finish your task.`,
          },
          swarm,
        ).catch(() => {});
      }

      return {
        ok: true,
        action: 'model',
        name: targetName,
        model: resolved,
        resumed: hadFailedTurn,
        text: `Switched @${targetName} model to ${resolved.id}${resolved.reasoningEffort ? `@${resolved.reasoningEffort}` : ''}${hadFailedTurn ? ' and resumed its interrupted turn' : ''}.`,
      };
    });
  }

  async _executeKillAction(swarm, callerMember, callerAgent, args, signal, { isUserAction = false } = {}) {
    const targetName = args.name.trim();
    const targetMember = swarm.members?.[targetName];
    if (!targetMember) {
      throw new SwarmError(`Swarm member "@${targetName}" not found.`, SWARM_ERROR_CODES.SWARM_MEMBER_NOT_FOUND);
    }
    if (targetMember.role === 'coordinator') {
      throw new SwarmError('Cannot kill the Swarm coordinator.', SWARM_ERROR_CODES.SWARM_PERMISSION_DENIED);
    }
    if (targetMember.state === 'killed') {
      throw new SwarmError(`Swarm member "@${targetName}" is already killed.`, SWARM_ERROR_CODES.SWARM_MEMBER_KILLED);
    }

    if (!isUserAction && callerMember.role !== 'coordinator' && targetMember.parentName !== callerMember.name) {
      throw new SwarmError(
        `Member "@${callerMember.name}" can only kill helpers it added.`,
        SWARM_ERROR_CODES.SWARM_PERMISSION_DENIED,
      );
    }

    return this._withSwarmLock(swarm.rootSessionId, async () => {
      throwIfAborted(signal);
      targetMember.state = 'killed';
      targetMember.killedAt = new Date().toISOString();
      targetMember.parkedSince = null;
      await this.store.saveState(swarm);

      const authority = isUserAction || !callerAgent
        ? { kind: 'user' }
        : { kind: 'ancestor', agent: callerAgent };

      const liveTarget = this.ctx?.agents?.get?.(targetMember.sessionId);
      try {
        this.ctx?.subagents?.interrupt?.(targetMember.sessionId, authority);
      } catch {
        // Ignore if target already exited.
      }
      if (liveTarget && typeof liveTarget.whenIdle === 'function') {
        let idleTimer;
        await Promise.race([
          liveTarget.whenIdle().catch(() => {}),
          new Promise((resolve) => {
            idleTimer = setTimeout(resolve, 1500);
            idleTimer.unref?.();
          }),
        ]).finally(() => {
          clearTimeout(idleTimer);
        });
      }

      const cleanup = await this.workspaceManager.cleanupWorkspace(targetMember, { signal });
      if (cleanup.cleaned) {
        targetMember.ownedPath = null;
        await this.store.saveState(swarm);
      }

      this._broadcastStateChange(swarm);

      const warnSuffix = cleanup.warning ? ` Warning: ${cleanup.warning}` : '';
      return {
        ok: true,
        action: 'kill',
        name: targetName,
        killedAt: targetMember.killedAt,
        warning: cleanup.warning,
        text: `Killed @${targetName}.${warnSuffix}`,
      };
    });
  }

  async getApiState(sessionId) {
    const swarm = await this.resolveSwarmBySessionId(sessionId);
    if (!swarm) {
      return { swarm: null, recentPosts: [] };
    }
    const snapshot = this._snapshotOf(swarm);
    const recentPosts = await this.store.readPosts(swarm.rootSessionId, { limit: 200 });
    return { swarm: snapshot, recentPosts };
  }

  async listApiModels(sessionId = null) {
    let currentProvider = null;
    let currentModel = null;
    if (sessionId) {
      const swarm = await this.resolveSwarmBySessionId(sessionId);
      const coord = swarm?.members?.coordinator;
      const live = this.ctx?.agents?.get?.(sessionId);
      const sel = live?.model?.current?.() ?? live?.options;
      currentProvider = sel?.provider || coord?.provider || null;
      currentModel = sel?.model || coord?.model || null;
    }
    return this.modelResolver.listModels({
      all: true,
      currentProvider,
      currentModel,
    });
  }

  async executeApiAction({ sessionId, op, name, model, title, reason }) {
    const swarm = await this.resolveSwarmBySessionId(sessionId);
    if (!swarm) {
      throw new SwarmError('No Swarm found for this session.', SWARM_ERROR_CODES.SWARM_NOT_ACTIVE);
    }
    const coord = swarm.members?.coordinator;

    switch (op) {
      case 'interrupt': {
        const targetName = name || 'coordinator';
        const targetMember = swarm.members?.[targetName];
        if (!targetMember) {
          throw new SwarmError(`Swarm member "@${targetName}" not found.`, SWARM_ERROR_CODES.SWARM_MEMBER_NOT_FOUND);
        }
        if (targetMember.role === 'coordinator') {
          this.ctx?.agents?.get?.(targetMember.sessionId)?.cancel?.({ kind: 'user' }, { keepInbox: true });
        } else {
          this.ctx?.subagents?.interrupt?.(targetMember.sessionId, { kind: 'user' });
        }
        return { op, name: targetName };
      }

      case 'kill': {
        if (!name) {
          throw new SwarmError('Action "kill" requires "name".', SWARM_ERROR_CODES.SWARM_INVALID_NAME);
        }
        return this._executeKillAction(swarm, coord, null, { name }, this._lifecycle.signal, { isUserAction: true });
      }

      case 'switchModel': {
        if (!model) {
          throw new SwarmError('Action "switchModel" requires "model".', SWARM_ERROR_CODES.SWARM_MODEL_NOT_FOUND);
        }
        return this._executeModelAction(
          swarm,
          coord,
          null,
          { name: name || 'coordinator', model },
          this._lifecycle.signal,
          { isUserAction: true },
        );
      }

      case 'setTitle': {
        return this._setTitleLocked(swarm, title || '', this._lifecycle.signal);
      }

      case 'checkStall': {
        const recentPosts = await this.store.readPosts(swarm.rootSessionId, { limit: 100 });
        const diagnosis = diagnoseStall(this._snapshotOf(swarm), recentPosts, { minQuietMs: 0 });
        if (diagnosis.stalled && diagnosis.message) {
          const monitorMember = Object.values(swarm.members || {}).find(
            (m) => m && m.state !== 'killed' && isMonitorName(m.name),
          );
          if (monitorMember && monitorMember.state !== 'working') {
            await this._notifyMember(
              monitorMember,
              {
                seq: swarm.latestSeq,
                channel: 'main',
                author: 'user',
                body: `Manual stall check (${diagnosis.reason}): ${diagnosis.message}`,
              },
              swarm,
            );
          } else {
            await this._postSystemNotice(swarm, diagnosis.message, 'main', 'stall');
          }
        }
        return { op, ...diagnosis };
      }

      case 'stopSwarm': {
        return this.stopSwarm(swarm.rootSessionId, { reason: reason || 'Stopped from Swarm panel' });
      }

      default:
        throw new SwarmError(`Unsupported action op "${op}".`, SWARM_ERROR_CODES.SWARM_INVALID_NAME);
    }
  }
}

Object.defineProperty(SwarmService, 'name', {
  value: 'dsh-swarm',
  configurable: true,
});
