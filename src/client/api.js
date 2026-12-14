/**
 * HTTP + SSE API client and ref-counted per-session reactive store for `dsh-swarm`.
 * Pure browser-safe code (no Node/Host imports).
 */

const BOOT_META = (() => {
  try {
    return {
      scriptSrc: (typeof document !== 'undefined' && document?.currentScript?.src) || '',
      baseURI: (typeof document !== 'undefined' && document?.baseURI) || '',
      href: (typeof location !== 'undefined' && location?.href) || '',
      scripts: typeof document !== 'undefined' && typeof document?.querySelectorAll === 'function'
        ? Array.from(document.querySelectorAll('script[src]'), (el) => el?.src).filter(Boolean)
        : [],
    }
  } catch {
    return { scriptSrc: '', baseURI: '', href: '', scripts: [] }
  }
})()

export function detectAppBase(doc, href) {
  const strip = (p) => String(p || '').replace(/\/+$/, '')
  const fromPath = (p) => {
    const match = /^(.*?)\/plugins\//.exec(String(p || ''))
    return match ? strip(match[1]) : null
  }
  if (!doc) return ''
  try {
    const src = doc.currentScript?.src
    if (src) {
      const base = fromPath(new URL(src, doc.baseURI || href).pathname)
      if (base !== null) return base
    }
  } catch {
    // Ignore malformed script URL.
  }
  try {
    for (const el of doc.querySelectorAll('script[src]') || []) {
      const base = fromPath(new URL(el.src, doc.baseURI || href).pathname)
      if (base !== null) return base
    }
  } catch {
    // Ignore query errors.
  }
  try {
    if (doc.baseURI) {
      const pathname = new URL(doc.baseURI).pathname
      if (pathname.endsWith('/') && pathname !== '/') return strip(pathname)
    }
  } catch {
    // Ignore baseURI errors.
  }
  return ''
}

const APP_BASE = detectAppBase({
  currentScript: BOOT_META.scriptSrc ? { src: BOOT_META.scriptSrc } : null,
  baseURI: BOOT_META.baseURI,
  querySelectorAll: () => BOOT_META.scripts.map((src) => ({ src })),
}, BOOT_META.href)

export function absAppPath(path) {
  const s = String(path == null ? '' : path)
  if (!s || s[0] !== '/' || s[1] === '/') return s
  if (!APP_BASE || s === APP_BASE || s.startsWith(APP_BASE + '/')) return s
  return APP_BASE + s
}

export function apiUrl(subpath, params) {
  const clean = subpath.startsWith('/') ? subpath : '/' + subpath
  const base = absAppPath('/dsh-swarm-api' + clean)
  if (!params) return base
  const qs = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      qs.set(key, String(value))
    }
  }
  const str = qs.toString()
  return str ? `${base}?${str}` : base
}

export function screenshotUrl(sessionId, shotId) {
  return apiUrl('/screenshot', { sessionId, id: shotId })
}

export function subagentChatResourceUrl(childSessionId, rootSessionId, mode = 'continuable') {
  const child = encodeURIComponent(String(childSessionId || ''))
  const parent = encodeURIComponent(String(rootSessionId || ''))
  const m = encodeURIComponent(String(mode || 'continuable'))
  return `dsh-resource://subagentchat/session/${child}?parent=${parent}&mode=${m}`
}

async function readJsonResponse(res) {
  let data = null
  try {
    data = await res.json()
  } catch {
    data = null
  }
  if (!res.ok) {
    const msg = (data && (data.error || data.message)) || `HTTP ${res.status}`
    throw new Error(typeof msg === 'string' ? msg : JSON.stringify(msg))
  }
  return data
}

export async function fetchSwarmState(sessionId, signal) {
  if (!sessionId) return { ok: true, swarm: null, recentPosts: [] }
  const res = await fetch(apiUrl('/state', { sessionId }), {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  })
  const data = await readJsonResponse(res)
  return {
    ok: data?.ok !== false,
    swarm: normalizeSwarmSnapshot(data?.swarm ?? null),
    recentPosts: Array.isArray(data?.recentPosts) ? data.recentPosts.map(normalizePost).filter(Boolean) : [],
  }
}

export async function fetchSwarmModels(sessionIdOrSignal = null, maybeSignal = undefined) {
  const hasSessionId = typeof sessionIdOrSignal === 'string' && sessionIdOrSignal.trim().length > 0
  const sessionId = hasSessionId ? sessionIdOrSignal.trim() : ''
  const signal = hasSessionId ? maybeSignal : sessionIdOrSignal
  const res = await fetch(apiUrl('/models', sessionId ? { sessionId } : {}), {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  })
  const data = await readJsonResponse(res)
  return Array.isArray(data?.models) ? data.models : []
}

export async function postBoardMessage(sessionId, body, channel = 'main') {
  const res = await fetch(apiUrl('/post'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ sessionId, body, channel }),
  })
  return readJsonResponse(res)
}

export async function dispatchSwarmAction(sessionId, payload) {
  const res = await fetch(apiUrl('/action'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ sessionId, ...payload }),
  })
  return readJsonResponse(res)
}

function toEpochMs(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0
  if (typeof value === 'string' && value.trim()) {
    const asNum = Number(value)
    if (Number.isFinite(asNum)) return asNum
    const parsed = Date.parse(value)
    return Number.isFinite(parsed) ? parsed : 0
  }
  return 0
}

function normalizeChannels(rawChannels) {
  const result = ['main']
  const seen = new Set(['main'])
  const pushName = (name) => {
    if (typeof name === 'string' && name && !seen.has(name)) {
      seen.add(name)
      result.push(name)
    }
  }
  if (Array.isArray(rawChannels)) {
    for (const item of rawChannels) {
      if (typeof item === 'string') {
        pushName(item)
      } else if (item && typeof item === 'object' && item.archived !== true) {
        pushName(item.name)
      }
    }
  } else if (rawChannels && typeof rawChannels === 'object') {
    for (const [key, item] of Object.entries(rawChannels)) {
      if (item && typeof item === 'object') {
        if (item.archived === true) continue
        pushName(typeof item.name === 'string' && item.name ? item.name : key)
      } else if (typeof item === 'string') {
        pushName(item)
      } else if (item === true) {
        pushName(key)
      }
    }
  }
  return result
}

export function normalizePost(raw) {
  if (!raw || typeof raw !== 'object') return null
  const seq = Number(raw.seq)
  if (!Number.isFinite(seq)) return null
  return {
    seq,
    ts: toEpochMs(raw.ts),
    author: typeof raw.author === 'string' ? raw.author : 'unknown',
    channel: typeof raw.channel === 'string' && raw.channel ? raw.channel : 'main',
    body: typeof raw.body === 'string' ? raw.body : String(raw.body ?? ''),
    mentions: Array.isArray(raw.mentions) ? raw.mentions.filter((m) => typeof m === 'string') : [],
    channels: Array.isArray(raw.channels) ? raw.channels.filter((c) => typeof c === 'string') : [],
    all: raw.all === true,
    screenshots: Array.isArray(raw.screenshots) ? raw.screenshots : [],
  }
}

export function normalizeScreenshot(raw) {
  if (!raw || typeof raw !== 'object') return null
  const id = typeof raw.id === 'string' ? raw.id : ''
  if (!id) return null
  return {
    id,
    seq: Number(raw.seq) || 0,
    author: typeof raw.author === 'string' ? raw.author : '',
    path: typeof raw.path === 'string' ? raw.path : '',
    caption: typeof raw.caption === 'string' ? raw.caption : '',
    ts: toEpochMs(raw.ts),
  }
}

export function normalizeSwarmSnapshot(raw) {
  if (!raw || typeof raw !== 'object') return null
  const membersRaw = raw.members && typeof raw.members === 'object' ? raw.members : {}
  const members = {}
  for (const [key, m] of Object.entries(membersRaw)) {
    if (!m || typeof m !== 'object') continue
    const name = typeof m.name === 'string' && m.name ? m.name : key
    members[name] = {
      name,
      role: typeof m.role === 'string' ? m.role : 'worker',
      parentName: typeof m.parentName === 'string' ? m.parentName : null,
      groupName: typeof m.groupName === 'string' ? m.groupName : null,
      sessionId: typeof m.sessionId === 'string' ? m.sessionId : null,
      state: typeof m.state === 'string' ? m.state : 'waiting',
      model: typeof m.model === 'string' ? m.model : '',
      provider: typeof m.provider === 'string' ? m.provider : '',
      reasoningEffort: typeof m.reasoningEffort === 'string' ? m.reasoningEffort : null,
      workspaceMode: typeof m.workspaceMode === 'string' ? m.workspaceMode : 'inherit',
      workspacePath: typeof m.workspacePath === 'string' ? m.workspacePath : '',
      branchName: typeof m.branchName === 'string' ? m.branchName : null,
      channels: Array.isArray(m.channels) ? m.channels.filter((c) => typeof c === 'string') : ['main'],
      parkedSince: Number(m.parkedSince) || 0,
      mentionsOnly: m.mentionsOnly !== false,
      lastReadSeq: Number(m.lastReadSeq) || 0,
      lastPostSeq: Number(m.lastPostSeq) || 0,
      lastPostAt: toEpochMs(m.lastPostAt),
      createdAt: toEpochMs(m.createdAt),
      killedAt: toEpochMs(m.killedAt),
      briefPreview: typeof m.briefPreview === 'string' ? m.briefPreview : '',
    }
  }
  const channels = normalizeChannels(raw.channels)
  const screenshots = Array.isArray(raw.screenshots)
    ? raw.screenshots.map(normalizeScreenshot).filter(Boolean)
    : []
  const plan = raw.plan && typeof raw.plan === 'object' ? {
    goal: raw.plan.goal && typeof raw.plan.goal === 'object' ? {
      title: typeof raw.plan.goal.title === 'string' ? raw.plan.goal.title : '',
      line: typeof raw.plan.goal.line === 'string' ? raw.plan.goal.line : '',
    } : null,
    tasks: raw.plan.tasks && typeof raw.plan.tasks === 'object' ? { ...raw.plan.tasks } : {},
    threads: Array.isArray(raw.plan.threads) ? raw.plan.threads.map((th, i) => ({
      id: typeof th?.id === 'string' && th.id ? th.id : `thread-${i}`,
      title: typeof th?.title === 'string' ? th.title : '',
      goal: typeof th?.goal === 'string' ? th.goal : '',
      tasks: Array.isArray(th?.tasks) ? th.tasks.filter((x) => typeof x === 'string') : [],
    })) : [],
    updatedAt: toEpochMs(raw.plan.updatedAt),
  } : null

  return {
    swarmId: typeof raw.swarmId === 'string' ? raw.swarmId : '',
    rootSessionId: typeof raw.rootSessionId === 'string' ? raw.rootSessionId : '',
    title: typeof raw.title === 'string' ? raw.title : '',
    active: Boolean(raw.active),
    done: Boolean(raw.done),
    doneSummary: typeof raw.doneSummary === 'string' ? raw.doneSummary : '',
    createdAt: toEpochMs(raw.createdAt),
    updatedAt: toEpochMs(raw.updatedAt),
    baseCwd: typeof raw.baseCwd === 'string' ? raw.baseCwd : '',
    latestSeq: Number(raw.latestSeq) || 0,
    channels,
    members,
    plan,
    screenshots,
  }
}

export function mergePosts(existing, incoming) {
  const bySeq = new Map()
  for (const p of existing || []) {
    const norm = normalizePost(p)
    if (norm) bySeq.set(norm.seq, norm)
  }
  for (const p of incoming || []) {
    const norm = normalizePost(p)
    if (norm) bySeq.set(norm.seq, norm)
  }
  return Array.from(bySeq.values()).sort((a, b) => a.seq - b.seq)
}

function mergeScreenshots(existing, incoming) {
  const byId = new Map()
  for (const s of existing || []) {
    const norm = normalizeScreenshot(s)
    if (norm) byId.set(norm.id, norm)
  }
  for (const s of incoming || []) {
    const norm = normalizeScreenshot(s)
    if (norm) byId.set(norm.id, norm)
  }
  return Array.from(byId.values()).sort((a, b) => a.seq - b.seq || a.ts - b.ts)
}

const INITIAL_STATE = Object.freeze({
  loading: false,
  loaded: false,
  connected: false,
  error: null,
  swarm: null,
  posts: [],
  models: [],
  modelsLoaded: false,
  lastHeartbeatAt: 0,
})

class SwarmSessionStore {
  constructor(sessionId) {
    this.sessionId = sessionId
    this.snapshot = { ...INITIAL_STATE }
    this.listeners = new Set()
    this.es = null
    this.reconnectTimer = null
    this.abortController = null
    this.reconnectAttempts = 0
    this.disposed = false
  }

  getSnapshot() {
    return this.snapshot
  }

  subscribe(listener) {
    this.listeners.add(listener)
    if (this.listeners.size === 1) {
      this.start()
    }
    return () => {
      this.listeners.delete(listener)
      if (this.listeners.size === 0) {
        this.stop()
      }
    }
  }

  emit(patch) {
    this.snapshot = Object.freeze({ ...this.snapshot, ...patch })
    for (const listener of Array.from(this.listeners)) {
      try {
        listener()
      } catch {
        // Keep other listeners alive.
      }
    }
  }

  start() {
    if (this.disposed) return
    void this.refresh()
    this.connectSse()
  }

  stop() {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    if (this.abortController) {
      this.abortController.abort()
      this.abortController = null
    }
    if (this.es) {
      try {
        this.es.close()
      } catch {
        // Ignore close errors.
      }
      this.es = null
    }
    this.reconnectAttempts = 0
    if (this.snapshot.connected) {
      this.emit({ connected: false })
    }
  }

  dispose() {
    this.disposed = true
    this.stop()
    this.listeners.clear()
  }

  async refresh() {
    if (this.disposed || !this.sessionId) return
    if (this.abortController) {
      this.abortController.abort()
    }
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
    this.abortController = ctrl
    this.emit({ loading: !this.snapshot.loaded, error: null })
    try {
      const data = await fetchSwarmState(this.sessionId, ctrl?.signal)
      if (this.disposed || ctrl?.signal?.aborted) return
      const mergedPosts = data.swarm
        ? mergePosts(this.snapshot.posts, data.recentPosts)
        : []
      this.emit({
        loading: false,
        loaded: true,
        error: null,
        swarm: data.swarm,
        posts: mergedPosts,
      })
    } catch (err) {
      if (ctrl?.signal?.aborted || this.disposed) return
      this.emit({
        loading: false,
        loaded: true,
        error: err instanceof Error ? err.message : String(err),
      })
    }
  }

  async loadModels(force = false) {
    if (this.disposed || (this.snapshot.modelsLoaded && !force)) return this.snapshot.models
    try {
      const models = await fetchSwarmModels(this.sessionId)
      if (!this.disposed) {
        this.emit({ models, modelsLoaded: true })
      }
      return models
    } catch {
      return this.snapshot.models
    }
  }

  connectSse() {
    if (this.disposed || !this.sessionId) return
    if (typeof EventSource === 'undefined') return
    if (this.es) {
      try {
        this.es.close()
      } catch {
        // Ignore.
      }
      this.es = null
    }
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }

    let es
    try {
      es = new EventSource(apiUrl('/events', { sessionId: this.sessionId }))
    } catch {
      return
    }
    this.es = es

    es.onopen = () => {
      if (this.es !== es || this.disposed) return
      this.reconnectAttempts = 0
      this.emit({ connected: true, error: null })
    }

    es.addEventListener('snapshot', (ev) => {
      if (this.es !== es || this.disposed) return
      const payload = safeJsonParse(ev?.data)
      if (!payload || typeof payload !== 'object') return
      const rawSwarm = 'swarm' in payload ? payload.swarm : payload
      const swarm = normalizeSwarmSnapshot(rawSwarm)
      const incomingPosts = Array.isArray(payload.recentPosts) ? payload.recentPosts : []
      this.emit({
        loaded: true,
        loading: false,
        connected: true,
        error: null,
        swarm,
        posts: swarm ? mergePosts(this.snapshot.posts, incomingPosts) : [],
      })
    })

    es.addEventListener('post', (ev) => {
      if (this.es !== es || this.disposed) return
      const payload = safeJsonParse(ev?.data)
      if (!payload || typeof payload !== 'object') return
      const rawPost = payload.post && typeof payload.post === 'object' ? payload.post : payload
      const post = normalizePost(rawPost)
      const rawSnap = payload.snapshot !== undefined ? payload.snapshot : payload.swarm
      const incomingSwarm = rawSnap ? normalizeSwarmSnapshot(rawSnap) : null
      let nextSwarm = incomingSwarm || this.snapshot.swarm
      if (post && nextSwarm) {
        const nextChannels = post.channel && !nextSwarm.channels.includes(post.channel)
          ? [...nextSwarm.channels, post.channel]
          : nextSwarm.channels
        const nextLatestSeq = Math.max(nextSwarm.latestSeq || 0, post.seq)
        const nextShots = post.screenshots.length > 0
          ? mergeScreenshots(nextSwarm.screenshots, post.screenshots)
          : nextSwarm.screenshots
        const authorMember = nextSwarm.members[post.author]
        const nextMembers = authorMember
          ? {
            ...nextSwarm.members,
            [post.author]: {
              ...authorMember,
              lastPostSeq: Math.max(authorMember.lastPostSeq || 0, post.seq),
              lastPostAt: Math.max(authorMember.lastPostAt || 0, post.ts || 0),
            },
          }
          : nextSwarm.members
        nextSwarm = {
          ...nextSwarm,
          channels: nextChannels,
          latestSeq: nextLatestSeq,
          updatedAt: Math.max(nextSwarm.updatedAt || 0, post.ts || Date.now()),
          screenshots: nextShots,
          members: nextMembers,
        }
      }
      this.emit({
        connected: true,
        swarm: nextSwarm,
        posts: post ? mergePosts(this.snapshot.posts, [post]) : this.snapshot.posts,
      })
    })

    es.addEventListener('state', (ev) => {
      if (this.es !== es || this.disposed) return
      const payload = safeJsonParse(ev?.data)
      if (!payload || typeof payload !== 'object') return
      if ('snapshot' in payload || 'swarm' in payload) {
        const rawSnap = 'snapshot' in payload ? payload.snapshot : payload.swarm
        const swarm = normalizeSwarmSnapshot(rawSnap)
        this.emit({
          connected: true,
          loaded: true,
          swarm,
          posts: swarm ? this.snapshot.posts : [],
        })
        return
      }
      if (typeof payload.swarmId === 'string' && payload.members) {
        this.emit({
          connected: true,
          loaded: true,
          swarm: normalizeSwarmSnapshot(payload),
        })
        return
      }
      if (this.snapshot.swarm) {
        const merged = normalizeSwarmSnapshot({ ...this.snapshot.swarm, ...payload })
        this.emit({ connected: true, swarm: merged })
      }
    })

    es.addEventListener('heartbeat', () => {
      if (this.es !== es || this.disposed) return
      this.emit({ connected: true, lastHeartbeatAt: Date.now() })
    })

    es.onerror = () => {
      if (this.es !== es || this.disposed) return
      this.emit({ connected: false })
      if (es.readyState === 2) {
        try {
          es.close()
        } catch {
          // Ignore.
        }
        this.es = null
        if (this.listeners.size > 0 && this.reconnectTimer === null) {
          const delay = Math.min(15_000, 1_500 * Math.pow(1.6, this.reconnectAttempts))
          this.reconnectAttempts += 1
          this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null
            if (!this.disposed && this.listeners.size > 0) {
              void this.refresh()
              this.connectSse()
            }
          }, delay)
        }
      }
    }
  }
}

function safeJsonParse(raw) {
  if (typeof raw !== 'string') return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

const sessionStores = new Map()

const EMPTY_STORE = {
  getSnapshot: () => INITIAL_STATE,
  subscribe: () => () => {},
  refresh: async () => {},
  loadModels: async () => [],
}

export function getSessionStore(sessionId) {
  if (!sessionId) return EMPTY_STORE
  const key = String(sessionId)
  let store = sessionStores.get(key)
  if (!store) {
    store = new SwarmSessionStore(key)
    sessionStores.set(key, store)
  }
  return store
}

export function disposeAllStores() {
  for (const store of sessionStores.values()) {
    store.dispose()
  }
  sessionStores.clear()
}
