import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile as execFileCb } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import vm from 'node:vm'

const execFile = promisify(execFileCb)
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = path.resolve(__dirname, '..')
const CLIENT_JS_PATH = path.join(ROOT_DIR, 'client.js')
const CLIENT_MAP_PATH = path.join(ROOT_DIR, 'client.js.map')
const PKG_JSON_PATH = path.join(ROOT_DIR, 'package.json')

function createMockReact() {
  return {
    createElement: (type, props, ...children) => ({ $$typeof: 'mock-el', type, props, children }),
    Fragment: Symbol.for('react.fragment'),
    useState: (init) => [typeof init === 'function' ? init() : init, () => {}],
    useEffect: () => {},
    useMemo: (fn) => fn(),
    useCallback: (fn) => fn,
    useRef: (init) => ({ current: init }),
    useId: () => 'mock-id',
    useSyncExternalStore: (_sub, getSnap) => getSnap(),
  }
}

test('build-client.mjs --check confirms client.js and client.js.map are deterministic and up to date', async () => {
  const { stdout } = await execFile(process.execPath, [path.join(ROOT_DIR, 'scripts', 'build-client.mjs'), '--check'], {
    cwd: ROOT_DIR,
    windowsHide: true,
  })
  assert.match(stdout, /Check passed/i)
})

test('client.js & client.js.map static hygiene: __ModuleLoader__ wrapper, host React only, Chinese UI, zero Host/local paths', async () => {
  const [jsText, mapText, pkgRaw] = await Promise.all([
    fs.readFile(CLIENT_JS_PATH, 'utf8'),
    fs.readFile(CLIENT_MAP_PATH, 'utf8'),
    fs.readFile(PKG_JSON_PATH, 'utf8'),
  ])
  const pkgName = JSON.parse(pkgRaw).name

  // ModuleLoader contract
  assert.ok(
    jsText.includes(`window.__ModuleLoader__.load({ id: ${JSON.stringify(pkgName)}`) ||
      jsText.includes(`window.__ModuleLoader__.load({ id: '${pkgName}'`),
    `client.js must register __ModuleLoader__ with package name "${pkgName}"`,
  )
  assert.match(jsText, /require\(['"]react['"]\)/)

  // Must NOT bundle React internals
  assert.ok(!jsText.includes('__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE'))
  assert.ok(!jsText.includes('__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED'))

  // Must NOT import Host code or @deepseek-ai runtime packages in browser bundle
  assert.ok(!jsText.includes('src/host/'))
  assert.ok(!/require\(['"]@deepseek-ai\//.test(jsText))
  assert.ok(!/require\(['"]node:/.test(jsText))

  // Must NOT leak local machine paths
  assert.ok(!/C:\\Users\\|C:\/Users\//i.test(jsText))
  assert.ok(!/C:\\Users\\|C:\/Users\//i.test(mapText))

  // Chinese-first UI strings present in client.js (banner or escaped/raw UTF-8)
  for (const phrase of ['蜂群', '总览', '留言板']) {
    assert.ok(jsText.includes(phrase), `expected Chinese UI phrase "${phrase}" in client.js`)
  }
})

test('client.js VM smoke test: loads cleanly with mock host require(react), registers all slots/tabs/cards, and cleans up', async () => {
  const [jsText, pkgRaw] = await Promise.all([
    fs.readFile(CLIENT_JS_PATH, 'utf8'),
    fs.readFile(PKG_JSON_PATH, 'utf8'),
  ])
  const pkgName = JSON.parse(pkgRaw).name
  const requiredIds = []
  let loadedModule = null

  const mockReact = createMockReact()
  const sandbox = {
    console,
    URL,
    URLSearchParams,
    setTimeout,
    clearTimeout,
    Date,
    Math,
    Object,
    Array,
    Map,
    Set,
    Symbol,
    JSON,
    Number,
    String,
    Boolean,
    Error,
    RegExp,
    Promise,
    window: {
      __ModuleLoader__: {
        load(entry) {
          loadedModule = entry
        },
      },
    },
    document: {
      head: {
        children: [],
        appendChild(el) {
          this.children.push(el)
        },
      },
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: (tag) => ({
        tagName: tag.toUpperCase(),
        attrs: {},
        textContent: '',
        setAttribute(k, v) { this.attrs[k] = v },
        remove() { this.removed = true },
      }),
      baseURI: 'http://localhost:3000/',
    },
    location: { href: 'http://localhost:3000/' },
  }

  vm.runInNewContext(jsText, sandbox, { filename: 'client.js' })
  assert.ok(loadedModule, 'window.__ModuleLoader__.load should be invoked')
  assert.equal(loadedModule.id, pkgName)
  assert.equal(typeof loadedModule.factory, 'function')

  const exported = loadedModule.factory((id) => {
    requiredIds.push(id)
    if (id === 'react') return mockReact
    throw new Error(`Unexpected browser require: ${id}`)
  })
  assert.ok(requiredIds.length > 0 && requiredIds.every((id) => id === 'react'), `expected only require("react"), got ${JSON.stringify(requiredIds)}`)
  assert.equal(typeof exported.apply, 'function')
  assert.deepEqual(Array.from(exported.inject), ['slots'])
  assert.equal(exported.__test.zh['roster.title'], '成员名册')
  assert.equal(exported.__test.zh['nav.overview'], '总览')
  assert.equal(exported.__test.zh['nav.board'], '留言板')
  assert.equal(exported.__test.zh['nav.timeline'], '截图时间线')

  // Verify apply(mockCtx) registers locale, sidebar tab, slots, sessionPanelActivities, and 5 tool cards
  const effects = []
  const registeredSlots = []
  const registeredTabs = []
  const registeredActivities = []
  const registeredLocales = []

  const mockCtx = {
    get: () => undefined,
    effect(fn) {
      const dispose = fn()
      if (typeof dispose === 'function') effects.push(dispose)
      return dispose
    },
    locale: {
      getSnapshot: () => ({ locale: 'zh-CN', revision: 1 }),
      register(ns, dicts) {
        registeredLocales.push({ ns, langs: Object.keys(dicts) })
        return () => {}
      },
      subscribe: () => () => {},
    },
    sidebarRightTabs: {
      register(def) {
        registeredTabs.push(def)
        return () => {}
      },
    },
    sidebarRight: {
      openTab: () => {},
      openResource: () => {},
    },
    sessionPanelActivities: {
      register(def) {
        registeredActivities.push(def)
        return () => {}
      },
    },
    slots: {
      inject(_name, factory) {
        const res = factory()
        if (res && typeof res[Symbol.iterator] === 'function') {
          for (const _item of res) { /* exhaust generator */ }
        }
        return () => {}
      },
      register(meta, component) {
        registeredSlots.push({ meta, component })
        return () => {}
      },
    },
    inject(_deps, cb) {
      cb(mockCtx)
    },
  }

  exported.apply(mockCtx)

  assert.equal(registeredLocales.length, 1)
  assert.equal(registeredLocales[0].ns, 'dsh-swarm')
  assert.deepEqual(registeredLocales[0].langs.sort(), ['en', 'zh'])

  assert.equal(registeredTabs.length, 1)
  assert.equal(registeredTabs[0].id, 'dsh-swarm')
  assert.equal(registeredTabs[0].kind, 'swarm')
  assert.ok(Array.isArray(registeredTabs[0].guide) && registeredTabs[0].guide.length === 1)

  assert.equal(registeredActivities.length, 1)
  assert.equal(registeredActivities[0].id, 'dsh-swarm')
  assert.equal(registeredActivities[0].order, 210)

  const toolCardKeys = registeredSlots
    .filter((s) => s.meta.name === 'tool.call.toolview')
    .map((s) => s.meta.key)
    .sort()
  assert.deepEqual(toolCardKeys, ['post_message', 'read_board', 'swarm', 'swarm_plan', 'swarm_wait'])

  const tabSlotKeys = registeredSlots
    .filter((s) => s.meta.name === 'sidebar.right.pane.tab' || s.meta.name === 'sidebar.right.pane.tab.title')
    .map((s) => `${s.meta.name}:${s.meta.key}`)
    .sort()
  assert.deepEqual(tabSlotKeys, [
    'sidebar.right.pane.tab.title:dsh-swarm',
    'sidebar.right.pane.tab:dsh-swarm',
  ])

  // Verify PR #1 B+D: conversation.view registration (id: 'swarm', order: 20, label, inject)
  const convViewSlot = registeredSlots.find((s) => s.meta.name === 'conversation.view')
  assert.ok(convViewSlot, 'conversation.view slot must be registered')
  assert.equal(convViewSlot.meta.id, 'swarm')
  assert.equal(convViewSlot.meta.order, 20)
  assert.equal(convViewSlot.meta.locale, 'dsh-swarm')
  assert.equal(convViewSlot.meta.label(), '蜂群')
  const injectedConvProps = convViewSlot.meta.inject('sess-conv-1')
  assert.equal(injectedConvProps.sessionId, 'sess-conv-1')
  assert.equal(injectedConvProps.hostSurface, 'conversation-view')
  assert.ok(injectedConvProps.sidebarRight)

  // Verify SwarmPane renders cleanly in conversation-view without useTabInfo and sets composer overlay attr
  const renderedConv = convViewSlot.component({
    ...injectedConvProps,
    useTabInfo: undefined,
  })
  assert.ok(renderedConv && renderedConv.props)
  assert.equal(renderedConv.props['data-conversation-composer-overlay'], '')

  // Verify PR #1 A: buildWorkerModelGroups preserves provider/providerName and keeps duplicate displayName distinct
  const { buildWorkerModelGroups } = exported.__test
  const grouped = buildWorkerModelGroups(
    { name: 'bee-alpha', model: 'deepseek-v4.1-flash-1017', provider: 'deepseek-account' },
    [
      { id: 'deepseek-account/deepseek-v4.1-flash-1017', provider: 'deepseek-account', providerName: 'DeepSeek Account', model: 'deepseek-v4.1-flash-1017', displayName: 'deepseek-v4.1-flash-1017' },
      { id: 'openrouter/deepseek-v4.1-flash-1017', provider: 'openrouter', providerName: 'OpenRouter', model: 'deepseek-v4.1-flash-1017', displayName: 'deepseek-v4.1-flash-1017' },
      { id: 'antigravity/gemini-4-hydrogen', provider: 'antigravity', providerName: 'Antigravity', model: 'gemini-4-hydrogen', displayName: 'Gemini 4 Hydrogen' },
    ],
  )
  assert.equal(grouped.groups.length, 3, 'models must be grouped into 3 distinct provider groups')
  assert.deepEqual(Array.from(grouped.groups, (g) => g.label), ['DeepSeek Account', 'OpenRouter', 'Antigravity'])
  assert.equal(grouped.currentId, 'deepseek-account/deepseek-v4.1-flash-1017')
  assert.equal(exported.__test.zh['roster.switchModel'], '换模型')
  assert.ok(exported.__test.zh['roster.switchModelTitle'].includes('{name}'))
  assert.ok(exported.__test.zh['roster.switchModelHint'].length > 0)

  // Verify Chinese-first default & defensive ToolCards / SessionPanel projection
  const { resolveSwarmLocale, createSwarmTranslator, buildSwarmToolViewModel, buildSwarmActivityItems } = exported.__test
  assert.equal(resolveSwarmLocale(undefined), 'zh')
  assert.equal(resolveSwarmLocale('zh-CN'), 'zh')
  assert.equal(resolveSwarmLocale('en-US'), 'en')

  const tZh = createSwarmTranslator('zh')
  assert.match(buildSwarmToolViewModel('swarm', 'settled', { kind: 'result', call: { argsRaw: '{"action":"add","name":"coder-1"}' } }, tZh).summary, /coder-1/)
  assert.doesNotThrow(() => buildSwarmToolViewModel('swarm', 'settled', null, tZh))
  assert.doesNotThrow(() => buildSwarmToolViewModel('post_message', 'settled', { kind: 'result', call: { argsRaw: '{bad json' } }, tZh))

  assert.deepEqual(Array.from(buildSwarmActivityItems(null, 'root-1', tZh)), [])
  const activeItems = buildSwarmActivityItems({
    swarmId: 'root-1',
    rootSessionId: 'root-1',
    title: '演示蜂群',
    active: true,
    done: false,
    latestSeq: 5,
    members: {
      coordinator: { name: 'coordinator', role: 'coordinator', state: 'working', sessionId: 'root-1' },
      coder: { name: 'coder', role: 'worker', state: 'working', sessionId: 'child-1', model: 'deepseek-chat' },
    },
  }, 'root-1', tZh, { openOverview: () => {}, openWorker: () => {} })
  assert.equal(activeItems.length, 2)
  assert.equal(activeItems[0].id, 'swarm:overview')
  assert.equal(activeItems[1].id, 'member:coder')

  // Verify PR #3: symmetric zh/en locale keys + BeeSprite + SwarmGraph (Hive Map, Mention Graph, Replay)
  const zhKeys = Object.keys(exported.__test.zh).sort()
  const enKeys = Object.keys(exported.__test.en).sort()
  assert.deepEqual(zhKeys, enKeys, 'zh and en locale dictionaries must have identical key sets')
  assert.equal(exported.__test.zh['nav.graph'], '关系图')
  assert.equal(exported.__test.zh['graph.mode.hive'], '蜂巢图')
  assert.equal(exported.__test.zh['graph.mode.mentions'], '提及关系图')

  const {
    BeeSprite,
    buildBeePixels,
    getBeeHue,
    getBeeDataUri,
    SwarmGraph,
    buildHiveMapModel,
    buildMentionGraphModel,
    computeMentionLayout,
    computeEdgeGeom,
  } = exported.__test

  // BeeSprite: coordinator gets hue 46 + ruby crown; worker gets deterministic hue without crown
  assert.equal(getBeeHue('coordinator', 'coordinator'), 46)
  assert.equal(getBeeHue('bee-alpha'), getBeeHue('bee-alpha'))
  const queenPixels = buildBeePixels('coordinator', 'working', 0, 'coordinator')
  const workerPixelsF0 = buildBeePixels('bee-alpha', 'working', 0, 'worker')
  const workerPixelsF1 = buildBeePixels('bee-alpha', 'working', 1, 'worker')
  const sleepingPixels = buildBeePixels('bee-alpha', 'waiting', 0, 'worker')
  assert.ok(queenPixels.some((p) => p.fill === '#E4566A'), 'coordinator bee must wear ruby crown')
  assert.ok(!workerPixelsF0.some((p) => p.fill === '#E4566A'), 'worker bee should have antennae, not crown')
  assert.notEqual(JSON.stringify(workerPixelsF0), JSON.stringify(workerPixelsF1), 'working frames 0 and 1 must flap wings')
  assert.ok(sleepingPixels.some((p) => p.fill === '#8C90A6'), 'waiting bee must show sleeping Z pixels')

  const dataUri = getBeeDataUri('coordinator', 'working', 0, 'coordinator')
  assert.ok(dataUri.startsWith('data:image/svg+xml;utf8,'), 'getBeeDataUri must emit SVG data URI')
  for (const st of ['working', 'waiting', 'stopped', 'killed']) {
    for (const sz of ['sm', 'md', 'lg']) {
      const el = BeeSprite({ name: 'bee-alpha', state: st, size: sz })
      assert.ok(el && el.type, `BeeSprite should render cleanly for state=${st}, size=${sz}`)
    }
  }

  // SwarmGraph: Hive Map + Mention Graph + Replay stepping + >16 staggered layout
  const graphSwarm = {
    swarmId: 'root-g',
    rootSessionId: 'root-g',
    title: '蜂群图谱测试',
    active: true,
    done: false,
    latestSeq: 3,
    createdAt: 1700000000000,
    updatedAt: 1700000030000,
    channels: ['main'],
    members: {
      coordinator: { name: 'coordinator', role: 'coordinator', state: 'working', sessionId: 'root-g', channels: ['main'], createdAt: 1700000000000 },
      'bee-alpha': { name: 'bee-alpha', role: 'worker', parentName: 'coordinator', state: 'working', sessionId: 'c-1', channels: ['main'], createdAt: 1700000001000 },
      'bee-beta': { name: 'bee-beta', role: 'worker', parentName: 'coordinator', state: 'waiting', sessionId: 'c-2', channels: ['main'], createdAt: 1700000002000 },
      'bee-idle': { name: 'bee-idle', role: 'worker', parentName: 'coordinator', state: 'killed', sessionId: 'c-3', channels: ['main'], createdAt: 1700000003000 },
    },
    plan: {
      goal: { title: 'Graph Test', line: 'Verify hive and mention graphs' },
      tasks: { 'bee-alpha': 'Task A', 'bee-beta': 'Task B' },
      threads: [{ id: 't1', title: 'Core', goal: 'Build core', tasks: ['bee-alpha', 'bee-beta'] }],
    },
  }
  const graphPosts = [
    { seq: 1, ts: 1700000005000, author: 'coordinator', channel: 'main', body: '@bee-alpha start', mentions: ['bee-alpha'], channels: [], all: false },
    { seq: 2, ts: 1700000010000, author: 'bee-alpha', channel: 'main', body: '@bee-beta handoff', mentions: ['bee-beta'], channels: [], all: false },
    { seq: 3, ts: 1700000015000, author: 'coordinator', channel: 'main', body: '@all status check', mentions: [], channels: [], all: true },
  ]

  const hiveModel = buildHiveMapModel(graphSwarm, graphPosts, { seq: 2, nowMs: 1700000020000, t: tZh })
  assert.ok(hiveModel && Array.isArray(hiveModel.hexCells) && hiveModel.hexCells.length >= 2)
  assert.ok(Array.isArray(hiveModel.bees) && hiveModel.bees.length >= 3)

  const mentionStep1 = buildMentionGraphModel(graphSwarm, graphPosts, { upto: 1, replaying: true })
  const mentionFull = buildMentionGraphModel(graphSwarm, graphPosts, { upto: null, expandAll: false })
  const mentionExpanded = buildMentionGraphModel(graphSwarm, graphPosts, { upto: null, expandAll: true })
  const mentionHidden = buildMentionGraphModel(graphSwarm, graphPosts, { upto: null, hideInactive: true })
  assert.equal(mentionStep1.edges.length, 1, 'replay upto=1 should show only 1 directed edge')
  assert.equal(mentionFull.edges.length, 2, 'without expandAll, @all should not explode into broadcast edges')
  assert.ok(mentionExpanded.edges.length > mentionFull.edges.length, 'expandAll=true must expand @all into directed edges')
  assert.ok(!mentionHidden.nodes.some((n) => n.id === 'bee-idle'), 'hideInactive=true should hide inactive killed member')

  const bigNodes = Array.from({ length: 18 }, (_, i) => ({ id: i === 0 ? 'coordinator' : `w-${i}`, row: i === 0 ? 0 : 1 }))
  const bigLayout = computeMentionLayout(bigNodes, 480)
  assert.equal(bigLayout.pos.size, 18)
  const edgeG = computeEdgeGeom({ x: 100, y: 100, w: 90, h: 28 }, { x: 260, y: 180, w: 90, h: 28 })
  assert.match(edgeG.d, /^M[\d.-]+,[\d.-]+ Q/)

  const renderedGraph = SwarmGraph({
    swarm: graphSwarm,
    posts: graphPosts,
    t: tZh,
    onOpenChat: () => {},
  })
  assert.ok(renderedGraph && renderedGraph.type, 'SwarmGraph should render cleanly in VM')

  // Teardown all effects cleanly
  for (const dispose of effects.reverse()) {
    assert.doesNotThrow(() => dispose())
  }
})

test('PR #1 + PR #3 regression: icon.svg is safe pixel-art SVG, and styles.js/SwarmPane.jsx/SwarmGraph.jsx use official DSH --dsw-* tokens with zero raw #hex or rgba()', async () => {
  const [iconSrc, stylesSrc, paneSrc, graphSrc] = await Promise.all([
    fs.readFile(path.join(ROOT_DIR, 'icon.svg'), 'utf8'),
    fs.readFile(path.join(ROOT_DIR, 'src', 'client', 'styles.js'), 'utf8'),
    fs.readFile(path.join(ROOT_DIR, 'src', 'client', 'SwarmPane.jsx'), 'utf8'),
    fs.readFile(path.join(ROOT_DIR, 'src', 'client', 'SwarmGraph.jsx'), 'utf8'),
  ])

  // icon.svg hygiene: valid crisp pixel-art bee SVG <= 16 KiB, zero scripts/external URLs
  assert.ok(iconSrc.includes('<svg') && iconSrc.includes('<rect'), 'icon.svg must be a pixel-art SVG')
  assert.ok(Buffer.byteLength(iconSrc, 'utf8') <= 16 * 1024, 'icon.svg should stay compact (<= 16 KiB)')
  assert.ok(!/<script|on\w+\s*=|https?:\/\/(?!www\.w3\.org\/2000\/svg)/i.test(iconSrc), 'icon.svg must contain zero scripts or external URLs')

  const hexRe = /#[0-9a-fA-F]{3,8}\b/g
  const rgbaRe = /\brgba?\s*\(/g
  assert.deepEqual(stylesSrc.match(hexRe) || [], [], 'styles.js must contain zero raw #hex colors')
  assert.deepEqual(stylesSrc.match(rgbaRe) || [], [], 'styles.js must contain zero raw rgb()/rgba() colors')
  assert.deepEqual(paneSrc.match(hexRe) || [], [], 'SwarmPane.jsx must contain zero raw #hex colors')
  assert.deepEqual(paneSrc.match(rgbaRe) || [], [], 'SwarmPane.jsx must contain zero raw rgb()/rgba() colors')
  assert.deepEqual(graphSrc.match(hexRe) || [], [], 'SwarmGraph.jsx must contain zero raw #hex colors')
  assert.deepEqual(graphSrc.match(rgbaRe) || [], [], 'SwarmGraph.jsx must contain zero raw rgb()/rgba() colors')

  // No hardcoded pixel font-size or non-pill border-radius in styles.js
  const rawFontSizes = [...stylesSrc.matchAll(/font-size:\s*[^;]+/g)].map((m) => m[0]).filter((s) => !s.includes('var('))
  const rawRadii = [...stylesSrc.matchAll(/border-radius:\s*[^;]+/g)]
    .map((m) => m[0])
    .filter((s) => !s.includes('var(') && !s.includes('9999px') && !s.includes('50%'))
  assert.deepEqual(rawFontSizes, [], 'styles.js must use --dsw-font-* tokens instead of hardcoded font-size')
  assert.deepEqual(rawRadii, [], 'styles.js must use --dsw-radius-* tokens instead of hardcoded border-radius')

  // Official DSH token prefixes present, undefined token absent, and prefers-reduced-motion honored
  assert.ok(stylesSrc.includes('var(--dsw-alias-bg-base)'))
  assert.ok(stylesSrc.includes('var(--dsw-alias-state-error-primary)'))
  assert.ok(!stylesSrc.includes('--dsw-alias-label-error'))
  assert.ok(stylesSrc.includes('color-mix(in srgb,'))
  assert.ok(stylesSrc.includes('prefers-reduced-motion'))
})
