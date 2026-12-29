import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { SwarmError } from '../src/shared/errors.js'
import { SwarmStore } from '../src/host/store.js'
import { BoardRouter, formatStatusTable } from '../src/host/board-router.js'
import { ModelResolver } from '../src/host/model-resolver.js'
import { StallWatchdog, diagnoseStall } from '../src/host/watchdog.js'

async function makeTempDir(prefix = 'dsh-swarm-board-') {
  return fs.mkdtemp(path.join(os.tmpdir(), prefix))
}

function addMemberToState(state, overrides) {
  const now = new Date().toISOString()
  const m = {
    name: overrides.name,
    role: overrides.role || 'worker',
    parentName: overrides.parentName ?? 'coordinator',
    groupName: overrides.groupName ?? null,
    sessionId: overrides.sessionId || `sess-${overrides.name}`,
    state: overrides.state || 'waiting',
    model: overrides.model || 'deepseek-chat',
    provider: overrides.provider || 'deepseek',
    reasoningEffort: overrides.reasoningEffort ?? null,
    workspaceMode: overrides.workspaceMode || 'inherit',
    workspacePath: overrides.workspacePath || state.baseCwd,
    ownedPath: null,
    repoRoot: null,
    branchName: null,
    isGit: false,
    channels: overrides.channels || ['main'],
    parkedSince: overrides.parkedSince ?? 0,
    mentionsOnly: overrides.mentionsOnly ?? true,
    lastReadSeq: overrides.lastReadSeq ?? 0,
    lastPostSeq: overrides.lastPostSeq ?? null,
    lastPostAt: overrides.lastPostAt ?? null,
    createdAt: now,
    killedAt: overrides.state === 'killed' ? now : null,
    briefPreview: overrides.briefPreview || '',
    helperDepth: overrides.helperDepth ?? 1,
  }
  state.members[m.name] = m
  return m
}

test('SwarmStore persists JSONL posts, recovers from restart, and preserves killed state', async () => {
  const dir = await makeTempDir()
  try {
    const store = new SwarmStore(dir)
    const state = store.createInitialState({
      rootSessionId: 'root-1',
      title: 'Persistence Test',
      baseCwd: dir,
    })
    addMemberToState(state, { name: 'coder', state: 'working' })
    addMemberToState(state, { name: 'reviewer', state: 'waiting' })
    addMemberToState(state, { name: 'old-worker', state: 'killed' })
    await store.saveState(state)

    const p1 = await store.appendPost('root-1', { author: 'coordinator', channel: 'main', body: 'first' })
    const p2 = await store.appendPost('root-1', { author: 'coder', channel: 'main', body: 'second' })
    assert.equal(p1.seq, 1)
    assert.equal(p2.seq, 2)

    // Append a corrupt trailing JSONL line to ensure crash-recovery resilience
    await fs.appendFile(path.join(dir, 'root-1', 'board.jsonl'), '{corrupt-json\n', 'utf8')

    // Cold reload using a fresh store instance
    const reloadedStore = new SwarmStore(dir)
    const loaded = await reloadedStore.loadSwarm('root-1')
    assert.ok(loaded)
    assert.equal(loaded.latestSeq, 2)
    assert.equal(loaded.members.coordinator.state, 'stopped')
    assert.equal(loaded.members.coder.state, 'stopped')
    assert.equal(loaded.members.reviewer.state, 'stopped')
    assert.equal(loaded.members['old-worker'].state, 'killed')

    const ids = await reloadedStore.listSwarmIds()
    assert.deepEqual(ids, ['root-1'])

    const posts = await reloadedStore.readPosts('root-1', { since: 0, limit: 10 })
    assert.equal(posts.length, 2)
    assert.equal(posts[0].body, 'first')
    assert.equal(posts[1].body, 'second')
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
})

test('BoardRouter routes @mention, @prefix, @all, @#channel, mentions_only=false, and respects channels & killed', async () => {
  const dir = await makeTempDir()
  try {
    const store = new SwarmStore(dir)
    const state = store.createInitialState({
      rootSessionId: 'root-2',
      title: 'Routing Test',
      baseCwd: dir,
    })
    state.channels.ui = {
      name: 'ui',
      topic: 'UI work',
      creator: 'coordinator',
      archived: false,
      createdAt: new Date().toISOString(),
    }
    state.channels.old = {
      name: 'old',
      topic: 'Archived channel',
      creator: 'coordinator',
      archived: true,
      createdAt: new Date().toISOString(),
    }

    addMemberToState(state, { name: 'coder-1', groupName: 'coder', state: 'waiting', channels: ['main', 'ui'] })
    addMemberToState(state, { name: 'coder-2', groupName: 'coder', state: 'stopped', channels: ['main'] })
    addMemberToState(state, { name: 'lurker', state: 'waiting', mentionsOnly: false, channels: ['main'] })
    addMemberToState(state, { name: 'dead', state: 'killed', channels: ['main'] })
    await store.saveState(state)

    const notified = []
    const router = new BoardRouter({
      store,
      onNotifyMember: async (target, post) => {
        notified.push({ target: target.name, seq: post.seq })
      },
    })

    // 1. @prefix mention wakes both coder-1 (waiting) and revives coder-2 (stopped), plus lurker (mentionsOnly=false)
    const r1 = await router.post({
      state,
      author: 'coordinator',
      body: '@coder please start working! Also @dead and @#main should warn.',
    })
    assert.equal(r1.post.seq, 1)
    assert.ok(r1.woken.includes('coder-1'))
    assert.ok(r1.woken.includes('coder-2'))
    assert.ok(r1.woken.includes('lurker'))
    assert.ok(!r1.woken.includes('dead'))
    assert.ok(!r1.woken.includes('coordinator'))
    assert.equal(state.members['coder-2'].state, 'working')
    assert.ok(r1.warnings.some((w) => w.includes('@dead')))
    assert.ok(r1.warnings.some((w) => w.includes('@#main')))

    // Reset members to waiting for channel isolation tests
    state.members['coder-1'].state = 'waiting'
    state.members['coder-2'].state = 'waiting'
    state.members.lurker.state = 'waiting'
    state.members.lurker.parkedSince = 1

    // 2. Posting to #ui only wakes members who can see #ui (lurker cannot see #ui)
    const r2 = await router.post({
      state,
      author: 'coordinator',
      channel: 'ui',
      body: '@#ui update ready',
    })
    assert.deepEqual(r2.woken, ['coder-1'])

    // 3. Unsubscribed member cannot post or read #ui
    await assert.rejects(
      () => router.post({ state, author: 'coder-2', channel: 'ui', body: 'sneak' }),
      (err) => err instanceof SwarmError && err.code === 'SWARM_CHANNEL_DENIED',
    )
    await assert.rejects(
      () => router.read({ state, readerName: 'coder-2', channel: 'ui' }),
      (err) => err instanceof SwarmError && err.code === 'SWARM_CHANNEL_DENIED',
    )

    // 4. Posting to archived channel fails
    await assert.rejects(
      () => router.post({ state, author: 'coordinator', channel: 'old', body: 'hi' }),
      (err) => err instanceof SwarmError && err.code === 'SWARM_CHANNEL_ARCHIVED',
    )

    // 5. Screenshot validation & registration
    const r3 = await router.post({
      state,
      author: 'coder-1',
      body: 'Screenshot: /ok/shot.png | Valid Shot\nScreenshot: /bad/shot.png | Bad Shot',
      validateScreenshotPath: async (p) => (p.startsWith('/ok/') ? { valid: true, resolvedPath: p } : { valid: false, reason: 'denied' }),
    })
    assert.equal(r3.post.screenshots.length, 1)
    assert.equal(state.screenshots.length, 1)
    assert.equal(state.screenshots[0].caption, 'Valid Shot')
    assert.ok(r3.warnings.some((w) => w.includes('/bad/shot.png')))

    // 6. Worker [done] does NOT mark swarm done, coordinator [done] DOES
    const r4 = await router.post({ state, author: 'coder-1', body: '@coordinator [done] finished my slice' })
    assert.equal(r4.done, false)
    assert.equal(state.done, false)

    const r5 = await router.post({ state, author: 'coordinator', body: '[done] All tasks verified.' })
    assert.equal(r5.done, true)
    assert.equal(state.done, true)
    assert.match(state.doneSummary, /All tasks verified/)

    // 7. formatStatusTable includes member states and killed count
    const table = formatStatusTable(state)
    assert.match(table, /Routing Test/)
    assert.match(table, /killed 1 \(dead\)/)
    assert.match(table, /coder-1/)
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
})

test('BoardRouter.checkWait returns unread matching posts or parks member cleanly', async () => {
  const dir = await makeTempDir()
  try {
    const store = new SwarmStore(dir)
    const state = store.createInitialState({ rootSessionId: 'root-3', title: 'Wait Test', baseCwd: dir })
    addMemberToState(state, { name: 'worker-1', state: 'working' })
    await store.saveState(state)

    const router = new BoardRouter({ store })
    await router.post({ state, author: 'coordinator', body: '@worker-1 task A', skipWakeup: true })

    // Unread matching post since 0 -> immediate return without parking
    const w1 = await router.checkWait({ state, memberName: 'worker-1', since: 0, mentionsOnly: true })
    assert.equal(w1.status, 'unread')
    assert.equal(w1.posts.length, 1)
    assert.equal(w1.posts[0].seq, 1)

    // No matching post since 1 -> parks member
    const w2 = await router.checkWait({ state, memberName: 'worker-1', since: 1, mentionsOnly: true })
    assert.equal(w2.status, 'parked')
    assert.equal(state.members['worker-1'].state, 'waiting')
    assert.equal(state.members['worker-1'].parkedSince, 1)
    assert.equal(state.members['worker-1'].mentionsOnly, true)
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
})

test('ModelResolver lists models and resolves provider/model, @effort, bare id, and displayName', async () => {
  const mockLlm = {
    async listProviders() {
      return [
        { id: 'deepseek', name: 'DeepSeek' },
        { id: 'anthropic', name: 'Anthropic' },
      ]
    },
    async listModels(provider) {
      if (provider === 'deepseek') {
        return [
          {
            id: 'deepseek-reasoner',
            name: 'DeepSeek R1',
            reasoningEfforts: ['low', 'medium', 'high'],
          },
          { id: 'deepseek-chat', name: 'DeepSeek V3' },
          { id: 'hidden-model', name: 'Hidden', hidden: true },
        ]
      }
      return [{ id: 'claude-sonnet', name: 'Claude Sonnet' }]
    },
  }

  const resolver = new ModelResolver(mockLlm)
  const visible = await resolver.listModels({ all: false, currentProvider: 'deepseek', currentModel: 'deepseek-chat' })
  assert.equal(visible.length, 3)
  assert.equal(visible.find((m) => m.model === 'deepseek-chat').current, true)

  const all = await resolver.listModels({ all: true })
  assert.equal(all.length, 4)

  const byIdEffort = await resolver.resolveModel('deepseek/deepseek-reasoner@HIGH')
  assert.equal(byIdEffort.provider, 'deepseek')
  assert.equal(byIdEffort.model, 'deepseek-reasoner')
  assert.equal(byIdEffort.reasoningEffort, 'high')

  const byDisplay = await resolver.resolveModel('claude sonnet')
  assert.equal(byDisplay.id, 'anthropic/claude-sonnet')

  await assert.rejects(
    () => resolver.resolveModel('nonexistent/model'),
    (err) => err instanceof SwarmError && err.code === 'SWARM_MODEL_NOT_FOUND',
  )
})

test('StallWatchdog diagnoses stalls, deduplicates alerts (every 3 ticks, max 3), respects [done], and delegates to monitor', async () => {
  const dir = await makeTempDir()
  try {
    const store = new SwarmStore(dir)
    const state = store.createInitialState({ rootSessionId: 'root-4', title: 'Stall Test', baseCwd: dir })
    state.members.coordinator.state = 'waiting'
    state.members.coordinator.lastReadSeq = 1
    state.members.coordinator.lastPostSeq = 1
    addMemberToState(state, { name: 'coder', state: 'waiting', lastPostSeq: null })
    state.latestSeq = 1

    const recentPosts = [
      { seq: 1, author: 'coordinator', channel: 'main', body: '@coder build it', mentions: ['coder'], all: false },
    ]

    // Direct diagnosis targets unanswered worker
    const d1 = diagnoseStall(state, recentPosts)
    assert.equal(d1.stalled, true)
    assert.equal(d1.kind, 'unanswered_mention')
    assert.equal(d1.target, 'coder')

    // Deduplication test: ticks 1..12 should produce exactly 3 alerts (at ticks 1, 4, 7)
    const alerts = []
    const wd = new StallWatchdog({
      getActiveSwarms: () => [{ state, recentPosts }],
      onAlert: async (_s, diag) => alerts.push(diag.target),
      intervalSec: 60,
    })

    for (let tick = 1; tick <= 12; tick += 1) {
      await wd.checkOnce()
    }
    assert.equal(alerts.length, 3, 'should cap unchanged stall alerts at 3')

    // Monitor delegation test
    const wokeMonitors = []
    addMemberToState(state, { name: 'monitor', role: 'monitor', state: 'waiting' })
    const wdMon = new StallWatchdog({
      getActiveSwarms: () => [{ state, recentPosts }],
      onWakeMonitor: async (_s, m) => wokeMonitors.push(m.name),
      onAlert: async () => {
        throw new Error('should not post direct alert when live monitor exists')
      },
      intervalSec: 60,
    })
    await wdMon.checkOnce()
    assert.deepEqual(wokeMonitors, ['monitor'])

    // [done] dormancy test
    state.done = true
    assert.equal(diagnoseStall(state, recentPosts).stalled, false)
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
})

test('D2 regression: SwarmStore activity/settlement fields and watchdog quiet-window + bee-gamma completed-worker skip', async () => {
  const dir = await makeTempDir('dsh-swarm-d2-')
  try {
    const store = new SwarmStore(dir)
    const state = store.createInitialState({ rootSessionId: 'root-d2', title: 'D2 Watchdog Test', baseCwd: dir })
    assert.equal(state.members.coordinator.lastActivityAt, null)
    assert.equal(state.members.coordinator.lastSettledAt, null)
    assert.equal(state.members.coordinator.lastSettledSeq, null)
    assert.equal(state.members.coordinator.lastStopReason, null)

    // Legacy state.json without new fields must normalize cleanly on loadSwarm
    const legacyState = JSON.parse(JSON.stringify(state))
    delete legacyState.members.coordinator.lastActivityAt
    delete legacyState.members.coordinator.lastSettledAt
    delete legacyState.members.coordinator.lastSettledSeq
    delete legacyState.members.coordinator.lastStopReason
    await fs.mkdir(path.join(dir, 'root-d2'), { recursive: true })
    await fs.writeFile(path.join(dir, 'root-d2', 'state.json'), JSON.stringify(legacyState), 'utf8')

    const loaded = await store.loadSwarm('root-d2')
    assert.equal(loaded.members.coordinator.lastActivityAt, null)
    assert.equal(loaded.members.coordinator.lastSettledAt, null)
    assert.equal(loaded.members.coordinator.lastSettledSeq, null)
    assert.equal(loaded.members.coordinator.lastStopReason, null)

    const snap = store.getStateSnapshot(loaded)
    assert.equal(snap.members.coordinator.lastStopReason, null)

    // Exact bee-gamma reproduction:
    // bee-gamma received brief #2 at T0, completed without calling post_message (lastPostSeq: null),
    // settled cleanly at T0 + 10s (lastStopReason: 'completed', lastSettledSeq: 2, state: 'stopped').
    const t0 = Date.parse('2026-12-14T14:00:00.000Z')
    const tSettled = t0 + 10_000
    const tWithinQuiet = tSettled + 20_000
    const tAfterQuiet = tSettled + 120_000

    loaded.members.coordinator.state = 'waiting'
    loaded.members.coordinator.lastReadSeq = 2
    loaded.members.coordinator.lastPostSeq = 2
    addMemberToState(loaded, {
      name: 'bee-gamma',
      state: 'stopped',
      lastPostSeq: null,
    })
    loaded.members['bee-gamma'].lastActivityAt = new Date(tSettled).toISOString()
    loaded.members['bee-gamma'].lastSettledAt = new Date(tSettled).toISOString()
    loaded.members['bee-gamma'].lastSettledSeq = 2
    loaded.members['bee-gamma'].lastStopReason = 'completed'
    loaded.latestSeq = 2

    const posts = [
      {
        seq: 2,
        ts: new Date(t0).toISOString(),
        author: 'coordinator',
        channel: 'main',
        body: '@bee-gamma Write a 4-line poem',
        mentions: ['bee-gamma'],
        all: false,
      },
    ]

    // 1. Within minQuietMs (60s): returns stalled=false, reason='recent-activity'
    const quietDiag = diagnoseStall(loaded, posts, { minQuietMs: 60_000, now: tWithinQuiet })
    assert.equal(quietDiag.stalled, false)
    assert.equal(quietDiag.reason, 'recent-activity')

    // 2. After minQuietMs: MUST NOT target bee-gamma as unanswered_mention!
    const afterQuietDiag = diagnoseStall(loaded, posts, { minQuietMs: 60_000, now: tAfterQuiet })
    assert.notEqual(afterQuietDiag.target, 'bee-gamma', 'finished bee-gamma must never be falsely re-poked')
    assert.notEqual(afterQuietDiag.kind, 'unanswered_mention')
    assert.equal(afterQuietDiag.target, 'coordinator')

    // 3. If a NEW @bee-gamma mention arrives AFTER settlement (#5 at tAfterQuiet), genuinely unanswered mention IS caught!
    const tNewMention = tAfterQuiet + 5_000
    posts.push({
      seq: 5,
      ts: new Date(tNewMention).toISOString(),
      author: 'coordinator',
      channel: 'main',
      body: '@bee-gamma Please revise stanza 2',
      mentions: ['bee-gamma'],
      all: false,
    })
    loaded.latestSeq = 5
    loaded.members.coordinator.lastReadSeq = 5
    loaded.members.coordinator.lastPostSeq = 5

    const newMentionDiag = diagnoseStall(loaded, posts, { minQuietMs: 60_000, now: tNewMention + 90_000 })
    assert.equal(newMentionDiag.stalled, true)
    assert.equal(newMentionDiag.kind, 'unanswered_mention')
    assert.equal(newMentionDiag.target, 'bee-gamma')
    assert.equal(newMentionDiag.seq, 5)

    // 4. StallWatchdog respects minQuietMs and custom now clock
    const alerts = []
    const wd = new StallWatchdog({
      getActiveSwarms: () => [{ state: loaded, recentPosts: posts }],
      onAlert: async (_s, diag) => alerts.push(diag),
      minQuietMs: 60_000,
      now: () => tWithinQuiet,
    })
    await wd.checkOnce()
    assert.equal(alerts.length, 0, 'watchdog should stay silent inside minQuietMs')
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
})

test('StallWatchdog caps alerts at 3 even when @system posts advance latestSeq and error settlements repeat', async () => {
  const dir = await makeTempDir()
  try {
    const store = new SwarmStore(dir)
    const state = store.createInitialState({ rootSessionId: 'root-loop', title: 'Loop Guard', baseCwd: dir })
    state.active = true
    state.latestSeq = 10
    state.members.coordinator.state = 'waiting'
    state.members.coordinator.lastReadSeq = 10
    state.members.coordinator.lastPostSeq = 10
    state.members.audit = {
      name: 'audit',
      role: 'worker',
      state: 'stopped',
      lastReadSeq: 9,
      lastPostSeq: 8,
      lastSettledSeq: 10,
      lastStopReason: 'error',
      lastActivityAt: '2026-12-29T01:00:00.000Z',
      lastSettledAt: '2026-12-29T01:00:00.000Z',
      channels: ['main'],
    }
    const posts = [
      { seq: 10, author: 'coordinator', mentions: ['audit'], text: '@audit please review', ts: '2026-12-29T01:00:00.000Z' },
    ]
    const alerts = []
    const wd = new StallWatchdog({
      getActiveSwarms: () => [{ state, recentPosts: posts }],
      onAlert: async (_s, diag) => {
        alerts.push(diag)
        // Simulate real runtime side effects: watchdog [stall] post + worker 429 [error] settlement post
        const stallSeq = state.latestSeq + 1
        posts.push({ seq: stallSeq, author: 'system', mentions: ['audit'], text: diag.message, ts: '2026-12-29T02:00:00.000Z' })
        const errSeq = stallSeq + 1
        posts.push({ seq: errSeq, author: 'system', mentions: ['coordinator'], text: '@coordinator [error] Worker @audit settled with stopReason="error"', ts: '2026-12-29T02:00:01.000Z' })
        state.latestSeq = errSeq
        state.members.audit.lastSettledSeq = stallSeq
      },
      minQuietMs: 0,
    })

    for (let i = 0; i < 15; i += 1) {
      await wd.checkOnce()
    }
    assert.equal(alerts.length, 3, 'system stall/error posts must not defeat dedup cap')
    assert.equal(alerts[0].target, 'audit')
    assert.equal(alerts[0].seq, 10)

    // A genuine new non-system mention MUST reset dedup and trigger a fresh alert
    const freshSeq = state.latestSeq + 1
    posts.push({ seq: freshSeq, author: 'coordinator', mentions: ['audit'], text: '@audit retry after quota reset', ts: '2026-12-29T06:00:00.000Z' })
    state.latestSeq = freshSeq
    await wd.checkOnce()
    assert.equal(alerts.length, 4, 'real non-system post should trigger a new stall cycle')
    assert.equal(alerts[3].seq, freshSeq)
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
})
