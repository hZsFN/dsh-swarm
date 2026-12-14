import { SwarmError, SWARM_ERROR_CODES } from './errors.js';

const WORKER_NAME_RE = /^[a-z0-9][a-z0-9_-]*$/;
const CHANNEL_NAME_RE = /^[a-z0-9][a-z0-9_-]{0,31}$/;
const RESERVED_WORKER_NAMES = new Set(['all', 'coordinator']);
export const MAX_WORKER_NAME_LENGTH = 24;
export const MAX_CHANNEL_NAME_LENGTH = 32;

/**
 * Validate a worker roster name (or base name when spawning `n` / `tasks`).
 * Rejects reserved names (`all`, `coordinator`, `coordinator-*`), uppercase or
 * special characters, and names whose `-<suffixMax>` expansion exceeds 24 chars.
 */
export function validateWorkerName(name, { suffixMax = 0 } = {}) {
  if (typeof name !== 'string' || name.length === 0) {
    throw new SwarmError(
      'Worker name must be a non-empty string.',
      SWARM_ERROR_CODES.SWARM_INVALID_NAME,
    );
  }
  if (!WORKER_NAME_RE.test(name)) {
    throw new SwarmError(
      `Invalid worker name "${name}": must match ^[a-z0-9][a-z0-9_-]*$.`,
      SWARM_ERROR_CODES.SWARM_INVALID_NAME,
    );
  }
  if (RESERVED_WORKER_NAMES.has(name) || name.startsWith('coordinator-')) {
    throw new SwarmError(
      `Invalid worker name "${name}": reserved name.`,
      SWARM_ERROR_CODES.SWARM_INVALID_NAME,
    );
  }

  const parsedSuffix = Number.isInteger(suffixMax) && suffixMax > 0 ? suffixMax : 0;
  const maxBaseLength = parsedSuffix > 0
    ? MAX_WORKER_NAME_LENGTH - 1 - String(parsedSuffix).length
    : MAX_WORKER_NAME_LENGTH;

  if (maxBaseLength < 1 || name.length > maxBaseLength) {
    const constraint = parsedSuffix > 0
      ? `<= ${maxBaseLength} characters when suffixed up to -${parsedSuffix} (total <= ${MAX_WORKER_NAME_LENGTH})`
      : `<= ${MAX_WORKER_NAME_LENGTH} characters`;
    throw new SwarmError(
      `Invalid worker name "${name}": length must be ${constraint}.`,
      SWARM_ERROR_CODES.SWARM_INVALID_NAME,
    );
  }

  return name;
}

/**
 * Validate a message board channel name (`[a-z0-9][a-z0-9_-]{0,31}`).
 */
export function validateChannelName(channel) {
  if (typeof channel !== 'string' || !CHANNEL_NAME_RE.test(channel)) {
    throw new SwarmError(
      `Invalid channel name "${String(channel)}": must match ^[a-z0-9][a-z0-9_-]{0,31}$.`,
      SWARM_ERROR_CODES.SWARM_INVALID_NAME,
    );
  }
  return channel;
}

/**
 * Strip fenced markdown code blocks and inline code spans before mention scanning
 * so code examples never trigger accidental agent wakeups.
 */
export function stripCodeForMentions(text) {
  if (typeof text !== 'string' || text.length === 0) return '';

  const findClosingFenceLineEnd = (startIdx, char, minLen) => {
    let pos = startIdx;
    while (pos < text.length) {
      const nl = text.indexOf('\n', pos);
      const lineEnd = nl === -1 ? text.length : nl;
      const line = text.slice(pos, lineEnd).replace(/\r$/, '');
      const closeMatch = line.match(/^[ \t]*(`{3,}|~{3,})[ \t]*$/);
      if (closeMatch && closeMatch[1][0] === char && closeMatch[1].length >= minLen) {
        return nl === -1 ? text.length : nl + 1;
      }
      if (nl === -1) break;
      pos = nl + 1;
    }
    return -1;
  };

  const findInlineClose = (fromIdx, openLen) => {
    let cursor = fromIdx;
    while (cursor < text.length) {
      if (text[cursor] !== '`') {
        cursor += 1;
        continue;
      }
      let runLen = 0;
      while (cursor + runLen < text.length && text[cursor + runLen] === '`') {
        runLen += 1;
      }
      if (runLen === openLen) {
        return cursor + runLen;
      }
      cursor += runLen;
    }
    return -1;
  };

  let result = '';
  let i = 0;
  let atLineStart = true;

  while (i < text.length) {
    if (atLineStart) {
      const lineEndIdx = text.indexOf('\n', i);
      const rawLine = (lineEndIdx === -1 ? text.slice(i) : text.slice(i, lineEndIdx)).replace(/\r$/, '');
      const fenceMatch = rawLine.match(/^[ \t]*(`{3,}|~{3,})(.*)$/);
      if (fenceMatch) {
        const fence = fenceMatch[1];
        const info = fenceMatch[2] || '';
        const fenceChar = fence[0];
        if (fenceChar !== '`' || !info.includes('`')) {
          const nextLineStart = lineEndIdx === -1 ? text.length : lineEndIdx + 1;
          const closedEnd = findClosingFenceLineEnd(nextLineStart, fenceChar, fence.length);
          if (closedEnd !== -1) {
            result += ' \n';
            i = closedEnd;
            atLineStart = true;
            continue;
          }
          // Unclosed fence: only treat as unclosed block if there is body content on following lines
          // and no inline closing backtick run exists.
          if (lineEndIdx !== -1 && (fenceChar !== '`' || findInlineClose(i + fence.length, fence.length) === -1)) {
            result += ' ';
            break;
          }
        }
      }
    }

    const ch = text[i];
    if (ch === '`') {
      let openLen = 0;
      while (i + openLen < text.length && text[i + openLen] === '`') {
        openLen += 1;
      }
      const closedAt = findInlineClose(i + openLen, openLen);
      if (closedAt !== -1) {
        result += ' ';
        atLineStart = text[closedAt - 1] === '\n';
        i = closedAt;
        continue;
      }
      result += text.slice(i, i + openLen);
      i += openLen;
      atLineStart = false;
      continue;
    }

    result += ch;
    i += 1;
    atLineStart = ch === '\n';
  }

  return result;
}

const CHANNEL_MENTION_RE = /(^|[^A-Za-z0-9._+-])@#([a-z0-9][a-z0-9_-]*)(?![a-z0-9_-]|\/|\.[A-Za-z0-9])/g;
const MEMBER_MENTION_RE = /(^|[^A-Za-z0-9._+-])@([a-z0-9][a-z0-9_-]*)(?![a-z0-9_-]|\/|\.[A-Za-z0-9])/g;

/**
 * Parse `@name`, `@#channel`, and `@all` mentions from a board post body.
 * Strips fenced code blocks & inline code spans and ignores emails / scoped packages.
 */
export function parseMentions(body) {
  const cleaned = stripCodeForMentions(body);
  if (!cleaned) {
    return { mentions: [], channels: [], all: false };
  }

  const channels = [];
  const seenChannels = new Set();
  const strippedChannels = cleaned.replace(CHANNEL_MENTION_RE, (_full, prefix, rawChannel) => {
    if (rawChannel.length <= MAX_CHANNEL_NAME_LENGTH && !seenChannels.has(rawChannel)) {
      seenChannels.add(rawChannel);
      channels.push(rawChannel);
    }
    return `${prefix} `;
  });

  const mentions = [];
  const seenMentions = new Set();
  let all = false;

  for (const match of strippedChannels.matchAll(MEMBER_MENTION_RE)) {
    const token = match[2];
    if (token === 'all') {
      all = true;
      continue;
    }
    if (token.length <= MAX_WORKER_NAME_LENGTH && !seenMentions.has(token)) {
      seenMentions.add(token);
      mentions.push(token);
    }
  }

  return { mentions, channels, all };
}

/**
 * Extract `Screenshot: <path> | <caption>` milestone entries from a post body.
 */
export function parseScreenshots(body) {
  if (typeof body !== 'string' || body.length === 0) return [];
  const results = [];
  const re = /^Screenshot:\s*(.+?)\s*\|\s*(.+)$/gm;
  for (const match of body.matchAll(re)) {
    const shotPath = match[1].trim();
    const caption = match[2].trim();
    if (shotPath && caption) {
      results.push({ path: shotPath, caption });
    }
  }
  return results;
}

/**
 * Returns true if a board `@token` targets `member` by exact name,
 * explicit `groupName`, or numbered group suffix (`<token>-1..k`).
 */
export function matchesWorkerMention(member, token) {
  if (!member || typeof member.name !== 'string' || typeof token !== 'string' || !token) {
    return false;
  }
  if (member.name === token) return true;
  if (member.groupName && member.groupName === token) return true;
  const prefix = `${token}-`;
  return member.name.startsWith(prefix) && /^\d+$/.test(member.name.slice(prefix.length));
}
