import crypto from 'node:crypto';
import { SwarmError, SWARM_ERROR_CODES } from '../shared/errors.js';
import {
  matchesWorkerMention,
  parseMentions,
  parseScreenshots,
  stripCodeForMentions,
  validateChannelName,
} from '../shared/validation.js';

function isMonitorMember(name, member) {
  return name === 'monitor' || /^monitor-\d+$/.test(name) || member?.role === 'monitor';
}

function isPrivilegedReader(name, member) {
  return name === 'coordinator' || name === 'user' || name === 'system' || isMonitorMember(name, member);
}

function memberChannelsOf(member) {
  return Array.isArray(member?.channels) && member.channels.length > 0
    ? member.channels
    : ['main'];
}

function canMemberSeeChannel(name, member, channel) {
  if (isPrivilegedReader(name, member)) return true;
  if (!member) return channel === 'main';
  return memberChannelsOf(member).includes(channel);
}

function detectDoneMarker(author, body) {
  if (author !== 'coordinator') return { isDone: false, summary: null };
  const cleaned = stripCodeForMentions(body);
  const match = cleaned.match(/(?:^|\s)\[done\](?:\s+([\s\S]*))?$/i);
  if (!match) return { isDone: false, summary: null };
  const summary = (match[1] || '').trim() || cleaned.replace(/\[done\]/i, '').trim();
  return { isDone: true, summary: summary || 'Completed' };
}

function expandTargetMembers(state, token) {
  if (state.members?.[token]) {
    return [state.members[token]];
  }
  const matches = [];
  for (const member of Object.values(state.members || {})) {
    if (!member || typeof member !== 'object') continue;
    if (matchesWorkerMention(member, token)) {
      matches.push(member);
    }
  }
  return matches;
}

/**
 * Structured status summary used by both `formatStatusTable` and Host tools.
 */
export function buildStatusSummary(state) {
  if (!state || typeof state !== 'object') {
    return {
      title: '',
      active: false,
      done: false,
      latestSeq: 0,
      counts: { working: 0, waiting: 0, stopped: 0, killed: 0 },
      channels: ['main'],
      rows: [],
      killedNames: [],
      text: 'No active Swarm.',
    };
  }

  const counts = { working: 0, waiting: 0, stopped: 0, killed: 0 };
  const rows = [];
  const killedNames = [];

  const members = Object.values(state.members || {});
  members.sort((a, b) => {
    if (a.name === 'coordinator') return -1;
    if (b.name === 'coordinator') return 1;
    return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
  });

  for (const m of members) {
    if (!m || typeof m !== 'object') continue;
    const st = m.state || 'stopped';
    if (st in counts) counts[st] += 1;
    if (st === 'killed') {
      killedNames.push(m.name);
      continue;
    }

    const parkedOn = st === 'waiting' && m.parkedSince !== null && m.parkedSince !== undefined
      ? `${m.mentionsOnly === false ? 'anything' : 'mentions'} #${m.parkedSince}`
      : '-';
    const readSeq = Number.isInteger(m.lastReadSeq) ? `#${m.lastReadSeq}` : '#0';
    const lastPost = Number.isInteger(m.lastPostSeq)
      ? `#${m.lastPostSeq}${m.lastPostAt ? ` (${m.lastPostAt})` : ''}`
      : '—';
    const modelStr = m.model
      ? `${m.provider ? `${m.provider}/` : ''}${m.model}${m.reasoningEffort ? `@${m.reasoningEffort}` : ''}`
      : '-';
    const wsStr = m.workspaceMode === 'inherit'
      ? 'inherit'
      : `${m.workspaceMode}${m.branchName ? ` (${m.branchName})` : ''}`;

    rows.push({
      name: m.name,
      role: m.role || 'worker',
      parentName: m.parentName ?? null,
      state: st,
      parkedOn,
      readSeq: m.lastReadSeq ?? 0,
      readLabel: readSeq,
      lastPostSeq: m.lastPostSeq ?? null,
      lastPostAt: m.lastPostAt ?? null,
      lastPostLabel: lastPost,
      channels: memberChannelsOf(m),
      model: modelStr,
      workspace: wsStr,
    });
  }

  const channelNames = Object.keys(state.channels || { main: true });
  const headerTitle = state.title ? `"${state.title}"` : '(untitled)';
  const lifecycle = state.done ? 'done' : (state.active ? 'active' : 'stopped');

  const lines = [
    `Swarm ${headerTitle} [${lifecycle}] | head: #${state.latestSeq ?? 0} | channels: ${channelNames.map((c) => `#${c}`).join(', ')}`,
    `Members: working ${counts.working}, waiting ${counts.waiting}, stopped ${counts.stopped}, killed ${counts.killed}${killedNames.length > 0 ? ` (${killedNames.join(', ')})` : ''}`,
  ];

  if (rows.length > 0) {
    lines.push('');
    lines.push('| member | state | parked on | read | last post | channels | model | workspace |');
    lines.push('| --- | --- | --- | --- | --- | --- | --- | --- |');
    for (const r of rows) {
      lines.push(
        `| ${r.name} | ${r.state} | ${r.parkedOn} | ${r.readLabel} | ${r.lastPostLabel} | ${r.channels.map((c) => `#${c}`).join(', ')} | ${r.model} | ${r.workspace} |`,
      );
    }
  }

  return {
    title: state.title || '',
    active: Boolean(state.active),
    done: Boolean(state.done),
    latestSeq: state.latestSeq ?? 0,
    counts,
    channels: channelNames,
    rows,
    killedNames,
    text: lines.join('\n'),
  };
}

/**
 * Formats an AGY-faithful Swarm status summary and roster table string.
 */
export function formatStatusTable(state) {
  return buildStatusSummary(state).text;
}

/**
 * Routes board posts, channel visibility checks, mention/broadcast wakeups,
 * screenshot metadata extraction, and `swarm_wait` cursor checks.
 */
export function BoardRouter({ store, onNotifyMember, onBoardChanged, config } = {}) {
  if (!new.target) return new BoardRouter({ store, onNotifyMember, onBoardChanged, config });
  if (!store) {
    throw new SwarmError('BoardRouter requires a SwarmStore instance.', SWARM_ERROR_CODES.SWARM_WORKSPACE_ERROR);
  }
  this.store = store;
  this.onNotifyMember = typeof onNotifyMember === 'function' ? onNotifyMember : null;
  this.onBoardChanged = typeof onBoardChanged === 'function' ? onBoardChanged : null;
  this.config = config || {};
}

BoardRouter.prototype.post = async function post({
  state,
  author,
  body,
  channel = 'main',
  skipWakeup = false,
  validateScreenshotPath = null,
  kind = null,
} = {}) {
  if (!state || !state.active) {
    throw new SwarmError('No active Swarm for this session.', SWARM_ERROR_CODES.SWARM_NOT_ACTIVE);
  }
  if (typeof author !== 'string' || author.trim().length === 0) {
    throw new SwarmError('Post author must be a non-empty string.', SWARM_ERROR_CODES.SWARM_INVALID_NAME);
  }
  if (typeof body !== 'string' || body.trim().length === 0) {
    throw new SwarmError('Post body must be a non-empty string.', SWARM_ERROR_CODES.SWARM_INVALID_NAME);
  }

  const targetChannel = validateChannelName((channel || 'main').trim());
  if (!state.channels) state.channels = {};
  if (targetChannel === 'main' && !state.channels.main) {
    state.channels.main = {
      name: 'main',
      topic: 'Main swarm coordination channel',
      creator: 'system',
      archived: false,
      createdAt: state.createdAt || new Date().toISOString(),
    };
  }
  const channelRecord = state.channels[targetChannel];
  if (!channelRecord) {
    throw new SwarmError(`Channel "#${targetChannel}" does not exist.`, SWARM_ERROR_CODES.SWARM_CHANNEL_DENIED);
  }
  if (channelRecord.archived) {
    throw new SwarmError(`Channel "#${targetChannel}" is archived.`, SWARM_ERROR_CODES.SWARM_CHANNEL_ARCHIVED);
  }

  const authorMember = state.members?.[author] || null;
  if (authorMember && authorMember.state === 'killed') {
    throw new SwarmError(`Killed member "${author}" cannot post to the board.`, SWARM_ERROR_CODES.SWARM_MEMBER_KILLED);
  }
  if (authorMember && !canMemberSeeChannel(author, authorMember, targetChannel)) {
    throw new SwarmError(
      `Member "${author}" is not subscribed to channel "#${targetChannel}".`,
      SWARM_ERROR_CODES.SWARM_CHANNEL_DENIED,
    );
  }

  const warnings = [];
  const parsed = parseMentions(body);
  const validMentionedChannels = [];

  for (const ch of parsed.channels) {
    if (ch === 'main') {
      warnings.push('Ignored @#main mention; #main cannot be mentioned as a channel (use @all or mention members).');
      continue;
    }
    const chRec = state.channels[ch];
    if (!chRec) {
      warnings.push(`Ignored @#${ch}: channel does not exist.`);
      continue;
    }
    if (chRec.archived) {
      warnings.push(`Ignored @#${ch}: channel is archived.`);
      continue;
    }
    validMentionedChannels.push(ch);
  }

  const rawShots = parseScreenshots(body);
  const validShots = [];
  for (const shot of rawShots) {
    let resolvedPath = shot.path;
    if (typeof validateScreenshotPath === 'function') {
      const check = await validateScreenshotPath(shot.path, state);
      if (check === false || (check && typeof check === 'object' && check.valid === false)) {
        const reason = typeof check === 'object' && check.reason ? `: ${check.reason}` : '';
        warnings.push(`Ignored invalid screenshot "${shot.path}"${reason}`);
        continue;
      }
      if (check && typeof check === 'object' && typeof check.resolvedPath === 'string') {
        resolvedPath = check.resolvedPath;
      }
    }
    validShots.push({
      id: `shot-${crypto.randomUUID().slice(0, 8)}`,
      path: resolvedPath,
      caption: shot.caption,
    });
  }

  const doneInfo = detectDoneMarker(author, body);
  if (doneInfo.isDone) {
    state.done = true;
    state.doneSummary = doneInfo.summary;
  }

  const savedPost = await this.store.appendPost(state.rootSessionId, {
    author,
    channel: targetChannel,
    body,
    mentions: parsed.mentions,
    channels: validMentionedChannels,
    all: parsed.all,
    screenshots: validShots,
    ...(kind ? { kind } : {}),
  });

  state.latestSeq = savedPost.seq;
  if (authorMember) {
    authorMember.lastPostSeq = savedPost.seq;
    authorMember.lastPostAt = savedPost.ts;
    authorMember.lastReadSeq = Math.max(authorMember.lastReadSeq || 0, savedPost.seq);
    if (authorMember.state !== 'killed') {
      authorMember.state = 'working';
      authorMember.parkedSince = null;
    }
  }

  if (validShots.length > 0) {
    if (!Array.isArray(state.screenshots)) state.screenshots = [];
    for (const shot of validShots) {
      state.screenshots.push({
        id: shot.id,
        seq: savedPost.seq,
        author,
        path: shot.path,
        caption: shot.caption,
        ts: savedPost.ts,
      });
    }
  }

  // Determine wakeup targets before saving state so state reflects woken transitions.
  const wakeMap = new Map();

  if (!skipWakeup) {
    // 1. Direct @name and @prefix group mentions (wakes waiting/working and revives stopped).
    for (const token of parsed.mentions) {
      const targets = expandTargetMembers(state, token);
      if (targets.length === 0) continue;

      const liveTargets = targets.filter((m) => m.state !== 'killed');
      const killedTargets = targets.filter((m) => m.state === 'killed');

      if (state.members?.[token] && killedTargets.length > 0) {
        warnings.push(`Member @${token} is killed and was not woken.`);
      } else if (liveTargets.length === 0 && killedTargets.length > 0) {
        warnings.push(`All members matching @${token} are killed and were not woken.`);
      }

      for (const target of liveTargets) {
        if (target.name !== author) {
          wakeMap.set(target.name, target);
        }
      }
    }

    // 2. @#channel subscribers (non-killed live members subscribed to that channel).
    for (const ch of validMentionedChannels) {
      for (const member of Object.values(state.members || {})) {
        if (!member || member.name === author || member.state === 'killed') continue;
        if (member.state === 'stopped') continue;
        if (memberChannelsOf(member).includes(ch)) {
          wakeMap.set(member.name, member);
        }
      }
    }

    // 3. @all live members who can see the post channel.
    if (parsed.all) {
      for (const member of Object.values(state.members || {})) {
        if (!member || member.name === author || member.state === 'killed') continue;
        if (member.state === 'stopped') continue;
        if (canMemberSeeChannel(member.name, member, targetChannel)) {
          wakeMap.set(member.name, member);
        }
      }
    }

    // 4. Waiting members parked with mentionsOnly === false who can see the post channel.
    for (const member of Object.values(state.members || {})) {
      if (!member || member.name === author || member.state !== 'waiting') continue;
      if (member.mentionsOnly !== false) continue;
      if (!canMemberSeeChannel(member.name, member, targetChannel)) continue;
      if (member.parkedSince !== null && member.parkedSince !== undefined && savedPost.seq <= member.parkedSince) {
        continue;
      }
      wakeMap.set(member.name, member);
    }
  }

  const woken = [];
  for (const target of wakeMap.values()) {
    woken.push(target.name);
    if (target.state === 'waiting' || target.state === 'stopped') {
      target.state = 'working';
      target.parkedSince = null;
    }
  }

  await this.store.saveState(state);

  if (this.onBoardChanged) {
    try {
      await this.onBoardChanged(state, savedPost);
    } catch {
      // Board change notifications are best-effort observers.
    }
  }

  if (this.onNotifyMember && wakeMap.size > 0) {
    for (const target of wakeMap.values()) {
      try {
        await this.onNotifyMember(target, savedPost, state);
      } catch (err) {
        if (err && (err.name === 'AbortError' || err.code === 'ABORT_ERR')) throw err;
        warnings.push(
          `Failed to notify @${target.name}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
  }

  return {
    post: savedPost,
    woken,
    warnings,
    done: Boolean(state.done),
  };
};

BoardRouter.prototype.read = async function read({
  state,
  readerName = 'coordinator',
  since = 0,
  limit,
  channel = null,
} = {}) {
  if (!state) {
    throw new SwarmError('No active Swarm for this session.', SWARM_ERROR_CODES.SWARM_NOT_ACTIVE);
  }
  const readerMember = state.members?.[readerName] || null;
  const privileged = isPrivilegedReader(readerName, readerMember);
  const maxLimit = Number.isInteger(limit) && limit > 0
    ? limit
    : (Number.isInteger(this.config?.maxBoardEntriesPerRead) ? this.config.maxBoardEntriesPerRead : 50);

  let effectiveChannel = channel ? String(channel).trim() : null;
  let visibleChannels = null;

  if (effectiveChannel && effectiveChannel !== '*') {
    validateChannelName(effectiveChannel);
    if (!state.channels?.[effectiveChannel]) {
      throw new SwarmError(`Channel "#${effectiveChannel}" does not exist.`, SWARM_ERROR_CODES.SWARM_CHANNEL_DENIED);
    }
    if (!privileged && !canMemberSeeChannel(readerName, readerMember, effectiveChannel)) {
      throw new SwarmError(
        `Member "${readerName}" cannot read channel "#${effectiveChannel}".`,
        SWARM_ERROR_CODES.SWARM_CHANNEL_DENIED,
      );
    }
  } else if (effectiveChannel === '*') {
    effectiveChannel = null;
    visibleChannels = privileged ? null : memberChannelsOf(readerMember);
  } else {
    visibleChannels = privileged ? null : memberChannelsOf(readerMember);
  }

  const posts = await this.store.readPosts(state.rootSessionId, {
    since,
    limit: maxLimit,
    channel: effectiveChannel,
    visibleChannels,
  });

  if (readerMember && posts.length > 0) {
    const newest = posts[posts.length - 1].seq;
    if (newest > (readerMember.lastReadSeq || 0)) {
      readerMember.lastReadSeq = newest;
      await this.store.saveState(state);
    }
  }

  return {
    posts,
    head: state.latestSeq ?? 0,
    latestSeq: state.latestSeq ?? 0,
    channel: channel || null,
  };
};

BoardRouter.prototype.checkWait = async function checkWait({
  state,
  memberName,
  since = 0,
  mentionsOnly = true,
  channels = null,
} = {}) {
  if (!state || !state.active) {
    throw new SwarmError('No active Swarm for this session.', SWARM_ERROR_CODES.SWARM_NOT_ACTIVE);
  }
  const member = state.members?.[memberName];
  if (!member) {
    throw new SwarmError(`Swarm member "${memberName}" not found.`, SWARM_ERROR_CODES.SWARM_MEMBER_NOT_FOUND);
  }
  if (member.state === 'killed') {
    throw new SwarmError(`Swarm member "${memberName}" has been killed.`, SWARM_ERROR_CODES.SWARM_MEMBER_KILLED);
  }

  const privileged = isPrivilegedReader(memberName, member);
  const memberChannels = memberChannelsOf(member);
  const memberChannelSet = new Set(memberChannels);

  let visibleChannels = privileged ? null : memberChannels;
  if (Array.isArray(channels) && channels.length > 0) {
    const validated = [];
    for (const rawCh of channels) {
      const ch = validateChannelName(String(rawCh).trim());
      if (!state.channels?.[ch]) {
        throw new SwarmError(`Channel "#${ch}" does not exist.`, SWARM_ERROR_CODES.SWARM_CHANNEL_DENIED);
      }
      if (!privileged && !canMemberSeeChannel(memberName, member, ch)) {
        throw new SwarmError(
          `Member "${memberName}" cannot wait on channel "#${ch}".`,
          SWARM_ERROR_CODES.SWARM_CHANNEL_DENIED,
        );
      }
      validated.push(ch);
    }
    visibleChannels = validated;
  }

  const afterSeq = Number.isFinite(Number(since)) && Number(since) > 0 ? Number(since) : 0;
  const candidatePosts = await this.store.readPosts(state.rootSessionId, {
    since: afterSeq,
    limit: 200,
    visibleChannels,
  });

  const matchingPosts = candidatePosts.filter((post) => {
    if (post.author === memberName) return false;
    if (!mentionsOnly) return true;

    if (post.all) return true;
    const mentions = Array.isArray(post.mentions) ? post.mentions : [];
    if (mentions.some((token) => (
      token === memberName
      || ((!state.members?.[token] || member.groupName === token) && matchesWorkerMention(member, token))
    ))) {
      return true;
    }

    const postChannels = Array.isArray(post.channels) ? post.channels : [];
    for (const ch of postChannels) {
      if (ch !== 'main' && (privileged || memberChannelSet.has(ch))) {
        return true;
      }
    }
    return false;
  });

  if (matchingPosts.length > 0) {
    const newestSeq = matchingPosts[matchingPosts.length - 1].seq;
    member.lastReadSeq = Math.max(member.lastReadSeq || 0, newestSeq);
    member.parkedSince = null;
    await this.store.saveState(state);
    return {
      status: 'unread',
      latestSeq: state.latestSeq ?? 0,
      posts: matchingPosts,
    };
  }

  member.state = 'waiting';
  member.parkedSince = afterSeq;
  member.mentionsOnly = Boolean(mentionsOnly);
  await this.store.saveState(state);

  return {
    status: 'parked',
    latestSeq: state.latestSeq ?? 0,
    parkedSince: afterSeq,
    mentionsOnly: Boolean(mentionsOnly),
  };
};

BoardRouter.prototype.formatStatusTable = function formatStatusTableMethod(state) {
  return formatStatusTable(state);
};
