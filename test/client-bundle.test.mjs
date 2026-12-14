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

function createMockReact() {
  return {
    createElement: (type, props, ...children) => ({ $$typeof: 'mock-el', type, props, children }),
    Fragment: Symbol.for('react.fragment'),
    useState: (init) => [typeof init === 'function' ? init() : init, () => {}],
    useEffect: () => {},
    useMemo: (fn) => fn(),
    useCallback: (fn) => fn,
    useRef: (init) => ({ current: init }),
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
  const [jsText, mapText] = await Promise.all([
    fs.readFile(CLIENT_JS_PATH, 'utf8'),
    fs.readFile(CLIENT_MAP_PATH, 'utf8'),
  ])

  // ModuleLoader contract
  assert.match(jsText, /window\.__ModuleLoader__\.load\(\{\s*id:\s*['"]dsh-swarm['"]/)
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
  const jsText = await fs.readFile(CLIENT_JS_PATH, 'utf8')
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
  assert.equal(loadedModule.id, 'dsh-swarm')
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

  // Teardown all effects cleanly
  for (const dispose of effects.reverse()) {
    assert.doesNotThrow(() => dispose())
  }
})

test('PR #1 C regression: styles.js and SwarmPane.jsx use official DSH --dsw-* tokens with zero raw #hex or rgba()', async () => {
  const [stylesSrc, paneSrc] = await Promise.all([
    fs.readFile(path.join(ROOT_DIR, 'src', 'client', 'styles.js'), 'utf8'),
    fs.readFile(path.join(ROOT_DIR, 'src', 'client', 'SwarmPane.jsx'), 'utf8'),
  ])

  const hexRe = /#[0-9a-fA-F]{3,8}\b/g
  const rgbaRe = /\brgba?\s*\(/g
  assert.deepEqual(stylesSrc.match(hexRe) || [], [], 'styles.js must contain zero raw #hex colors')
  assert.deepEqual(stylesSrc.match(rgbaRe) || [], [], 'styles.js must contain zero raw rgb()/rgba() colors')
  assert.deepEqual(paneSrc.match(hexRe) || [], [], 'SwarmPane.jsx must contain zero raw #hex colors')
  assert.deepEqual(paneSrc.match(rgbaRe) || [], [], 'SwarmPane.jsx must contain zero raw rgb()/rgba() colors')

  // No hardcoded pixel font-size or non-pill border-radius in styles.js
  const rawFontSizes = [...stylesSrc.matchAll(/font-size:\s*[^;]+/g)].map((m) => m[0]).filter((s) => !s.includes('var('))
  const rawRadii = [...stylesSrc.matchAll(/border-radius:\s*[^;]+/g)]
    .map((m) => m[0])
    .filter((s) => !s.includes('var(') && !s.includes('9999px') && !s.includes('50%'))
  assert.deepEqual(rawFontSizes, [], 'styles.js must use --dsw-font-* tokens instead of hardcoded font-size')
  assert.deepEqual(rawRadii, [], 'styles.js must use --dsw-radius-* tokens instead of hardcoded border-radius')

  // Official DSH token prefixes present and undefined token absent
  assert.ok(stylesSrc.includes('var(--dsw-alias-bg-base)'))
  assert.ok(stylesSrc.includes('var(--dsw-alias-state-error-primary)'))
  assert.ok(!stylesSrc.includes('--dsw-alias-label-error'))
  assert.ok(stylesSrc.includes('color-mix(in srgb,'))
})
