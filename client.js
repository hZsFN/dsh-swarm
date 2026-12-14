/**
 * dsh-swarm — 智能体蜂群总览、共享留言板、Session 活动与工具卡片（Client 构建产物）。
 *
 * 由 `npm run build:client` 从 `src/client/` 确定性打包生成，请勿直接手工修改本文件。
 */
window.__ModuleLoader__.load({ id: 'dsh-swarm', factory: (require) => {
  var module = { exports: {} };
  var exports = module.exports;
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/entry.js
var entry_exports = {};
__export(entry_exports, {
  __test: () => __test,
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(entry_exports);

// src/client/api.js
var BOOT_META = (() => {
  try {
    return {
      scriptSrc: typeof document !== "undefined" && document?.currentScript?.src || "",
      baseURI: typeof document !== "undefined" && document?.baseURI || "",
      href: typeof location !== "undefined" && location?.href || "",
      scripts: typeof document !== "undefined" && typeof document?.querySelectorAll === "function" ? Array.from(document.querySelectorAll("script[src]"), (el) => el?.src).filter(Boolean) : []
    };
  } catch {
    return { scriptSrc: "", baseURI: "", href: "", scripts: [] };
  }
})();
function detectAppBase(doc, href) {
  const strip = (p) => String(p || "").replace(/\/+$/, "");
  const fromPath = (p) => {
    const match = /^(.*?)\/plugins\//.exec(String(p || ""));
    return match ? strip(match[1]) : null;
  };
  if (!doc) return "";
  try {
    const src = doc.currentScript?.src;
    if (src) {
      const base = fromPath(new URL(src, doc.baseURI || href).pathname);
      if (base !== null) return base;
    }
  } catch {
  }
  try {
    for (const el of doc.querySelectorAll("script[src]") || []) {
      const base = fromPath(new URL(el.src, doc.baseURI || href).pathname);
      if (base !== null) return base;
    }
  } catch {
  }
  try {
    if (doc.baseURI) {
      const pathname = new URL(doc.baseURI).pathname;
      if (pathname.endsWith("/") && pathname !== "/") return strip(pathname);
    }
  } catch {
  }
  return "";
}
var APP_BASE = detectAppBase({
  currentScript: BOOT_META.scriptSrc ? { src: BOOT_META.scriptSrc } : null,
  baseURI: BOOT_META.baseURI,
  querySelectorAll: () => BOOT_META.scripts.map((src) => ({ src }))
}, BOOT_META.href);
function absAppPath(path) {
  const s = String(path == null ? "" : path);
  if (!s || s[0] !== "/" || s[1] === "/") return s;
  if (!APP_BASE || s === APP_BASE || s.startsWith(APP_BASE + "/")) return s;
  return APP_BASE + s;
}
function apiUrl(subpath, params) {
  const clean = subpath.startsWith("/") ? subpath : "/" + subpath;
  const base = absAppPath("/dsh-swarm-api" + clean);
  if (!params) return base;
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== void 0 && value !== null && value !== "") {
      qs.set(key, String(value));
    }
  }
  const str = qs.toString();
  return str ? `${base}?${str}` : base;
}
function screenshotUrl(sessionId, shotId) {
  return apiUrl("/screenshot", { sessionId, id: shotId });
}
function subagentChatResourceUrl(childSessionId, rootSessionId, mode = "continuable") {
  const child = encodeURIComponent(String(childSessionId || ""));
  const parent = encodeURIComponent(String(rootSessionId || ""));
  const m = encodeURIComponent(String(mode || "continuable"));
  return `dsh-resource://subagentchat/session/${child}?parent=${parent}&mode=${m}`;
}
async function readJsonResponse(res) {
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const msg = data && (data.error || data.message) || `HTTP ${res.status}`;
    throw new Error(typeof msg === "string" ? msg : JSON.stringify(msg));
  }
  return data;
}
async function fetchSwarmState(sessionId, signal) {
  if (!sessionId) return { ok: true, swarm: null, recentPosts: [] };
  const res = await fetch(apiUrl("/state", { sessionId }), {
    method: "GET",
    headers: { Accept: "application/json" },
    signal
  });
  const data = await readJsonResponse(res);
  return {
    ok: data?.ok !== false,
    swarm: normalizeSwarmSnapshot(data?.swarm ?? null),
    recentPosts: Array.isArray(data?.recentPosts) ? data.recentPosts.map(normalizePost).filter(Boolean) : []
  };
}
async function fetchSwarmModels(sessionIdOrSignal = null, maybeSignal = void 0) {
  const hasSessionId = typeof sessionIdOrSignal === "string" && sessionIdOrSignal.trim().length > 0;
  const sessionId = hasSessionId ? sessionIdOrSignal.trim() : "";
  const signal = hasSessionId ? maybeSignal : sessionIdOrSignal;
  const res = await fetch(apiUrl("/models", sessionId ? { sessionId } : {}), {
    method: "GET",
    headers: { Accept: "application/json" },
    signal
  });
  const data = await readJsonResponse(res);
  return Array.isArray(data?.models) ? data.models : [];
}
async function postBoardMessage(sessionId, body, channel = "main") {
  const res = await fetch(apiUrl("/post"), {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ sessionId, body, channel })
  });
  return readJsonResponse(res);
}
async function dispatchSwarmAction(sessionId, payload) {
  const res = await fetch(apiUrl("/action"), {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ sessionId, ...payload })
  });
  return readJsonResponse(res);
}
function toEpochMs(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value === "string" && value.trim()) {
    const asNum = Number(value);
    if (Number.isFinite(asNum)) return asNum;
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}
function normalizeChannels(rawChannels) {
  const result = ["main"];
  const seen = /* @__PURE__ */ new Set(["main"]);
  const pushName = (name) => {
    if (typeof name === "string" && name && !seen.has(name)) {
      seen.add(name);
      result.push(name);
    }
  };
  if (Array.isArray(rawChannels)) {
    for (const item of rawChannels) {
      if (typeof item === "string") {
        pushName(item);
      } else if (item && typeof item === "object" && item.archived !== true) {
        pushName(item.name);
      }
    }
  } else if (rawChannels && typeof rawChannels === "object") {
    for (const [key, item] of Object.entries(rawChannels)) {
      if (item && typeof item === "object") {
        if (item.archived === true) continue;
        pushName(typeof item.name === "string" && item.name ? item.name : key);
      } else if (typeof item === "string") {
        pushName(item);
      } else if (item === true) {
        pushName(key);
      }
    }
  }
  return result;
}
function normalizePost(raw) {
  if (!raw || typeof raw !== "object") return null;
  const seq = Number(raw.seq);
  if (!Number.isFinite(seq)) return null;
  return {
    seq,
    ts: toEpochMs(raw.ts),
    author: typeof raw.author === "string" ? raw.author : "unknown",
    channel: typeof raw.channel === "string" && raw.channel ? raw.channel : "main",
    body: typeof raw.body === "string" ? raw.body : String(raw.body ?? ""),
    mentions: Array.isArray(raw.mentions) ? raw.mentions.filter((m) => typeof m === "string") : [],
    channels: Array.isArray(raw.channels) ? raw.channels.filter((c) => typeof c === "string") : [],
    all: raw.all === true,
    screenshots: Array.isArray(raw.screenshots) ? raw.screenshots : []
  };
}
function normalizeScreenshot(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = typeof raw.id === "string" ? raw.id : "";
  if (!id) return null;
  return {
    id,
    seq: Number(raw.seq) || 0,
    author: typeof raw.author === "string" ? raw.author : "",
    path: typeof raw.path === "string" ? raw.path : "",
    caption: typeof raw.caption === "string" ? raw.caption : "",
    ts: toEpochMs(raw.ts)
  };
}
function normalizeSwarmSnapshot(raw) {
  if (!raw || typeof raw !== "object") return null;
  const membersRaw = raw.members && typeof raw.members === "object" ? raw.members : {};
  const members = {};
  for (const [key, m] of Object.entries(membersRaw)) {
    if (!m || typeof m !== "object") continue;
    const name = typeof m.name === "string" && m.name ? m.name : key;
    members[name] = {
      name,
      role: typeof m.role === "string" ? m.role : "worker",
      parentName: typeof m.parentName === "string" ? m.parentName : null,
      groupName: typeof m.groupName === "string" ? m.groupName : null,
      sessionId: typeof m.sessionId === "string" ? m.sessionId : null,
      state: typeof m.state === "string" ? m.state : "waiting",
      model: typeof m.model === "string" ? m.model : "",
      provider: typeof m.provider === "string" ? m.provider : "",
      reasoningEffort: typeof m.reasoningEffort === "string" ? m.reasoningEffort : null,
      workspaceMode: typeof m.workspaceMode === "string" ? m.workspaceMode : "inherit",
      workspacePath: typeof m.workspacePath === "string" ? m.workspacePath : "",
      branchName: typeof m.branchName === "string" ? m.branchName : null,
      channels: Array.isArray(m.channels) ? m.channels.filter((c) => typeof c === "string") : ["main"],
      parkedSince: Number(m.parkedSince) || 0,
      mentionsOnly: m.mentionsOnly !== false,
      lastReadSeq: Number(m.lastReadSeq) || 0,
      lastPostSeq: Number(m.lastPostSeq) || 0,
      lastPostAt: toEpochMs(m.lastPostAt),
      createdAt: toEpochMs(m.createdAt),
      killedAt: toEpochMs(m.killedAt),
      briefPreview: typeof m.briefPreview === "string" ? m.briefPreview : ""
    };
  }
  const channels = normalizeChannels(raw.channels);
  const screenshots = Array.isArray(raw.screenshots) ? raw.screenshots.map(normalizeScreenshot).filter(Boolean) : [];
  const plan = raw.plan && typeof raw.plan === "object" ? {
    goal: raw.plan.goal && typeof raw.plan.goal === "object" ? {
      title: typeof raw.plan.goal.title === "string" ? raw.plan.goal.title : "",
      line: typeof raw.plan.goal.line === "string" ? raw.plan.goal.line : ""
    } : null,
    tasks: raw.plan.tasks && typeof raw.plan.tasks === "object" ? { ...raw.plan.tasks } : {},
    threads: Array.isArray(raw.plan.threads) ? raw.plan.threads.map((th, i) => ({
      id: typeof th?.id === "string" && th.id ? th.id : `thread-${i}`,
      title: typeof th?.title === "string" ? th.title : "",
      goal: typeof th?.goal === "string" ? th.goal : "",
      tasks: Array.isArray(th?.tasks) ? th.tasks.filter((x) => typeof x === "string") : []
    })) : [],
    updatedAt: toEpochMs(raw.plan.updatedAt)
  } : null;
  return {
    swarmId: typeof raw.swarmId === "string" ? raw.swarmId : "",
    rootSessionId: typeof raw.rootSessionId === "string" ? raw.rootSessionId : "",
    title: typeof raw.title === "string" ? raw.title : "",
    active: Boolean(raw.active),
    done: Boolean(raw.done),
    doneSummary: typeof raw.doneSummary === "string" ? raw.doneSummary : "",
    createdAt: toEpochMs(raw.createdAt),
    updatedAt: toEpochMs(raw.updatedAt),
    baseCwd: typeof raw.baseCwd === "string" ? raw.baseCwd : "",
    latestSeq: Number(raw.latestSeq) || 0,
    channels,
    members,
    plan,
    screenshots
  };
}
function mergePosts(existing, incoming) {
  const bySeq = /* @__PURE__ */ new Map();
  for (const p of existing || []) {
    const norm = normalizePost(p);
    if (norm) bySeq.set(norm.seq, norm);
  }
  for (const p of incoming || []) {
    const norm = normalizePost(p);
    if (norm) bySeq.set(norm.seq, norm);
  }
  return Array.from(bySeq.values()).sort((a, b) => a.seq - b.seq);
}
function mergeScreenshots(existing, incoming) {
  const byId = /* @__PURE__ */ new Map();
  for (const s of existing || []) {
    const norm = normalizeScreenshot(s);
    if (norm) byId.set(norm.id, norm);
  }
  for (const s of incoming || []) {
    const norm = normalizeScreenshot(s);
    if (norm) byId.set(norm.id, norm);
  }
  return Array.from(byId.values()).sort((a, b) => a.seq - b.seq || a.ts - b.ts);
}
var INITIAL_STATE = Object.freeze({
  loading: false,
  loaded: false,
  connected: false,
  error: null,
  swarm: null,
  posts: [],
  models: [],
  modelsLoaded: false,
  lastHeartbeatAt: 0
});
var SwarmSessionStore = class {
  constructor(sessionId) {
    this.sessionId = sessionId;
    this.snapshot = { ...INITIAL_STATE };
    this.listeners = /* @__PURE__ */ new Set();
    this.es = null;
    this.reconnectTimer = null;
    this.abortController = null;
    this.reconnectAttempts = 0;
    this.disposed = false;
  }
  getSnapshot() {
    return this.snapshot;
  }
  subscribe(listener) {
    this.listeners.add(listener);
    if (this.listeners.size === 1) {
      this.start();
    }
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) {
        this.stop();
      }
    };
  }
  emit(patch) {
    this.snapshot = Object.freeze({ ...this.snapshot, ...patch });
    for (const listener of Array.from(this.listeners)) {
      try {
        listener();
      } catch {
      }
    }
  }
  start() {
    if (this.disposed) return;
    void this.refresh();
    this.connectSse();
  }
  stop() {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    if (this.es) {
      try {
        this.es.close();
      } catch {
      }
      this.es = null;
    }
    this.reconnectAttempts = 0;
    if (this.snapshot.connected) {
      this.emit({ connected: false });
    }
  }
  dispose() {
    this.disposed = true;
    this.stop();
    this.listeners.clear();
  }
  async refresh() {
    if (this.disposed || !this.sessionId) return;
    if (this.abortController) {
      this.abortController.abort();
    }
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    this.abortController = ctrl;
    this.emit({ loading: !this.snapshot.loaded, error: null });
    try {
      const data = await fetchSwarmState(this.sessionId, ctrl?.signal);
      if (this.disposed || ctrl?.signal?.aborted) return;
      const mergedPosts = data.swarm ? mergePosts(this.snapshot.posts, data.recentPosts) : [];
      this.emit({
        loading: false,
        loaded: true,
        error: null,
        swarm: data.swarm,
        posts: mergedPosts
      });
    } catch (err) {
      if (ctrl?.signal?.aborted || this.disposed) return;
      this.emit({
        loading: false,
        loaded: true,
        error: err instanceof Error ? err.message : String(err)
      });
    }
  }
  async loadModels(force = false) {
    if (this.disposed || this.snapshot.modelsLoaded && !force) return this.snapshot.models;
    try {
      const models = await fetchSwarmModels(this.sessionId);
      if (!this.disposed) {
        this.emit({ models, modelsLoaded: true });
      }
      return models;
    } catch {
      return this.snapshot.models;
    }
  }
  connectSse() {
    if (this.disposed || !this.sessionId) return;
    if (typeof EventSource === "undefined") return;
    if (this.es) {
      try {
        this.es.close();
      } catch {
      }
      this.es = null;
    }
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    let es;
    try {
      es = new EventSource(apiUrl("/events", { sessionId: this.sessionId }));
    } catch {
      return;
    }
    this.es = es;
    es.onopen = () => {
      if (this.es !== es || this.disposed) return;
      this.reconnectAttempts = 0;
      this.emit({ connected: true, error: null });
    };
    es.addEventListener("snapshot", (ev) => {
      if (this.es !== es || this.disposed) return;
      const payload = safeJsonParse(ev?.data);
      if (!payload || typeof payload !== "object") return;
      const rawSwarm = "swarm" in payload ? payload.swarm : payload;
      const swarm = normalizeSwarmSnapshot(rawSwarm);
      const incomingPosts = Array.isArray(payload.recentPosts) ? payload.recentPosts : [];
      this.emit({
        loaded: true,
        loading: false,
        connected: true,
        error: null,
        swarm,
        posts: swarm ? mergePosts(this.snapshot.posts, incomingPosts) : []
      });
    });
    es.addEventListener("post", (ev) => {
      if (this.es !== es || this.disposed) return;
      const payload = safeJsonParse(ev?.data);
      if (!payload || typeof payload !== "object") return;
      const rawPost = payload.post && typeof payload.post === "object" ? payload.post : payload;
      const post = normalizePost(rawPost);
      const rawSnap = payload.snapshot !== void 0 ? payload.snapshot : payload.swarm;
      const incomingSwarm = rawSnap ? normalizeSwarmSnapshot(rawSnap) : null;
      let nextSwarm = incomingSwarm || this.snapshot.swarm;
      if (post && nextSwarm) {
        const nextChannels = post.channel && !nextSwarm.channels.includes(post.channel) ? [...nextSwarm.channels, post.channel] : nextSwarm.channels;
        const nextLatestSeq = Math.max(nextSwarm.latestSeq || 0, post.seq);
        const nextShots = post.screenshots.length > 0 ? mergeScreenshots(nextSwarm.screenshots, post.screenshots) : nextSwarm.screenshots;
        const authorMember = nextSwarm.members[post.author];
        const nextMembers = authorMember ? {
          ...nextSwarm.members,
          [post.author]: {
            ...authorMember,
            lastPostSeq: Math.max(authorMember.lastPostSeq || 0, post.seq),
            lastPostAt: Math.max(authorMember.lastPostAt || 0, post.ts || 0)
          }
        } : nextSwarm.members;
        nextSwarm = {
          ...nextSwarm,
          channels: nextChannels,
          latestSeq: nextLatestSeq,
          updatedAt: Math.max(nextSwarm.updatedAt || 0, post.ts || Date.now()),
          screenshots: nextShots,
          members: nextMembers
        };
      }
      this.emit({
        connected: true,
        swarm: nextSwarm,
        posts: post ? mergePosts(this.snapshot.posts, [post]) : this.snapshot.posts
      });
    });
    es.addEventListener("state", (ev) => {
      if (this.es !== es || this.disposed) return;
      const payload = safeJsonParse(ev?.data);
      if (!payload || typeof payload !== "object") return;
      if ("snapshot" in payload || "swarm" in payload) {
        const rawSnap = "snapshot" in payload ? payload.snapshot : payload.swarm;
        const swarm = normalizeSwarmSnapshot(rawSnap);
        this.emit({
          connected: true,
          loaded: true,
          swarm,
          posts: swarm ? this.snapshot.posts : []
        });
        return;
      }
      if (typeof payload.swarmId === "string" && payload.members) {
        this.emit({
          connected: true,
          loaded: true,
          swarm: normalizeSwarmSnapshot(payload)
        });
        return;
      }
      if (this.snapshot.swarm) {
        const merged = normalizeSwarmSnapshot({ ...this.snapshot.swarm, ...payload });
        this.emit({ connected: true, swarm: merged });
      }
    });
    es.addEventListener("heartbeat", () => {
      if (this.es !== es || this.disposed) return;
      this.emit({ connected: true, lastHeartbeatAt: Date.now() });
    });
    es.onerror = () => {
      if (this.es !== es || this.disposed) return;
      this.emit({ connected: false });
      if (es.readyState === 2) {
        try {
          es.close();
        } catch {
        }
        this.es = null;
        if (this.listeners.size > 0 && this.reconnectTimer === null) {
          const delay = Math.min(15e3, 1500 * Math.pow(1.6, this.reconnectAttempts));
          this.reconnectAttempts += 1;
          this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            if (!this.disposed && this.listeners.size > 0) {
              void this.refresh();
              this.connectSse();
            }
          }, delay);
        }
      }
    };
  }
};
function safeJsonParse(raw) {
  if (typeof raw !== "string") return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
var sessionStores = /* @__PURE__ */ new Map();
var EMPTY_STORE = {
  getSnapshot: () => INITIAL_STATE,
  subscribe: () => () => {
  },
  refresh: async () => {
  },
  loadModels: async () => []
};
function getSessionStore(sessionId) {
  if (!sessionId) return EMPTY_STORE;
  const key = String(sessionId);
  let store = sessionStores.get(key);
  if (!store) {
    store = new SwarmSessionStore(key);
    sessionStores.set(key, store);
  }
  return store;
}
function disposeAllStores() {
  for (const store of sessionStores.values()) {
    store.dispose();
  }
  sessionStores.clear();
}

// src/client/locales.js
var LOCALE_NS = "dsh-swarm";
var DEFAULT_LOCALE = "zh";
var zh = {
  "meta.title": "\u667A\u80FD\u4F53\u8702\u7FA4",
  "tabTitle": "\u8702\u7FA4",
  "viewTabLabel": "\u8702\u7FA4",
  "tabDesc": "\u67E5\u770B\u591A\u667A\u80FD\u4F53\u534F\u4F5C\u603B\u89C8\u3001\u5171\u4EAB\u7559\u8A00\u677F\u4E0E\u89C6\u89C9\u8FDB\u5EA6\u65F6\u95F4\u7EBF",
  "panelTitle": "\u667A\u80FD\u4F53\u8702\u7FA4",
  "panel.overview": "\u8702\u7FA4\u603B\u89C8",
  "empty.title": "\u5C1A\u672A\u542F\u52A8\u667A\u80FD\u4F53\u8702\u7FA4",
  "empty.subtitle": "\u5728\u5F53\u524D\u5BF9\u8BDD\u8F93\u5165\u4EE5\u4E0B\u6307\u4EE4\u5373\u53EF\u53EC\u96C6\u591A\u667A\u80FD\u4F53\u534F\u4F5C\u56E2\u961F\uFF1A",
  "empty.command": "/swarm <\u4F60\u7684\u4EFB\u52A1\u63CF\u8FF0>",
  "empty.badge.board": "\u5171\u4EAB\u7559\u8A00\u677F",
  "empty.badge.workspace": "\u72EC\u7ACB\u5DE5\u4F5C\u533A",
  "empty.badge.monitor": "\u505C\u6EDE\u76D1\u63A7",
  "empty.badge.model": "\u6A21\u578B\u70ED\u5207",
  "empty.refresh": "\u5237\u65B0\u72B6\u6001",
  "empty.loading": "\u6B63\u5728\u8BFB\u53D6\u8702\u7FA4\u72B6\u6001\u2026",
  "status.active": "\u8FDB\u884C\u4E2D",
  "status.done": "\u5DF2\u5B8C\u6210",
  "status.paused": "\u5DF2\u6682\u505C",
  "status.working": "\u5DE5\u4F5C\u4E2D",
  "status.waiting": "\u4F11\u7720\u5F85\u547D",
  "status.stopped": "\u5DF2\u505C\u6B62",
  "status.killed": "\u5DF2\u7EC8\u6B62",
  "count.working": "\u5DE5\u4F5C\u4E2D {count}",
  "count.waiting": "\u5F85\u547D {count}",
  "count.stopped": "\u5DF2\u505C\u6B62 {count}",
  "count.killed": "\u5DF2\u7EC8\u6B62 {count}",
  "count.members": "{count} \u540D\u6210\u5458",
  "header.checkStall": "\u68C0\u67E5\u5361\u987F",
  "header.checkingStall": "\u68C0\u67E5\u4E2D\u2026",
  "header.stopSwarm": "\u7ED3\u675F\u8702\u7FA4",
  "header.confirmStopSwarm": "\u786E\u8BA4\u7ED3\u675F",
  "header.editTitle": "\u7F16\u8F91\u8702\u7FA4\u6807\u9898",
  "header.titlePlaceholder": "\u8F93\u5165\u8702\u7FA4\u6807\u9898\u2026",
  "header.save": "\u4FDD\u5B58",
  "header.cancel": "\u53D6\u6D88",
  "header.refresh": "\u5237\u65B0",
  "header.sseLive": "\u5B9E\u65F6\u540C\u6B65",
  "header.sseReconnecting": "\u91CD\u8FDE\u4E2D",
  "nav.overview": "\u603B\u89C8",
  "nav.board": "\u7559\u8A00\u677F",
  "nav.timeline": "\u622A\u56FE\u65F6\u95F4\u7EBF",
  "goal.label": "\u534F\u4F5C\u76EE\u6807",
  "goal.defaultTitle": "\u667A\u80FD\u4F53\u8702\u7FA4\u534F\u4F5C",
  "goal.defaultLine": "\u591A\u667A\u80FD\u4F53\u6B63\u5728\u901A\u8FC7\u5171\u4EAB\u7559\u8A00\u677F\u534F\u540C\u63A8\u8FDB\u4EFB\u52A1",
  "goal.progress": "{working} \u5DE5\u4F5C\u4E2D \xB7 {waiting} \u5F85\u547D \xB7 {total} \u603B\u6210\u5458",
  "goal.doneSummary": "\u603B\u7ED3\uFF1A{summary}",
  "threads.title": "\u5DE5\u4F5C\u7EBF\u7A0B",
  "threads.empty": "\u6682\u65E0\u5206\u7EC4\u7EBF\u7A0B\u8BA1\u5212",
  "threads.openChat": "\u6253\u5F00\u5BF9\u8BDD",
  "roster.title": "\u6210\u5458\u540D\u518C",
  "roster.empty": "\u6682\u65E0\u6210\u5458",
  "roster.noBrief": "\u6682\u65E0\u4EFB\u52A1\u6458\u8981",
  "roster.role.coordinator": "\u534F\u8C03\u8005",
  "roster.role.worker": "\u5DE5\u4F5C\u6210\u5458",
  "roster.role.monitor": "\u505C\u6EDE\u76D1\u63A7",
  "roster.role.narrator": "\u8FDB\u5EA6\u89E3\u8BF4",
  "roster.workspace.inherit": "\u5171\u4EAB\u4E3B\u76EE\u5F55",
  "roster.workspace.share": "\u72EC\u7ACB Worktree",
  "roster.workspace.branch": "\u72EC\u7ACB\u514B\u9686",
  "roster.model": "\u6A21\u578B",
  "roster.switchModel": "\u6362\u6A21\u578B",
  "roster.switchModelTooltip": "\u4EC5\u5207\u6362 @{name} \u6240\u7528\u6A21\u578B\uFF08\u4E0D\u5F71\u54CD\u5F53\u524D\u5BF9\u8BDD\u5168\u5C40\u6A21\u578B\uFF09",
  "roster.switchModelTitle": "\u5207\u6362 @{name} \u6A21\u578B",
  "roster.switchModelHint": "\u4EC5\u4F5C\u7528\u4E8E\u8BE5\u5DE5\u4F5C\u8702\uFF1B\u786E\u8BA4\u540E\u5C06\u70ED\u5207\u6362\u5E76\u6062\u590D\u5F85\u547D/\u6302\u8D77\u4F1A\u8BDD",
  "roster.switchModelConfirm": "\u786E\u8BA4\u5207\u6362",
  "roster.switchingModel": "\u5207\u6362\u4E2D\u2026",
  "roster.modelUnknownProvider": "\u5176\u4ED6\u4F9B\u5E94\u5546",
  "roster.loadingModels": "\u6B63\u5728\u52A0\u8F7D\u53EF\u7528\u6A21\u578B\u2026",
  "roster.lastPost": "\u6700\u8FD1\u53D1\u8A00 #{seq}",
  "roster.noPost": "\u5C1A\u672A\u53D1\u8A00",
  "roster.action.chat": "\u5BF9\u8BDD",
  "roster.action.interrupt": "\u4E2D\u65AD",
  "roster.action.kill": "\u7EC8\u6B62",
  "roster.action.confirmKill": "\u786E\u8BA4\u7EC8\u6B62",
  "roster.action.cancel": "\u53D6\u6D88",
  "timeline.title": "\u89C6\u89C9\u8FDB\u5EA6\u65F6\u95F4\u7EBF",
  "timeline.viewAll": "\u67E5\u770B\u5168\u90E8 ({count})",
  "timeline.empty": "\u6682\u65E0\u89C6\u89C9\u622A\u56FE\u8FDB\u5EA6\uFF0C\u6210\u5458\u5728\u7559\u8A00\u4E2D\u4F7F\u7528 Screenshot: <\u8DEF\u5F84> \u5373\u53EF\u81EA\u52A8\u6536\u5F55\u3002",
  "timeline.sortNewest": "\u6700\u65B0\u4F18\u5148",
  "timeline.sortChrono": "\u65F6\u95F4\u6B63\u5E8F",
  "timeline.prev": "\u4E0A\u4E00\u5F20",
  "timeline.next": "\u4E0B\u4E00\u5F20",
  "timeline.close": "\u5173\u95ED\u9884\u89C8",
  "board.allChannels": "\u5168\u90E8",
  "board.searchPlaceholder": "\u641C\u7D22\u6D88\u606F\u3001@\u6210\u5458\u6216 #\u5E8F\u53F7\u2026",
  "board.mentionsOnly": "\u4EC5\u770B @\u63D0\u53CA",
  "board.autoScroll": "\u81EA\u52A8\u6EDA\u52A8",
  "board.empty": "\u6682\u65E0\u7559\u8A00\u8BB0\u5F55",
  "board.emptyFiltered": "\u6CA1\u6709\u7B26\u5408\u5F53\u524D\u7B5B\u9009\u6761\u4EF6\u7684\u6D88\u606F",
  "board.tag.done": "\u5B8C\u6210",
  "board.tag.stall": "\u505C\u6EDE\u544A\u8B66",
  "board.tag.error": "\u9519\u8BEF",
  "board.composerPlaceholder": "\u8F93\u5165\u6D88\u606F\uFF0C\u652F\u6301 @\u6210\u5458\u540D \u6216 @all \u5524\u9192\u6210\u5458\uFF08Ctrl+Enter \u53D1\u9001\uFF09\u2026",
  "board.send": "\u53D1\u9001",
  "board.sending": "\u53D1\u9001\u4E2D\u2026",
  "board.quickMention": "\u5FEB\u901F @\u63D0\u53CA\uFF1A",
  "notice.stallChecked": "\u5DF2\u89E6\u53D1\u505C\u6EDE\u76D1\u63A7\u68C0\u67E5",
  "notice.stallOk": "\u505C\u6EDE\u68C0\u67E5\u5B8C\u6210\uFF0C\u6682\u672A\u53D1\u73B0\u5361\u987F",
  "notice.actionDone": "\u64CD\u4F5C\u5DF2\u6267\u884C",
  "notice.errorPrefix": "\u64CD\u4F5C\u5931\u8D25\uFF1A{message}",
  "time.justNow": "\u521A\u521A",
  "time.secondsAgo": "{n}\u79D2\u524D",
  "time.minutesAgo": "{n}\u5206\u949F\u524D",
  "time.hoursAgo": "{n}\u5C0F\u65F6\u524D",
  "time.daysAgo": "{n}\u5929\u524D",
  "tool.swarm": "\u8702\u7FA4",
  "tool.post_message": "\u7559\u8A00\u677F",
  "tool.read_board": "\u8BFB\u53D6\u7559\u8A00",
  "tool.swarm_wait": "\u4F11\u7720\u7B49\u5F85",
  "tool.swarm_plan": "\u8702\u7FA4\u8BA1\u5212",
  "tool.swarm.add": "\u6DFB\u52A0\u6210\u5458 {name}",
  "tool.swarm.addBatch": "\u6279\u91CF\u6DFB\u52A0 {name} ({count} \u4EBA)",
  "tool.swarm.kill": "\u7EC8\u6B62\u6210\u5458 {name}",
  "tool.swarm.model": "\u5207\u6362\u6A21\u578B {name} \u2192 {model}",
  "tool.swarm.status": "\u67E5\u8BE2\u6210\u5458\u72B6\u6001",
  "tool.swarm.models": "\u67E5\u8BE2\u53EF\u7528\u6A21\u578B",
  "tool.swarm.title": "\u8BBE\u7F6E\u6807\u9898\u300C{title}\u300D",
  "tool.swarm.stop": "\u7ED3\u675F\u8702\u7FA4",
  "tool.swarm.channel": "\u9891\u9053 \xB7 {op}{channel}",
  "tool.swarm.channelOp.create": "\u521B\u5EFA",
  "tool.swarm.channelOp.subscribe": "\u8BA2\u9605",
  "tool.swarm.channelOp.unsubscribe": "\u9000\u8BA2",
  "tool.swarm.channelOp.list": "\u5217\u8868",
  "tool.swarm.channelOp.archive": "\u5F52\u6863",
  "tool.swarm.generic": "\u8702\u7FA4\u64CD\u4F5C",
  "tool.post.summary": "\u53D1\u5E03{seq}{channel}{preview}",
  "tool.read.status": "\u67E5\u770B\u6210\u5458\u82B1\u540D\u518C",
  "tool.read.seqs": "\u8BFB\u53D6\u6307\u5B9A\u6D88\u606F {seqs}",
  "tool.read.since": "\u8BFB\u53D6\u81EA #{since}{channel}",
  "tool.read.latest": "\u8BFB\u53D6\u6700\u65B0\u6D88\u606F{channel}",
  "tool.read.count": "\uFF08{count} \u6761\uFF09",
  "tool.wait.waiting": "\u4F11\u7720\u7B49\u5F85\u65B0\u6D88\u606F{since}",
  "tool.wait.parked": "\u5DF2\u8FDB\u5165\u4F11\u7720\u7B49\u5F85{since}",
  "tool.wait.woke": "\u5DF2\u5524\u9192{count}",
  "tool.plan.update": "\u66F4\u65B0\u603B\u89C8\u8BA1\u5212\u300C{title}\u300D",
  "tool.plan.updateDefault": "\u66F4\u65B0\u603B\u89C8\u8BA1\u5212",
  "tool.state.preparing": "\u51C6\u5907\u4E2D\u2026",
  "tool.state.running": "\u6267\u884C\u4E2D\u2026",
  "tool.state.stopped": "\u5DF2\u4E2D\u65AD",
  "tool.state.error": "\u6267\u884C\u5931\u8D25",
  "tool.io.input": "\u8F93\u5165",
  "tool.io.output": "\u8F93\u51FA",
  "tool.io.inspect": "\u68C0\u67E5\u8BE6\u60C5"
};
var en = {
  "meta.title": "Agent Swarm",
  "tabTitle": "Swarm",
  "viewTabLabel": "Swarm",
  "tabDesc": "Inspect multi-agent overview, shared message board, and visual timeline",
  "panelTitle": "Agent Swarm",
  "panel.overview": "Swarm Overview",
  "empty.title": "No Active Agent Swarm",
  "empty.subtitle": "Start a multi-agent swarm in this session with:",
  "empty.command": "/swarm <your task>",
  "empty.badge.board": "Shared Board",
  "empty.badge.workspace": "Isolated Workspace",
  "empty.badge.monitor": "Stall Monitor",
  "empty.badge.model": "Hot Model Switch",
  "empty.refresh": "Refresh",
  "empty.loading": "Loading swarm state\u2026",
  "status.active": "Running",
  "status.done": "Completed",
  "status.paused": "Paused",
  "status.working": "Working",
  "status.waiting": "Waiting",
  "status.stopped": "Stopped",
  "status.killed": "Killed",
  "count.working": "{count} working",
  "count.waiting": "{count} waiting",
  "count.stopped": "{count} stopped",
  "count.killed": "{count} killed",
  "count.members": "{count} members",
  "header.checkStall": "Check Stall",
  "header.checkingStall": "Checking\u2026",
  "header.stopSwarm": "Stop Swarm",
  "header.confirmStopSwarm": "Confirm Stop",
  "header.editTitle": "Edit swarm title",
  "header.titlePlaceholder": "Enter swarm title\u2026",
  "header.save": "Save",
  "header.cancel": "Cancel",
  "header.refresh": "Refresh",
  "header.sseLive": "Live",
  "header.sseReconnecting": "Reconnecting",
  "nav.overview": "Overview",
  "nav.board": "Board",
  "nav.timeline": "Timeline",
  "goal.label": "Goal",
  "goal.defaultTitle": "Agent Swarm",
  "goal.defaultLine": "Agents coordinating on the shared message board",
  "goal.progress": "{working} working \xB7 {waiting} waiting \xB7 {total} total",
  "goal.doneSummary": "Summary: {summary}",
  "threads.title": "Work Threads",
  "threads.empty": "No thread breakdown yet",
  "threads.openChat": "Open Chat",
  "roster.title": "Roster",
  "roster.empty": "No members yet",
  "roster.noBrief": "No task summary yet",
  "roster.role.coordinator": "Coordinator",
  "roster.role.worker": "Worker",
  "roster.role.monitor": "Monitor",
  "roster.role.narrator": "Narrator",
  "roster.workspace.inherit": "Shared CWD",
  "roster.workspace.share": "Worktree",
  "roster.workspace.branch": "Branch Clone",
  "roster.model": "Model",
  "roster.switchModel": "Switch model",
  "roster.switchModelTooltip": "Switch model only for @{name} (does not change main chat model)",
  "roster.switchModelTitle": "Switch model for @{name}",
  "roster.switchModelHint": "Applies only to this worker without changing the global session model",
  "roster.switchModelConfirm": "Apply switch",
  "roster.switchingModel": "Switching\u2026",
  "roster.modelUnknownProvider": "Other providers",
  "roster.loadingModels": "Loading available models\u2026",
  "roster.lastPost": "Last post #{seq}",
  "roster.noPost": "No posts yet",
  "roster.action.chat": "Chat",
  "roster.action.interrupt": "Interrupt",
  "roster.action.kill": "Kill",
  "roster.action.confirmKill": "Confirm Kill",
  "roster.action.cancel": "Cancel",
  "timeline.title": "Visual Timeline",
  "timeline.viewAll": "View all ({count})",
  "timeline.empty": 'No screenshots yet. Include "Screenshot: <path>" in a post to attach frames.',
  "timeline.sortNewest": "Newest first",
  "timeline.sortChrono": "Chronological",
  "timeline.prev": "Previous",
  "timeline.next": "Next",
  "timeline.close": "Close preview",
  "board.allChannels": "All",
  "board.searchPlaceholder": "Search posts, @member, or #seq\u2026",
  "board.mentionsOnly": "@Mentions only",
  "board.autoScroll": "Auto-scroll",
  "board.empty": "No messages on the board yet",
  "board.emptyFiltered": "No messages match current filters",
  "board.tag.done": "done",
  "board.tag.stall": "stall",
  "board.tag.error": "error",
  "board.composerPlaceholder": "Write a message with @member or @all to wake workers (Ctrl+Enter to send)\u2026",
  "board.send": "Send",
  "board.sending": "Sending\u2026",
  "board.quickMention": "Mention:",
  "notice.stallChecked": "Stall check triggered",
  "notice.stallOk": "Stall check completed with no stalled members",
  "notice.actionDone": "Action completed",
  "notice.errorPrefix": "Action failed: {message}",
  "time.justNow": "just now",
  "time.secondsAgo": "{n}s ago",
  "time.minutesAgo": "{n}m ago",
  "time.hoursAgo": "{n}h ago",
  "time.daysAgo": "{n}d ago",
  "tool.swarm": "Swarm",
  "tool.post_message": "Board",
  "tool.read_board": "Read Board",
  "tool.swarm_wait": "Swarm Wait",
  "tool.swarm_plan": "Swarm Plan",
  "tool.swarm.add": "Add {name}",
  "tool.swarm.addBatch": "Add {name} ({count})",
  "tool.swarm.kill": "Kill {name}",
  "tool.swarm.model": "Switch {name} \u2192 {model}",
  "tool.swarm.status": "Roster status",
  "tool.swarm.models": "List models",
  "tool.swarm.title": 'Set title "{title}"',
  "tool.swarm.stop": "Stop swarm",
  "tool.swarm.channel": "Channel \xB7 {op}{channel}",
  "tool.swarm.channelOp.create": "create",
  "tool.swarm.channelOp.subscribe": "subscribe",
  "tool.swarm.channelOp.unsubscribe": "unsubscribe",
  "tool.swarm.channelOp.list": "list",
  "tool.swarm.channelOp.archive": "archive",
  "tool.swarm.generic": "Swarm action",
  "tool.post.summary": "Post{seq}{channel}{preview}",
  "tool.read.status": "Read member roster",
  "tool.read.seqs": "Read posts {seqs}",
  "tool.read.since": "Read since #{since}{channel}",
  "tool.read.latest": "Read latest{channel}",
  "tool.read.count": " ({count})",
  "tool.wait.waiting": "Wait for messages{since}",
  "tool.wait.parked": "Parked waiting{since}",
  "tool.wait.woke": "Woke up{count}",
  "tool.plan.update": 'Update plan "{title}"',
  "tool.plan.updateDefault": "Update overview plan",
  "tool.state.preparing": "Preparing\u2026",
  "tool.state.running": "Running\u2026",
  "tool.state.stopped": "Interrupted",
  "tool.state.error": "Failed",
  "tool.io.input": "IN",
  "tool.io.output": "OUT",
  "tool.io.inspect": "Inspect"
};
var DICTS = { zh, en };
function normalizeSwarmLocale(raw) {
  if (typeof raw !== "string") return DEFAULT_LOCALE;
  const lower = raw.trim().toLowerCase();
  if (lower === "en" || lower.startsWith("en-") || lower.startsWith("en_")) return "en";
  if (lower === "zh" || lower.startsWith("zh-") || lower.startsWith("zh_")) return "zh";
  return DEFAULT_LOCALE;
}
function resolveSwarmLocale(localeService) {
  if (typeof localeService === "string" && localeService.trim()) {
    return normalizeSwarmLocale(localeService);
  }
  try {
    const snap = localeService?.getSnapshot?.();
    if (snap && typeof snap.active === "string" && snap.active) {
      return normalizeSwarmLocale(snap.active);
    }
    const cur = typeof localeService?.current === "function" ? localeService.current() : null;
    if (typeof cur === "string" && cur) {
      return normalizeSwarmLocale(cur);
    }
  } catch {
  }
  try {
    if (typeof document !== "undefined" && document.documentElement?.lang) {
      return normalizeSwarmLocale(document.documentElement.lang);
    }
  } catch {
  }
  try {
    if (typeof navigator !== "undefined" && navigator) {
      const ua = String(navigator.userAgent || "");
      if (!/^Node\.js\b/i.test(ua)) {
        const tag = String(navigator.language || (Array.isArray(navigator.languages) ? navigator.languages[0] : "") || "");
        if (tag) return normalizeSwarmLocale(tag);
      }
    }
  } catch {
  }
  return DEFAULT_LOCALE;
}
function formatMessage(template, params) {
  if (typeof template !== "string") return String(template ?? "");
  if (!params || typeof params !== "object") return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name) => Object.prototype.hasOwnProperty.call(params, name) && params[name] !== void 0 && params[name] !== null ? String(params[name]) : match);
}
function createSwarmTranslator(locale = DEFAULT_LOCALE) {
  const lang = normalizeSwarmLocale(locale);
  const dict = DICTS[lang] || zh;
  const t = (key, params) => {
    const template = Object.prototype.hasOwnProperty.call(dict, key) ? dict[key] : Object.prototype.hasOwnProperty.call(zh, key) ? zh[key] : String(key);
    return formatMessage(template, params);
  };
  t.locale = lang;
  return t;
}
function formatRelativeTime(ts, t, now = Date.now()) {
  const num = Number(ts);
  if (!Number.isFinite(num) || num <= 0) return "";
  const diffSec = Math.max(0, Math.floor((now - num) / 1e3));
  if (diffSec < 10) return t("time.justNow");
  if (diffSec < 60) return t("time.secondsAgo", { n: diffSec });
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return t("time.minutesAgo", { n: diffMin });
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return t("time.hoursAgo", { n: diffHr });
  const diffDays = Math.floor(diffHr / 24);
  return t("time.daysAgo", { n: diffDays });
}

// src/client/SessionPanelSwarm.jsx
var import_react2 = __toESM(require("react"), 1);

// src/client/SwarmPane.jsx
var import_react = __toESM(require("react"), 1);
var SWARM_TAB_ID = "dsh-swarm";
var SWARM_TAB_KIND = "swarm";
function SwarmIcon({ size = 16, className }) {
  return /* @__PURE__ */ import_react.default.createElement(
    "svg",
    {
      width: size,
      height: size,
      viewBox: "0 0 24 24",
      fill: "none",
      "aria-hidden": "true",
      className
    },
    /* @__PURE__ */ import_react.default.createElement("circle", { cx: "12", cy: "5.5", r: "2.25", stroke: "currentColor", strokeWidth: "1.65" }),
    /* @__PURE__ */ import_react.default.createElement("circle", { cx: "5.5", cy: "17", r: "2.25", stroke: "currentColor", strokeWidth: "1.65" }),
    /* @__PURE__ */ import_react.default.createElement("circle", { cx: "18.5", cy: "17", r: "2.25", stroke: "currentColor", strokeWidth: "1.65" }),
    /* @__PURE__ */ import_react.default.createElement("circle", { cx: "12", cy: "13", r: "1.8", fill: "currentColor" }),
    /* @__PURE__ */ import_react.default.createElement(
      "path",
      {
        d: "M12 7.75V11.2M10.45 14.1L7.35 15.9M13.55 14.1L16.65 15.9M9.9 6.5L6.5 14.9M14.1 6.5L17.5 14.9M7.75 17H16.25",
        stroke: "currentColor",
        strokeWidth: "1.45",
        strokeLinecap: "round"
      }
    )
  );
}
function SwarmGuideIcon({ size = 24, className }) {
  return /* @__PURE__ */ import_react.default.createElement(SwarmIcon, { size, className });
}
function useSwarmT(localeSource) {
  const subscribe = (0, import_react.useCallback)(
    (listener) => localeSource && typeof localeSource.subscribe === "function" ? localeSource.subscribe(listener) : () => {
    },
    [localeSource]
  );
  const getSnapshot = (0, import_react.useCallback)(
    () => resolveSwarmLocale(localeSource?.raw ?? localeSource),
    [localeSource]
  );
  const locale = (0, import_react.useSyncExternalStore)(subscribe, getSnapshot, getSnapshot);
  return (0, import_react.useMemo)(() => createSwarmTranslator(locale), [locale]);
}
var AUTHOR_PALETTE = [
  "var(--dsw-alias-state-business-primary)",
  "var(--dsw-alias-state-success-primary)",
  "var(--dsw-alias-state-done-primary)",
  "var(--dsw-alias-state-warn-primary)",
  "var(--dsw-alias-state-error-primary)",
  "var(--dsw-alias-chart-tools)",
  "var(--dsw-alias-chart-messages)",
  "var(--dsw-alias-trajectory-accent)"
];
function authorColor(name) {
  const s = String(name || "");
  let hash = 0;
  for (let i = 0; i < s.length; i += 1) {
    hash = (hash << 5) - hash + s.charCodeAt(i) | 0;
  }
  return AUTHOR_PALETTE[Math.abs(hash) % AUTHOR_PALETTE.length];
}
var STATE_ORDER = { working: 0, waiting: 1, stopped: 2, killed: 3 };
function sortMembers(membersMap) {
  const list = Object.values(membersMap || {});
  return list.sort((a, b) => {
    if (a.role === "coordinator" && b.role !== "coordinator") return -1;
    if (b.role === "coordinator" && a.role !== "coordinator") return 1;
    const oa = STATE_ORDER[a.state] ?? 4;
    const ob = STATE_ORDER[b.state] ?? 4;
    if (oa !== ob) return oa - ob;
    return (a.createdAt || 0) - (b.createdAt || 0) || a.name.localeCompare(b.name);
  });
}
function formatClock(ts) {
  const num = Number(ts);
  if (!Number.isFinite(num) || num <= 0) return "";
  try {
    const d = new Date(num);
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    const ss = String(d.getSeconds()).padStart(2, "0");
    return `${hh}:${mm}:${ss}`;
  } catch {
    return "";
  }
}
function renderRichBody(body, onMentionClick) {
  const text = String(body || "");
  const tokenRe = /(\[(?:done|stall|error)\]|(?<![A-Za-z0-9._+-])@#[a-z0-9][a-z0-9_-]*(?![a-z0-9_-]|\/|\.[A-Za-z0-9])|(?<![A-Za-z0-9._+-])@[a-z0-9][a-z0-9_-]*(?![a-z0-9_-]|\/|\.[A-Za-z0-9]))/gi;
  const parts = [];
  let lastIndex = 0;
  let match;
  let idx = 0;
  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `tok-${idx++}`;
    if (token === "[done]") {
      parts.push(/* @__PURE__ */ import_react.default.createElement("span", { key, className: "dsh-swarm-tag-pill is-done" }, "[done]"));
    } else if (token === "[stall]") {
      parts.push(/* @__PURE__ */ import_react.default.createElement("span", { key, className: "dsh-swarm-tag-pill is-stall" }, "[stall]"));
    } else if (token === "[error]") {
      parts.push(/* @__PURE__ */ import_react.default.createElement("span", { key, className: "dsh-swarm-tag-pill is-error" }, "[error]"));
    } else if (token.startsWith("@#")) {
      parts.push(/* @__PURE__ */ import_react.default.createElement("span", { key, className: "dsh-swarm-mention-chip" }, token));
    } else {
      const target = token.slice(1);
      parts.push(
        /* @__PURE__ */ import_react.default.createElement(
          "span",
          {
            key,
            className: onMentionClick ? "dsh-swarm-mention-chip is-clickable" : "dsh-swarm-mention-chip",
            onClick: onMentionClick ? () => onMentionClick(target) : void 0
          },
          token
        )
      );
    }
    lastIndex = tokenRe.lastIndex;
  }
  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}
function canOpenMemberChat(member, rootSessionId) {
  return Boolean(member && member.sessionId && member.role !== "coordinator" && member.sessionId !== rootSessionId);
}
function MemberChip({ member, taskKey, taskText, rootSessionId, onOpenChat, t }) {
  const clickable = canOpenMemberChat(member, rootSessionId);
  const state = member?.state || "waiting";
  const cls = [
    "dsh-swarm-member-chip",
    clickable ? "is-clickable" : "",
    state === "killed" ? "is-killed" : ""
  ].filter(Boolean).join(" ");
  const displayName = member ? `@${member.name}` : taskKey;
  const content = /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, /* @__PURE__ */ import_react.default.createElement("span", { className: "dsh-swarm-member-chip-left" }, member && /* @__PURE__ */ import_react.default.createElement("span", { className: `dsh-swarm-dot ${state}`, "aria-hidden": "true" }), /* @__PURE__ */ import_react.default.createElement("span", { className: "dsh-swarm-member-chip-name" }, displayName), taskText && /* @__PURE__ */ import_react.default.createElement("span", { className: "dsh-swarm-member-chip-task", title: taskText }, taskText)), clickable && /* @__PURE__ */ import_react.default.createElement("span", { className: "dsh-swarm-member-chip-arrow", title: t("threads.openChat") }, "\u2197"));
  if (clickable) {
    return /* @__PURE__ */ import_react.default.createElement(
      "button",
      {
        type: "button",
        className: cls,
        onClick: () => onOpenChat(member),
        title: `${displayName} \xB7 ${t("threads.openChat")}`
      },
      content
    );
  }
  return /* @__PURE__ */ import_react.default.createElement("div", { className: cls }, content);
}
function parseModelEntry(raw, fallbackProvider = "") {
  if (!raw || typeof raw !== "object") return null;
  const id = typeof raw.id === "string" && raw.id ? raw.id : typeof raw.model === "string" ? raw.model : "";
  if (!id) return null;
  const slashIdx = id.indexOf("/");
  const inferredProvider = slashIdx > 0 ? id.slice(0, slashIdx) : "";
  const provider = typeof raw.provider === "string" && raw.provider.trim() || fallbackProvider || inferredProvider || "";
  const providerName = typeof raw.providerName === "string" && raw.providerName.trim() || provider;
  const modelId = typeof raw.model === "string" && raw.model ? raw.model : slashIdx > 0 ? id.slice(slashIdx + 1) : id;
  const displayName = typeof raw.displayName === "string" && raw.displayName.trim() || modelId || id;
  return { id, modelId, provider, providerName, displayName };
}
function buildWorkerModelGroups(member, models, unknownProviderLabel = "Other") {
  const parsedList = [];
  const seenIds = /* @__PURE__ */ new Set();
  for (const raw of models || []) {
    const parsed = parseModelEntry(raw);
    if (!parsed || seenIds.has(parsed.id)) continue;
    seenIds.add(parsed.id);
    parsedList.push(parsed);
  }
  const memberModel = typeof member?.model === "string" ? member.model : "";
  const memberProvider = typeof member?.provider === "string" ? member.provider : "";
  let matchedCurrent = null;
  if (memberModel) {
    matchedCurrent = parsedList.find((m) => m.id === memberModel) || (memberProvider ? parsedList.find((m) => m.provider === memberProvider && (m.modelId === memberModel || m.id === `${memberProvider}/${memberModel}`)) : null) || parsedList.find((m) => m.modelId === memberModel) || null;
    if (!matchedCurrent) {
      const syntheticId = memberProvider && !memberModel.includes("/") ? `${memberProvider}/${memberModel}` : memberModel;
      const fallbackParsed = parseModelEntry({
        id: syntheticId,
        model: memberModel,
        provider: memberProvider,
        providerName: memberProvider,
        displayName: memberModel
      });
      if (fallbackParsed) {
        matchedCurrent = fallbackParsed;
        parsedList.unshift(fallbackParsed);
      }
    }
  }
  const groupMap = /* @__PURE__ */ new Map();
  for (const opt of parsedList) {
    const groupKey = opt.provider || "__other__";
    const label = opt.providerName || opt.provider || unknownProviderLabel;
    let group = groupMap.get(groupKey);
    if (!group) {
      group = { key: groupKey, label, options: [] };
      groupMap.set(groupKey, group);
    }
    group.options.push(opt);
  }
  return {
    groups: Array.from(groupMap.values()),
    currentOption: matchedCurrent,
    currentId: matchedCurrent?.id || ""
  };
}
function formatModelTagLabel(option, fallbackModel, fallbackProvider) {
  const display = option?.displayName || fallbackModel || "";
  if (!display) return "";
  const provider = option?.providerName || option?.provider || fallbackProvider || "";
  if (provider && !display.toLowerCase().includes(provider.toLowerCase())) {
    return `${provider} \xB7 ${display}`;
  }
  return display;
}
function MemberCard({
  member,
  taskText,
  rootSessionId,
  models,
  modelsLoaded,
  busyAction,
  killConfirm,
  onRequestKill,
  onCancelKill,
  onConfirmKill,
  onInterrupt,
  onSwitchModel,
  onRefreshModels,
  onOpenChat,
  t,
  now
}) {
  const isCoord = member.role === "coordinator";
  const clickable = canOpenMemberChat(member, rootSessionId);
  const canSwitchModel = !isCoord && (member.state === "waiting" || member.state === "stopped");
  const roleKey = `roster.role.${member.role}`;
  const roleLabel = t(roleKey) === roleKey ? member.role : t(roleKey);
  const stateKey = `status.${member.state}`;
  const stateLabel = t(stateKey) === stateKey ? member.state : t(stateKey);
  const wsKey = `roster.workspace.${member.workspaceMode}`;
  const wsLabel = t(wsKey) === wsKey ? member.workspaceMode : t(wsKey);
  const brief = taskText || member.briefPreview || t("roster.noBrief");
  const modelCatalog = (0, import_react.useMemo)(
    () => buildWorkerModelGroups(member, models, t("roster.modelUnknownProvider")),
    [member, models, t]
  );
  const [editingModel, setEditingModel] = (0, import_react.useState)(false);
  const [pendingModel, setPendingModel] = (0, import_react.useState)(modelCatalog.currentId);
  (0, import_react.useEffect)(() => {
    if (!canSwitchModel && editingModel) {
      setEditingModel(false);
    }
  }, [canSwitchModel, editingModel]);
  (0, import_react.useEffect)(() => {
    if (!editingModel) {
      setPendingModel(modelCatalog.currentId);
    }
  }, [editingModel, modelCatalog.currentId]);
  const isSwitchingModel = busyAction === `model:${member.name}`;
  const currentModelLabel = formatModelTagLabel(modelCatalog.currentOption, member.model, member.provider);
  const cardCls = [
    "dsh-swarm-member-card",
    member.state === "working" ? "is-working" : "",
    member.state === "killed" ? "is-killed" : ""
  ].filter(Boolean).join(" ");
  return /* @__PURE__ */ import_react.default.createElement("div", { className: cardCls, "data-swarm-member": member.name, "data-swarm-state": member.state }, /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-member-head" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-member-ident" }, /* @__PURE__ */ import_react.default.createElement("span", { className: `dsh-swarm-dot ${member.state}`, "aria-hidden": "true" }), /* @__PURE__ */ import_react.default.createElement("span", { className: "dsh-swarm-member-name" }, "@", member.name), /* @__PURE__ */ import_react.default.createElement("span", { className: "dsh-swarm-role-tag" }, roleLabel)), /* @__PURE__ */ import_react.default.createElement("span", { className: `dsh-swarm-pill is-${member.state}` }, stateLabel)), /* @__PURE__ */ import_react.default.createElement("p", { className: "dsh-swarm-member-brief", title: brief }, brief), /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-member-meta" }, currentModelLabel && /* @__PURE__ */ import_react.default.createElement(
    "span",
    {
      className: "dsh-swarm-tag is-model",
      title: `${t("roster.model")}: ${currentModelLabel}${member.model ? ` (${member.model})` : ""}`
    },
    currentModelLabel
  ), /* @__PURE__ */ import_react.default.createElement(
    "span",
    {
      className: "dsh-swarm-tag",
      title: [member.workspacePath, member.branchName ? `\u5206\u652F: ${member.branchName}` : ""].filter(Boolean).join("\n")
    },
    wsLabel,
    member.branchName ? ` \xB7 ${member.branchName}` : ""
  ), (member.channels || []).map((ch) => /* @__PURE__ */ import_react.default.createElement("span", { key: ch, className: "dsh-swarm-tag is-channel" }, "#", ch))), canSwitchModel && editingModel && /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-model-editor", "data-swarm-model-editor": member.name }, /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-model-editor-head" }, /* @__PURE__ */ import_react.default.createElement("span", { className: "dsh-swarm-model-editor-title" }, t("roster.switchModelTitle", { name: member.name }))), /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-model-editor-hint" }, t("roster.switchModelHint")), !modelsLoaded && modelCatalog.groups.length === 0 ? /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-model-editor-hint" }, t("roster.loadingModels")) : /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-model-editor-row" }, /* @__PURE__ */ import_react.default.createElement(
    "select",
    {
      className: "dsh-swarm-model-select",
      "aria-label": t("roster.switchModelTitle", { name: member.name }),
      value: pendingModel || modelCatalog.currentId,
      disabled: isSwitchingModel,
      onChange: (e) => setPendingModel(e.target.value)
    },
    modelCatalog.groups.map((grp) => /* @__PURE__ */ import_react.default.createElement("optgroup", { key: grp.key, label: grp.label }, grp.options.map((opt) => /* @__PURE__ */ import_react.default.createElement(
      "option",
      {
        key: opt.id,
        value: opt.id,
        title: `${grp.label} \xB7 ${opt.displayName} (${opt.id})`
      },
      opt.displayName
    ))))
  ), /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      type: "button",
      className: "dsh-swarm-btn is-sm is-primary",
      disabled: isSwitchingModel || !pendingModel || pendingModel === modelCatalog.currentId,
      onClick: async () => {
        const ok = await onSwitchModel(member.name, pendingModel);
        if (ok) setEditingModel(false);
      }
    },
    isSwitchingModel ? t("roster.switchingModel") : t("roster.switchModelConfirm")
  ), /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      type: "button",
      className: "dsh-swarm-btn is-sm",
      disabled: isSwitchingModel,
      onClick: () => {
        setPendingModel(modelCatalog.currentId);
        setEditingModel(false);
      }
    },
    t("roster.action.cancel")
  ))), /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-member-foot" }, /* @__PURE__ */ import_react.default.createElement("span", { className: "dsh-swarm-member-seq" }, member.lastPostSeq > 0 ? `${t("roster.lastPost", { seq: member.lastPostSeq })}${member.lastPostAt ? ` \xB7 ${formatRelativeTime(member.lastPostAt, t, now)}` : ""}` : t("roster.noPost")), /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-member-actions" }, clickable && /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      type: "button",
      className: "dsh-swarm-btn is-sm",
      onClick: () => onOpenChat(member)
    },
    t("roster.action.chat"),
    " \u2197"
  ), canSwitchModel && !editingModel && /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      type: "button",
      className: "dsh-swarm-btn is-sm",
      title: t("roster.switchModelTooltip", { name: member.name }),
      disabled: isSwitchingModel,
      onClick: () => {
        setPendingModel(modelCatalog.currentId);
        setEditingModel(true);
        if (!modelsLoaded) onRefreshModels?.();
      }
    },
    t("roster.switchModel")
  ), !isCoord && member.state === "working" && /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      type: "button",
      className: "dsh-swarm-btn is-sm",
      disabled: busyAction === `interrupt:${member.name}`,
      onClick: () => onInterrupt(member.name)
    },
    t("roster.action.interrupt")
  ), !isCoord && member.state !== "killed" && (killConfirm === member.name ? /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      type: "button",
      className: "dsh-swarm-btn is-sm is-danger",
      disabled: busyAction === `kill:${member.name}`,
      onClick: () => onConfirmKill(member.name)
    },
    t("roster.action.confirmKill")
  ), /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      type: "button",
      className: "dsh-swarm-btn is-sm",
      onClick: onCancelKill
    },
    t("roster.action.cancel")
  )) : /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      type: "button",
      className: "dsh-swarm-btn is-sm is-danger",
      onClick: () => onRequestKill(member.name)
    },
    t("roster.action.kill")
  )))));
}
function ScreenshotLightbox({ shots, index, sessionId, onSelectIndex, onClose, t }) {
  (0, import_react.useEffect)(() => {
    if (index === null || index < 0 || typeof document === "undefined") return void 0;
    const onKeyDown = (ev) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        onClose();
      } else if (ev.key === "ArrowLeft" && shots.length > 1) {
        ev.preventDefault();
        onSelectIndex((index - 1 + shots.length) % shots.length);
      } else if (ev.key === "ArrowRight" && shots.length > 1) {
        ev.preventDefault();
        onSelectIndex((index + 1) % shots.length);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [index, shots.length, onClose, onSelectIndex]);
  if (index === null || index < 0 || index >= shots.length) return null;
  const shot = shots[index];
  return /* @__PURE__ */ import_react.default.createElement(
    "div",
    {
      className: "dsh-swarm-lightbox",
      role: "dialog",
      "aria-modal": "true",
      "aria-label": shot.caption || shot.id,
      onClick: (ev) => {
        if (ev.target === ev.currentTarget) onClose();
      }
    },
    /* @__PURE__ */ import_react.default.createElement(
      "img",
      {
        className: "dsh-swarm-lightbox-img",
        src: screenshotUrl(sessionId, shot.id),
        alt: shot.caption || `Screenshot #${shot.seq}`
      }
    ),
    /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-lightbox-bar" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-lightbox-meta" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-lightbox-author" }, "#", shot.seq, " \xB7 @", shot.author || "unknown", shot.ts ? ` \xB7 ${formatClock(shot.ts)}` : ""), shot.caption && /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-lightbox-caption" }, shot.caption)), /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-actions-row" }, shots.length > 1 && /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, /* @__PURE__ */ import_react.default.createElement(
      "button",
      {
        type: "button",
        className: "dsh-swarm-btn is-sm",
        onClick: () => onSelectIndex((index - 1 + shots.length) % shots.length)
      },
      t("timeline.prev")
    ), /* @__PURE__ */ import_react.default.createElement(
      "button",
      {
        type: "button",
        className: "dsh-swarm-btn is-sm",
        onClick: () => onSelectIndex((index + 1) % shots.length)
      },
      t("timeline.next")
    )), /* @__PURE__ */ import_react.default.createElement("button", { type: "button", className: "dsh-swarm-btn is-sm", onClick: onClose }, t("timeline.close"))))
  );
}
function SwarmTabTitle({ sessionId, useTabInfo, localeSource }) {
  const t = useSwarmT(localeSource);
  const tabInfo = typeof useTabInfo === "function" ? useTabInfo() : null;
  const effectiveSessionId = sessionId || tabInfo?.tab?.sessionId;
  const store = (0, import_react.useMemo)(() => getSessionStore(effectiveSessionId), [effectiveSessionId]);
  const snap = (0, import_react.useSyncExternalStore)(
    (0, import_react.useCallback)((cb) => store.subscribe(cb), [store]),
    (0, import_react.useCallback)(() => store.getSnapshot(), [store]),
    (0, import_react.useCallback)(() => store.getSnapshot(), [store])
  );
  const workingCount = (0, import_react.useMemo)(() => {
    if (!snap?.swarm?.members) return 0;
    return Object.values(snap.swarm.members).filter((m) => m.state === "working").length;
  }, [snap]);
  return /* @__PURE__ */ import_react.default.createElement("span", { className: "dsh-swarm-tab-title" }, /* @__PURE__ */ import_react.default.createElement(SwarmIcon, { size: 15, className: "dsh-swarm-tab-icon" }), /* @__PURE__ */ import_react.default.createElement("span", null, t("tabTitle")), workingCount > 0 && /* @__PURE__ */ import_react.default.createElement("span", { className: "dsh-swarm-tab-badge" }, workingCount));
}
function SwarmPane({ sessionId: propSessionId, useTabInfo, localeSource, sidebarRight, hostSurface }) {
  const t = useSwarmT(localeSource);
  const tabInfo = typeof useTabInfo === "function" ? useTabInfo() : null;
  const sessionId = propSessionId || tabInfo?.tab?.sessionId;
  const store = (0, import_react.useMemo)(() => getSessionStore(sessionId), [sessionId]);
  const snap = (0, import_react.useSyncExternalStore)(
    (0, import_react.useCallback)((cb) => store.subscribe(cb), [store]),
    (0, import_react.useCallback)(() => store.getSnapshot(), [store]),
    (0, import_react.useCallback)(() => store.getSnapshot(), [store])
  );
  const [view, setView] = (0, import_react.useState)("overview");
  const [now, setNow] = (0, import_react.useState)(() => Date.now());
  const [notice, setNotice] = (0, import_react.useState)(null);
  const [busyAction, setBusyAction] = (0, import_react.useState)("");
  const [editingTitle, setEditingTitle] = (0, import_react.useState)(false);
  const [titleDraft, setTitleDraft] = (0, import_react.useState)("");
  const [confirmStopSwarm, setConfirmStopSwarm] = (0, import_react.useState)(false);
  const [killConfirm, setKillConfirm] = (0, import_react.useState)(null);
  const [channelFilter, setChannelFilter] = (0, import_react.useState)("__all__");
  const [searchQuery, setSearchQuery] = (0, import_react.useState)("");
  const [mentionsOnly, setMentionsOnly] = (0, import_react.useState)(false);
  const [autoScroll, setAutoScroll] = (0, import_react.useState)(true);
  const [composerChannel, setComposerChannel] = (0, import_react.useState)("main");
  const [composerText, setComposerText] = (0, import_react.useState)("");
  const [sending, setSending] = (0, import_react.useState)(false);
  const feedRef = (0, import_react.useRef)(null);
  const composerRef = (0, import_react.useRef)(null);
  const lastSeqRef = (0, import_react.useRef)(0);
  const [shotSortNewest, setShotSortNewest] = (0, import_react.useState)(true);
  const [lightboxShots, setLightboxShots] = (0, import_react.useState)([]);
  const [lightboxIndex, setLightboxIndex] = (0, import_react.useState)(null);
  const swarm = snap.swarm;
  const posts = snap.posts || [];
  (0, import_react.useEffect)(() => {
    const timer = setInterval(() => setNow(Date.now()), 15e3);
    return () => clearInterval(timer);
  }, []);
  (0, import_react.useEffect)(() => {
    if (swarm && !snap.modelsLoaded) {
      void store.loadModels();
    }
  }, [swarm, snap.modelsLoaded, store]);
  (0, import_react.useEffect)(() => {
    if (!notice) return void 0;
    const timer = setTimeout(() => setNotice(null), 5e3);
    return () => clearTimeout(timer);
  }, [notice]);
  (0, import_react.useEffect)(() => {
    if (channelFilter !== "__all__") {
      setComposerChannel(channelFilter);
    }
  }, [channelFilter]);
  (0, import_react.useEffect)(() => {
    const newestSeq = posts.length > 0 ? posts[posts.length - 1].seq : 0;
    if (view === "board" && autoScroll && newestSeq > lastSeqRef.current && feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
    lastSeqRef.current = newestSeq;
  }, [posts, view, autoScroll]);
  const members = (0, import_react.useMemo)(() => sortMembers(swarm?.members), [swarm?.members]);
  const counts = (0, import_react.useMemo)(() => {
    let working = 0;
    let waiting = 0;
    let stopped = 0;
    let killed = 0;
    for (const m of members) {
      if (m.state === "working") working += 1;
      else if (m.state === "waiting") waiting += 1;
      else if (m.state === "stopped") stopped += 1;
      else if (m.state === "killed") killed += 1;
    }
    return { working, waiting, stopped, killed, total: members.length };
  }, [members]);
  const allChannels = (0, import_react.useMemo)(() => {
    const set = /* @__PURE__ */ new Set(["main", ...swarm?.channels || []]);
    for (const p of posts) {
      if (p.channel) set.add(p.channel);
    }
    return Array.from(set);
  }, [swarm?.channels, posts]);
  const allShots = (0, import_react.useMemo)(() => {
    const byId = /* @__PURE__ */ new Map();
    for (const s of swarm?.screenshots || []) {
      if (s?.id) byId.set(s.id, s);
    }
    for (const p of posts) {
      for (const s of p.screenshots || []) {
        if (s?.id && !byId.has(s.id)) {
          byId.set(s.id, {
            id: s.id,
            seq: p.seq,
            author: p.author,
            path: s.path || "",
            caption: s.caption || "",
            ts: p.ts
          });
        }
      }
    }
    const list = Array.from(byId.values()).sort((a, b) => a.seq - b.seq || a.ts - b.ts);
    return list;
  }, [swarm?.screenshots, posts]);
  const sortedTimelineShots = (0, import_react.useMemo)(
    () => shotSortNewest ? [...allShots].reverse() : allShots,
    [allShots, shotSortNewest]
  );
  const filteredPosts = (0, import_react.useMemo)(() => {
    const q = searchQuery.trim().toLowerCase();
    return posts.filter((p) => {
      if (channelFilter !== "__all__" && p.channel !== channelFilter) return false;
      if (mentionsOnly) {
        const hasMention = p.all || p.mentions.length > 0 || /@[a-zA-Z0-9_-]+/.test(p.body);
        if (!hasMention) return false;
      }
      if (q) {
        const hay = `${p.author} #${p.seq} #${p.channel} ${p.body}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [posts, channelFilter, mentionsOnly, searchQuery]);
  const openMemberChat = (0, import_react.useCallback)((member) => {
    if (!canOpenMemberChat(member, swarm?.rootSessionId)) return;
    const addr = subagentChatResourceUrl(member.sessionId, swarm?.rootSessionId || sessionId, "continuable");
    const openResource = tabInfo?.tab?.actions?.openResource || sidebarRight?.openResource;
    if (typeof openResource === "function") {
      openResource(addr, { preferNewPane: true });
    }
  }, [swarm?.rootSessionId, sessionId, tabInfo, sidebarRight]);
  const runAction = (0, import_react.useCallback)(async (actionKey, payload, okMessage) => {
    setBusyAction(actionKey);
    try {
      const res = await dispatchSwarmAction(sessionId, payload);
      if (okMessage) {
        setNotice({ type: "info", text: okMessage });
      }
      void store.refresh();
      return res;
    } catch (err) {
      setNotice({
        type: "error",
        text: t("notice.errorPrefix", { message: err instanceof Error ? err.message : String(err) })
      });
      return null;
    } finally {
      setBusyAction("");
    }
  }, [sessionId, store, t]);
  const handleSaveTitle = async (ev) => {
    ev.preventDefault();
    const trimmed = titleDraft.trim();
    if (!trimmed) {
      setEditingTitle(false);
      return;
    }
    await runAction("setTitle", { op: "setTitle", title: trimmed });
    setEditingTitle(false);
  };
  const handleCheckStall = async () => {
    const res = await runAction("checkStall", { op: "checkStall" });
    if (res) {
      setNotice({
        type: "info",
        text: res.stalled ? t("notice.stallChecked") : t("notice.stallOk")
      });
    }
  };
  const handleSendPost = async () => {
    const body = composerText.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      await postBoardMessage(sessionId, body, composerChannel || "main");
      setComposerText("");
      void store.refresh();
    } catch (err) {
      setNotice({
        type: "error",
        text: t("notice.errorPrefix", { message: err instanceof Error ? err.message : String(err) })
      });
    } finally {
      setSending(false);
    }
  };
  const insertMention = (token) => {
    const el = composerRef.current;
    const insert = `${token} `;
    if (!el || typeof el.selectionStart !== "number") {
      setComposerText((prev) => prev && !prev.endsWith(" ") ? `${prev} ${insert}` : `${prev}${insert}`);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd ?? start;
    setComposerText((prev) => prev.slice(0, start) + insert + prev.slice(end));
    requestAnimationFrame(() => {
      try {
        el.focus();
        const pos = start + insert.length;
        el.setSelectionRange(pos, pos);
      } catch {
      }
    });
  };
  const openShotLightbox = (shotsList, targetId) => {
    const idx = shotsList.findIndex((s) => s.id === targetId);
    setLightboxShots(shotsList);
    setLightboxIndex(idx >= 0 ? idx : 0);
  };
  const rootSurfaceProps = {
    className: "dsh-swarm-root",
    "data-swarm-surface": hostSurface === "conversation-view" ? "conversation-view" : "sidebar-right",
    ...hostSurface === "conversation-view" ? { "data-conversation-composer-overlay": "" } : {}
  };
  if (!swarm) {
    return /* @__PURE__ */ import_react.default.createElement("div", { ...rootSurfaceProps, "data-dsh-swarm-pane": "empty" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-empty-wrap" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-empty-card" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-empty-emblem" }, /* @__PURE__ */ import_react.default.createElement(SwarmIcon, { size: 24 })), /* @__PURE__ */ import_react.default.createElement("h3", { className: "dsh-swarm-empty-title" }, snap.loading && !snap.loaded ? t("empty.loading") : t("empty.title")), /* @__PURE__ */ import_react.default.createElement("p", { className: "dsh-swarm-empty-sub" }, t("empty.subtitle")), /* @__PURE__ */ import_react.default.createElement("code", { className: "dsh-swarm-empty-cmd" }, t("empty.command")), /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-empty-badges" }, /* @__PURE__ */ import_react.default.createElement("span", { className: "dsh-swarm-feature-pill" }, t("empty.badge.board")), /* @__PURE__ */ import_react.default.createElement("span", { className: "dsh-swarm-feature-pill" }, t("empty.badge.workspace")), /* @__PURE__ */ import_react.default.createElement("span", { className: "dsh-swarm-feature-pill" }, t("empty.badge.monitor")), /* @__PURE__ */ import_react.default.createElement("span", { className: "dsh-swarm-feature-pill" }, t("empty.badge.model"))), snap.error && /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-notice is-error is-full" }, /* @__PURE__ */ import_react.default.createElement("span", null, snap.error)), /* @__PURE__ */ import_react.default.createElement(
      "button",
      {
        type: "button",
        className: "dsh-swarm-btn",
        disabled: snap.loading,
        onClick: () => store.refresh()
      },
      t("empty.refresh")
    ))));
  }
  const headerTitle = swarm.title || swarm.plan?.goal?.title || t("goal.defaultTitle");
  const headerStateClass = swarm.done ? "is-done" : swarm.active ? "is-working" : "";
  const headerStateLabel = swarm.done ? t("status.done") : swarm.active ? t("status.active") : t("status.paused");
  const activeTotal = Math.max(1, counts.working + counts.waiting + counts.stopped);
  const goalTitle = swarm.plan?.goal?.title || swarm.title || t("goal.defaultTitle");
  const goalLine = swarm.plan?.goal?.line || (swarm.done && swarm.doneSummary ? swarm.doneSummary : t("goal.defaultLine"));
  const quickMentionTargets = [
    "@all",
    "@coordinator",
    ...members.filter((m) => m.role !== "coordinator" && m.state !== "killed").slice(0, 5).map((m) => `@${m.name}`)
  ];
  return /* @__PURE__ */ import_react.default.createElement("div", { ...rootSurfaceProps, "data-dsh-swarm-pane": "active" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-header" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-header-top" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-title-group" }, editingTitle ? /* @__PURE__ */ import_react.default.createElement("form", { className: "dsh-swarm-title-edit-form", onSubmit: handleSaveTitle }, /* @__PURE__ */ import_react.default.createElement(
    "input",
    {
      type: "text",
      className: "dsh-swarm-input",
      value: titleDraft,
      placeholder: t("header.titlePlaceholder"),
      autoFocus: true,
      onChange: (e) => setTitleDraft(e.target.value)
    }
  ), /* @__PURE__ */ import_react.default.createElement("button", { type: "submit", className: "dsh-swarm-btn is-sm is-primary", disabled: busyAction === "setTitle" }, t("header.save")), /* @__PURE__ */ import_react.default.createElement("button", { type: "button", className: "dsh-swarm-btn is-sm", onClick: () => setEditingTitle(false) }, t("header.cancel"))) : /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, /* @__PURE__ */ import_react.default.createElement("h2", { className: "dsh-swarm-title", title: headerTitle }, headerTitle), /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      type: "button",
      className: "dsh-swarm-btn is-icon is-sm",
      title: t("header.editTitle"),
      "aria-label": t("header.editTitle"),
      onClick: () => {
        setTitleDraft(headerTitle);
        setEditingTitle(true);
      }
    },
    "\u270E"
  ))), /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-actions-row" }, swarm.active && /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      type: "button",
      className: "dsh-swarm-btn is-sm",
      disabled: busyAction === "checkStall",
      onClick: handleCheckStall
    },
    busyAction === "checkStall" ? t("header.checkingStall") : t("header.checkStall")
  ), swarm.active && (confirmStopSwarm ? /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      type: "button",
      className: "dsh-swarm-btn is-sm is-danger",
      disabled: busyAction === "stopSwarm",
      onClick: async () => {
        await runAction("stopSwarm", { op: "stopSwarm" });
        setConfirmStopSwarm(false);
      }
    },
    t("header.confirmStopSwarm")
  ), /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      type: "button",
      className: "dsh-swarm-btn is-sm",
      onClick: () => setConfirmStopSwarm(false)
    },
    t("header.cancel")
  )) : /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      type: "button",
      className: "dsh-swarm-btn is-sm is-danger",
      onClick: () => setConfirmStopSwarm(true)
    },
    t("header.stopSwarm")
  )))), /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-header-meta" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-pills" }, /* @__PURE__ */ import_react.default.createElement("span", { className: `dsh-swarm-pill ${headerStateClass}` }, /* @__PURE__ */ import_react.default.createElement("span", { className: `dsh-swarm-dot ${swarm.done ? "stopped" : swarm.active ? "working" : "stopped"}` }), headerStateLabel), counts.working > 0 && /* @__PURE__ */ import_react.default.createElement("span", { className: "dsh-swarm-pill is-working" }, t("count.working", { count: counts.working })), counts.waiting > 0 && /* @__PURE__ */ import_react.default.createElement("span", { className: "dsh-swarm-pill is-waiting" }, t("count.waiting", { count: counts.waiting })), counts.stopped > 0 && /* @__PURE__ */ import_react.default.createElement("span", { className: "dsh-swarm-pill" }, t("count.stopped", { count: counts.stopped })), /* @__PURE__ */ import_react.default.createElement("span", { className: "dsh-swarm-pill is-seq" }, "#", swarm.latestSeq || 0)), /* @__PURE__ */ import_react.default.createElement(
    "span",
    {
      className: "dsh-swarm-pill",
      title: snap.connected ? t("header.sseLive") : t("header.sseReconnecting")
    },
    /* @__PURE__ */ import_react.default.createElement("span", { className: `dsh-swarm-dot ${snap.connected ? "working" : "waiting"}` }),
    snap.connected ? t("header.sseLive") : t("header.sseReconnecting")
  )), /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-seg", role: "tablist", "aria-label": t("tabTitle") }, /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      type: "button",
      role: "tab",
      "aria-selected": view === "overview",
      className: `dsh-swarm-seg-btn ${view === "overview" ? "is-active" : ""}`,
      onClick: () => setView("overview")
    },
    /* @__PURE__ */ import_react.default.createElement("span", null, t("nav.overview"))
  ), /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      type: "button",
      role: "tab",
      "aria-selected": view === "board",
      className: `dsh-swarm-seg-btn ${view === "board" ? "is-active" : ""}`,
      onClick: () => setView("board")
    },
    /* @__PURE__ */ import_react.default.createElement("span", null, t("nav.board")),
    posts.length > 0 && /* @__PURE__ */ import_react.default.createElement("span", { className: "dsh-swarm-seg-count" }, posts.length)
  ), /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      type: "button",
      role: "tab",
      "aria-selected": view === "timeline",
      className: `dsh-swarm-seg-btn ${view === "timeline" ? "is-active" : ""}`,
      onClick: () => setView("timeline")
    },
    /* @__PURE__ */ import_react.default.createElement("span", null, t("nav.timeline")),
    allShots.length > 0 && /* @__PURE__ */ import_react.default.createElement("span", { className: "dsh-swarm-seg-count" }, allShots.length)
  ))), notice && /* @__PURE__ */ import_react.default.createElement("div", { className: `dsh-swarm-notice ${notice.type === "error" ? "is-error" : ""}`, role: "status" }, /* @__PURE__ */ import_react.default.createElement("span", null, notice.text), /* @__PURE__ */ import_react.default.createElement("button", { type: "button", className: "dsh-swarm-link-btn", onClick: () => setNotice(null) }, "\xD7")), view === "overview" && /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-body" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-goal-card" }, /* @__PURE__ */ import_react.default.createElement("span", { className: "dsh-swarm-goal-eyebrow" }, t("goal.label")), /* @__PURE__ */ import_react.default.createElement("h3", { className: "dsh-swarm-goal-title" }, goalTitle), goalLine && /* @__PURE__ */ import_react.default.createElement("p", { className: "dsh-swarm-goal-line" }, goalLine), swarm.done && swarm.doneSummary && swarm.doneSummary !== goalLine && /* @__PURE__ */ import_react.default.createElement("p", { className: "dsh-swarm-goal-line" }, t("goal.doneSummary", { summary: swarm.doneSummary })), /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-progress-track", "aria-hidden": "true" }, counts.working > 0 && /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-progress-seg working", style: { flex: counts.working / activeTotal } }), counts.waiting > 0 && /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-progress-seg waiting", style: { flex: counts.waiting / activeTotal } }), counts.stopped > 0 && /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-progress-seg stopped", style: { flex: counts.stopped / activeTotal } })), /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-goal-foot" }, t("goal.progress", { working: counts.working, waiting: counts.waiting, total: counts.total }))), swarm.plan?.threads?.length > 0 && /* @__PURE__ */ import_react.default.createElement("section", { className: "dsh-swarm-section" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-section-head" }, /* @__PURE__ */ import_react.default.createElement("h4", { className: "dsh-swarm-section-title" }, t("threads.title"))), /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-threads" }, swarm.plan.threads.map((thread) => /* @__PURE__ */ import_react.default.createElement("div", { key: thread.id, className: "dsh-swarm-thread-card" }, /* @__PURE__ */ import_react.default.createElement("div", null, /* @__PURE__ */ import_react.default.createElement("h5", { className: "dsh-swarm-thread-title" }, thread.title), thread.goal && /* @__PURE__ */ import_react.default.createElement("p", { className: "dsh-swarm-thread-goal" }, thread.goal)), thread.tasks.length > 0 && /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-thread-tasks" }, thread.tasks.map((taskKey) => {
    const member = swarm.members?.[taskKey] || null;
    const taskText = swarm.plan?.tasks?.[taskKey] || member?.briefPreview || "";
    return /* @__PURE__ */ import_react.default.createElement(
      MemberChip,
      {
        key: taskKey,
        member,
        taskKey,
        taskText,
        rootSessionId: swarm.rootSessionId,
        onOpenChat: openMemberChat,
        t
      }
    );
  })))))), allShots.length > 0 && /* @__PURE__ */ import_react.default.createElement("section", { className: "dsh-swarm-section" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-section-head" }, /* @__PURE__ */ import_react.default.createElement("h4", { className: "dsh-swarm-section-title" }, t("timeline.title")), /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      type: "button",
      className: "dsh-swarm-link-btn",
      onClick: () => setView("timeline")
    },
    t("timeline.viewAll", { count: allShots.length })
  )), /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-filmstrip" }, allShots.map((shot) => /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      key: shot.id,
      type: "button",
      className: "dsh-swarm-shot-card",
      onClick: () => openShotLightbox(allShots, shot.id)
    },
    /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-shot-thumb-wrap" }, /* @__PURE__ */ import_react.default.createElement(
      "img",
      {
        className: "dsh-swarm-shot-thumb",
        src: screenshotUrl(sessionId, shot.id),
        alt: shot.caption || `#${shot.seq}`,
        loading: "lazy"
      }
    ), /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-shot-badges" }, /* @__PURE__ */ import_react.default.createElement("span", { className: "dsh-swarm-shot-badge" }, "#", shot.seq), shot.author && /* @__PURE__ */ import_react.default.createElement("span", { className: "dsh-swarm-shot-badge" }, "@", shot.author))),
    /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-shot-caption" }, shot.caption || `#${shot.seq}`)
  )))), /* @__PURE__ */ import_react.default.createElement("section", { className: "dsh-swarm-section" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-section-head" }, /* @__PURE__ */ import_react.default.createElement("h4", { className: "dsh-swarm-section-title" }, t("roster.title")), /* @__PURE__ */ import_react.default.createElement("span", { className: "dsh-swarm-member-seq" }, t("count.members", { count: members.length }))), members.length === 0 ? /* @__PURE__ */ import_react.default.createElement("p", { className: "dsh-swarm-empty-sub" }, t("roster.empty")) : /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-roster" }, members.map((m) => /* @__PURE__ */ import_react.default.createElement(
    MemberCard,
    {
      key: m.name,
      member: m,
      taskText: swarm.plan?.tasks?.[m.name] || "",
      rootSessionId: swarm.rootSessionId,
      models: snap.models,
      modelsLoaded: snap.modelsLoaded,
      busyAction,
      killConfirm,
      onRequestKill: (name) => setKillConfirm(name),
      onCancelKill: () => setKillConfirm(null),
      onConfirmKill: async (name) => {
        await runAction(`kill:${name}`, { op: "kill", name });
        setKillConfirm(null);
      },
      onInterrupt: (name) => runAction(`interrupt:${name}`, { op: "interrupt", name }),
      onSwitchModel: async (name, model) => {
        const res = await runAction(`model:${name}`, { op: "switchModel", name, model });
        return Boolean(res);
      },
      onRefreshModels: () => {
        void store.loadModels(true);
      },
      onOpenChat: openMemberChat,
      t,
      now
    }
  ))))), view === "board" && /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-board-wrap" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-board-filters" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-channel-row" }, /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      type: "button",
      className: `dsh-swarm-chip-btn ${channelFilter === "__all__" ? "is-active" : ""}`,
      onClick: () => setChannelFilter("__all__")
    },
    t("board.allChannels")
  ), allChannels.map((ch) => /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      key: ch,
      type: "button",
      className: `dsh-swarm-chip-btn ${channelFilter === ch ? "is-active" : ""}`,
      onClick: () => setChannelFilter(ch)
    },
    "#",
    ch
  ))), /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-filter-tools" }, /* @__PURE__ */ import_react.default.createElement(
    "input",
    {
      type: "text",
      className: "dsh-swarm-input",
      value: searchQuery,
      placeholder: t("board.searchPlaceholder"),
      onChange: (e) => setSearchQuery(e.target.value)
    }
  ), /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      type: "button",
      className: `dsh-swarm-chip-btn ${mentionsOnly ? "is-active" : ""}`,
      onClick: () => setMentionsOnly((v) => !v)
    },
    t("board.mentionsOnly")
  ), /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      type: "button",
      className: `dsh-swarm-chip-btn ${autoScroll ? "is-active" : ""}`,
      onClick: () => setAutoScroll((v) => !v)
    },
    t("board.autoScroll")
  ))), /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-feed", ref: feedRef }, filteredPosts.length === 0 ? /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-empty-wrap" }, /* @__PURE__ */ import_react.default.createElement("p", { className: "dsh-swarm-empty-sub" }, posts.length === 0 ? t("board.empty") : t("board.emptyFiltered"))) : filteredPosts.map((post) => {
    const hasDone = /\[done\]/.test(post.body);
    const hasStall = /\[stall\]/.test(post.body);
    const hasErr = /\[error\]/.test(post.body);
    const postCls = [
      "dsh-swarm-post",
      hasErr ? "is-error" : hasStall ? "is-stall" : hasDone ? "is-done" : ""
    ].filter(Boolean).join(" ");
    return /* @__PURE__ */ import_react.default.createElement("article", { key: post.seq, className: postCls, "data-swarm-seq": post.seq }, /* @__PURE__ */ import_react.default.createElement("header", { className: "dsh-swarm-post-head" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-post-author-wrap" }, /* @__PURE__ */ import_react.default.createElement(
      "span",
      {
        className: "dsh-swarm-avatar-dot",
        style: { background: authorColor(post.author) },
        "aria-hidden": "true"
      }
    ), /* @__PURE__ */ import_react.default.createElement("span", { className: "dsh-swarm-post-author" }, "@", post.author), /* @__PURE__ */ import_react.default.createElement("span", { className: "dsh-swarm-post-seq" }, "#", post.seq), post.channel && post.channel !== "main" && /* @__PURE__ */ import_react.default.createElement("span", { className: "dsh-swarm-tag is-channel" }, "#", post.channel)), /* @__PURE__ */ import_react.default.createElement("span", { className: "dsh-swarm-post-time", title: formatClock(post.ts) }, formatRelativeTime(post.ts, t, now) || formatClock(post.ts))), /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-post-body" }, renderRichBody(post.body, (target) => {
      if (target !== "all") setSearchQuery(`@${target}`);
    })), post.screenshots?.length > 0 && /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-post-shots" }, post.screenshots.map((shot) => /* @__PURE__ */ import_react.default.createElement(
      "button",
      {
        key: shot.id,
        type: "button",
        className: "dsh-swarm-post-shot-btn",
        title: shot.caption || shot.path || `#${post.seq}`,
        onClick: () => openShotLightbox(allShots, shot.id)
      },
      /* @__PURE__ */ import_react.default.createElement(
        "img",
        {
          src: screenshotUrl(sessionId, shot.id),
          alt: shot.caption || `#${post.seq}`,
          loading: "lazy"
        }
      )
    ))));
  })), /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-composer" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-composer-bar" }, /* @__PURE__ */ import_react.default.createElement(
    "select",
    {
      className: "dsh-swarm-channel-select",
      "aria-label": "Channel",
      value: composerChannel,
      onChange: (e) => setComposerChannel(e.target.value)
    },
    allChannels.map((ch) => /* @__PURE__ */ import_react.default.createElement("option", { key: ch, value: ch }, "#", ch))
  ), quickMentionTargets.map((tok) => /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      key: tok,
      type: "button",
      className: "dsh-swarm-chip-btn is-sm",
      onClick: () => insertMention(tok)
    },
    tok
  ))), /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-composer-row" }, /* @__PURE__ */ import_react.default.createElement(
    "textarea",
    {
      ref: composerRef,
      className: "dsh-swarm-textarea",
      rows: 2,
      value: composerText,
      placeholder: t("board.composerPlaceholder"),
      onChange: (e) => setComposerText(e.target.value),
      onKeyDown: (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !e.nativeEvent?.isComposing) {
          e.preventDefault();
          void handleSendPost();
        }
      }
    }
  ), /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      type: "button",
      className: "dsh-swarm-btn is-primary",
      disabled: sending || !composerText.trim(),
      onClick: handleSendPost
    },
    sending ? t("board.sending") : t("board.send")
  )))), view === "timeline" && /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-body" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-section-head" }, /* @__PURE__ */ import_react.default.createElement("h4", { className: "dsh-swarm-section-title" }, t("timeline.title")), allShots.length > 1 && /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      type: "button",
      className: "dsh-swarm-btn is-sm",
      onClick: () => setShotSortNewest((v) => !v)
    },
    shotSortNewest ? t("timeline.sortNewest") : t("timeline.sortChrono")
  )), sortedTimelineShots.length === 0 ? /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-empty-wrap" }, /* @__PURE__ */ import_react.default.createElement("p", { className: "dsh-swarm-empty-sub is-centered" }, t("timeline.empty"))) : /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-timeline-grid" }, sortedTimelineShots.map((shot) => /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      key: shot.id,
      type: "button",
      className: "dsh-swarm-shot-card",
      onClick: () => openShotLightbox(sortedTimelineShots, shot.id)
    },
    /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-shot-thumb-wrap" }, /* @__PURE__ */ import_react.default.createElement(
      "img",
      {
        className: "dsh-swarm-shot-thumb",
        src: screenshotUrl(sessionId, shot.id),
        alt: shot.caption || `#${shot.seq}`,
        loading: "lazy"
      }
    ), /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-shot-badges" }, /* @__PURE__ */ import_react.default.createElement("span", { className: "dsh-swarm-shot-badge" }, "#", shot.seq), shot.author && /* @__PURE__ */ import_react.default.createElement("span", { className: "dsh-swarm-shot-badge" }, "@", shot.author))),
    /* @__PURE__ */ import_react.default.createElement("div", { className: "dsh-swarm-shot-caption", title: shot.caption || shot.path }, shot.caption || shot.path || `#${shot.seq}`)
  )))), /* @__PURE__ */ import_react.default.createElement(
    ScreenshotLightbox,
    {
      shots: lightboxShots,
      index: lightboxIndex,
      sessionId,
      onSelectIndex: setLightboxIndex,
      onClose: () => setLightboxIndex(null),
      t
    }
  ));
}

// src/client/SessionPanelSwarm.jsx
var SWARM_ACTIVITY_ID = "dsh-swarm";
var SWARM_ACTIVITY_ORDER = 210;
var EMPTY_ITEMS = Object.freeze([]);
var MEMBER_STATUS_MAP = {
  working: "running",
  waiting: "waiting",
  stopped: "inactive",
  killed: "canceled"
};
var STATE_RANK = {
  working: 0,
  waiting: 1,
  stopped: 2,
  killed: 3
};
function openSwarmTab(ctx, sessionId) {
  const sr = ctx?.sidebarRight;
  if (!sr) return;
  try {
    const mountedId = sr.mounted?.getSnapshot?.();
    if (mountedId === sessionId || typeof sr.openTabIn !== "function") {
      sr.openTab?.(SWARM_TAB_KIND);
    } else {
      sr.openTabIn(sessionId, SWARM_TAB_KIND);
    }
  } catch {
    try {
      sr.openTab?.(SWARM_TAB_KIND);
    } catch {
    }
  }
}
function openWorkerAside(ctx, childSessionId, rootSessionId) {
  const sr = ctx?.sidebarRight;
  if (!sr || typeof sr.openResource !== "function" || !childSessionId) return;
  const addr = subagentChatResourceUrl(childSessionId, rootSessionId, "continuable");
  try {
    sr.openResource(addr, { preferNewPane: true });
  } catch {
  }
}
function buildSwarmActivityItems(swarm, sessionId, t, actions = {}) {
  if (!swarm || typeof swarm !== "object") return EMPTY_ITEMS;
  const members = Object.values(swarm.members || {});
  let workingCount = 0;
  let waitingCount = 0;
  for (const m of members) {
    if (m.state === "working") workingCount += 1;
    else if (m.state === "waiting") waitingCount += 1;
  }
  const overviewStatus = swarm.done ? "done" : workingCount > 0 || swarm.active ? "running" : "inactive";
  const overviewStatusText = swarm.done ? t("status.done") : swarm.active ? t("status.active") : t("status.paused");
  const overviewTitle = swarm.title || swarm.plan?.goal?.title || t("panel.overview");
  const overviewItems = [
    {
      id: "swarm:overview",
      status: overviewStatus,
      text: `${overviewTitle} \xB7 #${swarm.latestSeq || 0}`,
      time: swarm.updatedAt || swarm.createdAt || null,
      action: actions.openOverview ? { kind: "goto", onClick: actions.openOverview } : void 0,
      details: {
        title: overviewTitle,
        statusText: overviewStatusText,
        description: [
          swarm.plan?.goal?.line,
          t("goal.progress", { working: workingCount, waiting: waitingCount, total: members.length })
        ].filter(Boolean)
      },
      weight: 2
    }
  ];
  const workers = members.filter((m) => m.role !== "coordinator").sort((a, b) => (STATE_RANK[a.state] ?? 4) - (STATE_RANK[b.state] ?? 4) || a.name.localeCompare(b.name));
  for (const m of workers) {
    const taskSnippet = swarm.plan?.tasks?.[m.name] || m.briefPreview || "";
    const status = MEMBER_STATUS_MAP[m.state] || "inactive";
    const stateKey = `status.${m.state}`;
    const stateLabel = t(stateKey) === stateKey ? m.state : t(stateKey);
    const canOpenChat = Boolean(m.sessionId && m.sessionId !== swarm.rootSessionId);
    overviewItems.push({
      id: `member:${m.name}`,
      status,
      text: taskSnippet ? `@${m.name} \xB7 ${taskSnippet}` : `@${m.name}`,
      time: m.lastPostAt || m.createdAt || null,
      action: canOpenChat && actions.openWorker ? { kind: "goto", onClick: () => actions.openWorker(m) } : void 0,
      onStop: m.state === "working" && actions.interruptWorker ? () => actions.interruptWorker(m.name) : void 0,
      details: {
        title: `@${m.name}`,
        statusText: stateLabel,
        description: [m.model, taskSnippet].filter(Boolean)
      },
      weight: 1
    });
  }
  return overviewItems;
}
function SwarmActivityIcon() {
  return /* @__PURE__ */ import_react2.default.createElement(SwarmIcon, { size: 16 });
}
function registerSessionPanelSwarm(ctx, localeSource) {
  const getT = () => createSwarmTranslator(resolveSwarmLocale(localeSource?.raw ?? localeSource));
  const disposers = [];
  if (ctx.slots?.inject) {
    disposers.push(
      ctx.slots.inject("conversation.session.panel.activity.icon", () => ctx.slots.register({
        name: "conversation.session.panel.activity.icon",
        key: SWARM_ACTIVITY_ID
      }, SwarmActivityIcon))
    );
  }
  ctx.inject(["sessionPanelActivities"], (scope) => {
    scope.effect(() => scope.sessionPanelActivities.register({
      id: SWARM_ACTIVITY_ID,
      order: SWARM_ACTIVITY_ORDER,
      showOnIsland: true,
      title: () => getT()("panelTitle"),
      observe: (sessionId) => {
        const store = getSessionStore(sessionId);
        let cachedSnap;
        let cachedLocale = "";
        let cachedItems = EMPTY_ITEMS;
        const openOverview = () => openSwarmTab(ctx, sessionId);
        const openWorker = (member) => openWorkerAside(ctx, member.sessionId, store.getSnapshot().swarm?.rootSessionId || sessionId);
        const interruptWorker = async (name) => {
          try {
            const res = await dispatchSwarmAction(sessionId, { op: "interrupt", name });
            return res?.ok !== false;
          } catch {
            return false;
          }
        };
        const read = () => {
          const snap = store.getSnapshot();
          const locale = resolveSwarmLocale(localeSource?.raw ?? localeSource);
          if (snap !== cachedSnap || locale !== cachedLocale) {
            cachedSnap = snap;
            cachedLocale = locale;
            cachedItems = buildSwarmActivityItems(
              snap.swarm,
              sessionId,
              createSwarmTranslator(locale),
              { openOverview, openWorker, interruptWorker }
            );
          }
          return cachedItems;
        };
        return {
          getSnapshot: read,
          subscribe: (listener) => {
            const offStore = store.subscribe(listener);
            const offLocale = localeSource?.subscribe ? localeSource.subscribe(listener) : () => {
            };
            return () => {
              offStore();
              offLocale();
            };
          }
        };
      }
    }), "dsh-swarm: session panel activity");
  });
  return () => {
    for (const dispose of disposers) {
      try {
        dispose?.();
      } catch {
      }
    }
  };
}

// src/client/styles.js
var STYLE_OWNER_ID = "dsh-swarm";
var SWARM_CSS = `
.dsh-swarm-root {
  position: relative;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  min-width: 0;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font: var(--dsw-font-xs-13);
  overflow: hidden;
}

/* When mounted inside DSH conversation.view with composer overlay, reserve
   bottom clearance so the floating chat composer never covers Swarm controls. */
.dsh-swarm-root[data-conversation-composer-overlay] {
  background: var(--dsw-alias-bg-base);
  padding-bottom: calc(var(--dsh-composer-height, 152px) + 8px);
}

.dsh-swarm-root *,
.dsh-swarm-root *::before,
.dsh-swarm-root *::after {
  box-sizing: border-box;
}

.dsh-swarm-root ::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

.dsh-swarm-root ::-webkit-scrollbar-thumb {
  background: var(--dsw-alias-scrollbar-bg-l2);
  border-radius: 9999px;
}

.dsh-swarm-root ::-webkit-scrollbar-thumb:hover {
  background: var(--dsw-alias-scrollbar-hover-l2);
}

/* Tab Title Chip */
.dsh-swarm-tab-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.dsh-swarm-tab-icon {
  flex: none;
  color: var(--dsw-alias-label-tertiary);
}

.dsh-swarm-tab-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 16px;
  height: 16px;
  padding: 0 5px;
  border-radius: 9999px;
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 16%, transparent);
  color: var(--dsw-alias-state-success-primary);
  font: var(--dsw-font-xxxs-strong-11);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

/* Empty State */
.dsh-swarm-empty-wrap {
  flex: 1 1 0;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px 18px;
  overflow-y: auto;
  overscroll-behavior-y: none;
}

.dsh-swarm-empty-card {
  width: 100%;
  max-width: 390px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 12px;
  padding: 24px 22px;
  border-radius: var(--dsw-radius-lg);
  background: var(--dsw-alias-card-fill);
  border: 1px solid var(--dsw-alias-border-l2);
  box-shadow: 0 4px 20px var(--dsw-alias-bg-mask-2);
}

.dsh-swarm-empty-emblem {
  width: 48px;
  height: 48px;
  border-radius: var(--dsw-radius-md);
  display: grid;
  place-items: center;
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent);
  color: var(--dsw-alias-state-business-primary);
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-business-primary) 28%, var(--dsw-alias-border-l2));
}

.dsh-swarm-empty-title {
  margin: 0;
  font: var(--dsw-font-markdown-h4);
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}

.dsh-swarm-empty-sub {
  margin: 0;
  font: var(--dsw-font-xxs-12);
  color: var(--dsw-alias-label-secondary);
}

.dsh-swarm-empty-sub.is-centered {
  text-align: center;
  max-width: 320px;
}

.dsh-swarm-empty-cmd {
  width: 100%;
  padding: 9px 12px;
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-2);
  border: 1px solid var(--dsw-alias-border-l1);
  font-family: var(--dsw-font-markdown-code-font-family);
  font-size: var(--dsw-font-xxs-12-font-size);
  color: var(--dsw-alias-label-primary);
  user-select: all;
}

.dsh-swarm-empty-badges {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px;
  margin-top: 2px;
}

.dsh-swarm-feature-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  border-radius: 9999px;
  font: var(--dsw-font-xxxs-strong-11);
  color: var(--dsw-alias-label-secondary);
  background: var(--dsw-alias-bg-layer-2);
  border: 1px solid var(--dsw-alias-border-l1);
}

/* Header */
.dsh-swarm-header {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px 10px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
}

.dsh-swarm-header-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}

.dsh-swarm-title-group {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  flex: 1 1 auto;
}

.dsh-swarm-title {
  margin: 0;
  font: var(--dsw-font-s-strong-14);
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-swarm-title-edit-form {
  display: flex;
  align-items: center;
  gap: 5px;
  flex: 1 1 auto;
  min-width: 0;
}

.dsh-swarm-input {
  width: 100%;
  min-width: 0;
  padding: 4px 8px;
  border-radius: var(--dsw-radius-sm);
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font: var(--dsw-font-xxs-12);
  outline: none;
  transition: border-color 140ms ease, box-shadow 140ms ease;
}

.dsh-swarm-input:focus {
  border-color: var(--dsw-alias-state-business-primary);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-state-business-primary) 16%, transparent);
}

.dsh-swarm-header-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.dsh-swarm-pills {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
}

.dsh-swarm-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: 9999px;
  font: var(--dsw-font-xxxs-strong-11);
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.dsh-swarm-pill.is-working {
  background: var(--dsw-alias-state-success-tertiary);
  border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 30%, transparent);
  color: var(--dsw-alias-state-success-primary);
}

.dsh-swarm-pill.is-waiting {
  background: var(--dsw-alias-state-warn-tertiary);
  border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 30%, transparent);
  color: var(--dsw-alias-state-warn-label);
}

.dsh-swarm-pill.is-done {
  background: color-mix(in srgb, var(--dsw-alias-state-done-primary) 14%, transparent);
  border-color: color-mix(in srgb, var(--dsw-alias-state-done-primary) 30%, transparent);
  color: var(--dsw-alias-state-done-primary);
}

.dsh-swarm-pill.is-seq {
  font-family: var(--dsw-font-markdown-code-font-family);
  font-size: var(--dsw-font-xxxs-11-font-size);
  color: var(--dsw-alias-label-tertiary);
}

.dsh-swarm-actions-row {
  display: flex;
  align-items: center;
  gap: 5px;
  flex: none;
}

/* Status Dots */
.dsh-swarm-dot {
  width: 7px;
  height: 7px;
  border-radius: 9999px;
  flex: none;
  display: inline-block;
  background: var(--dsw-alias-state-idle-primary);
}

.dsh-swarm-dot.working {
  background: var(--dsw-alias-state-success-primary);
  box-shadow: 0 0 0 0 color-mix(in srgb, var(--dsw-alias-state-success-primary) 50%, transparent);
  animation: dsh-swarm-pulse 1.8s ease-out infinite;
}

.dsh-swarm-dot.waiting {
  background: var(--dsw-alias-state-warn-primary);
}

.dsh-swarm-dot.stopped {
  background: var(--dsw-alias-state-idle-primary);
  opacity: 0.65;
}

.dsh-swarm-dot.killed {
  background: var(--dsw-alias-state-error-primary);
  opacity: 0.55;
}

@keyframes dsh-swarm-pulse {
  0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--dsw-alias-state-success-primary) 55%, transparent); }
  70% { box-shadow: 0 0 0 5px transparent; }
  100% { box-shadow: 0 0 0 0 transparent; }
}

@media (prefers-reduced-motion: reduce) {
  .dsh-swarm-dot.working {
    animation: none;
  }
}

/* Buttons */
.dsh-swarm-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 26px;
  padding: 0 9px;
  border-radius: var(--dsw-radius-sm);
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
  font: var(--dsw-font-xxs-strong-12);
  cursor: pointer;
  white-space: nowrap;
  transition: background 120ms ease, color 120ms ease, border-color 120ms ease;
}

.dsh-swarm-btn:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
  border-color: var(--dsw-alias-border-l3);
}

.dsh-swarm-btn:disabled {
  opacity: 0.48;
  cursor: default;
}

.dsh-swarm-btn.is-icon {
  width: 26px;
  padding: 0;
}

.dsh-swarm-btn.is-primary {
  background: var(--dsw-alias-button-primary-fill);
  border-color: var(--dsw-alias-button-primary-fill);
  color: var(--dsw-alias-label-primary-foreground);
}

.dsh-swarm-btn.is-primary:hover:not(:disabled) {
  background: var(--dsw-alias-button-primary-hover);
  border-color: var(--dsw-alias-button-primary-hover);
  color: var(--dsw-alias-label-primary-foreground);
}

.dsh-swarm-btn.is-danger {
  color: var(--dsw-alias-state-error-primary);
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 34%, var(--dsw-alias-border-l2));
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent);
}

.dsh-swarm-btn.is-danger:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover-danger);
  color: var(--dsw-alias-state-error-primary);
}

.dsh-swarm-btn.is-sm {
  height: 23px;
  padding: 0 7px;
  font: var(--dsw-font-xxxs-strong-11);
  border-radius: var(--dsw-radius-xs);
}

/* Segmented Navigation */
.dsh-swarm-seg {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 3px;
  padding: 3px;
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-bg-layer-2);
  border: 1px solid var(--dsw-alias-border-l1);
}

.dsh-swarm-seg-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 28px;
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: var(--dsw-font-xxs-strong-12);
  cursor: pointer;
  white-space: nowrap;
  transition: background 140ms ease, color 140ms ease, border-color 140ms ease, box-shadow 140ms ease;
}

.dsh-swarm-seg-btn:hover:not(.is-active) {
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-interactive-bg-hover);
}

.dsh-swarm-seg-btn.is-active {
  background: var(--dsw-alias-button-ghost-active-fill);
  color: var(--dsw-alias-label-primary);
  font-weight: 600;
  border-color: var(--dsw-alias-button-ghost-active-border);
  box-shadow: 0 1px 3px var(--dsw-alias-bg-mask-2);
}

.dsh-swarm-seg-count {
  padding: 0 5px;
  border-radius: 9999px;
  font: var(--dsw-font-xxxs-strong-11);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  background: var(--dsw-alias-bg-layer-3);
  color: var(--dsw-alias-label-secondary);
}

.dsh-swarm-seg-btn.is-active .dsh-swarm-seg-count {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 14%, transparent);
  color: var(--dsw-alias-state-business-primary);
}

/* Notice banner */
.dsh-swarm-notice {
  margin: 8px 14px 0;
  padding: 7px 10px;
  border-radius: var(--dsw-radius-sm);
  font: var(--dsw-font-xxs-12);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent);
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-business-primary) 28%, var(--dsw-alias-border-l2));
  color: var(--dsw-alias-label-primary);
}

.dsh-swarm-notice.is-error {
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent);
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 35%, transparent);
  color: var(--dsw-alias-state-error-primary);
}

.dsh-swarm-notice.is-full {
  margin: 0;
  width: 100%;
}

/* Scrollable body */
.dsh-swarm-body {
  flex: 1 1 0;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior-y: none;
  padding: 12px 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.dsh-swarm-section {
  display: flex;
  flex-direction: column;
  flex: 0 0 auto;
  gap: 8px;
}

.dsh-swarm-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.dsh-swarm-section-title {
  margin: 0;
  font: var(--dsw-font-xxxs-strong-11);
  font-weight: 600;
  letter-spacing: 0.02em;
  color: var(--dsw-alias-label-tertiary);
  text-transform: uppercase;
}

.dsh-swarm-link-btn {
  border: none;
  background: transparent;
  padding: 0;
  color: var(--dsw-alias-link);
  font: var(--dsw-font-xxxs-strong-11);
  cursor: pointer;
}

.dsh-swarm-link-btn:hover {
  text-decoration: underline;
}

/* Goal Card */
.dsh-swarm-goal-card {
  position: relative;
  display: flex;
  flex-direction: column;
  /* The card lives inside a scrollable flex column and must not shrink: with
     the default flex-shrink it collapsed to a few pixels in short viewports and
     overflow:hidden then clipped the goal title, goal line, progress bar and
     counter away, leaving only the eyebrow visible. */
  flex: 0 0 auto;
  gap: 8px;
  padding: 12px 14px;
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-card-fill);
  border: 1px solid var(--dsw-alias-border-l2);
  overflow: hidden;
}

.dsh-swarm-goal-card::before {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2px;
  background: linear-gradient(90deg, var(--dsw-alias-state-business-primary), var(--dsw-alias-state-success-primary));
  opacity: 0.85;
}

.dsh-swarm-goal-eyebrow {
  font: var(--dsw-font-xxxs-strong-11);
  font-weight: 600;
  color: var(--dsw-alias-state-business-primary);
  letter-spacing: 0.03em;
}

.dsh-swarm-goal-title {
  margin: 0;
  font: var(--dsw-font-markdown-h4);
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
  line-height: 1.35;
}

.dsh-swarm-goal-line {
  margin: 0;
  font: var(--dsw-font-xxs-12);
  color: var(--dsw-alias-label-secondary);
}

.dsh-swarm-progress-track {
  display: flex;
  height: 5px;
  border-radius: 9999px;
  overflow: hidden;
  background: var(--dsw-alias-bg-layer-3);
  gap: 1px;
}

.dsh-swarm-progress-seg.working { background: var(--dsw-alias-state-success-primary); }
.dsh-swarm-progress-seg.waiting { background: var(--dsw-alias-state-warn-primary); }
.dsh-swarm-progress-seg.stopped { background: var(--dsw-alias-state-idle-primary); opacity: 0.5; }

.dsh-swarm-goal-foot {
  font: var(--dsw-font-xxxs-11);
  color: var(--dsw-alias-label-tertiary);
  font-variant-numeric: tabular-nums;
}

/* Thread Cards */
.dsh-swarm-threads {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dsh-swarm-thread-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 11px 12px;
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-card-fill);
  border: 1px solid var(--dsw-alias-border-l2);
}

.dsh-swarm-thread-title {
  margin: 0;
  font: var(--dsw-font-xs-strong-13);
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}

.dsh-swarm-thread-goal {
  margin: 2px 0 0;
  font: var(--dsw-font-xxs-12);
  color: var(--dsw-alias-label-secondary);
}

.dsh-swarm-thread-tasks {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.dsh-swarm-member-chip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  text-align: left;
  padding: 6px 9px;
  border-radius: var(--dsw-radius-sm);
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: var(--dsw-font-xxs-12);
  transition: background 120ms ease, border-color 120ms ease;
}

.dsh-swarm-member-chip.is-clickable {
  cursor: pointer;
}

.dsh-swarm-member-chip.is-clickable:hover {
  background: var(--dsw-alias-interactive-bg-hover);
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 34%, var(--dsw-alias-border-l2));
}

.dsh-swarm-member-chip.is-killed {
  opacity: 0.65;
}

.dsh-swarm-member-chip-left {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  flex: 1 1 auto;
}

.dsh-swarm-member-chip-name {
  font-family: var(--dsw-font-markdown-code-font-family);
  font-size: var(--dsw-font-xxxs-11-font-size);
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
  flex: none;
}

.dsh-swarm-member-chip.is-killed .dsh-swarm-member-chip-name {
  text-decoration: line-through;
}

.dsh-swarm-member-chip-task {
  color: var(--dsw-alias-label-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-swarm-member-chip-arrow {
  flex: none;
  color: var(--dsw-alias-label-tertiary);
  font: var(--dsw-font-xxxs-11);
}

/* Roster Cards */
.dsh-swarm-roster {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dsh-swarm-member-card {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 10px 12px;
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-card-fill);
  border: 1px solid var(--dsw-alias-border-l2);
  transition: border-color 140ms ease;
}

.dsh-swarm-member-card.is-working {
  border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 34%, var(--dsw-alias-border-l2));
}

.dsh-swarm-member-card.is-killed {
  opacity: 0.72;
}

.dsh-swarm-member-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.dsh-swarm-member-ident {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  flex: 1 1 auto;
}

.dsh-swarm-member-name {
  font-family: var(--dsw-font-markdown-code-font-family);
  font-size: var(--dsw-font-xxs-12-font-size);
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-swarm-member-card.is-killed .dsh-swarm-member-name {
  text-decoration: line-through;
  color: var(--dsw-alias-label-tertiary);
}

.dsh-swarm-role-tag {
  font: var(--dsw-font-xxxs-11);
  padding: 1px 6px;
  border-radius: var(--dsw-radius-xs);
  background: var(--dsw-alias-bg-layer-3);
  color: var(--dsw-alias-label-secondary);
  flex: none;
}

.dsh-swarm-member-brief {
  margin: 0;
  font: var(--dsw-font-xxs-12);
  color: var(--dsw-alias-label-secondary);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.dsh-swarm-member-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}

.dsh-swarm-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 6px;
  border-radius: var(--dsw-radius-xs);
  font: var(--dsw-font-xxxs-11);
  background: var(--dsw-alias-bg-layer-2);
  border: 1px solid var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-secondary);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-swarm-tag.is-channel {
  color: var(--dsw-alias-state-business-primary);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent);
  border-color: transparent;
}

.dsh-swarm-tag.is-model {
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-layer-2);
}

/* Scoped Per-Worker Model Editor */
.dsh-swarm-model-editor {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 10px;
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-2);
  border: 1px solid var(--dsw-alias-border-l2);
}

.dsh-swarm-model-editor-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.dsh-swarm-model-editor-title {
  font: var(--dsw-font-xxxs-strong-11);
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}

.dsh-swarm-model-editor-hint {
  font: var(--dsw-font-xxxs-11);
  color: var(--dsw-alias-label-tertiary);
}

.dsh-swarm-model-editor-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.dsh-swarm-model-select {
  flex: 1 1 180px;
  min-width: 0;
  height: 26px;
  padding: 0 7px;
  border-radius: var(--dsw-radius-xs);
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font-family: var(--dsw-font-markdown-code-font-family);
  font-size: var(--dsw-font-xxxs-11-font-size);
  cursor: pointer;
}

.dsh-swarm-member-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-top: 4px;
  border-top: 1px solid var(--dsw-alias-border-l1);
}

.dsh-swarm-member-seq {
  font: var(--dsw-font-xxxs-11);
  color: var(--dsw-alias-label-tertiary);
  font-variant-numeric: tabular-nums;
}

.dsh-swarm-member-actions {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
  justify-content: flex-end;
}

/* Screenshot Filmstrip & Timeline */
.dsh-swarm-filmstrip {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding-bottom: 4px;
  scroll-snap-type: x proximity;
  scrollbar-width: thin;
}

.dsh-swarm-shot-card {
  flex: 0 0 168px;
  scroll-snap-align: start;
  display: flex;
  flex-direction: column;
  border-radius: var(--dsw-radius-sm);
  overflow: hidden;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-card-fill);
  cursor: pointer;
  padding: 0;
  text-align: left;
  font-family: inherit;
  transition: transform 140ms ease, border-color 140ms ease;
}

.dsh-swarm-shot-card:hover {
  transform: translateY(-1px);
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 34%, var(--dsw-alias-border-l2));
}

.dsh-swarm-shot-thumb-wrap {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 10;
  background: var(--dsw-alias-bg-layer-3);
  overflow: hidden;
}

.dsh-swarm-shot-thumb {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.dsh-swarm-shot-badges {
  position: absolute;
  left: 6px;
  right: 6px;
  bottom: 6px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  pointer-events: none;
}

.dsh-swarm-shot-badge {
  padding: 1px 6px;
  border-radius: 9999px;
  background: color-mix(in srgb, var(--dsw-alias-hovercard-bg) 82%, transparent);
  color: var(--dsw-alias-hovercard-label-primary);
  font: var(--dsw-font-xxxs-strong-11);
  backdrop-filter: blur(6px);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-swarm-shot-caption {
  padding: 6px 8px;
  font: var(--dsw-font-xxxs-11);
  color: var(--dsw-alias-label-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  width: 100%;
}

.dsh-swarm-timeline-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 10px;
}

.dsh-swarm-timeline-grid .dsh-swarm-shot-card {
  flex: none;
  width: 100%;
}

/* Board View */
.dsh-swarm-board-wrap {
  flex: 1 1 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.dsh-swarm-board-filters {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
}

.dsh-swarm-channel-row {
  display: flex;
  align-items: center;
  gap: 5px;
  overflow-x: auto;
  scrollbar-width: none;
}

.dsh-swarm-channel-row::-webkit-scrollbar {
  display: none;
}

.dsh-swarm-chip-btn {
  flex: none;
  height: 24px;
  padding: 0 9px;
  border-radius: 9999px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
  font: var(--dsw-font-xxxs-strong-11);
  cursor: pointer;
  white-space: nowrap;
}

.dsh-swarm-chip-btn.is-sm {
  height: 22px;
  padding: 0 7px;
}

.dsh-swarm-chip-btn:hover {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}

.dsh-swarm-chip-btn.is-active {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent);
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 34%, var(--dsw-alias-border-l2));
  color: var(--dsw-alias-state-business-primary);
  font-weight: 600;
}

.dsh-swarm-filter-tools {
  display: flex;
  align-items: center;
  gap: 6px;
}

.dsh-swarm-feed {
  flex: 1 1 0;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior-y: none;
  padding: 10px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dsh-swarm-post {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 9px 11px;
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-card-fill);
  border: 1px solid var(--dsw-alias-border-l2);
}

.dsh-swarm-post.is-done {
  border-left: 3px solid var(--dsw-alias-state-success-primary);
}

.dsh-swarm-post.is-stall {
  border-left: 3px solid var(--dsw-alias-state-warn-primary);
}

.dsh-swarm-post.is-error {
  border-left: 3px solid var(--dsw-alias-state-error-primary);
}

.dsh-swarm-post-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.dsh-swarm-post-author-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.dsh-swarm-avatar-dot {
  width: 8px;
  height: 8px;
  border-radius: 9999px;
  flex: none;
}

.dsh-swarm-post-author {
  font-family: var(--dsw-font-markdown-code-font-family);
  font-size: var(--dsw-font-xxs-12-font-size);
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}

.dsh-swarm-post-seq {
  font-family: var(--dsw-font-markdown-code-font-family);
  font-size: var(--dsw-font-xxxs-11-font-size);
  color: var(--dsw-alias-label-tertiary);
}

.dsh-swarm-post-time {
  font: var(--dsw-font-xxxs-11);
  color: var(--dsw-alias-label-tertiary);
  font-variant-numeric: tabular-nums;
  flex: none;
}

.dsh-swarm-post-body {
  font: var(--dsw-font-markdown-base);
  font-size: var(--dsw-font-xxs-12-font-size);
  line-height: 1.52;
  color: var(--dsw-alias-label-primary);
  white-space: pre-wrap;
  word-break: break-word;
}

.dsh-swarm-mention-chip {
  display: inline-block;
  padding: 0 5px;
  margin: 0 1px;
  border-radius: var(--dsw-radius-xs);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent);
  color: var(--dsw-alias-state-business-primary);
  font-family: var(--dsw-font-markdown-code-font-family);
  font-size: var(--dsw-font-xxxs-11-font-size);
  font-weight: 500;
}

.dsh-swarm-mention-chip.is-clickable {
  cursor: pointer;
}

.dsh-swarm-tag-pill {
  display: inline-block;
  padding: 0 6px;
  margin: 0 2px;
  border-radius: 9999px;
  font: var(--dsw-font-xxxs-strong-11);
  font-weight: 600;
}

.dsh-swarm-tag-pill.is-done {
  background: var(--dsw-alias-state-success-tertiary);
  color: var(--dsw-alias-state-success-primary);
}

.dsh-swarm-tag-pill.is-stall {
  background: var(--dsw-alias-state-warn-tertiary);
  color: var(--dsw-alias-state-warn-label);
}

.dsh-swarm-tag-pill.is-error {
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent);
  color: var(--dsw-alias-state-error-primary);
}

.dsh-swarm-post-shots {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 2px;
}

.dsh-swarm-post-shot-btn {
  padding: 0;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-sm);
  overflow: hidden;
  background: var(--dsw-alias-bg-layer-2);
  cursor: pointer;
  width: 112px;
  height: 70px;
}

.dsh-swarm-post-shot-btn img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

/* Composer */
.dsh-swarm-composer {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 14px 12px;
  border-top: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
}

.dsh-swarm-composer-bar {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}

.dsh-swarm-channel-select {
  height: 23px;
  padding: 0 6px;
  border-radius: var(--dsw-radius-xs);
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font-family: var(--dsw-font-markdown-code-font-family);
  font-size: var(--dsw-font-xxxs-11-font-size);
}

.dsh-swarm-composer-row {
  display: flex;
  align-items: flex-end;
  gap: 7px;
}

.dsh-swarm-textarea {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 36px;
  max-height: 110px;
  resize: vertical;
  padding: 7px 10px;
  border-radius: var(--dsw-radius-sm);
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font: var(--dsw-font-xxs-12);
  outline: none;
}

.dsh-swarm-textarea:focus {
  border-color: var(--dsw-alias-state-business-primary);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-state-business-primary) 16%, transparent);
}

/* Lightbox Modal */
.dsh-swarm-lightbox {
  position: fixed;
  inset: 0;
  z-index: 2147482000;
  background: var(--dsw-alias-bg-mask-photo);
  backdrop-filter: blur(10px);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 24px;
  gap: 12px;
}

.dsh-swarm-lightbox-img {
  max-width: min(92vw, 1120px);
  max-height: 76vh;
  border-radius: var(--dsw-radius-md);
  box-shadow: 0 20px 60px var(--dsw-alias-bg-mask-3);
  background: var(--dsw-alias-bg-presentation-stage);
  object-fit: contain;
}

.dsh-swarm-lightbox-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  max-width: min(92vw, 760px);
  width: 100%;
  padding: 8px 14px;
  border-radius: var(--dsw-radius-md);
  background: color-mix(in srgb, var(--dsw-alias-hovercard-bg) 92%, transparent);
  border: 1px solid color-mix(in srgb, var(--dsw-alias-hovercard-label-primary) 14%, transparent);
  color: var(--dsw-alias-hovercard-label-primary);
  font: var(--dsw-font-xxs-12);
}

.dsh-swarm-lightbox-meta {
  min-width: 0;
  flex: 1 1 auto;
}

.dsh-swarm-lightbox-author {
  font-weight: 600;
}

.dsh-swarm-lightbox-caption {
  color: var(--dsw-alias-hovercard-label-secondary);
  font: var(--dsw-font-xxs-12);
  margin-top: 2px;
}

/* Defensive Tool Card Row (matches DSH DisclosureRow & ToolRow) */
.dsh-swarm-tool-root {
  display: flex;
  flex-direction: column;
  width: 100%;
  min-width: 0;
}

.dsh-swarm-tool-row {
  display: flex;
  align-items: center;
  min-height: 24px;
  min-width: 0;
  color: var(--dsw-alias-label-tertiary);
  font: var(--dsw-font-xs-13);
  transition: color 100ms ease;
}

.dsh-swarm-tool-row.is-expandable {
  cursor: pointer;
}

.dsh-swarm-tool-row.is-expandable:hover {
  color: var(--dsw-alias-label-secondary);
}

.dsh-swarm-tool-leading {
  position: relative;
  flex: none;
  width: 16px;
  height: 16px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-right: 6px;
}

.dsh-swarm-tool-title {
  flex: none;
  font-weight: 400;
}

.dsh-swarm-tool-sep {
  flex: none;
  width: 2px;
  height: 2px;
  border-radius: 9999px;
  margin: 0 8px;
  background: var(--dsw-alias-label-caption);
}

.dsh-swarm-tool-summary {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-swarm-tool-summary.is-error {
  color: var(--dsw-alias-state-error-primary);
}

.dsh-swarm-tool-summary.is-stopped {
  color: var(--dsw-alias-state-warn-label);
}

.dsh-swarm-tool-summary.is-running {
  color: var(--dsw-alias-label-secondary);
}

.dsh-swarm-tool-card {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  column-gap: 14px;
  margin: 4px 0 4px 4px;
  border: 0.5px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsw-radius-lg);
  background: var(--dsw-alias-markdown-code-block);
  font-family: var(--dsw-font-markdown-code-font-family);
  font-size: var(--dsw-font-xxs-12-font-size);
}

.dsh-swarm-tool-section {
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: subgrid;
  align-items: baseline;
  padding: 10px 14px;
  max-height: 150px;
  overflow-y: auto;
}

.dsh-swarm-tool-section + .dsh-swarm-tool-section {
  border-top: 0.5px solid var(--dsw-alias-border-l2);
}

.dsh-swarm-tool-label {
  color: var(--dsw-alias-label-caption);
  user-select: none;
}

.dsh-swarm-tool-text {
  min-width: 0;
  white-space: pre-wrap;
  word-break: break-word;
  color: var(--dsw-alias-label-secondary);
}

.dsh-swarm-tool-text.is-error {
  color: var(--dsw-alias-state-error-primary);
}
`;
var styleUsers = 0;
var mountedEl = null;
function mountSwarmStyles() {
  if (typeof document === "undefined" || !document.head) {
    return () => {
    };
  }
  styleUsers += 1;
  if (!mountedEl) {
    const existing = document.querySelector(`style[data-plugin="${STYLE_OWNER_ID}"]`);
    if (existing) {
      mountedEl = existing;
    } else {
      mountedEl = document.createElement("style");
      mountedEl.setAttribute("data-plugin", STYLE_OWNER_ID);
      mountedEl.textContent = SWARM_CSS;
      document.head.appendChild(mountedEl);
    }
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    styleUsers = Math.max(0, styleUsers - 1);
    if (styleUsers === 0 && mountedEl) {
      try {
        mountedEl.remove();
      } catch {
      }
      mountedEl = null;
    }
  };
}

// src/client/ToolCards.jsx
var import_react3 = __toESM(require("react"), 1);
var SWARM_TOOL_NAMES = [
  "swarm",
  "post_message",
  "read_board",
  "swarm_wait",
  "swarm_plan"
];
function tryParseJson(raw) {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const val = JSON.parse(raw);
    return val && typeof val === "object" ? val : null;
  } catch {
    return null;
  }
}
function readArgString(argsObj, blockArgs, key) {
  if (argsObj && typeof argsObj[key] === "string" && argsObj[key]) return argsObj[key];
  if (blockArgs && typeof blockArgs.text === "function") {
    try {
      const text = blockArgs.text(key);
      if (typeof text === "string" && text) return text;
    } catch {
    }
  }
  return "";
}
function getMetaObject(block) {
  return block && typeof block === "object" && block.meta && typeof block.meta === "object" && !Array.isArray(block.meta) ? block.meta : null;
}
function readMetaString(meta, key) {
  return meta && typeof meta[key] === "string" && meta[key] ? meta[key] : "";
}
function readMetaNumber(meta, key) {
  if (!meta || meta[key] === null || meta[key] === void 0) return null;
  const num = Number(meta[key]);
  return Number.isFinite(num) ? num : null;
}
function extractArgsAndRaw(block) {
  if (!block || typeof block !== "object") return { argsObj: null, argsRaw: null };
  const isSettled = "kind" in block;
  let argsRaw = null;
  if (isSettled) {
    argsRaw = typeof block.call?.argsRaw === "string" ? block.call.argsRaw : null;
  } else if (typeof block.argsRaw === "string") {
    argsRaw = block.argsRaw;
  }
  let argsObj = tryParseJson(argsRaw);
  if (!argsObj && block.args && typeof block.args === "object" && typeof block.args.text !== "function") {
    argsObj = block.args;
  }
  return { argsObj, argsRaw };
}
function extractOutputText(block) {
  if (!block || typeof block !== "object" || !("kind" in block)) return null;
  const parts = [];
  if (Array.isArray(block.content)) {
    for (const item of block.content) {
      if (item && typeof item === "object" && item.type === "text" && typeof item.text === "string") {
        parts.push(item.text);
      } else if (item && typeof item === "object") {
        try {
          parts.push(JSON.stringify(item, null, 2));
        } catch {
        }
      }
    }
  }
  if (parts.length === 0 && block.error && typeof block.error === "object") {
    const errName = typeof block.error.name === "string" ? block.error.name : "Error";
    const errCode = typeof block.error.code === "string" ? block.error.code : "";
    const errMsg = typeof block.error.message === "string" ? block.error.message : "";
    parts.push([errName, errCode, errMsg].filter(Boolean).join(": "));
  }
  const text = parts.join("\n").trim();
  return text || null;
}
function firstLine(str, maxLen = 84) {
  if (typeof str !== "string") return "";
  const line = str.split(/\r?\n/, 1)[0].trim();
  return line.length > maxLen ? `${line.slice(0, maxLen - 1)}\u2026` : line;
}
function deriveState(phase, block) {
  if (!block || typeof block !== "object") return "ok";
  if (!("kind" in block)) {
    return phase === "preparing" || block.phase === "preparing" ? "preparing" : "running";
  }
  if (block.error?.code === "interrupted") return "stopped";
  const stopped = block.meta && typeof block.meta === "object" && block.meta.stopped === true;
  if (block.isError || stopped) return "error";
  return "ok";
}
function buildSwarmToolViewModel(toolName, phase, block, t) {
  const safeName = typeof toolName === "string" && toolName ? toolName : "swarm";
  const state = deriveState(phase, block);
  const { argsObj, argsRaw } = extractArgsAndRaw(block);
  const blockArgs = block && typeof block === "object" ? block.args : null;
  const meta = getMetaObject(block);
  const outputText = extractOutputText(block);
  const outputJson = tryParseJson(outputText);
  const titleKey = `tool.${safeName}`;
  const title = t(titleKey) === titleKey ? safeName : t(titleKey);
  let summary = "";
  if (safeName === "swarm") {
    const action = readArgString(argsObj, blockArgs, "action") || readMetaString(meta, "action");
    const name = readArgString(argsObj, blockArgs, "name") || readMetaString(meta, "name");
    const model = readArgString(argsObj, blockArgs, "model") || readMetaString(meta, "model");
    const titleArg = readArgString(argsObj, blockArgs, "title") || readMetaString(meta, "title");
    const nVal = Number(argsObj?.n);
    const tasksCount = Array.isArray(argsObj?.tasks) ? argsObj.tasks.length : 0;
    const metaCount = readMetaNumber(meta, "count");
    const batchCount = tasksCount > 0 ? tasksCount : Number.isFinite(nVal) && nVal > 1 ? nVal : metaCount !== null && metaCount > 1 ? metaCount : 0;
    if (action === "add") {
      if (batchCount > 0) {
        summary = t("tool.swarm.addBatch", { name: name || "worker", count: batchCount });
      } else {
        summary = t("tool.swarm.add", { name: name || "worker" });
        if (model) summary += ` (${model})`;
      }
    } else if (action === "kill") {
      summary = t("tool.swarm.kill", { name: name || "?" });
    } else if (action === "model") {
      summary = t("tool.swarm.model", { name: name || "@self", model: model || "default" });
    } else if (action === "status") {
      summary = t("tool.swarm.status");
    } else if (action === "models") {
      summary = t("tool.swarm.models");
    } else if (action === "title") {
      summary = t("tool.swarm.title", { title: titleArg || "" });
    } else if (action === "channel") {
      const op = readArgString(argsObj, blockArgs, "op") || readMetaString(meta, "op") || "list";
      const opKey = `tool.swarm.channelOp.${op}`;
      const opLabel = t(opKey) === opKey ? op : t(opKey);
      const ch = readArgString(argsObj, blockArgs, "channel") || readMetaString(meta, "channel");
      const channel = ch ? ` #${ch}` : "";
      summary = t("tool.swarm.channel", { op: opLabel, channel });
    } else if (action === "stop") {
      summary = t("tool.swarm.stop");
    } else {
      summary = action || t("tool.swarm.generic");
    }
  } else if (safeName === "post_message") {
    const metaSeq = readMetaNumber(meta, "seq");
    const seqNum = metaSeq !== null ? metaSeq : outputJson && Number.isFinite(Number(outputJson.seq)) ? Number(outputJson.seq) : null;
    const seq = seqNum !== null ? ` #${seqNum}` : "";
    const ch = readArgString(argsObj, blockArgs, "channel") || readMetaString(meta, "channel");
    const channel = ch && ch !== "main" ? ` \xB7 #${ch}` : "";
    const body = readArgString(argsObj, blockArgs, "text") || readArgString(argsObj, blockArgs, "body") || readArgString(argsObj, blockArgs, "message");
    const preview = body ? `\uFF1A${firstLine(body, 64)}` : "";
    summary = t("tool.post.summary", { seq, channel, preview });
  } else if (safeName === "read_board") {
    const isStatus = argsObj?.status === true || readMetaString(meta, "mode") === "status";
    const ch = readArgString(argsObj, blockArgs, "channel") || readMetaString(meta, "channel");
    const channel = ch ? ` (#${ch})` : "";
    if (isStatus) {
      summary = t("tool.read.status");
    } else if (Array.isArray(argsObj?.seqs) && argsObj.seqs.length > 0) {
      const seqs = argsObj.seqs.slice(0, 5).map((s) => `#${s}`).join(", ");
      summary = t("tool.read.seqs", { seqs });
    } else if (argsObj?.since !== void 0 && argsObj?.since !== null) {
      summary = t("tool.read.since", { since: argsObj.since, channel });
    } else {
      summary = t("tool.read.latest", { channel });
    }
    const count = readMetaNumber(meta, "count") ?? (outputJson && Array.isArray(outputJson.messages) ? outputJson.messages.length : null);
    if (!isStatus && count !== null) {
      summary += t("tool.read.count", { count });
    }
  } else if (safeName === "swarm_wait") {
    const metaStatus = readMetaString(meta, "status");
    if (state === "ok" && (metaStatus || outputJson)) {
      if (metaStatus === "parked") {
        const parkedSince = readMetaNumber(meta, "parkedSince") ?? argsObj?.since;
        const since = parkedSince !== void 0 && parkedSince !== null ? ` (#${parkedSince})` : "";
        summary = t("tool.wait.parked", { since });
      } else {
        const unreadCount = readMetaNumber(meta, "unreadCount");
        const msgCount = unreadCount !== null ? unreadCount : outputJson && Array.isArray(outputJson.messages) ? outputJson.messages.length : 0;
        const countText = msgCount > 0 ? t("tool.read.count", { count: msgCount }) : "";
        summary = t("tool.wait.woke", { count: countText });
      }
    } else {
      const since = argsObj?.since !== void 0 && argsObj?.since !== null ? ` (#${argsObj.since})` : "";
      summary = t("tool.wait.waiting", { since });
    }
  } else if (safeName === "swarm_plan") {
    const goalTitle = (typeof argsObj?.goal?.title === "string" && argsObj.goal.title ? argsObj.goal.title : readArgString(argsObj, blockArgs, "title")) || readMetaString(meta, "title");
    summary = goalTitle ? t("tool.plan.update", { title: firstLine(goalTitle, 48) }) : t("tool.plan.updateDefault");
  }
  if (state === "preparing" && !summary) {
    summary = t("tool.state.preparing");
  } else if (state === "error" && outputText) {
    summary = firstLine(outputText, 88);
  } else if (state === "stopped" && !summary) {
    summary = t("tool.state.stopped");
  }
  let formattedInput = null;
  if (argsObj) {
    try {
      formattedInput = JSON.stringify(argsObj, null, 2);
    } catch {
      formattedInput = argsRaw;
    }
  } else if (argsRaw) {
    formattedInput = argsRaw;
  }
  return {
    title,
    summary,
    state,
    formattedInput,
    outputText
  };
}
function ToolRowIcon({ toolName }) {
  if (toolName === "post_message" || toolName === "read_board") {
    return /* @__PURE__ */ import_react3.default.createElement("svg", { width: "14", height: "14", viewBox: "0 0 16 16", fill: "none", "aria-hidden": "true" }, /* @__PURE__ */ import_react3.default.createElement(
      "path",
      {
        d: "M2.5 3.5C2.5 2.95 2.95 2.5 3.5 2.5H12.5C13.05 2.5 13.5 2.95 13.5 3.5V10C13.5 10.55 13.05 11 12.5 11H6L3.2 13.4C2.88 13.68 2.5 13.45 2.5 13.03V3.5Z",
        stroke: "currentColor",
        strokeWidth: "1.3",
        strokeLinejoin: "round"
      }
    ), /* @__PURE__ */ import_react3.default.createElement("path", { d: "M5 6H11M5 8.5H9", stroke: "currentColor", strokeWidth: "1.3", strokeLinecap: "round" }));
  }
  if (toolName === "swarm_wait") {
    return /* @__PURE__ */ import_react3.default.createElement("svg", { width: "14", height: "14", viewBox: "0 0 16 16", fill: "none", "aria-hidden": "true" }, /* @__PURE__ */ import_react3.default.createElement("circle", { cx: "8", cy: "8", r: "5.5", stroke: "currentColor", strokeWidth: "1.3" }), /* @__PURE__ */ import_react3.default.createElement("path", { d: "M8 5V8.2L10.3 9.6", stroke: "currentColor", strokeWidth: "1.3", strokeLinecap: "round", strokeLinejoin: "round" }));
  }
  if (toolName === "swarm_plan") {
    return /* @__PURE__ */ import_react3.default.createElement("svg", { width: "14", height: "14", viewBox: "0 0 16 16", fill: "none", "aria-hidden": "true" }, /* @__PURE__ */ import_react3.default.createElement("rect", { x: "2.5", y: "2.5", width: "11", height: "11", rx: "2", stroke: "currentColor", strokeWidth: "1.3" }), /* @__PURE__ */ import_react3.default.createElement("path", { d: "M5 6H11M5 8.5H11M5 11H8.5", stroke: "currentColor", strokeWidth: "1.3", strokeLinecap: "round" }));
  }
  return /* @__PURE__ */ import_react3.default.createElement(SwarmIcon, { size: 14 });
}
function createToolCardComponent(localeSource) {
  return function SwarmToolCard({ toolName, phase, block, inspect, useDisclosure, t: injectedT }) {
    const [fallbackExpanded, setFallbackExpanded] = (0, import_react3.useState)(false);
    const disclosure = typeof useDisclosure === "function" ? useDisclosure() : null;
    const expanded = disclosure ? Boolean(disclosure.expanded) : fallbackExpanded;
    const toggle = disclosure?.toggle || (() => setFallbackExpanded((v) => !v));
    const locale = (0, import_react3.useSyncExternalStore)(
      (listener) => localeSource?.subscribe ? localeSource.subscribe(listener) : () => {
      },
      () => resolveSwarmLocale(localeSource?.raw ?? localeSource),
      () => resolveSwarmLocale(localeSource?.raw ?? localeSource)
    );
    const t = (0, import_react3.useMemo)(
      () => typeof injectedT === "function" ? injectedT : createSwarmTranslator(locale),
      [injectedT, locale]
    );
    const model = (0, import_react3.useMemo)(
      () => buildSwarmToolViewModel(toolName, phase, block, t),
      [toolName, phase, block, t]
    );
    const expandable = model.state !== "preparing" && (model.formattedInput !== null || model.outputText !== null);
    const isOpen = expanded && expandable;
    const summaryCls = [
      "dsh-swarm-tool-summary",
      model.state === "error" ? "is-error" : "",
      model.state === "stopped" ? "is-stopped" : "",
      model.state === "running" || model.state === "preparing" ? "is-running" : ""
    ].filter(Boolean).join(" ");
    return /* @__PURE__ */ import_react3.default.createElement("div", { className: "dsh-swarm-tool-root", "data-dsh-swarm-tool": toolName, "data-state": model.state }, /* @__PURE__ */ import_react3.default.createElement(
      "div",
      {
        className: `dsh-swarm-tool-row ${expandable ? "is-expandable" : ""}`,
        role: expandable ? "button" : void 0,
        tabIndex: expandable ? 0 : void 0,
        "aria-expanded": expandable ? isOpen : void 0,
        onClick: expandable ? toggle : void 0,
        onKeyDown: expandable ? (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            toggle();
          }
        } : void 0
      },
      /* @__PURE__ */ import_react3.default.createElement("span", { className: "dsh-swarm-tool-leading" }, /* @__PURE__ */ import_react3.default.createElement(ToolRowIcon, { toolName })),
      /* @__PURE__ */ import_react3.default.createElement("span", { className: "dsh-swarm-tool-title" }, model.title),
      model.summary && /* @__PURE__ */ import_react3.default.createElement(import_react3.default.Fragment, null, /* @__PURE__ */ import_react3.default.createElement("span", { className: "dsh-swarm-tool-sep", "aria-hidden": "true" }), /* @__PURE__ */ import_react3.default.createElement("span", { className: summaryCls }, model.summary))
    ), isOpen && /* @__PURE__ */ import_react3.default.createElement("div", { className: "dsh-swarm-tool-card" }, model.formattedInput !== null && /* @__PURE__ */ import_react3.default.createElement("div", { className: "dsh-swarm-tool-section" }, /* @__PURE__ */ import_react3.default.createElement("span", { className: "dsh-swarm-tool-label" }, t("tool.io.input")), /* @__PURE__ */ import_react3.default.createElement("span", { className: "dsh-swarm-tool-text" }, model.formattedInput)), model.outputText !== null && /* @__PURE__ */ import_react3.default.createElement("div", { className: "dsh-swarm-tool-section" }, /* @__PURE__ */ import_react3.default.createElement("span", { className: "dsh-swarm-tool-label" }, t("tool.io.output")), /* @__PURE__ */ import_react3.default.createElement("span", { className: `dsh-swarm-tool-text ${model.state === "error" ? "is-error" : ""}` }, model.outputText)), typeof inspect === "function" && /* @__PURE__ */ import_react3.default.createElement("div", { className: "dsh-swarm-tool-section" }, /* @__PURE__ */ import_react3.default.createElement("span", { className: "dsh-swarm-tool-label" }), /* @__PURE__ */ import_react3.default.createElement("div", null, /* @__PURE__ */ import_react3.default.createElement(
      "button",
      {
        type: "button",
        className: "dsh-swarm-btn is-sm",
        onClick: inspect
      },
      t("tool.io.inspect")
    )))));
  };
}
function registerSwarmToolCards(ctx, localeSource) {
  if (!ctx.slots?.inject) return () => {
  };
  const Card = createToolCardComponent(localeSource);
  return ctx.slots.inject("tool.call.toolview", function* () {
    for (const key of SWARM_TOOL_NAMES) {
      yield ctx.slots.register({ name: "tool.call.toolview", key }, Card);
    }
  });
}

// src/client/entry.js
var inject = ["slots"];
function createLocaleBridge(ctx) {
  let raw = ctx.get?.("locale");
  const listeners = /* @__PURE__ */ new Set();
  const notify = () => {
    for (const fn of Array.from(listeners)) {
      try {
        fn();
      } catch {
      }
    }
  };
  if (typeof ctx.inject === "function") {
    ctx.inject(["locale"], (scope) => {
      raw = scope.locale;
      if (typeof scope.locale?.register === "function") {
        scope.effect(() => scope.locale.register(LOCALE_NS, { zh, en }), "dsh-swarm: locale dictionaries");
      }
      if (typeof scope.locale?.subscribe === "function") {
        scope.effect(() => scope.locale.subscribe(notify), "dsh-swarm: locale subscription");
      }
      notify();
      return () => {
        if (raw === scope.locale) raw = void 0;
        notify();
      };
    });
  }
  return {
    get raw() {
      return raw;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    }
  };
}
function apply(ctx) {
  ctx.effect(() => mountSwarmStyles(), "dsh-swarm: styles");
  ctx.effect(() => () => disposeAllStores(), "dsh-swarm: api stores");
  const localeSource = createLocaleBridge(ctx);
  const getT = () => createSwarmTranslator(resolveSwarmLocale(localeSource.raw));
  let sidebarRightSvc = ctx.get?.("sidebarRight") || null;
  if (typeof ctx.inject === "function") {
    ctx.inject(["sidebarRightTabs", "sidebarRight"], (scope) => {
      sidebarRightSvc = scope.sidebarRight || sidebarRightSvc;
      scope.effect(() => scope.sidebarRightTabs.register({
        id: SWARM_TAB_ID,
        kind: SWARM_TAB_KIND,
        priority: "extension",
        title: () => getT()("tabTitle"),
        guide: [{
          id: "overview",
          order: 40,
          title: () => getT()("tabTitle"),
          description: () => getT()("tabDesc"),
          icon: SwarmGuideIcon
        }]
      }), "dsh-swarm: sidebar tab type");
      if (scope.slots?.inject) {
        scope.effect(() => scope.slots.inject("sidebar.right.pane.tab", () => scope.slots.register({
          name: "sidebar.right.pane.tab",
          key: SWARM_TAB_ID,
          inject: () => ({
            localeSource,
            sidebarRight: scope.sidebarRight,
            hostSurface: "sidebar-right"
          })
        }, SwarmPane)), "dsh-swarm: sidebar pane slot");
        scope.effect(() => scope.slots.inject("sidebar.right.pane.tab.title", () => scope.slots.register({
          name: "sidebar.right.pane.tab.title",
          key: SWARM_TAB_ID,
          inject: () => ({ localeSource })
        }, SwarmTabTitle)), "dsh-swarm: sidebar title slot");
      }
    });
  }
  if (ctx.slots?.inject) {
    ctx.effect(() => ctx.slots.inject("conversation.view", () => ctx.slots.register({
      name: "conversation.view",
      id: "swarm",
      order: 20,
      locale: LOCALE_NS,
      label: () => getT()("viewTabLabel"),
      inject: (sessionId) => ({
        localeSource,
        sidebarRight: sidebarRightSvc || ctx.get?.("sidebarRight") || ctx.sidebarRight,
        sessionId,
        hostSurface: "conversation-view"
      })
    }, SwarmPane)), "dsh-swarm: conversation view");
  }
  ctx.effect(() => registerSessionPanelSwarm(ctx, localeSource), "dsh-swarm: session panel");
  ctx.effect(() => registerSwarmToolCards(ctx, localeSource), "dsh-swarm: tool cards");
}
var __test = {
  SWARM_TAB_ID,
  SWARM_TAB_KIND,
  LOCALE_NS,
  zh,
  en,
  createSwarmTranslator,
  resolveSwarmLocale,
  getSessionStore,
  disposeAllStores,
  normalizePost,
  normalizeSwarmSnapshot,
  buildSwarmActivityItems,
  buildSwarmToolViewModel,
  buildWorkerModelGroups,
  SwarmPane,
  SwarmTabTitle,
  SwarmGuideIcon
};
  if (module.exports && typeof module.exports === 'object' && !(Symbol.toStringTag in module.exports)) {
    Object.defineProperty(module.exports, Symbol.toStringTag, { value: 'Module' });
  }
  return module.exports;
} });
