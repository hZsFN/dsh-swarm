import { matchesWorkerMention } from '../shared/validation.js';

const DEFAULT_MIN_QUIET_MS = 60_000;

function isMonitor(name, member) {
  return name === 'monitor' || /^monitor-\d+$/.test(name) || member?.role === 'monitor';
}

function parseTimestampMs(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}

function resolveNowMs(now) {
  if (typeof now === 'function') return resolveNowMs(now());
  const parsed = parseTimestampMs(now);
  return parsed !== null ? parsed : Date.now();
}

function postMentionsMember(post, member, state = null) {
  if (!post || !member) return false;
  if (post.all) return true;
  const mentions = Array.isArray(post.mentions) ? post.mentions : [];
  return mentions.some((token) => (
    token === member.name
    || ((!state?.members?.[token] || member.groupName === token) && matchesWorkerMention(member, token))
  ));
}

function hasSettledCleanlyAfterPost(member, post) {
  if (!member || member.lastStopReason !== 'completed') return false;
  if (Number.isInteger(member.lastSettledSeq) && Number.isInteger(post?.seq) && member.lastSettledSeq >= post.seq) {
    return true;
  }
  const settledMs = parseTimestampMs(member.lastSettledAt);
  const postMs = parseTimestampMs(post?.ts);
  if (settledMs !== null && postMs !== null && settledMs >= postMs) {
    return true;
  }
  return false;
}

/**
 * Pure stall analyzer matching AGY `swarm_monitor` heuristics, augmented with
 * quiet-window and clean-settlement checks so finished external-bridge workers
 * are never repeatedly woken in a false-stall loop.
 * Detects when an active, unfinished Swarm has zero working non-monitor members
 * and diagnoses the highest-priority cause & member to nudge.
 */
export function diagnoseStall(state, recentPosts = [], options = {}) {
  if (!state || !state.active || state.done) {
    return {
      stalled: false,
      reason: state?.done ? 'done' : 'inactive',
      kind: null,
      target: null,
      message: null,
      signature: null,
    };
  }

  const members = Object.values(state.members || {}).filter((m) => m && typeof m === 'object');
  const liveNonMonitor = members.filter((m) => m.state !== 'killed' && !isMonitor(m.name, m));

  if (liveNonMonitor.length === 0) {
    return {
      stalled: false,
      reason: 'no_live_members',
      kind: null,
      target: null,
      message: null,
      signature: null,
    };
  }

  const working = liveNonMonitor.filter((m) => m.state === 'working');
  if (working.length > 0) {
    return {
      stalled: false,
      reason: 'working',
      workingMembers: working.map((m) => m.name),
      kind: null,
      target: null,
      message: null,
      signature: null,
    };
  }

  const rawQuiet = options?.minQuietMs;
  const minQuietMs = Number.isFinite(Number(rawQuiet)) && Number(rawQuiet) >= 0
    ? Number(rawQuiet)
    : DEFAULT_MIN_QUIET_MS;
  const nowMs = resolveNowMs(options?.now);

  if (minQuietMs > 0) {
    for (const member of liveNonMonitor) {
      const activityMs = parseTimestampMs(member.lastActivityAt);
      const settledMs = parseTimestampMs(member.lastSettledAt);
      const latestMs = activityMs !== null && settledMs !== null
        ? Math.max(activityMs, settledMs)
        : (activityMs ?? settledMs);
      if (latestMs !== null && nowMs - latestMs < minQuietMs) {
        return {
          stalled: false,
          reason: 'recent-activity',
          kind: null,
          target: null,
          message: null,
          signature: null,
        };
      }
    }
  }

  const posts = Array.isArray(recentPosts)
    ? [...recentPosts].sort((a, b) => (a.seq || 0) - (b.seq || 0))
    : [];
  // Ignore @system self-generated notices ([stall], [error] settled) so watchdog alerts
  // and repeated error settlements never feed back into a new stall signature forever.
  const nonSystemPosts = posts.filter((p) => p && p.author !== 'system');
  const headSeq = state.latestSeq ?? (posts.length > 0 ? posts[posts.length - 1].seq : 0);
  const stableSeq = nonSystemPosts.length > 0 ? (nonSystemPosts[nonSystemPosts.length - 1].seq ?? 0) : 0;
  const statesDigest = liveNonMonitor
    .map((m) => `${m.name}:${m.state}:${m.parkedSince ?? ''}:${m.lastPostSeq ?? ''}:${m.lastStopReason ?? ''}`)
    .sort()
    .join(',');

  // 1. Check for unanswered @mentions to waiting/stopped workers.
  //    Skip workers that already settled cleanly (`lastStopReason === 'completed'`)
  //    at or after the mention's seq/timestamp so finished workers are never re-poked.
  const workers = liveNonMonitor.filter((m) => m.name !== 'coordinator');
  for (let i = nonSystemPosts.length - 1; i >= 0; i -= 1) {
    const post = nonSystemPosts[i];
    for (const member of workers) {
      if (post.author === member.name) continue;
      if (post.seq <= (member.lastPostSeq ?? 0)) continue;
      if (!postMentionsMember(post, member, state)) continue;
      if (hasSettledCleanlyAfterPost(member, post)) continue;
      if (
        member.state === 'stopped'
        && member.lastStopReason === 'completed'
        && member.lastSettledSeq === null
        && member.lastSettledAt === null
      ) {
        continue;
      }

      const kind = 'unanswered_mention';
      return {
        stalled: true,
        reason: kind,
        kind,
        target: member.name,
        seq: post.seq,
        message: `@${member.name} [stall] #${post.seq} is for you; you are currently ${member.state} and have not posted since #${post.seq}.`,
        signature: `${kind}|${member.name}|${post.seq}|${statesDigest}`,
      };
    }
  }

  // 2. Check for unread or unaddressed posts that missed the coordinator.
  const coordinator = state.members?.coordinator;
  if (coordinator && coordinator.state !== 'killed') {
    const coordRead = coordinator.lastReadSeq ?? 0;
    const coordPost = coordinator.lastPostSeq ?? 0;
    const missedPosts = nonSystemPosts.filter((p) => (
      p.author !== 'coordinator'
      && (p.seq > coordRead || (p.seq > coordPost && !postMentionsMember(p, coordinator, state)))
    ));

    if (missedPosts.length > 0) {
      const seqList = missedPosts.slice(-4).map((p) => `#${p.seq}`).join(', ');
      const kind = 'unaddressed_or_unread';
      return {
        stalled: true,
        reason: kind,
        kind,
        target: 'coordinator',
        seq: missedPosts[missedPosts.length - 1].seq,
        message: `@coordinator [stall] ${seqList} went unread or unaddressed; all live members are ${liveNonMonitor.map((m) => `${m.name}=${m.state}`).join(', ')}.`,
        signature: `${kind}|coordinator|${missedPosts[missedPosts.length - 1].seq}|${statesDigest}`,
      };
    }
  }

  // 3. General deadlock / everyone waiting with nothing left moving.
  const kind = 'all_waiting';
  const summary = liveNonMonitor
    .map((m) => `${m.name}(${m.state}${m.lastStopReason ? `,${m.lastStopReason}` : ''}${m.lastPostSeq ? `,last=#${m.lastPostSeq}` : ''})`)
    .join(', ');
  return {
    stalled: true,
    reason: kind,
    kind,
    target: 'coordinator',
    seq: headSeq,
    message: `@coordinator [stall] Swarm stalled at #${headSeq}: ${summary}.`,
    signature: `${kind}|coordinator|${stableSeq}|${statesDigest}`,
  };
}

/**
 * Background interval watchdog that inspects active Swarms for deadlocks,
 * deduplicates repeated stall alerts (re-alert every 3 ticks, max 3 alerts),
 * and delegates to a live `monitor` worker when one exists.
 */
export function StallWatchdog({
  getActiveSwarms,
  getRecentPosts = null,
  onAlert = null,
  onWakeMonitor = null,
  intervalSec = 180,
  minQuietMs = DEFAULT_MIN_QUIET_MS,
  now = null,
} = {}) {
  if (!new.target) {
    return new StallWatchdog({
      getActiveSwarms,
      getRecentPosts,
      onAlert,
      onWakeMonitor,
      intervalSec,
      minQuietMs,
      now,
    });
  }
  this.getActiveSwarms = typeof getActiveSwarms === 'function' ? getActiveSwarms : () => [];
  this.getRecentPosts = typeof getRecentPosts === 'function' ? getRecentPosts : null;
  this.onAlert = typeof onAlert === 'function' ? onAlert : null;
  this.onWakeMonitor = typeof onWakeMonitor === 'function' ? onWakeMonitor : null;
  const parsedInterval = Number(intervalSec);
  this.intervalMs = Number.isFinite(parsedInterval) && parsedInterval > 0 ? parsedInterval * 1000 : 180_000;
  const parsedQuiet = Number(minQuietMs);
  this.minQuietMs = Number.isFinite(parsedQuiet) && parsedQuiet >= 0 ? parsedQuiet : DEFAULT_MIN_QUIET_MS;
  this.now = now;
  this._timer = null;
  this._running = false;
  this._trackers = new Map();
}

StallWatchdog.prototype._trackerFor = function _trackerFor(rootSessionId) {
  let t = this._trackers.get(rootSessionId);
  if (!t) {
    t = {
      lastSignature: null,
      ticksSinceAlert: 0,
      alertsSentForStall: 0,
    };
    this._trackers.set(rootSessionId, t);
  }
  return t;
};

StallWatchdog.prototype._resetTracker = function _resetTracker(rootSessionId) {
  this._trackers.delete(rootSessionId);
};

StallWatchdog.prototype.checkOnce = async function checkOnce() {
  if (this._running) return [];
  this._running = true;
  const events = [];
  try {
    const items = await this.getActiveSwarms();
    if (!Array.isArray(items)) return events;

    const seenIds = new Set();

    for (const item of items) {
      const state = item && typeof item === 'object' && 'state' in item ? item.state : item;
      if (!state || !state.rootSessionId) continue;
      seenIds.add(state.rootSessionId);

      if (!state.active || state.done) {
        this._resetTracker(state.rootSessionId);
        continue;
      }

      let recentPosts = item && typeof item === 'object' && Array.isArray(item.recentPosts)
        ? item.recentPosts
        : [];
      if (recentPosts.length === 0 && this.getRecentPosts) {
        try {
          recentPosts = (await this.getRecentPosts(state)) || [];
        } catch {
          recentPosts = [];
        }
      }

      const diagnosis = diagnoseStall(state, recentPosts, {
        minQuietMs: this.minQuietMs,
        now: this.now,
      });
      if (!diagnosis.stalled) {
        this._resetTracker(state.rootSessionId);
        continue;
      }

      const monitorMember = Object.values(state.members || {}).find(
        (m) => m && m.state !== 'killed' && isMonitor(m.name, m),
      ) || null;

      if (monitorMember && monitorMember.state === 'working') {
        continue;
      }

      const tracker = this._trackerFor(state.rootSessionId);
      let shouldNotify = false;

      if (tracker.lastSignature !== diagnosis.signature) {
        tracker.lastSignature = diagnosis.signature;
        tracker.ticksSinceAlert = 0;
        tracker.alertsSentForStall = 1;
        shouldNotify = true;
      } else {
        tracker.ticksSinceAlert += 1;
        if (tracker.alertsSentForStall < 3 && tracker.ticksSinceAlert >= 3) {
          tracker.ticksSinceAlert = 0;
          tracker.alertsSentForStall += 1;
          shouldNotify = true;
        }
      }

      if (!shouldNotify) continue;

      if (monitorMember && this.onWakeMonitor) {
        await this.onWakeMonitor(state, monitorMember, diagnosis);
        events.push({ type: 'wake_monitor', rootSessionId: state.rootSessionId, member: monitorMember.name, diagnosis });
      } else if (this.onAlert) {
        await this.onAlert(state, diagnosis);
        events.push({ type: 'alert', rootSessionId: state.rootSessionId, diagnosis });
      }
    }

    for (const key of this._trackers.keys()) {
      if (!seenIds.has(key)) {
        this._trackers.delete(key);
      }
    }
  } finally {
    this._running = false;
  }
  return events;
};

StallWatchdog.prototype.stop = function stop() {
  if (this._timer) {
    clearInterval(this._timer);
    this._timer = null;
  }
  this._trackers.clear();
};

StallWatchdog.prototype.start = function start() {
  this.stop();
  this._timer = setInterval(() => {
    void this.checkOnce().catch(() => {});
  }, this.intervalMs);
  if (typeof this._timer.unref === 'function') {
    this._timer.unref();
  }
  return () => this.stop();
};
