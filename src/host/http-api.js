import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { SwarmError, SWARM_ERROR_CODES } from '../shared/errors.js';

const API_PREFIX = '/dsh-swarm-api';
const MAX_BODY_BYTES = 256 * 1024;
const MAX_SCREENSHOT_BYTES = 20 * 1024 * 1024;
const HEARTBEAT_INTERVAL_MS = 20_000;

const MIME_BY_EXT = Object.freeze({
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.bmp': 'image/bmp',
});

function sendJson(res, status, payload) {
  if (res.writableEnded || res.destroyed) return;
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(payload));
}

function sendMethodNotAllowed(res, allow) {
  if (res.writableEnded || res.destroyed) return;
  res.statusCode = 405;
  res.setHeader('allow', allow);
  res.setHeader('cache-control', 'no-store');
  res.end();
}

function httpStatusForSwarmError(err) {
  switch (err?.code) {
    case SWARM_ERROR_CODES.SWARM_NOT_ACTIVE:
    case SWARM_ERROR_CODES.SWARM_MEMBER_NOT_FOUND:
    case SWARM_ERROR_CODES.SWARM_MODEL_NOT_FOUND:
      return 404;
    case SWARM_ERROR_CODES.SWARM_PERMISSION_DENIED:
    case SWARM_ERROR_CODES.SWARM_CHANNEL_DENIED:
    case SWARM_ERROR_CODES.SWARM_CHANNEL_ARCHIVED:
      return 403;
    case SWARM_ERROR_CODES.SWARM_MEMBER_BUSY:
    case SWARM_ERROR_CODES.SWARM_MEMBER_KILLED:
    case SWARM_ERROR_CODES.SWARM_DUPLICATE_MEMBER:
      return 409;
    default:
      return 400;
  }
}

function handleRouteError(res, err) {
  if (err instanceof SwarmError) {
    sendJson(res, httpStatusForSwarmError(err), {
      ok: false,
      code: err.code,
      error: err.message,
    });
    return;
  }
  sendJson(res, 500, {
    ok: false,
    code: 'INTERNAL_ERROR',
    error: err instanceof Error ? err.message : String(err),
  });
}

function isPeerAuthorized(peer, res) {
  if (peer !== undefined && peer?.principal?.kind !== 'owner') {
    sendJson(res, 403, { ok: false, code: 'FORBIDDEN', error: 'Owner access required.' });
    return false;
  }
  return true;
}

async function readJsonBody(req, res) {
  const rawContentType = req.headers?.['content-type'];
  if (rawContentType !== undefined) {
    const essence = String(rawContentType).split(';', 1)[0]?.trim().toLowerCase();
    if (essence && essence !== 'application/json') {
      sendJson(res, 415, {
        ok: false,
        code: 'UNSUPPORTED_MEDIA_TYPE',
        error: 'Content-Type must be application/json.',
      });
      return undefined;
    }
  }

  const chunks = [];
  let size = 0;
  try {
    for await (const chunk of req) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      size += buf.byteLength;
      if (size > MAX_BODY_BYTES) {
        req.resume?.();
        sendJson(res, 413, {
          ok: false,
          code: 'PAYLOAD_TOO_LARGE',
          error: 'Request body exceeds 256 KiB limit.',
        });
        return undefined;
      }
      chunks.push(buf);
    }
  } catch {
    sendJson(res, 400, { ok: false, code: 'BAD_REQUEST', error: 'Unreadable request body.' });
    return undefined;
  }

  const text = Buffer.concat(chunks, size).toString('utf8');
  if (!text.trim()) {
    sendJson(res, 400, { ok: false, code: 'BAD_REQUEST', error: 'Empty JSON body.' });
    return undefined;
  }
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      sendJson(res, 400, { ok: false, code: 'BAD_REQUEST', error: 'JSON body must be an object.' });
      return undefined;
    }
    return parsed;
  } catch {
    sendJson(res, 400, { ok: false, code: 'BAD_REQUEST', error: 'Invalid JSON body.' });
    return undefined;
  }
}

function parseUrl(req) {
  return new URL(String(req?.url || '/'), 'http://localhost');
}

function isWithinRoot(targetPath, rootPath) {
  if (!rootPath) return false;
  const resolvedTarget = path.resolve(targetPath);
  const resolvedRoot = path.resolve(rootPath);
  const rel = path.relative(
    process.platform === 'win32' ? resolvedRoot.toLowerCase() : resolvedRoot,
    process.platform === 'win32' ? resolvedTarget.toLowerCase() : resolvedTarget,
  );
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

async function resolveSafeScreenshotFile(shotPath, swarm, dataDir) {
  if (typeof shotPath !== 'string' || shotPath.length === 0 || shotPath.includes('\0')) {
    return null;
  }

  const ext = path.extname(shotPath).toLowerCase();
  const mimeType = MIME_BY_EXT[ext];
  if (!mimeType) {
    return null;
  }

  const candidateRoots = new Set();
  if (swarm.baseCwd) candidateRoots.add(path.resolve(swarm.baseCwd));
  if (dataDir) candidateRoots.add(path.resolve(dataDir));
  candidateRoots.add(path.resolve(os.tmpdir()));
  for (const member of Object.values(swarm.members || {})) {
    if (member?.workspacePath) candidateRoots.add(path.resolve(member.workspacePath));
    if (member?.ownedPath) candidateRoots.add(path.resolve(member.ownedPath));
  }

  const resolvedPath = path.isAbsolute(shotPath)
    ? path.resolve(shotPath)
    : path.resolve(swarm.baseCwd || process.cwd(), shotPath);

  let realTarget;
  try {
    realTarget = await fs.realpath(resolvedPath);
  } catch {
    return null;
  }

  const realRoots = [];
  for (const root of candidateRoots) {
    try {
      realRoots.push(await fs.realpath(root));
    } catch {
      realRoots.push(root);
    }
  }

  const allowed = realRoots.some((root) => isWithinRoot(realTarget, root));
  if (!allowed) {
    return null;
  }

  let stat;
  try {
    stat = await fs.stat(realTarget);
  } catch {
    return null;
  }
  if (!stat.isFile() || stat.size > MAX_SCREENSHOT_BYTES) {
    return null;
  }

  return { filePath: realTarget, mimeType, ext };
}

function writeSseEvent(res, eventName, data) {
  if (!res || res.writableEnded || res.destroyed) return false;
  try {
    res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
    return true;
  } catch {
    return false;
  }
}

/**
 * Register authenticated `/dsh-swarm-api/*` HTTP + SSE routes on `webCtx.webServer`.
 */
export function registerSwarmHttpApi(webCtx, swarmService) {
  const sseClients = new Set();

  const removeClient = (client) => {
    if (!sseClients.delete(client)) return;
    swarmService.unregisterSseClient(client);
    try {
      if (!client.res.writableEnded && !client.res.destroyed) {
        client.res.end();
      }
    } catch {
      // Ignore already-closed socket errors.
    }
  };

  const runEffect = typeof webCtx?.effect === 'function'
    ? (fn, label) => webCtx.effect(fn, label)
    : (fn) => fn();

  runEffect(() => {
    const timer = setInterval(() => {
      const payload = { ts: Date.now() };
      for (const client of [...sseClients]) {
        if (!writeSseEvent(client.res, 'heartbeat', payload)) {
          removeClient(client);
        }
      }
    }, HEARTBEAT_INTERVAL_MS);
    if (typeof timer.unref === 'function') {
      timer.unref();
    }
    return () => {
      clearInterval(timer);
      for (const client of [...sseClients]) {
        removeClient(client);
      }
    };
  }, 'dsh-swarm.http-sse-heartbeat');

  runEffect(() => webCtx.webServer.register({
    kind: 'exact',
    auth: 'required',
    path: `${API_PREFIX}/state`,
    handler: async (req, res, peer) => {
      if (!isPeerAuthorized(peer, res)) return;
      if (req.method !== 'GET') {
        sendMethodNotAllowed(res, 'GET');
        return;
      }
      const url = parseUrl(req);
      const sessionId = url.searchParams.get('sessionId')?.trim() || '';
      if (!sessionId) {
        sendJson(res, 400, { ok: false, code: 'BAD_REQUEST', error: 'Missing sessionId query parameter.' });
        return;
      }
      try {
        const result = await swarmService.getApiState(sessionId);
        sendJson(res, 200, { ok: true, ...result });
      } catch (err) {
        handleRouteError(res, err);
      }
    },
  }), 'dsh-swarm: GET /state');

  runEffect(() => webCtx.webServer.register({
    kind: 'exact',
    auth: 'required',
    path: `${API_PREFIX}/events`,
    handler: async (req, res, peer) => {
      if (!isPeerAuthorized(peer, res)) return;
      if (req.method !== 'GET') {
        sendMethodNotAllowed(res, 'GET');
        return;
      }
      const url = parseUrl(req);
      const sessionId = url.searchParams.get('sessionId')?.trim() || '';
      if (!sessionId) {
        sendJson(res, 400, { ok: false, code: 'BAD_REQUEST', error: 'Missing sessionId query parameter.' });
        return;
      }

      res.statusCode = 200;
      res.setHeader('content-type', 'text/event-stream; charset=utf-8');
      res.setHeader('cache-control', 'no-cache, no-transform');
      res.setHeader('connection', 'keep-alive');
      res.setHeader('x-accel-buffering', 'no');
      res.flushHeaders?.();

      const client = {
        sessionId,
        res,
        send: (eventName, data) => {
          if (!writeSseEvent(res, eventName, data)) {
            removeClient(client);
          }
        },
      };

      sseClients.add(client);
      swarmService.registerSseClient(client);

      const cleanup = () => removeClient(client);
      req.on?.('close', cleanup);
      res.on?.('close', cleanup);
      res.on?.('error', cleanup);

      try {
        const initial = await swarmService.getApiState(sessionId);
        if (sseClients.has(client)) {
          client.send('snapshot', initial);
        }
      } catch {
        // Keep stream open if initial read fails; client can recover on next state update.
      }
    },
  }), 'dsh-swarm: GET /events');

  runEffect(() => webCtx.webServer.register({
    kind: 'exact',
    auth: 'required',
    path: `${API_PREFIX}/post`,
    handler: async (req, res, peer) => {
      if (!isPeerAuthorized(peer, res)) return;
      if (req.method !== 'POST') {
        sendMethodNotAllowed(res, 'POST');
        return;
      }
      const bodyObj = await readJsonBody(req, res);
      if (!bodyObj) return;

      const sessionId = typeof bodyObj.sessionId === 'string' ? bodyObj.sessionId.trim() : '';
      const messageBody = typeof bodyObj.body === 'string' ? bodyObj.body : '';
      const channel = typeof bodyObj.channel === 'string' && bodyObj.channel.trim()
        ? bodyObj.channel.trim()
        : 'main';

      if (!sessionId || !messageBody.trim()) {
        sendJson(res, 400, {
          ok: false,
          code: 'BAD_REQUEST',
          error: 'Both non-empty "sessionId" and "body" are required.',
        });
        return;
      }

      try {
        const result = await swarmService.postUserMessageBySessionId(sessionId, messageBody, channel);
        sendJson(res, 200, { ok: true, ...result });
      } catch (err) {
        handleRouteError(res, err);
      }
    },
  }), 'dsh-swarm: POST /post');

  runEffect(() => webCtx.webServer.register({
    kind: 'exact',
    auth: 'required',
    path: `${API_PREFIX}/action`,
    handler: async (req, res, peer) => {
      if (!isPeerAuthorized(peer, res)) return;
      if (req.method !== 'POST') {
        sendMethodNotAllowed(res, 'POST');
        return;
      }
      const bodyObj = await readJsonBody(req, res);
      if (!bodyObj) return;

      const sessionId = typeof bodyObj.sessionId === 'string' ? bodyObj.sessionId.trim() : '';
      const op = typeof bodyObj.op === 'string' ? bodyObj.op.trim() : '';
      if (!sessionId || !op) {
        sendJson(res, 400, {
          ok: false,
          code: 'BAD_REQUEST',
          error: 'Both "sessionId" and "op" are required.',
        });
        return;
      }

      try {
        const result = await swarmService.executeApiAction({
          sessionId,
          op,
          name: typeof bodyObj.name === 'string' ? bodyObj.name.trim() : undefined,
          model: typeof bodyObj.model === 'string' ? bodyObj.model.trim() : undefined,
          title: typeof bodyObj.title === 'string' ? bodyObj.title : undefined,
          reason: typeof bodyObj.reason === 'string' ? bodyObj.reason : undefined,
        });
        sendJson(res, 200, { ok: true, ...result });
      } catch (err) {
        handleRouteError(res, err);
      }
    },
  }), 'dsh-swarm: POST /action');

  runEffect(() => webCtx.webServer.register({
    kind: 'exact',
    auth: 'required',
    path: `${API_PREFIX}/models`,
    handler: async (req, res, peer) => {
      if (!isPeerAuthorized(peer, res)) return;
      if (req.method !== 'GET') {
        sendMethodNotAllowed(res, 'GET');
        return;
      }
      const url = parseUrl(req);
      const sessionId = url.searchParams.get('sessionId')?.trim() || null;
      try {
        const models = await swarmService.listApiModels(sessionId);
        sendJson(res, 200, { ok: true, models });
      } catch (err) {
        handleRouteError(res, err);
      }
    },
  }), 'dsh-swarm: GET /models');

  runEffect(() => webCtx.webServer.register({
    kind: 'exact',
    auth: 'required',
    path: `${API_PREFIX}/screenshot`,
    handler: async (req, res, peer) => {
      if (!isPeerAuthorized(peer, res)) return;
      if (req.method !== 'GET') {
        sendMethodNotAllowed(res, 'GET');
        return;
      }
      const url = parseUrl(req);
      const sessionId = url.searchParams.get('sessionId')?.trim() || '';
      const shotId = url.searchParams.get('id')?.trim() || '';
      if (!sessionId || !shotId) {
        sendJson(res, 400, {
          ok: false,
          code: 'BAD_REQUEST',
          error: 'Both "sessionId" and "id" query parameters are required.',
        });
        return;
      }
      if (shotId.includes('..') || shotId.includes('/') || shotId.includes('\\') || shotId.includes('\0')) {
        sendJson(res, 403, { ok: false, code: 'FORBIDDEN', error: 'Invalid screenshot id.' });
        return;
      }

      try {
        const swarm = await swarmService.resolveSwarmBySessionId(sessionId);
        if (!swarm) {
          sendJson(res, 404, { ok: false, code: SWARM_ERROR_CODES.SWARM_NOT_ACTIVE, error: 'Swarm not found.' });
          return;
        }
        const shot = (swarm.screenshots || []).find((entry) => entry && entry.id === shotId);
        if (!shot) {
          sendJson(res, 404, { ok: false, code: 'NOT_FOUND', error: 'Registered screenshot not found.' });
          return;
        }

        const safeFile = await resolveSafeScreenshotFile(shot.path, swarm, swarmService.dataDir);
        if (!safeFile) {
          sendJson(res, 403, {
            ok: false,
            code: 'FORBIDDEN',
            error: 'Screenshot file is missing, invalid, or outside allowed workspace roots.',
          });
          return;
        }

        const bytes = await fs.readFile(safeFile.filePath);
        if (res.writableEnded || res.destroyed) return;
        res.statusCode = 200;
        res.setHeader('content-type', safeFile.mimeType);
        res.setHeader('x-content-type-options', 'nosniff');
        res.setHeader('cache-control', 'private, max-age=60');
        if (safeFile.ext === '.svg') {
          res.setHeader('content-security-policy', "sandbox; default-src 'none'");
        }
        res.end(bytes);
      } catch (err) {
        handleRouteError(res, err);
      }
    },
  }), 'dsh-swarm: GET /screenshot');
}
