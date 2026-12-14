import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { BeeSprite, SwarmAuthorBadge, getBeeDataUri } from './BeeSprite.jsx'

const HV_RING = [[0, -1], [1, -1], [1, 0], [0, 1], [-1, 1], [-1, 0]]
const HV_FEW = {
  1: [0],
  2: [5, 1],
  3: [0, 2, 4],
  4: [5, 1, 4, 2],
  5: [5, 0, 1, 4, 2],
}
const HV_ASK_RE = /\?|？|could you|can you|please|ping me|waiting on|请|确认|帮忙/i
const HV_BUSY_MS = 45 * 60 * 1000
const HV_ASK_MS = 6 * 3600 * 1000
const SQRT3_HALF = Math.sqrt(3) / 2

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val))
}

function formatDuration(ms) {
  const sec = Math.max(0, Math.floor((Number(ms) || 0) / 1000))
  if (sec < 60) return `${sec}s`
  const min = Math.floor(sec / 60)
  const rem = sec % 60
  if (min < 60) return rem > 0 ? `${min}m${rem}s` : `${min}m`
  const hr = Math.floor(min / 60)
  return `${hr}h${min % 60}m`
}

function formatClock(ts) {
  const num = Number(ts)
  if (!Number.isFinite(num) || num <= 0) return ''
  try {
    const d = new Date(num)
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`
  } catch {
    return ''
  }
}

export function resolveReplayPosts(posts) {
  return (posts || [])
    .filter((p) => p && Number.isFinite(Number(p.seq)) && p.kind !== 'control')
    .sort((a, b) => a.seq - b.seq)
}

function targetsOfPost(post, expandAll, membersMap, allMemberNames) {
  const direct = new Set()
  const viaAll = new Set()
  if (!post) return { direct, viaAll }

  const author = post.author
  for (const m of post.mentions || []) {
    if (m && m !== author && m !== 'all') {
      direct.add(m)
    } else if (m === 'all') {
      // Handled via post.all below.
    }
  }

  for (const ch of post.channels || []) {
    for (const name of allMemberNames) {
      if (name === author) continue
      const mem = membersMap[name]
      if (mem && Array.isArray(mem.channels) && mem.channels.includes(ch)) {
        direct.add(name)
      }
    }
  }

  if (post.all && expandAll) {
    for (const name of allMemberNames) {
      if (name !== author && !direct.has(name)) {
        viaAll.add(name)
      }
    }
  }

  return { direct, viaAll }
}

/* ---------- Mention Graph Geometry & Accumulator ---------- */

function pillWidth(id, maxW) {
  const full = Math.max(76, 54 + Math.ceil(String(id).length * 6.8))
  return id === 'coordinator' ? full : Math.min(maxW, full)
}

export function computeMentionLayout(nodes, width = 460) {
  const W = Math.max(300, Number(width) || 460)
  const nodeH = 28
  if (nodes.length === 0) {
    return { pos: new Map(), height: 140 }
  }
  if (nodes.length <= 16) {
    const pos = new Map()
    const n = nodes.length
    const w = Math.min(162, Math.max(108, W / Math.max(4, Math.ceil(n / 2) + 1) - 10))
    const rx = Math.max(58, W / 2 - w / 2 - 14)
    const ry = n <= 2 ? 56 : Math.min(210, Math.max(104, n * 18))
    const cx = W / 2
    const cy = ry + nodeH / 2 + 20
    nodes.forEach((node, i) => {
      const angle = -Math.PI / 2 + (2 * Math.PI * i) / n
      pos.set(node.id, {
        x: cx + rx * Math.cos(angle),
        y: cy + ry * Math.sin(angle),
        w: pillWidth(node.id, w),
        h: nodeH,
      })
    })
    return { pos, height: Math.ceil(cy + ry + nodeH / 2 + 22) }
  }

  const rows = new Map()
  for (const n of nodes) {
    if (!rows.has(n.row)) rows.set(n.row, [])
    rows.get(n.row).push(n)
  }
  const pos = new Map()
  const minNodeW = 110
  const lineH = 62
  const rowGap = 36
  const perLine = Math.max(1, Math.floor(W / (minNodeW + 12)))
  let y = 32
  for (const [, list] of [...rows.entries()].sort((a, b) => a[0] - b[0])) {
    for (let i = 0; i < list.length; i += perLine) {
      const line = list.slice(i, i + perLine)
      const gap = W / (line.length + 1)
      const w = Math.min(156, Math.max(minNodeW, gap - 12))
      line.forEach((n, j) => {
        pos.set(n.id, {
          x: gap * (j + 1),
          y: y + (line.length > 3 && j % 2 ? 14 : 0),
          w: pillWidth(n.id, Math.min(w, gap - 8)),
          h: nodeH,
        })
      })
      y += lineH
    }
    y += rowGap
  }
  return { pos, height: Math.ceil(y - rowGap + 18) }
}

export function computeEdgeGeom(a, b) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy) || 1
  const nx = -dy / len
  const ny = dx / len
  const bend = Math.min(28, Math.max(14, len * 0.14))
  const mx = (a.x + b.x) / 2 + nx * bend
  const my = (a.y + b.y) / 2 + ny * bend
  const trim = (p, q) => {
    const tx = q.x - p.x
    const ty = q.y - p.y
    const l = Math.hypot(tx, ty) || 1
    const ux = tx / l
    const uy = ty / l
    const toBorder = Math.min(
      ux ? (p.w / 2) / Math.abs(ux) : Infinity,
      uy ? (p.h / 2) / Math.abs(uy) : Infinity,
    )
    const dist = Math.min(0.45 * l, toBorder + 4)
    return { x: p.x + ux * dist, y: p.y + uy * dist }
  }
  const s1 = trim(a, { x: mx, y: my })
  const e1 = trim(b, { x: mx, y: my })
  return {
    d: `M${s1.x.toFixed(1)},${s1.y.toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${e1.x.toFixed(1)},${e1.y.toFixed(1)}`,
    start: s1,
    mx,
    my,
    end: e1,
  }
}

export function buildMentionGraphModel(swarm, posts, {
  upto = null,
  replaying = false,
  expandAll = false,
  hideInactive = false,
  width = 460,
} = {}) {
  const membersMap = swarm?.members || {}
  const sortedPosts = resolveReplayPosts(posts)
  const limit = upto === null ? sortedPosts.length : clamp(upto, 0, sortedPosts.length)

  const rosterList = Object.values(membersMap).sort((a, b) => {
    if (a.role === 'coordinator' && b.role !== 'coordinator') return -1
    if (b.role === 'coordinator' && a.role !== 'coordinator') return 1
    return (a.createdAt || 0) - (b.createdAt || 0) || a.name.localeCompare(b.name)
  })
  const rosterNames = new Set(rosterList.map((m) => m.name))
  const outsiderNames = [...new Set(sortedPosts.slice(0, limit).map((p) => p.author))]
    .filter((n) => n && !rosterNames.has(n))

  const allNodes = [
    ...rosterList.map((m) => ({
      id: m.name,
      row: m.role === 'coordinator' ? 0 : 1,
      member: m,
    })),
    ...outsiderNames.map((n) => ({ id: n, row: 2, member: null })),
  ]
  const allNames = allNodes.map((n) => n.id)

  const active = new Set(['coordinator'])
  const edgesMap = new Map()
  const unaddressed = new Map()
  const broadcasts = new Map()
  const bumpEdge = (key, field) => {
    const existing = edgesMap.get(key) || { direct: 0, viaAll: 0 }
    existing[field] += 1
    edgesMap.set(key, existing)
  }

  for (let i = 0; i < limit; i += 1) {
    const post = sortedPosts[i]
    if (!post) continue
    active.add(post.author)
    const { direct, viaAll } = targetsOfPost(post, expandAll, membersMap, allNames)
    if (post.all) {
      broadcasts.set(post.author, (broadcasts.get(post.author) || 0) + 1)
    }
    const mentionsNonSelf = (post.mentions || []).some((m) => m !== post.author && m !== 'all')
    if (direct.size === 0 && viaAll.size === 0 && !post.all && !mentionsNonSelf) {
      unaddressed.set(post.author, (unaddressed.get(post.author) || 0) + 1)
    }
    for (const target of direct) {
      active.add(target)
      bumpEdge(`${post.author}>${target}`, 'direct')
    }
    for (const target of viaAll) {
      if (!hideInactive) active.add(target)
      bumpEdge(`${post.author}>${target}`, 'viaAll')
    }
  }

  const current = limit > 0 ? sortedPosts[limit - 1] : null
  const currentDirect = current
    ? new Set([current.author, ...targetsOfPost(current, false, membersMap, allNames).direct])
    : new Set()

  const visibleNodes = hideInactive
    ? allNodes.filter((n) => currentDirect.has(n.id) || (active.has(n.id) && n.member?.state !== 'killed'))
    : allNodes

  const { pos, height } = computeMentionLayout(visibleNodes, width)
  const curTargets = current
    ? (() => {
        const { direct, viaAll } = targetsOfPost(current, expandAll, membersMap, allNames)
        return new Set([...direct, ...viaAll])
      })()
    : new Set()

  let maxCount = 1
  for (const [k, e] of edgesMap) {
    const [from, to] = k.split('>')
    if (pos.has(from) && pos.has(to)) {
      maxCount = Math.max(maxCount, e.direct + e.viaAll)
    }
  }

  const edges = []
  for (const [k, e] of edgesMap) {
    const [from, to] = k.split('>')
    const a = pos.get(from)
    const b = pos.get(to)
    if (!a || !b) continue
    const total = e.direct + e.viaAll
    const geom = computeEdgeGeom(a, b)
    const isCur = Boolean(current && from === current.author && curTargets.has(to))
    edges.push({
      key: k,
      from,
      to,
      direct: e.direct,
      viaAll: e.viaAll,
      total,
      strokeWidth: 1 + (3 * total) / maxCount,
      viaAllOnly: e.direct === 0 && e.viaAll > 0,
      isCur,
      ...geom,
    })
  }

  return {
    width: Math.max(300, Number(width) || 460),
    height,
    nodes: visibleNodes.map((n) => {
      const p = pos.get(n.id)
      const isHot = Boolean(current && (n.id === current.author || curTargets.has(n.id)))
      return {
        ...n,
        pos: p,
        isActive: !replaying || active.has(n.id),
        isHot,
        unaddressedCount: unaddressed.get(n.id) || 0,
        broadcastCount: expandAll ? 0 : (broadcasts.get(n.id) || 0),
      }
    }),
    edges,
    current,
    curTargets,
    replaying,
    upto: limit,
    totalPosts: sortedPosts.length,
  }
}

/* ---------- Hive Map Axial Geometry & State Synthesis ---------- */

function hiveSlots(n) {
  if (n < 1) return []
  if (n < 6) return HV_FEW[n].map((k) => HV_RING[k])
  const out = []
  const dirs = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]]
  for (let k = 1; out.length < n; k += 1) {
    let q = 0
    let r = -k
    for (const [dq, dr] of dirs) {
      for (let j = 0; j < k; j += 1) {
        out.push([q, r])
        q += dq
        r += dr
      }
    }
  }
  return out.slice(0, n)
}

function hexPath(x, y, r, startDeg = 0) {
  let d = ''
  for (let k = 0; k < 6; k += 1) {
    const a = ((startDeg + 60 * k) * Math.PI) / 180
    d += `${k ? 'L' : 'M'}${(x + r * Math.cos(a)).toFixed(1)} ${(y + r * Math.sin(a)).toFixed(1)}`
  }
  return `${d}Z`
}

function wrapLines(text, maxChars) {
  const out = []
  let cur = ''
  const raw = String(text || '')
  const words = /\s/.test(raw) ? raw.split(/\s+/) : [...raw]
  const sep = /\s/.test(raw) ? ' ' : ''
  for (const w of words) {
    const candidate = cur ? `${cur}${sep}${w}` : w
    if (cur && candidate.length > maxChars) {
      out.push(cur)
      cur = w
    } else {
      cur = candidate
    }
  }
  if (cur) out.push(cur)
  if (out.length > 2) {
    out.length = 2
    out[1] = `${out[1].slice(0, Math.max(1, maxChars - 1))}…`
  }
  return out
}

function clipText(text, maxChars) {
  const s = String(text || '')
  return s.length > maxChars ? `${s.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…` : s
}

function synthesizeHiveStates(swarm, posts, seq, nowMs) {
  const membersMap = swarm?.members || {}
  const names = Object.keys(membersMap)
  const sortedPosts = resolveReplayPosts(posts)
  const out = {}

  if (seq === null) {
    for (const n of names) {
      const m = membersMap[n]
      let st = 'idle'
      const who = null
      if (m.state === 'killed') st = 'retired'
      else if (swarm.done) st = m.role === 'coordinator' ? 'idle' : 'done'
      else if (m.state === 'working') st = 'working'
      else if (m.state === 'waiting') st = 'wait'
      else if (m.state === 'stopped') st = 'idle'
      out[n] = { st, who }
    }
    const lastPost = sortedPosts[sortedPosts.length - 1] || null
    const fresh = lastPost && (nowMs - (lastPost.ts || 0) < 90_000)
    return {
      states: out,
      beam: fresh ? lastPost : null,
      replayDoneSet: null,
    }
  }

  let idx = -1
  while (idx + 1 < sortedPosts.length && sortedPosts[idx + 1].seq <= seq) {
    idx += 1
  }
  const finalPostByAuthor = {}
  const donePostByAuthor = {}
  for (let k = 0; k < sortedPosts.length; k += 1) {
    const p = sortedPosts[k]
    finalPostByAuthor[p.author] = k
    if (/\[done\]/i.test(p.body)) {
      donePostByAuthor[p.author] = k
    }
  }

  const lastPost = {}
  const lastMention = {}
  const born = { coordinator: true }
  const targetsOf = (p) => (p.mentions || []).filter((x) => x && x !== 'all' && x !== p.author)

  for (let k = 0; k <= idx; k += 1) {
    const p = sortedPosts[k]
    born[p.author] = true
    lastPost[p.author] = k
    for (const t of targetsOf(p)) {
      born[t] = true
      lastMention[t] = k
    }
  }

  const refNow = idx >= 0 ? (sortedPosts[idx].ts || nowMs) : 0
  const doneSet = new Set()

  for (const n of names) {
    const m = membersMap[n]
    const lp = lastPost[n] ?? -1
    const li = lastMention[n] ?? -1
    let st = 'idle'
    let who = null

    if (!born[n]) {
      st = 'unborn'
    } else if (m.state === 'killed' && finalPostByAuthor[n] !== undefined && idx >= finalPostByAuthor[n]) {
      st = 'retired'
    } else if (donePostByAuthor[n] !== undefined && donePostByAuthor[n] <= idx && n !== 'coordinator') {
      st = 'done'
      doneSet.add(n)
    } else if (li > lp && (refNow - (sortedPosts[li]?.ts || 0)) < HV_BUSY_MS) {
      st = 'working'
      who = sortedPosts[li].author
    } else if (
      lp >= 0
      && HV_ASK_RE.test(sortedPosts[lp].body)
      && targetsOf(sortedPosts[lp]).length > 0
      && (refNow - (sortedPosts[lp].ts || 0)) < HV_ASK_MS
      && (lastPost[targetsOf(sortedPosts[lp])[0]] ?? -1) <= lp
    ) {
      st = 'wait'
      who = targetsOf(sortedPosts[lp])[0]
    } else if (lp >= 0 && idx - lp < 3 && (refNow - (sortedPosts[lp].ts || 0)) < 4 * 60 * 1000) {
      st = 'working'
    } else if (lp >= 0 && m.state === 'waiting') {
      st = 'wait'
    }

    if (m.state === 'killed' && st === 'retired') doneSet.add(n)
    out[n] = { st, who: who === n ? null : who }
  }

  return {
    states: out,
    beam: idx >= 0 ? sortedPosts[idx] : null,
    replayDoneSet: doneSet,
  }
}

export function buildHiveMapModel(swarm, posts, {
  seq = null,
  zoom = 1,
  width = 440,
  selectedCellId = null,
  nowMs = Date.now(),
  t = (k) => k,
} = {}) {
  const membersMap = swarm?.members || {}
  const workers = Object.values(membersMap).filter((m) => m.role !== 'coordinator')
  const { states, beam, replayDoneSet } = synthesizeHiveStates(swarm, posts, seq, nowMs)

  const isWorkerDone = (name) => {
    const st = states[name]?.st
    if (replayDoneSet) return st === 'done' || st === 'retired' || replayDoneSet.has(name)
    return st === 'done' || st === 'retired'
  }

  const cells = []
  const planThreads = Array.isArray(swarm?.plan?.threads) ? swarm.plan.threads : []
  const memberSet = new Set(workers.map((w) => w.name))

  if (planThreads.length > 0) {
    const homed = new Set()
    for (const th of planThreads) {
      const bees = (th.tasks || []).filter((n) => memberSet.has(n))
      for (const n of bees) homed.add(n)
      const done = bees.filter(isWorkerDone).length
      cells.push({
        id: th.id || th.title,
        title: th.title || th.id || t('threads.title'),
        goal: th.goal || '',
        bees,
        total: bees.length,
        done,
      })
    }
    const rest = workers.map((w) => w.name).filter((n) => !homed.has(n))
    if (rest.length > 0) {
      cells.push({
        id: '_other',
        title: t('graph.hive.otherThread'),
        goal: '',
        bees: rest,
        total: rest.length,
        done: rest.filter(isWorkerDone).length,
      })
    }
  } else {
    const nonMainChannels = (swarm?.channels || []).filter((c) => c !== 'main')
    if (nonMainChannels.length > 0) {
      const homed = new Set()
      for (const ch of nonMainChannels) {
        const bees = workers
          .filter((w) => (w.channels || []).includes(ch) && !homed.has(w.name))
          .map((w) => w.name)
        if (bees.length === 0) continue
        for (const n of bees) homed.add(n)
        cells.push({
          id: `ch:${ch}`,
          title: `#${ch}`,
          goal: '',
          bees,
          total: bees.length,
          done: bees.filter(isWorkerDone).length,
        })
      }
      const rest = workers.map((w) => w.name).filter((n) => !homed.has(n))
      if (rest.length > 0) {
        cells.push({
          id: '_main',
          title: '#main',
          goal: '',
          bees: rest,
          total: rest.length,
          done: rest.filter(isWorkerDone).length,
        })
      }
    } else {
      const buckets = [
        ['working', t('status.working'), (n) => states[n]?.st === 'working'],
        ['wait', t('status.waiting'), (n) => states[n]?.st === 'wait' || states[n]?.st === 'issue'],
        ['idle', t('status.stopped'), (n) => states[n]?.st === 'idle'],
        ['done', t('status.done'), isWorkerDone],
      ]
      for (const [id, title, pred] of buckets) {
        const bees = workers.map((w) => w.name).filter(pred)
        if (bees.length > 0) {
          cells.push({
            id: `_${id}`,
            title,
            goal: '',
            bees,
            total: bees.length,
            done: id === 'done' ? bees.length : 0,
            countLabel: `${bees.length}`,
          })
        }
      }
    }
  }

  const slots = hiveSlots(cells.length)
  const ux = (q) => 1.5 * q
  const uy = (q, r) => 2 * SQRT3_HALF * (r + q / 2)
  const xs = [0, ...slots.map(([q]) => ux(q))]
  const ys = [0, ...slots.map(([q, r]) => uy(q, r))]
  const spanX = Math.max(...xs) - Math.min(...xs) + 2
  const spanY = Math.max(...ys) - Math.min(...ys) + 2 * SQRT3_HALF

  const W = Math.max(260, Number(width) || 440)
  const fit = (W - 12) / spanX
  const gap = fit < 44 ? 3 : 7
  const rFit = clamp(fit - gap / 2, 24, 96)
  const zMax = Math.max(1, 96 / rFit)
  const effectiveZoom = clamp(zoom, 1, zMax)
  const R = Math.min(96, rFit * effectiveZoom)
  const G = R + gap / 2
  const mode = R >= 70 ? 'full' : R >= 40 ? 'mid' : 'tiny'
  const CW = Math.max(W, Math.ceil(spanX * G + 12))
  const ox = CW / 2 - ((Math.max(...xs) + Math.min(...xs)) / 2) * G
  const oy = 6 + SQRT3_HALF * R - Math.min(...ys) * G
  const CH = Math.ceil(spanY * G + 12)

  const cellAgg = (c) => {
    const list = c.bees.map((n) => states[n]?.st)
    if (list.includes('issue')) return 'bad'
    if (list.includes('wait')) return 'warn'
    if (list.includes('working')) return 'busy'
    return ''
  }

  const allDone = workers.filter(isWorkerDone).length
  const allTotal = Math.max(1, workers.length)
  const beePositions = {}
  const tucked = new Set()

  if (mode === 'full') {
    beePositions.coordinator = { x: ox, y: oy - R * 0.12, size: 'lg' }
  } else if (mode === 'mid') {
    beePositions.coordinator = { x: ox, y: oy - 6, size: 'md' }
  } else {
    beePositions.coordinator = { x: ox, y: oy, size: R >= 26 ? 'md' : 'sm' }
  }

  const hexCells = [
    {
      index: -1,
      id: '__coordinator__',
      x: ox,
      y: oy,
      path: hexPath(ox, oy, R, 0),
      progPath: hexPath(ox, oy, R - 2.5, -120),
      progress: workers.length > 0 ? allDone / allTotal : (swarm?.done ? 1 : 0.25),
      agg: mode === 'tiny' ? 'hub' : '',
      isSelected: selectedCellId === '__coordinator__',
      selPath: hexPath(ox, oy, R + 1.5, 0),
      titleLines: mode === 'full' ? [t('roster.role.coordinator')] : [],
      titleY: oy + R * 0.44,
      subText: mode !== 'tiny' ? `${allDone}/${workers.length}` : '',
      subY: mode === 'full' ? oy + R * 0.44 + 14 : oy + R * 0.56,
      overflowCount: 0,
      overflowX: 0,
      overflowY: 0,
      cellData: null,
    },
  ]

  cells.forEach((c, idx) => {
    const [q, r] = slots[idx]
    const x = ox + ux(q) * G
    const y = oy + uy(q, r) * G
    const agg = cellAgg(c)
    const progress = c.total > 0 ? c.done / c.total : 0

    const rank = (n) => ({ issue: 0, wait: 1, working: 2 }[states[n]?.st] ?? 3)
    const born = c.bees.filter((n) => states[n]?.st !== 'unborn').sort((a, b) => rank(a) - rank(b))
    for (const n of c.bees) {
      if (!born.includes(n)) beePositions[n] = { x, y, size: 'sm' }
    }

    let titleLines = []
    let titleY = y
    let subText = ''
    let subY = y
    let overflowCount = 0
    let overflowX = 0
    let overflowY = 0

    if (mode === 'tiny') {
      const pick = R >= 18
        && (c.bees.find((n) => states[n]?.st === 'issue')
          || c.bees.find((n) => states[n]?.st === 'wait')
          || c.bees.find((n) => states[n]?.st === 'working'))
      for (const n of c.bees) {
        if (n === pick) {
          beePositions[n] = { x, y, size: 'sm' }
        } else {
          beePositions[n] = { x, y, size: 'sm', cell: true }
          tucked.add(n)
        }
      }
    } else if (mode === 'mid') {
      titleY = y - SQRT3_HALF * R + 14
      titleLines = [clipText(c.title, Math.max(5, Math.floor((R + 8) / 6.2)))]
      subText = c.countLabel ?? `${c.done}/${c.total}`
      subY = titleY + 12
      const show = born.length > 3 ? born.slice(0, 2) : born
      const by = y + R * 0.28
      show.forEach((n, j) => {
        const span = show.length - 1 + (show.length < born.length ? 1 : 0)
        beePositions[n] = { x: x + (j - span / 2) * 24, y: by, size: 'sm' }
      })
      if (show.length < born.length) {
        overflowCount = born.length - show.length
        overflowX = x + 22
        overflowY = by + 4
        for (const n of born.slice(show.length)) {
          beePositions[n] = { x: overflowX, y: overflowY, size: 'sm' }
          tucked.add(n)
        }
      }
    } else {
      titleLines = wrapLines(c.title, R >= 84 ? 14 : 11)
      titleY = y - SQRT3_HALF * R + (titleLines.length > 1 ? 18 : 23)
      subText = c.countLabel ?? `${c.done}/${c.total}`
      subY = titleY + titleLines.length * 13
      const per = clamp(Math.floor((1.6 * R) / 48), 2, 3)
      const cap = per * 2
      const show = born.length > cap ? born.slice(0, cap - 1) : born
      const sw = Math.min(54, (1.62 * R) / per)
      const rows = show.length > per ? [show.slice(0, per), show.slice(per)] : [show]
      const rg = 46
      const top = subY + 8
      const bot = y + SQRT3_HALF * R - 10
      const y0 = (top + bot) / 2 - ((rows.length - 1) * rg) / 2 - 4
      rows.forEach((rw, ri) => {
        rw.forEach((n, j) => {
          beePositions[n] = {
            x: x + (j - (rw.length - 1) / 2) * sw,
            y: y0 + ri * rg,
            size: 'md',
          }
        })
      })
      if (show.length < born.length) {
        const lr = rows[rows.length - 1]
        overflowCount = born.length - show.length
        overflowX = x + ((lr.length + 1) / 2) * sw - sw / 2 + 4
        overflowY = y0 + (rows.length - 1) * rg
        for (const n of born.slice(show.length)) {
          beePositions[n] = { x: overflowX, y: overflowY, size: 'sm' }
          tucked.add(n)
        }
      }
    }

    hexCells.push({
      index: idx,
      id: c.id,
      x,
      y,
      path: hexPath(x, y, R, 0),
      progPath: hexPath(x, y, R - 2.5, -120),
      progress,
      agg: mode === 'tiny' ? agg : '',
      isSelected: selectedCellId === c.id,
      selPath: hexPath(x, y, R + 1.5, 0),
      titleLines,
      titleY,
      subText,
      subY,
      overflowCount,
      overflowX,
      overflowY,
      cellData: c,
    })
  })

  const PAD = { lg: 34, md: 23, sm: 13 }
  const padOf = (p) => (p.cell ? R * 0.45 : PAD[p.size] || 18)
  const links = []
  const drawn = new Set()
  const addLink = (from, to, kind) => {
    const a = beePositions[from]
    const b = beePositions[to]
    if (!a || !b || states[from]?.st === 'unborn' || states[to]?.st === 'unborn') return
    const dx = b.x - a.x
    const dy = b.y - a.y
    const len = Math.hypot(dx, dy) || 1
    const pa = padOf(a)
    const pb = padOf(b)
    if (len < pa + pb + 6) return
    const dedup = `${kind}|${Math.round(a.x)},${Math.round(a.y)}|${Math.round(b.x)},${Math.round(b.y)}`
    if (drawn.has(dedup)) return
    drawn.add(dedup)
    const vx = dx / len
    const vy = dy / len
    const x1 = a.x + vx * pa
    const y1 = a.y + vy * pa
    const x2 = b.x - vx * pb
    const y2 = b.y - vy * pb
    const bend = Math.min(24, (len - pa - pb) * 0.2)
    const mx = (x1 + x2) / 2 - vy * bend
    const my = (y1 + y2) / 2 + vx * bend
    const short = len - pa - pb < 28
    const cut = kind === 'wait' && !short ? 9 : 0
    const hl = Math.hypot(x2 - mx, y2 - my) || 1
    const ex = x2 - ((x2 - mx) / hl) * cut
    const ey = y2 - ((y2 - my) / hl) * cut
    const d = `M${x1.toFixed(1)} ${y1.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`
    const arrowDirX = short ? x1 : mx
    const arrowDirY = short ? y1 : my
    const al = Math.hypot(x2 - arrowDirX, y2 - arrowDirY) || 1
    const tx = (x2 - arrowDirX) / al
    const ty = (y2 - arrowDirY) / al
    const bx = x2 - tx * 9
    const by = y2 - ty * 9
    const arrowPath = kind === 'wait'
      ? `M${x2.toFixed(1)} ${y2.toFixed(1)}L${(bx - ty * 3.6).toFixed(1)} ${(by + tx * 3.6).toFixed(1)}L${(bx + ty * 3.6).toFixed(1)} ${(by - tx * 3.6).toFixed(1)}Z`
      : null
    links.push({
      key: `${kind}:${from}->${to}`,
      kind,
      d,
      x2,
      y2,
      short,
      arrowPath,
    })
  }

  for (const [name, s] of Object.entries(states)) {
    if (s.st === 'wait' && s.who) addLink(name, s.who, 'wait')
  }
  if (beam && membersMap[beam.author]) {
    const beamTargets = (beam.mentions || []).filter((x) => x && x !== 'all' && x !== beam.author)
    if (beam.all) {
      for (const n of Object.keys(membersMap)) {
        if (n !== beam.author) addLink(beam.author, n, 'beam')
      }
    } else {
      for (const target of beamTargets) addLink(beam.author, target, 'beam')
    }
  }

  const bees = []
  for (const [name, p] of Object.entries(beePositions)) {
    const m = membersMap[name]
    const stInfo = states[name]
    if (!m || !stInfo || tucked.has(name)) continue
    const sizeDims = p.size === 'lg' ? [66, 54] : p.size === 'md' ? [44, 36] : [22, 18]
    const spriteState = stInfo.st === 'working'
      ? 'working'
      : stInfo.st === 'wait'
        ? 'waiting'
        : stInfo.st === 'retired'
          ? 'killed'
          : 'stopped'
    bees.push({
      name,
      member: m,
      x: p.x,
      y: p.y,
      w: sizeDims[0],
      h: sizeDims[1],
      size: p.size,
      st: stInfo.st,
      who: stInfo.who,
      spriteState,
    })
  }

  const selectedCell = cells.find((c) => c.id === selectedCellId) || null

  return {
    width: CW,
    height: CH,
    mode,
    zoom: effectiveZoom,
    zMax,
    canZoom: zMax >= 1.15,
    showNames: R >= 84,
    hexCells,
    links,
    bees,
    selectedCell,
    states,
    beam,
  }
}

/* ---------- Interactive React Component ---------- */

export function SwarmGraph({ swarm, posts, onOpenChat, t, now }) {
  const [graphMode, setGraphMode] = useState('hive')
  const [expandAll, setExpandAll] = useState(false)
  const [hideInactive, setHideInactive] = useState(false)
  const [selectedCellId, setSelectedCellId] = useState(null)
  const [focusedMember, setFocusedMember] = useState(null)
  const [hiveZoom, setHiveZoom] = useState(1)

  // Shared Replay State (`replayIdx === null` means Live)
  const [replayIdx, setReplayIdx] = useState(null)
  const [playing, setPlaying] = useState(false)
  const [containerWidth, setContainerWidth] = useState(440)
  const stageHostRef = useRef(null)
  const arrowId = useId().replace(/:/g, '_')

  const replayPosts = useMemo(() => resolveReplayPosts(posts), [posts])
  const totalCount = replayPosts.length
  const isLive = replayIdx === null
  const shownUpto = isLive ? totalCount : clamp(replayIdx, 0, totalCount)
  const activePost = !isLive && shownUpto > 0 ? replayPosts[shownUpto - 1] : null

  // Measure available pane width responsively (no-op safely in Node VM).
  useEffect(() => {
    const el = stageHostRef.current
    if (!el) return undefined
    const measure = () => {
      const w = Math.floor(el.clientWidth || 0)
      if (w >= 120) setContainerWidth(w)
    }
    measure()
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure)
      ro.observe(el)
      return () => ro.disconnect()
    }
    return undefined
  }, [graphMode])

  // Auto-advance Replay playback cleanly inside useEffect.
  useEffect(() => {
    if (!playing) return undefined
    if (isLive || shownUpto >= totalCount) {
      setPlaying(false)
      return undefined
    }
    const timer = setTimeout(() => {
      setReplayIdx((prev) => {
        if (prev === null) return null
        const next = prev + 1
        if (next >= totalCount) {
          setPlaying(false)
          return totalCount
        }
        return next
      })
    }, 1150)
    return () => clearTimeout(timer)
  }, [playing, isLive, shownUpto, totalCount])

  const hiveModel = useMemo(
    () => buildHiveMapModel(swarm, replayPosts, {
      seq: isLive ? null : (activePost ? activePost.seq : 0),
      zoom: hiveZoom,
      width: containerWidth,
      selectedCellId,
      nowMs: now,
      t,
    }),
    [swarm, replayPosts, isLive, activePost, hiveZoom, containerWidth, selectedCellId, now, t],
  )

  const mentionModel = useMemo(
    () => buildMentionGraphModel(swarm, replayPosts, {
      upto: isLive ? null : shownUpto,
      replaying: !isLive,
      expandAll,
      hideInactive,
      width: containerWidth,
    }),
    [swarm, replayPosts, isLive, shownUpto, expandAll, hideInactive, containerWidth],
  )

  const handleBeeClick = useCallback((memberName) => {
    const member = swarm?.members?.[memberName]
    setFocusedMember(memberName)
    if (member && member.role !== 'coordinator' && member.sessionId && member.sessionId !== swarm?.rootSessionId) {
      onOpenChat?.(member)
    }
  }, [swarm, onOpenChat])

  const seekReplay = (nextIdx) => {
    setPlaying(false)
    setReplayIdx(clamp(nextIdx, 0, totalCount))
  }

  const togglePlay = () => {
    if (totalCount === 0) return
    if (playing) {
      setPlaying(false)
      return
    }
    if (isLive || shownUpto >= totalCount) {
      setReplayIdx(0)
    }
    setPlaying(true)
  }

  const enterLive = () => {
    setPlaying(false)
    setReplayIdx(null)
  }

  const firstTs = replayPosts.length > 0 ? replayPosts[0].ts : 0
  const lastTs = replayPosts.length > 0 ? replayPosts[replayPosts.length - 1].ts : 0

  const focusedStats = useMemo(() => {
    if (!focusedMember) return null
    const member = swarm?.members?.[focusedMember]
    const relatedEdges = mentionModel.edges.filter((e) => e.from === focusedMember || e.to === focusedMember)
    return { member, name: focusedMember, relatedEdges }
  }, [focusedMember, swarm, mentionModel.edges])

  return (
    <div className="dsh-swarm-body dsh-swarm-graph-pane" ref={stageHostRef}>
      {/* Sub-mode switcher + Toolbar */}
      <div className="dsh-swarm-graph-bar">
        <div className="dsh-swarm-graph-modes" role="tablist" aria-label={t('nav.graph')}>
          <button
            type="button"
            role="tab"
            aria-selected={graphMode === 'hive'}
            className={`dsh-swarm-chip-btn ${graphMode === 'hive' ? 'is-active' : ''}`}
            onClick={() => setGraphMode('hive')}
          >
            {t('graph.mode.hive')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={graphMode === 'mentions'}
            className={`dsh-swarm-chip-btn ${graphMode === 'mentions' ? 'is-active' : ''}`}
            onClick={() => setGraphMode('mentions')}
          >
            {t('graph.mode.mentions')}
          </button>
        </div>

        <div className="dsh-swarm-graph-tools">
          {graphMode === 'hive' ? (
            <>
              <button
                type="button"
                className="dsh-swarm-btn is-sm"
                disabled={hiveModel.zoom <= 1.01}
                title={t('graph.zoomOut')}
                aria-label={t('graph.zoomOut')}
                onClick={() => setHiveZoom((z) => Math.max(1, z / 1.4))}
              >
                -
              </button>
              <button
                type="button"
                className="dsh-swarm-btn is-sm"
                disabled={!hiveModel.canZoom || hiveModel.zoom >= hiveModel.zMax - 0.01}
                title={t('graph.zoomIn')}
                aria-label={t('graph.zoomIn')}
                onClick={() => setHiveZoom((z) => Math.min(hiveModel.zMax, z * 1.4))}
              >
                +
              </button>
              <button
                type="button"
                className="dsh-swarm-btn is-sm"
                disabled={hiveModel.zoom <= 1.01}
                onClick={() => setHiveZoom(1)}
              >
                {t('graph.zoomFit')}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className={`dsh-swarm-chip-btn is-sm ${expandAll ? 'is-active' : ''}`}
                aria-pressed={expandAll}
                onClick={() => setExpandAll((v) => !v)}
              >
                {t('graph.expandAll')}
              </button>
              <button
                type="button"
                className={`dsh-swarm-chip-btn is-sm ${hideInactive ? 'is-active' : ''}`}
                aria-pressed={hideInactive}
                onClick={() => setHideInactive((v) => !v)}
              >
                {t('graph.hideInactive')}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Mode 1: Hive Map */}
      {graphMode === 'hive' && (
        <div className="dsh-swarm-hive-wrap" data-swarm-graph-mode="hive">
          <div className={`dsh-swarm-hive-viewport ${hiveModel.zoom > 1.01 ? 'is-zoomed' : ''}`}>
            <div
              className="dsh-swarm-hive-stage"
              style={{ width: hiveModel.width, height: hiveModel.height }}
            >
              <svg
                className="dsh-swarm-hive-svg"
                viewBox={`0 0 ${hiveModel.width} ${hiveModel.height}`}
                role="img"
                aria-label={t('graph.mode.hive')}
              >
                {hiveModel.hexCells.map((cell) => (
                  <g key={cell.id}>
                    <path
                      className={[
                        'dsh-swarm-hive-cell',
                        cell.progress >= 1 && !cell.agg ? 'is-full' : '',
                        cell.agg ? `is-${cell.agg}` : '',
                        cell.isSelected ? 'is-selected' : '',
                      ].filter(Boolean).join(' ')}
                      d={cell.path}
                      onClick={() => setSelectedCellId((prev) => (prev === cell.id ? null : cell.id))}
                    >
                      <title>{cell.cellData ? `${cell.cellData.title} (${cell.cellData.done}/${cell.cellData.total})` : t('roster.role.coordinator')}</title>
                    </path>
                    {cell.progress > 0 && (
                      <path
                        className="dsh-swarm-hive-prog"
                        d={cell.progPath}
                        pathLength="1"
                        strokeDasharray={`${Math.min(1, cell.progress).toFixed(3)} 1`}
                      />
                    )}
                    {cell.isSelected && (
                      <path className="dsh-swarm-hive-selring" d={cell.selPath} />
                    )}
                    {cell.titleLines.map((line, idx) => (
                      <text
                        key={`${cell.id}-t-${idx}`}
                        className={`dsh-swarm-hive-title ${hiveModel.mode === 'mid' ? 'is-sm' : ''}`}
                        x={cell.x.toFixed(1)}
                        y={(cell.titleY + idx * 13).toFixed(1)}
                      >
                        {line}
                      </text>
                    ))}
                    {cell.subText && (
                      <text
                        className={`dsh-swarm-hive-sub ${hiveModel.mode === 'mid' ? 'is-sm' : ''}`}
                        x={cell.x.toFixed(1)}
                        y={cell.subY.toFixed(1)}
                      >
                        {cell.subText}
                      </text>
                    )}
                    {cell.overflowCount > 0 && (
                      <text
                        className="dsh-swarm-hive-sub is-sm"
                        x={cell.overflowX.toFixed(1)}
                        y={cell.overflowY.toFixed(1)}
                      >
                        +{cell.overflowCount}
                      </text>
                    )}
                  </g>
                ))}

                {hiveModel.links.map((ln) => (
                  <g key={ln.key}>
                    {!(ln.kind === 'wait' && ln.short) && (
                      <path
                        className={`dsh-swarm-hive-link is-${ln.kind}`}
                        d={ln.d}
                      />
                    )}
                    {ln.kind === 'beam' && (
                      <circle className="dsh-swarm-hive-beam-dot" r="2.8" cx={ln.x2} cy={ln.y2} />
                    )}
                    {ln.arrowPath && (
                      <path className="dsh-swarm-hive-arrow" d={ln.arrowPath} />
                    )}
                  </g>
                ))}
              </svg>

              <div className={`dsh-swarm-hive-bees ${hiveModel.showNames ? 'is-names' : ''}`}>
                {hiveModel.bees.map((b) => (
                  <button
                    key={b.name}
                    type="button"
                    className={`dsh-swarm-hive-bee is-${b.st}`}
                    style={{
                      transform: `translate(${Math.round(b.x - b.w / 2)}px, ${Math.round(b.y - b.h / 2)}px)`,
                    }}
                    title={`@${b.name}`}
                    aria-label={`@${b.name}`}
                    onClick={() => handleBeeClick(b.name)}
                  >
                    <BeeSprite
                      name={b.name}
                      role={b.member.role}
                      state={b.spriteState}
                      size={b.size}
                    />
                    <i className={`dsh-swarm-hive-dot is-${b.st}`} aria-hidden="true" />
                    <span className="dsh-swarm-hive-nm">{b.name}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="dsh-swarm-graph-legend">
            <span><i className="dsh-swarm-leg-line is-done" />{t('graph.legend.done')}</span>
            <span><i className="dsh-swarm-leg-line is-beam" />{t('graph.legend.beam')}</span>
            <span><i className="dsh-swarm-leg-line is-wait" />{t('graph.legend.wait')}</span>
            <span><i className="dsh-swarm-dot working" />{t('status.working')}</span>
            <span><i className="dsh-swarm-dot waiting" />{t('status.waiting')}</span>
            <span><i className="dsh-swarm-dot stopped" />{t('status.stopped')}</span>
          </div>

          {hiveModel.selectedCell && (
            <div className="dsh-swarm-hive-card">
              <div className="dsh-swarm-hive-card-head">
                <div>
                  <div className="dsh-swarm-thread-title">{hiveModel.selectedCell.title}</div>
                  {hiveModel.selectedCell.goal && (
                    <div className="dsh-swarm-thread-goal">{hiveModel.selectedCell.goal}</div>
                  )}
                </div>
                <button
                  type="button"
                  className="dsh-swarm-btn is-sm"
                  onClick={() => setSelectedCellId(null)}
                >
                  {t('timeline.close')}
                </button>
              </div>
              {hiveModel.selectedCell.bees.length === 0 ? (
                <p className="dsh-swarm-empty-sub">{t('roster.empty')}</p>
              ) : (
                <div className="dsh-swarm-thread-tasks">
                  {hiveModel.selectedCell.bees.map((name) => {
                    const m = swarm?.members?.[name]
                    if (!m) return null
                    const canOpen = m.role !== 'coordinator' && m.sessionId && m.sessionId !== swarm?.rootSessionId
                    return (
                      <button
                        key={name}
                        type="button"
                        className={`dsh-swarm-member-chip ${canOpen ? 'is-clickable' : ''}`}
                        onClick={() => handleBeeClick(name)}
                      >
                        <span className="dsh-swarm-member-chip-left">
                          <BeeSprite name={m.name} role={m.role} state={m.state} landed size="sm" />
                          <span className="dsh-swarm-member-chip-name">@{m.name}</span>
                          <span className="dsh-swarm-member-chip-task">
                            {swarm?.plan?.tasks?.[m.name] || m.briefPreview || t(`status.${m.state}`)}
                          </span>
                        </span>
                        {canOpen && <span className="dsh-swarm-member-chip-arrow">↗</span>}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Mode 2: Mention Relationship Graph */}
      {graphMode === 'mentions' && (
        <div className="dsh-swarm-mention-wrap" data-swarm-graph-mode="mentions">
          {mentionModel.nodes.length === 0 ? (
            <div className="dsh-swarm-empty-wrap">
              <p className="dsh-swarm-empty-sub is-centered">{t('graph.empty')}</p>
            </div>
          ) : (
            <svg
              className="dsh-swarm-mention-svg"
              viewBox={`0 0 ${mentionModel.width} ${mentionModel.height}`}
              style={{ height: mentionModel.height }}
              role="img"
              aria-label={t('graph.mode.mentions')}
            >
              <defs>
                <marker
                  id={arrowId}
                  viewBox="0 0 10 10"
                  refX="8.5"
                  refY="5"
                  markerUnits="userSpaceOnUse"
                  markerWidth="8"
                  markerHeight="8"
                  orient="auto-start-reverse"
                >
                  <path className="dsh-swarm-g-arrowhead" d="M1,1.2 L9,5 L1,8.8 Q2.6,5 1,1.2 z" />
                </marker>
              </defs>

              {mentionModel.edges.map((e) => {
                const dimByFocus = focusedMember && e.from !== focusedMember && e.to !== focusedMember
                return (
                  <g key={e.key}>
                    <path
                      className={[
                        'dsh-swarm-g-edge',
                        e.viaAllOnly ? 'is-via-all' : '',
                        e.isCur ? 'is-cur' : '',
                        mentionModel.replaying && !e.isCur ? 'is-past' : '',
                        dimByFocus ? 'is-dim' : '',
                      ].filter(Boolean).join(' ')}
                      d={e.d}
                      strokeWidth={e.strokeWidth.toFixed(2)}
                      markerEnd={`url(#${arrowId})`}
                    >
                      <title>{`${e.from} → ${e.to}: ${e.direct}${e.viaAll ? ` (+${e.viaAll} @all)` : ''}`}</title>
                    </path>
                    {e.total > 1 && (
                      <text className="dsh-swarm-g-count" x={e.mx.toFixed(1)} y={(e.my + 3).toFixed(1)} textAnchor="middle">
                        {e.total}
                      </text>
                    )}
                    {e.isCur && (
                      <circle className="dsh-swarm-g-msg-dot" r="4.2" cx={e.end.x} cy={e.end.y} />
                    )}
                  </g>
                )
              })}

              {mentionModel.nodes.map((n) => {
                const p = n.pos
                const m = n.member
                const st = m?.state || ''
                const beeUri = getBeeDataUri(n.id, st === 'working' ? 'working' : 'waiting', 0, m?.role)
                const beeX = p.x - p.w / 2 + 8
                const dotX = beeX + 22
                const dotY = p.y - 7
                const labelX = beeX + 28
                const maxChars = Math.max(4, Math.floor((p.x + p.w / 2 - 10 - labelX) / 6.8))
                const label = clipText(n.id, maxChars)
                const bw = 30 + 6 * String(n.broadcastCount).length
                const nodeCls = [
                  'dsh-swarm-g-node',
                  !n.isActive ? 'is-inactive' : '',
                  n.isHot ? 'is-hot' : '',
                  st === 'killed' ? 'is-killed' : '',
                  focusedMember === n.id ? 'is-focused' : '',
                ].filter(Boolean).join(' ')
                return (
                  <g
                    key={n.id}
                    className={nodeCls}
                    onClick={() => handleBeeClick(n.id)}
                  >
                    <title>
                      {`@${n.id}${m?.model ? ` · ${m.model}` : ''}${st ? ` · ${t(`status.${st}`)}` : ''}`}
                    </title>
                    {n.unaddressedCount > 0 && (
                      <rect
                        className="dsh-swarm-g-ring"
                        x={p.x - p.w / 2 - 4}
                        y={p.y - p.h / 2 - 4}
                        width={p.w + 8}
                        height={p.h + 8}
                        rx={p.h / 2 + 4}
                      />
                    )}
                    <rect
                      className="dsh-swarm-g-node-box"
                      x={p.x - p.w / 2}
                      y={p.y - p.h / 2}
                      width={p.w}
                      height={p.h}
                      rx={p.h / 2}
                    />
                    <image
                      href={beeUri}
                      x={beeX}
                      y={p.y - 9}
                      width="22"
                      height="18"
                    />
                    {st && (
                      <circle className={`dsh-swarm-g-status is-${st}`} cx={dotX} cy={dotY} r="3" />
                    )}
                    <text className="dsh-swarm-g-label" x={labelX} y={p.y + 4}>
                      {label}
                    </text>
                    {n.broadcastCount > 0 && (
                      <g className="dsh-swarm-g-bcast">
                        <rect
                          x={p.x + p.w / 2 - bw + 6}
                          y={p.y - p.h / 2 - 7}
                          width={bw}
                          height="14"
                          rx="7"
                        />
                        <text
                          x={p.x + p.w / 2 - bw / 2 + 6}
                          y={p.y - p.h / 2 + 3}
                          textAnchor="middle"
                        >
                          @all {n.broadcastCount}
                        </text>
                      </g>
                    )}
                  </g>
                )
              })}
            </svg>
          )}

          {focusedStats && (
            <div className="dsh-swarm-hive-card">
              <div className="dsh-swarm-hive-card-head">
                <div className="dsh-swarm-member-chip-left">
                  <BeeSprite
                    name={focusedStats.name}
                    role={focusedStats.member?.role}
                    state={focusedStats.member?.state || 'waiting'}
                    landed
                    size="sm"
                  />
                  <span className="dsh-swarm-thread-title">@{focusedStats.name}</span>
                  <span className="dsh-swarm-member-seq">
                    {t('graph.focusEdges', { count: focusedStats.relatedEdges.length })}
                  </span>
                </div>
                <button type="button" className="dsh-swarm-btn is-sm" onClick={() => setFocusedMember(null)}>
                  {t('timeline.close')}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Shared Bottom Replay Bar */}
      <div className="dsh-swarm-replay" data-swarm-replay-bar>
        <div className="dsh-swarm-replay-controls">
          <button
            type="button"
            className="dsh-swarm-btn is-sm"
            disabled={totalCount === 0 || (!isLive && shownUpto === 0)}
            title={t('graph.replay.start')}
            aria-label={t('graph.replay.start')}
            onClick={() => seekReplay(0)}
          >
            |&lt;&lt;
          </button>
          <button
            type="button"
            className="dsh-swarm-btn is-sm"
            disabled={totalCount === 0 || shownUpto <= 0}
            title={t('graph.replay.prev')}
            aria-label={t('graph.replay.prev')}
            onClick={() => seekReplay(shownUpto - 1)}
          >
            &lt;
          </button>
          <button
            type="button"
            className="dsh-swarm-btn is-sm is-primary"
            disabled={totalCount === 0}
            title={playing ? t('graph.replay.pause') : t('graph.replay.play')}
            aria-label={playing ? t('graph.replay.pause') : t('graph.replay.play')}
            onClick={togglePlay}
          >
            {playing ? '⏸' : '▶'}
          </button>
          <button
            type="button"
            className="dsh-swarm-btn is-sm"
            disabled={totalCount === 0 || isLive || shownUpto >= totalCount}
            title={t('graph.replay.next')}
            aria-label={t('graph.replay.next')}
            onClick={() => seekReplay(shownUpto + 1)}
          >
            &gt;
          </button>

          <input
            type="range"
            className="dsh-swarm-replay-slider"
            min={0}
            max={Math.max(1, totalCount)}
            value={shownUpto}
            disabled={totalCount === 0}
            aria-label={t('graph.replay.scrubber')}
            onChange={(e) => seekReplay(Number(e.target.value))}
          />

          <button
            type="button"
            className={`dsh-swarm-chip-btn is-sm ${isLive ? 'is-active' : ''}`}
            aria-pressed={isLive}
            onClick={enterLive}
          >
            {t('graph.replay.live')}
          </button>
        </div>

        <div className="dsh-swarm-replay-meta">
          {isLive
            ? t('graph.replay.summaryLive', {
                count: totalCount,
                duration: totalCount > 1 && lastTs > firstTs ? ` · ${formatDuration(lastTs - firstTs)}` : '',
              })
            : t('graph.replay.summaryStep', {
                step: shownUpto,
                total: totalCount,
                seq: activePost ? ` · #${activePost.seq}` : '',
                time: activePost?.ts ? ` · ${formatClock(activePost.ts)}` : '',
              })}
        </div>

        {activePost && (
          <div className="dsh-swarm-replay-caption">
            <div className="dsh-swarm-post-head">
              <span className="dsh-swarm-post-author-wrap">
                {activePost.author === 'user' || activePost.author === 'system' ? (
                  <SwarmAuthorBadge kind={activePost.author} />
                ) : (
                  <BeeSprite
                    name={activePost.author}
                    role={swarm?.members?.[activePost.author]?.role}
                    state="waiting"
                    landed
                    size="sm"
                  />
                )}
                <span className="dsh-swarm-post-author">@{activePost.author}</span>
                <span className="dsh-swarm-post-seq">#{activePost.seq}</span>
                <span className="dsh-swarm-tag is-channel">#{activePost.channel}</span>
              </span>
              <span className="dsh-swarm-post-time">{formatClock(activePost.ts)}</span>
            </div>
            <div className="dsh-swarm-post-body">{activePost.body}</div>
          </div>
        )}
      </div>
    </div>
  )
}
