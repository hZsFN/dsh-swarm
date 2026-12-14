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
