import React, { useMemo } from 'react'

/**
 * Procedural 22x18 pixel-art bee sprite renderer ported from Antigravity Swarm UI.
 * Emits crisp integer-scaled SVG pixel grids + cacheable SVG data URIs so sprites
 * render identically across DSH WebGL/DOM views, SVG graphs, and Node VM tests.
 */

const GRID_W = 22
const GRID_H = 18
const COORDINATOR_HUE = 46
const WORKER_HUES = [12, 150, 262, 330, 196, 228, 96, 28, 290, 175, 350, 60]
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]]

const SIZE_DIMS = {
  sm: { width: 22, height: 18 },
  md: { width: 44, height: 36 },
  lg: { width: 66, height: 54 },
}

function hashName(str) {
  let acc = 7
  for (const ch of String(str || '')) {
    acc = (acc * 31 + ch.charCodeAt(0)) >>> 0
  }
  return acc
}

function isCoordinator(name, role) {
  return role === 'coordinator' || name === 'coordinator'
}

export function getBeeHue(name, role) {
  if (isCoordinator(name, role)) return COORDINATOR_HUE
  return WORKER_HUES[hashName(String(name || '')) % WORKER_HUES.length]
}

function hsl2hex(h, s, l) {
  const hue = ((h % 360) + 360) % 360
  const sat = s / 100
  const lit = l / 100
  const k = (n) => (n + hue / 30) % 12
  const a = sat * Math.min(lit, 1 - lit)
  const f = (n) => lit - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return `#${[f(0), f(8), f(4)]
    .map((x) => Math.round(x * 255).toString(16).padStart(2, '0'))
    .join('')}`
}

function shiftHue(h, target, amt) {
  const d = ((target - h + 540) % 360) - 180
  return h + d * amt
}

function buildRamp(hue) {
  return {
    spec: hsl2hex(shiftHue(hue, 55, 0.28), 96, 90),
    hi: hsl2hex(shiftHue(hue, 55, 0.18), 90, 74),
    mid: hsl2hex(hue, 78, 60),
    sh: hsl2hex(shiftHue(hue, 265, 0.22), 58, 44),
    ol: hsl2hex(shiftHue(hue, 265, 0.35), 42, 19),
    skh: hsl2hex(shiftHue(hue, 265, 0.15), 20, 30),
    sk: hsl2hex(shiftHue(hue, 265, 0.3), 24, 18),
    skd: hsl2hex(shiftHue(hue, 265, 0.45), 32, 10),
  }
}

export function getBeeAccentColor(name, role) {
  return hsl2hex(getBeeHue(name, role), 78, 60)
}

function rowsSpec(spec) {
  const pts = []
  for (const [y, x0, x1] of spec) {
    for (let x = x0; x <= x1; x += 1) pts.push([x, y])
  }
  return pts
}

function normalizeSpriteMode(state, landedOverride = false) {
  if (landedOverride || state === 'waiting' || state === 'stopped' || state === 'killed' || state === 'parked' || state === 'landed') {
    const asleep = !landedOverride && (state === 'waiting' || state === 'stopped' || state === 'parked')
    return { landed: true, asleep }
  }
  return { landed: false, asleep: false }
}

const pixelGridCache = new Map()
const dataUriCache = new Map()

/**
 * Compute cached 22x18 pixel list `{ x, y, fill }` matching AGY's Lambertian bee renderer.
 */
export function buildBeePixels(name, state = 'working', frame = 0, role = undefined, landedOverride = false) {
  const hue = getBeeHue(name, role)
  const queen = isCoordinator(name, role)
  const { landed, asleep } = normalizeSpriteMode(state, landedOverride)
  const f = landed ? 0 : (frame ? 1 : 0)
  const cacheKey = `${hue}|${queen ? 1 : 0}|${landed ? 1 : 0}|${asleep ? 1 : 0}|${f}`

  const cached = pixelGridCache.get(cacheKey)
  if (cached) return cached

  if (pixelGridCache.size > 512) pixelGridCache.clear()

  const grid = new Map()
  const put = (x, y, fill) => {
    if (x < 0 || y < 0 || x >= GRID_W || y >= GRID_H) return
    grid.set(`${x},${y}`, { x, y, fill })
  }

  const R = buildRamp(hue)
  const cx = 11
  const cy = 10.5
  const rx = 7.3
  const ry = 4.8
  const inside = (x, y) => {
    const nx = (x + 0.5 - cx) / rx
    const ny = (y + 0.5 - cy) / ry
    return nx * nx + ny * ny <= 1
  }

  let L = [-0.42, -0.62, 0.66]
  const Ln = Math.hypot(...L)
  L = L.map((v) => v / Ln)

  const drawWing = (pts, glint) => {
    const set = new Set(pts.map((p) => `${p[0]},${p[1]}`))
    for (const [x, y] of pts) {
      const edge = N4.some(([dx, dy]) => !set.has(`${x + dx},${y + dy}`))
      put(x, y, edge ? 'rgba(140,160,192,0.9)' : 'rgba(255,255,255,0.72)')
    }
    if (glint) {
      const tl = pts
        .filter(([x, y]) => !N4.some(([dx, dy]) => !set.has(`${x + dx},${y + dy}`)))
        .sort((a, b) => (a[1] - b[1]) || (a[0] - b[0]))
      if (tl[0]) put(tl[0][0], tl[0][1], '#FFFFFF')
    }
  }

  let back = null
  let front
  if (landed) {
    front = rowsSpec([[5, 14, 17], [6, 13, 18]])
  } else if (f === 0) {
    back = rowsSpec([[1, 16, 17], [2, 16, 18], [3, 15, 18], [4, 15, 17], [5, 15, 16]])
    front = rowsSpec([[0, 13, 14], [1, 12, 15], [2, 11, 15], [3, 11, 14], [4, 11, 13], [5, 11, 12]])
  } else {
    back = rowsSpec([[3, 16, 18], [4, 15, 19], [5, 16, 18]])
    front = rowsSpec([[3, 13, 16], [4, 12, 17], [5, 12, 17], [6, 13, 15]])
  }

  if (back) drawWing(back, false)

  const stripe = (x, y) => {
    const ny = (y + 0.5 - cy) / ry
    const u = x + 0.5 + 1.15 * ny * ny
    return (u > 10.6 && u < 12.5) || (u > 14.3 && u < 16.1) || u > 17.9
  }

  for (let y = 0; y < GRID_H; y += 1) {
    for (let x = 0; x < GRID_W; x += 1) {
      if (!inside(x, y)) continue
      const nx = (x + 0.5 - cx) / rx
      const ny = (y + 0.5 - cy) / ry
      const rr = Math.min(1, nx * nx + ny * ny)
      const nz = Math.sqrt(1 - rr)
      const I = nx * L[0] + ny * L[1] + nz * L[2]
      put(
        x,
        y,
        stripe(x, y)
          ? (I > 0.8 ? R.skh : I > 0.3 ? R.sk : R.skd)
          : (I > 0.965 ? R.spec : I > 0.78 ? R.hi : I > 0.26 ? R.mid : R.sh),
      )
    }
  }

  for (let y = 0; y < GRID_H; y += 1) {
    for (let x = 0; x < GRID_W; x += 1) {
      if (inside(x, y)) continue
      const nbs = N4.filter(([dx, dy]) => inside(x + dx, y + dy))
      if (nbs.length === 0) continue
      const nx = (x + 0.5 - cx) / rx
      const ny = (y + 0.5 - cy) / ry
      const n = Math.hypot(nx, ny) || 1
      const d = (nx / n) * L[0] + (ny / n) * L[1]
      const nextToStripe = nbs.some(([dx, dy]) => stripe(x + dx, y + dy))
      put(x, y, d > 0.5 && !nextToStripe ? R.sh : R.ol)
    }
  }

  // Stinger
  put(19, 10, R.ol)
  put(20, 10, R.ol)

  // Eyes & rosy cheeks
  if (asleep) {
    put(6, 10, R.ol)
    put(7, 10, R.ol)
  } else {
    put(6, 9, '#FFFFFF')
    put(7, 9, R.skd)
    put(6, 10, R.skd)
    put(7, 10, R.skd)
  }
  put(5, 11, 'rgba(255,128,150,0.55)')
  put(4, 11, 'rgba(255,128,150,0.35)')

  // Royal crown (coordinator) or worker antennae
  if (queen) {
    const g1 = '#F7CE5B'
    const g2 = '#FFE9A6'
    const g3 = '#C98A2B'
    for (const [x, y] of [[5, 5], [6, 5], [7, 5], [8, 5], [9, 5]]) put(x, y, g1)
    put(5, 4, g2)
    put(7, 4, g2)
    put(9, 4, g2)
    put(7, 3, g2)
    put(5, 5, g3)
    put(9, 5, g3)
    put(7, 5, '#E4566A')
  } else {
    for (const [x, y] of [[7, 5], [6, 4], [5, 3]]) put(x, y, R.ol)
    put(4, 3, R.sk)
    for (const [x, y] of [[9, 5], [9, 4], [9, 3]]) put(x, y, R.ol)
    put(8, 2, R.sk)
  }

  drawWing(front, true)

  if (asleep) {
    const zCol = '#8C90A6'
    for (const [x, y] of [[0, 0], [1, 0], [2, 0], [3, 0], [2, 1], [1, 2], [0, 3], [1, 3], [2, 3], [3, 3]]) {
      put(x, y, zCol)
    }
  }

  const pixels = Array.from(grid.values())
  pixelGridCache.set(cacheKey, pixels)
  return pixels
}

/**
 * Generate a crisp standalone SVG data URI for embedding pixel bees inside SVG `<image>`
 * tags (Mention Relationship Graph) or HTML `<img>` elements.
 */
export function getBeeDataUri(name, state = 'waiting', frame = 0, role = undefined, landedOverride = false) {
  const hue = getBeeHue(name, role)
  const queen = isCoordinator(name, role)
  const { landed, asleep } = normalizeSpriteMode(state, landedOverride)
  const f = landed ? 0 : (frame ? 1 : 0)
  const cacheKey = `${hue}|${queen ? 1 : 0}|${landed ? 1 : 0}|${asleep ? 1 : 0}|${f}`
  const existing = dataUriCache.get(cacheKey)
  if (existing) return existing

  if (dataUriCache.size > 512) dataUriCache.clear()

  const pixels = buildBeePixels(name, state, frame, role, landedOverride)
  const rects = pixels.map((p) => `<rect x="${p.x}" y="${p.y}" width="1" height="1" fill="${p.fill}"/>`).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="18" viewBox="0 0 22 18" shape-rendering="crispEdges">${rects}</svg>`
  const uri = `data:image/svg+xml;utf8,${encodeURIComponent(svg).replace(/'/g, '%27')}`
  dataUriCache.set(cacheKey, uri)
  return uri
}

function PixelBeeFrame({ pixels, className }) {
  return (
    <svg
      className={className}
      viewBox={`0 0 ${GRID_W} ${GRID_H}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {pixels.map((p) => (
        <rect key={`${p.x},${p.y}`} x={p.x} y={p.y} width="1" height="1" fill={p.fill} />
      ))}
    </svg>
  )
}

/**
 * Animated or landed pixel-art bee sprite.
 */
export function BeeSprite({
  name,
  role,
  state = 'working',
  size = 'md',
  landed = false,
  className = '',
  title,
}) {
  const dims = SIZE_DIMS[size] || SIZE_DIMS.md
  const isAnimating = !landed && state === 'working'
  const effectiveState = landed ? 'landed' : (state || 'working')

  const frame0 = useMemo(
    () => buildBeePixels(name, effectiveState, 0, role, landed),
    [name, effectiveState, role, landed],
  )
  const frame1 = useMemo(
    () => (isAnimating ? buildBeePixels(name, effectiveState, 1, role, false) : null),
    [isAnimating, name, effectiveState, role],
  )

  const boxCls = [
    'dsh-swarm-beebox',
    `is-${size}`,
    `is-${state || 'working'}`,
    isCoordinator(name, role) ? 'is-queen' : '',
    landed ? 'is-landed' : '',
    className,
  ].filter(Boolean).join(' ')

  return (
    <span
      className={boxCls}
      data-bee={name}
      data-bee-state={effectiveState}
      title={title}
      style={{ width: dims.width, height: dims.height }}
    >
      <span className="dsh-swarm-beewrap">
        <PixelBeeFrame pixels={frame0} className="dsh-swarm-bee-svg is-frame-0" />
        {frame1 && <PixelBeeFrame pixels={frame1} className="dsh-swarm-bee-svg is-frame-1" />}
      </span>
      <i className="dsh-swarm-bee-gsh" aria-hidden="true" />
    </span>
  )
}

/**
 * Clean vector badge for non-bee Board authors (`user` or `system`).
 */
export function SwarmAuthorBadge({ kind = 'system' }) {
  const isUser = kind === 'user'
  return (
    <span className={`dsh-swarm-author-badge ${isUser ? 'is-user' : 'is-system'}`} aria-hidden="true">
      {isUser ? (
        <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.5">
          <circle cx="8" cy="5.5" r="2.75" />
          <path d="M3 13.5c.8-2.4 2.7-3.5 5-3.5s4.2 1.1 5 3.5" strokeLinecap="round" />
        </svg>
      ) : (
        <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.5">
          <rect x="3" y="4" width="10" height="8" rx="2" />
          <circle cx="6.2" cy="8" r="0.9" fill="currentColor" stroke="none" />
          <circle cx="9.8" cy="8" r="0.9" fill="currentColor" stroke="none" />
          <path d="M8 2v2" strokeLinecap="round" />
        </svg>
      )}
    </span>
  )
}
