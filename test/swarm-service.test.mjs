import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'

import { SwarmService } from '../lib/index.js'
import { SwarmError } from '../src/shared/errors.js'

function createMockAgent(id, {
  cwd,
  origin = 'user',
  provider = 'deepseek',
  model = 'deepseek-chat',
  delegationDepth = 0,
  events = [],
} = {}) {
  let currentModel = { provider, model, reasoningEffort: undefined }
  const followups = []
  const steers = []
  const cancels = []
  return {
    id,
    status: 'running',
    options: { provider, model, subagentDepth: delegationDepth },
    session: {
      id,
      header: { cwd, origin, delegationDepth },
      snapshotEvents: () => events,
    },
    model: {
      current: () => ({ ...currentModel }),
      select: (sel) => {
        currentModel = { ...sel }
      },
    },
    followup: (msg) => followups.push(msg),
    steer: (msg) => steers.push(msg),
    cancel: (auth, opts) => cancels.push({ auth, opts }),
    whenIdle: async () => {},
    _followups: followups,
    _steers: steers,
    _cancels: cancels,
  }
}

function createMockContext(baseCwd) {
  const emitter = new EventEmitter()
  const tools = new Map()
  const commands = new Map()
  const prompts = new Map()
  const routes = new Map()
  const effects = []
  const agents = new Map()
  const activations = []
  const sentMessages = []
  const prompted = []
  const interrupts = []
  const selectedModels = []
  let childSeq = 0

  const ctx = {
    logger: { warn: () => {}, info: () => {}, error: () => {} },
    workingDirectory: {
      defaultDirectory: baseCwd,
      get: (session) => session?.header?.cwd || baseCwd,
    },
    tools: {
      register: (tool) => {
        tools.set(tool.name, tool)
        return () => tools.delete(tool.name)
      },
    },
    commands: {
      register: (cmd) => {
        commands.set(cmd.name, cmd)
        return () => commands.delete(cmd.name)
      },
    },
    systemPrompt: {
      context: (entry) => {
        prompts.set(entry.name, entry)
        return () => prompts.delete(entry.name)
      },
    },
    agents: {
      get: (id) => agents.get(id),
    },
    llm: {
      listProviders: async () => [
        { id: 'deepseek', name: 'DeepSeek' },
        { id: 'anthropic', name: 'Anthropic' },
      ],
      listModels: async (provider) => {
        if (provider === 'deepseek') {
          return [
            { id: 'deepseek-chat', name: 'DeepSeek Chat' },
            { id: 'deepseek-reasoner', name: 'DeepSeek Reasoner', reasoningEfforts: ['low', 'high'] },
          ]
        }
        return [{ id: 'claude-sonnet', name: 'Claude Sonnet' }]
      },
      resolveCallConfig: async () => ({}),
    },
    subagents: {
      getProvider: (name) => (name === 'fork' || name === 'spawn' ? { name } : undefined),
      rootOf: (agent) => agents.get('root-1') || agent,
      startActivation: async (spec) => {
        childSeq += 1
        const childId = `child-${childSeq}`
        let resolveResult
        const result = new Promise((resolve) => {
          resolveResult = resolve
        })
        const childAgent = createMockAgent(childId, {
          cwd: spec.cwd,
          origin: 'subagent',
          provider: spec.agentOptions?.provider || 'deepseek',
          model: spec.agentOptions?.model || 'deepseek-chat',
          delegationDepth: (spec.parent?.session?.header?.delegationDepth || 0) + 1,
        })
        agents.set(childId, childAgent)
        const rec = {
          spec,
          childId,
          runId: `run-${childSeq}`,
          name: spec.name || `agent-${childSeq}`,
          result,
          resolveResult,
          dispose: async () => {},
        }
        activations.push(rec)
        return rec
      },
      sendMessage: async (sender, targetId, content) => {
        sentMessages.push({ senderId: sender.id, targetId, content })
        return `msg-${sentMessages.length}`
      },
      prompt: async (req) => {
        prompted.push(req)
        return { messageId: `prompt-${prompted.length}` }
      },
      interrupt: (targetId, authority) => {
        interrupts.push({ targetId, authority })
      },
      selectModel: async (childId, selection, authority) => {
        selectedModels.push({ childId, selection, authority })
        const ag = agents.get(childId)
        if (ag) ag.model.select(selection)
        return selection
      },
    },
    webServer: {
      register: (route) => {
        routes.set(route.path, route)
        return () => routes.delete(route.path)
      },
    },
    on: (event, listener) => {
      emitter.on(event, listener)
      return () => emitter.off(event, listener)
    },
    emit: (event, payload) => emitter.emit(event, payload),
    effect: (fn) => {
      const dispose = fn()
      if (typeof dispose === 'function') effects.push(dispose)
      return dispose
    },
    inject: (_deps, callback) => {
      callback(ctx)
    },
    _tools: tools,
    _commands: commands,
    _prompts: prompts,
    _routes: routes,
    _effects: effects,
    _agents: agents,
    _activations: activations,
    _sentMessages: sentMessages,
    _prompted: prompted,
    _interrupts: interrupts,
    _selectedModels: selectedModels,
    disposeAll: () => {
      for (const d of effects.splice(0).reverse()) {
        d()
      }
    },
  }
  return ctx
}

function makeMockRes() {
  const headers = new Map()
  const chunks = []
  const res = new EventEmitter()
  res.statusCode = 200
  res.writableEnded = false
  res.destroyed = false
  res.setHeader = (k, v) => headers.set(k.toLowerCase(), v)
  res.getHeader = (k) => headers.get(k.toLowerCase())
  res.flushHeaders = () => {}
  res.write = (chunk) => {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)))
    return true
  }
  res.end = (chunk) => {
    if (chunk !== undefined) res.write(chunk)
    res.writableEnded = true
    res.emit('close')
  }
  res._headers = headers
  res._bodyBuffer = () => Buffer.concat(chunks)
  res._bodyText = () => Buffer.concat(chunks).toString('utf8')
  res._bodyJson = () => JSON.parse(res._bodyText())
  return res
}

function makeJsonReq(method, url, bodyObj) {
  const json = bodyObj !== undefined ? JSON.stringify(bodyObj) : ''
  const stream = Readable.from(json ? [Buffer.from(json)] : [])
  stream.method = method
  stream.url = url
  stream.headers = { 'content-type': 'application/json' }
  return stream
}

function makeGetReq(url) {
  const req = new EventEmitter()
  req.method = 'GET'
  req.url = url
  req.headers = {}
  return req
}

test('SwarmService full Host integration: /swarm command, tools, permissions, fork, model switch, kill, HTTP/SSE, and teardown', async () => {
  const baseCwd = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-swarm-svc-cwd-'))
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-swarm-svc-data-'))
  const outsideDir = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-swarm-svc-out-'))

  const ctx = createMockContext(baseCwd)
  const rootAgent = createMockAgent('root-1', {
    cwd: baseCwd,
    events: [{ type: 'user/message', data: { content: [{ type: 'text', text: 'coordinator context' }], source: { kind: 'user' } } }],
  })
  const ordinaryAgent = createMockAgent('ordinary-session', { cwd: baseCwd })
  ctx._agents.set('root-1', rootAgent)
  ctx._agents.set('ordinary-session', ordinaryAgent)

  const service = new SwarmService(ctx, {
    dataDir,
    maxWorkers: 6,
    maxHelperDepth: 2,
    defaultWorkerModel: 'deepseek/deepseek-reasoner@high',
    defaultVerifierModel: '',
    autoStallWatchdog: true,
    stallCheckIntervalSec: 180,
  })
  const initSym = Object.getOwnPropertySymbols(SwarmService.prototype).find((s) => s.description === 'cordis.init')
    || Symbol.for('cordis.init')
  await service[initSym]()

  try {
    // Verify 5 tools, 1 command, 1 prompt, 6 HTTP routes registered
    assert.deepEqual(
      [...ctx._tools.keys()].sort(),
      ['post_message', 'read_board', 'swarm', 'swarm_plan', 'swarm_wait'],
    )
    assert.ok(ctx._commands.has('swarm'))
    assert.ok(ctx._prompts.has('dsh-swarm:role'))
    assert.equal(ctx._routes.size, 6)

    // Non-swarm session gets empty prompt (zero KV-cache overhead)
    const promptHook = ctx._prompts.get('dsh-swarm:role')
    assert.equal(promptHook.text({ agent: ordinaryAgent }), '')

    // 1. Activate Swarm via /swarm command with attachment
    const swarmCmd = ctx._commands.get('swarm')
    const badAttach = await swarmCmd.handler({
      agent: rootAgent,
      rawInput: 'status',
      attachments: [{ type: 'image', data: 'abc' }],
      signal: new AbortController().signal,
    })
    assert.equal(badAttach.kind, 'error')

    const startRes = await swarmCmd.handler({
      agent: rootAgent,
      rawInput: 'Build the new feature end to end',
      attachments: [{ type: 'text', text: 'attached spec' }],
      signal: new AbortController().signal,
    })
    assert.equal(startRes.kind, 'success')
    assert.equal(rootAgent._followups.length, 1)
    assert.equal(rootAgent._followups[0].content[0].text, 'attached spec')

    // Coordinator prompt is now active
    assert.match(promptHook.text({ agent: rootAgent }), /<swarm_coordinator>/)

    const execFor = (agent) => {
      let concluded = false
      return {
        agent,
        signal: new AbortController().signal,
        concludeTurn: () => { concluded = true },
        wasConcluded: () => concluded,
      }
    }

    const swarmTool = ctx._tools.get('swarm')
    const postTool = ctx._tools.get('post_message')
    const readTool = ctx._tools.get('read_board')
    const waitTool = ctx._tools.get('swarm_wait')
    const planTool = ctx._tools.get('swarm_plan')

    // Verify pure presentCall / presentResult defensive behavior
    assert.equal(swarmTool.presentCall(null), undefined)
    assert.equal(swarmTool.presentCall({ action: 'add', name: 'coder' }).card, 'generic')
    assert.equal(postTool.presentResult({}, { isError: true }), undefined)
    assert.equal(readTool.presentCall({ status: true }).kind, 'read')

    // 2. Title & Plan (coordinator allowed)
    const titleRes = await swarmTool.execute({ action: 'title', title: 'Feature Swarm' }, execFor(rootAgent))
    assert.equal(titleRes.ok, true)
    assert.equal(titleRes.title, 'Feature Swarm')

    const planRes = await planTool.execute({
      goal: { title: 'Ship Feature', line: 'Implement, test, and verify' },
      tasks: { coder: 'Implement module', verifier: 'Verify module' },
      threads: [{ id: 't1', title: 'Core', goal: 'Build core', tasks: ['coder', 'verifier'] }],
    }, execFor(rootAgent))
    assert.equal(planRes.ok, true)
    assert.equal(planRes.threadCount, 1)

    // 3. Channel management
    await swarmTool.execute({ action: 'channel', op: 'create', channel: 'ui', topic: 'UI reviews' }, execFor(rootAgent))
    const chList = await swarmTool.execute({ action: 'channel', op: 'list' }, execFor(rootAgent))
    assert.ok(chList.channels.some((c) => c.name === 'ui'))

    // 4. Add workers:
    // - coder (uses defaultWorkerModel + delivery: 'caller' + fork: 'coordinator')
    const addCoder = await swarmTool.execute({
      action: 'add',
      name: 'coder',
      brief: 'Implement core feature',
      workspace: 'inherit',
      fork: 'coordinator',
      channels: ['ui'],
    }, execFor(rootAgent))
    assert.equal(addCoder.ok, true)
    assert.equal(addCoder.added.length, 1)
    const coderAct = ctx._activations[0]
    assert.equal(coderAct.spec.delivery, 'caller')
    assert.equal(coderAct.spec.provider, 'fork')
    assert.equal(coderAct.spec.agentOptions.model, 'deepseek-reasoner')
    assert.equal(coderAct.spec.agentOptions.reasoningEffort, 'high')
    const coderAgent = ctx._agents.get(coderAct.childId)
    assert.match(promptHook.text({ agent: coderAgent }), /<swarm_worker>/)

    // - verifier (defaultVerifierModel is empty -> inherits coordinator model without explicit override)
    const addVerifier = await swarmTool.execute({
      action: 'add',
      name: 'verifier',
      brief: 'Audit implementation',
    }, execFor(rootAgent))
    assert.equal(addVerifier.ok, true)
    const verifierAct = ctx._activations[1]
    assert.equal(verifierAct.spec.agentOptions, undefined)
    const verifierAgent = ctx._agents.get(verifierAct.childId)

    // - monitor (gets monitor prompt)
    await swarmTool.execute({
      action: 'add',
      name: 'monitor',
      brief: 'Watch for stalls',
    }, execFor(rootAgent))
    const monitorAgent = ctx._agents.get(ctx._activations[2].childId)
    assert.match(promptHook.text({ agent: monitorAgent }), /stall monitor/i)

    // - sharded tasks (`shard-1`, `shard-2`) + sibling fork (`fork: 'coder'`)
    const addShards = await swarmTool.execute({
      action: 'add',
      name: 'shard',
      brief: 'Audit files',
      tasks: ['a.js', 'b.js'],
      fork: 'coder',
    }, execFor(rootAgent))
    assert.equal(addShards.added.length, 2)
    assert.equal(ctx._activations[3].spec.provider, 'spawn')

    // Permission checks: worker cannot set title or update plan
    await assert.rejects(
      () => swarmTool.execute({ action: 'title', title: 'Hijack' }, execFor(coderAgent)),
      (err) => err instanceof SwarmError && err.code === 'SWARM_PERMISSION_DENIED',
    )
    await assert.rejects(
      () => planTool.execute({ goal: { title: 'No', line: 'No' } }, execFor(coderAgent)),
      (err) => err instanceof SwarmError && err.code === 'SWARM_PERMISSION_DENIED',
    )

    // Helper spawned by coder (depth 2 == maxHelperDepth)
    const addHelper = await swarmTool.execute({
      action: 'add',
      name: 'helper',
      brief: 'Assist coder',
    }, execFor(coderAgent))
    assert.equal(addHelper.ok, true)
    const helperAgent = ctx._agents.get(ctx._activations[5].childId)

    // Depth limit: helper (depth 2) cannot spawn depth 3 when maxHelperDepth=2
    await assert.rejects(
      () => swarmTool.execute({ action: 'add', name: 'too-deep', brief: 'fail' }, execFor(helperAgent)),
      (err) => err instanceof SwarmError && err.code === 'SWARM_PERMISSION_DENIED',
    )

    // 5. swarm_wait: unread vs park-and-concludeTurn
    const unreadRes = await waitTool.execute({ since: 0, mentions_only: true }, execFor(coderAgent))
    assert.equal(unreadRes.status, 'unread')
    assert.ok(unreadRes.posts.length >= 1)

    const waitExec = execFor(coderAgent)
    const latestSeq = unreadRes.latestSeq
    const parkedRes = await waitTool.execute({ since: latestSeq, mentions_only: true }, waitExec)
    assert.equal(parkedRes.status, 'parked')
    assert.equal(waitExec.wasConcluded(), true, 'swarm_wait must call exec.concludeTurn() when parked')

    // 6. Model switching & permissions & failed-turn auto-resume
    // Worker cannot switch sibling
    await assert.rejects(
      () => swarmTool.execute({ action: 'model', name: 'verifier', model: 'claude sonnet' }, execFor(coderAgent)),
      (err) => err instanceof SwarmError && err.code === 'SWARM_PERMISSION_DENIED',
    )
    // Cannot switch working worker
    await assert.rejects(
      () => swarmTool.execute({ action: 'model', name: 'verifier', model: 'claude sonnet' }, execFor(rootAgent)),
      (err) => err instanceof SwarmError && err.code === 'SWARM_MEMBER_BUSY',
    )

    // Simulate verifier activation settling with stopReason='error' without posting -> auto [error] notice
    verifierAct.resolveResult({ stopReason: 'error', diagnostic: 'quota exhausted' })
    await new Promise((r) => setTimeout(r, 30))
    const boardAfterErr = await readTool.execute({ since: latestSeq }, execFor(rootAgent))
    assert.ok(boardAfterErr.posts.some((p) => p.body.includes('[error]') && p.body.includes('@verifier')))

    // Coordinator hot-switches verifier model -> calls selectModel & resumes failed turn!
    const switchRes = await swarmTool.execute({
      action: 'model',
      name: 'verifier',
      model: 'anthropic/claude-sonnet',
    }, execFor(rootAgent))
    assert.equal(switchRes.ok, true)
    assert.equal(switchRes.resumed, true)
    assert.equal(ctx._selectedModels.length, 1)
    assert.equal(ctx._selectedModels[0].childId, verifierAct.childId)

    // 7. Kill semantics: worker cannot kill sibling; killing coder does NOT kill helper!
    await assert.rejects(
      () => swarmTool.execute({ action: 'kill', name: 'verifier' }, execFor(coderAgent)),
      (err) => err instanceof SwarmError && err.code === 'SWARM_PERMISSION_DENIED',
    )
    const killCoder = await swarmTool.execute({ action: 'kill', name: 'coder' }, execFor(rootAgent))
    assert.equal(killCoder.ok, true)
    assert.equal(promptHook.text({ agent: coderAgent }), '')
    // Helper must still be alive (NOT killed)!
    const statusAfterKill = await swarmTool.execute({ action: 'status' }, execFor(rootAgent))
    assert.equal(statusAfterKill.swarm.members.coder.state, 'killed')
    assert.notEqual(statusAfterKill.swarm.members.helper.state, 'killed')

    // 8. HTTP + SSE API tests (including screenshot path-traversal rejection!)
    const ownerPeer = { principal: { kind: 'owner' } }
    const guestPeer = { principal: { kind: 'guest' } }

    // Non-owner peer gets 403
    const forbiddenRes = makeMockRes()
    await ctx._routes.get('/dsh-swarm-api/state').handler(makeGetReq('/dsh-swarm-api/state?sessionId=root-1'), forbiddenRes, guestPeer)
    assert.equal(forbiddenRes.statusCode, 403)

    // GET /state resolves BOTH rootSessionId AND child worker sessionId
    const childStateRes = makeMockRes()
    await ctx._routes.get('/dsh-swarm-api/state').handler(
      makeGetReq(`/dsh-swarm-api/state?sessionId=${verifierAct.childId}`),
      childStateRes,
      ownerPeer,
    )
    assert.equal(childStateRes.statusCode, 200)
    assert.equal(childStateRes._bodyJson().swarm.rootSessionId, 'root-1')

    // SSE stream sends initial snapshot + receives live post
    const sseReq = makeGetReq('/dsh-swarm-api/events?sessionId=root-1')
    const sseRes = makeMockRes()
    await ctx._routes.get('/dsh-swarm-api/events').handler(sseReq, sseRes, ownerPeer)
    assert.match(sseRes._bodyText(), /event: snapshot/)

    // Post screenshot via valid workspace image + outside image
    const validImg = path.join(baseCwd, 'demo.png')
    const outsideImg = path.join(outsideDir, 'secret.png')
    await fs.writeFile(validImg, Buffer.from([0x89, 0x50, 0x4e, 0x47]))
    await fs.writeFile(outsideImg, Buffer.from([0x89, 0x50, 0x4e, 0x47]))

    const postApiRes = makeMockRes()
    await ctx._routes.get('/dsh-swarm-api/post').handler(
      makeJsonReq('POST', '/dsh-swarm-api/post', {
        sessionId: 'root-1',
        body: `Check screenshots:\nScreenshot: ${validImg} | Valid UI\nScreenshot: ${outsideImg} | Outside Root`,
      }),
      postApiRes,
      ownerPeer,
    )
    assert.equal(postApiRes.statusCode, 200)
    assert.match(sseRes._bodyText(), /event: post/)

    const stateAfterShots = (await service.getApiState('root-1')).swarm
    const validShot = stateAfterShots.screenshots.find((s) => s.caption === 'Valid UI')
    const outsideShot = stateAfterShots.screenshots.find((s) => s.caption === 'Outside Root')
    assert.ok(validShot)
    assert.ok(outsideShot)

    // Valid registered screenshot serves 200 image/png
    const okShotRes = makeMockRes()
    await ctx._routes.get('/dsh-swarm-api/screenshot').handler(
      makeGetReq(`/dsh-swarm-api/screenshot?sessionId=root-1&id=${validShot.id}`),
      okShotRes,
      ownerPeer,
    )
    assert.equal(okShotRes.statusCode, 200)
    assert.equal(okShotRes.getHeader('content-type'), 'image/png')
    assert.equal(okShotRes.getHeader('x-content-type-options'), 'nosniff')

    // Path traversal id rejected with 403
    const travRes = makeMockRes()
    await ctx._routes.get('/dsh-swarm-api/screenshot').handler(
      makeGetReq('/dsh-swarm-api/screenshot?sessionId=root-1&id=../../etc/passwd'),
      travRes,
      ownerPeer,
    )
    assert.equal(travRes.statusCode, 403)

    // Registered screenshot pointing OUTSIDE workspace/dataDir/tmpdir? Wait: outsideDir is inside os.tmpdir()!
    // Let's also verify a path escaping outside all allowed roots (e.g. Windows System32 or package parent) is rejected with 403!
    const fakeOutsideId = 'shot-escape'
    service.swarms.get('root-1').screenshots.push({
      id: fakeOutsideId,
      seq: 99,
      author: 'user',
      path: path.resolve(process.cwd(), 'package.json'), // non-image + outside workspace
      caption: 'Escape attempt',
      ts: new Date().toISOString(),
    })
    const escRes = makeMockRes()
    await ctx._routes.get('/dsh-swarm-api/screenshot').handler(
      makeGetReq(`/dsh-swarm-api/screenshot?sessionId=root-1&id=${fakeOutsideId}`),
      escRes,
      ownerPeer,
    )
    assert.equal(escRes.statusCode, 403)

    // GET /models returns models
    const modelsRes = makeMockRes()
    await ctx._routes.get('/dsh-swarm-api/models').handler(makeGetReq('/dsh-swarm-api/models?sessionId=root-1'), modelsRes, ownerPeer)
    assert.equal(modelsRes.statusCode, 200)
    assert.ok(modelsRes._bodyJson().models.length >= 2)

    // POST /action stopSwarm
    const stopApiRes = makeMockRes()
    await ctx._routes.get('/dsh-swarm-api/action').handler(
      makeJsonReq('POST', '/dsh-swarm-api/action', { sessionId: 'root-1', op: 'stopSwarm', reason: 'test done' }),
      stopApiRes,
      ownerPeer,
    )
    assert.equal(stopApiRes.statusCode, 200)
    assert.equal(promptHook.text({ agent: rootAgent }), '')

    // 9. Teardown cleanliness via ctx.effect disposers
    ctx.disposeAll()
    assert.equal(ctx._routes.size, 0, 'all HTTP routes unregistered on dispose')
    assert.equal(sseRes.writableEnded, true, 'SSE stream closed cleanly on dispose')
    assert.equal(service.watchdog._timer, null, 'watchdog timer stopped on dispose')
    assert.equal(service._lifecycle.signal.aborted, true, 'lifecycle signal aborted on dispose')
  } finally {
    ctx.disposeAll()
    await fs.rm(baseCwd, { recursive: true, force: true })
    await fs.rm(dataDir, { recursive: true, force: true })
    await fs.rm(outsideDir, { recursive: true, force: true })
  }
})

test('D1 + D2 regression: external-bridge worker closing output auto-bridges to board, deduplicates subagent/end, preserves tool-users, and avoids false watchdog wakeups', async () => {
  const baseCwd = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-swarm-d1-cwd-'))
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-swarm-d1-data-'))

  const ctx = createMockContext(baseCwd)
  const rootAgent = createMockAgent('root-1', { cwd: baseCwd })
  ctx._agents.set('root-1', rootAgent)

  const service = new SwarmService(ctx, {
    dataDir,
    autoStallWatchdog: false,
  })
  const initSym = Object.getOwnPropertySymbols(SwarmService.prototype).find((s) => s.description === 'cordis.init')
    || Symbol.for('cordis.init')
  await service[initSym]()

  try {
    const swarmCmd = ctx._commands.get('swarm')
    await swarmCmd.handler({
      agent: rootAgent,
      rawInput: 'Run 3 workers on external bridge adapter',
      attachments: [],
      signal: new AbortController().signal,
    })

    const swarmTool = ctx._tools.get('swarm')
    const postTool = ctx._tools.get('post_message')
    const readTool = ctx._tools.get('read_board')
    const promptHook = ctx._prompts.get('dsh-swarm:role')
    const execFor = (agent) => ({ agent, signal: new AbortController().signal, concludeTurn: () => {} })

    // Spawn bee-alpha (completes via activation.result without board tools),
    // bee-beta (completes via BOTH subagent/end + activation.result -> must dedup!),
    // and bee-native (calls post_message normally -> must NOT double-post [closing]).
    await swarmTool.execute({ action: 'add', name: 'bee-alpha', brief: 'Sum primes under 100' }, execFor(rootAgent))
    await swarmTool.execute({ action: 'add', name: 'bee-beta', brief: 'Count top-level items' }, execFor(rootAgent))
    await swarmTool.execute({ action: 'add', name: 'bee-native', brief: 'Native DSH worker' }, execFor(rootAgent))

    const alphaAct = ctx._activations[0]
    const betaAct = ctx._activations[1]
    const nativeAct = ctx._activations[2]
    const alphaAgent = ctx._agents.get(alphaAct.childId)
    const nativeAgent = ctx._agents.get(nativeAct.childId)

    // Verify worker system prompt & spawn brief include tool-unavailable fallback guidance
    assert.match(promptHook.text({ agent: alphaAgent }), /post_message.*absent|Fallback when board tools are unavailable/i)
    assert.match(alphaAct.spec.prompt[0].text, /If board tools.*absent/i)

    // 1. bee-alpha completes WITHOUT calling post_message -> closing output auto-bridges to board & wakes coordinator!
    rootAgent.status = 'idle'
    alphaAgent.status = 'idle'
    const followupsBefore = rootAgent._followups.length
    alphaAct.resolveResult({
      stopReason: 'completed',
      output: [{ type: 'text', text: 'Prime sum under 100 is 1060.' }],
    })
    await new Promise((r) => setTimeout(r, 40))

    const board1 = await readTool.execute({ since: 0 }, execFor(rootAgent))
    const alphaBridged = board1.posts.filter((p) => p.author === 'bee-alpha')
    assert.equal(alphaBridged.length, 1, 'bee-alpha closing output must be bridged once')
    assert.match(alphaBridged[0].body, /@coordinator/)
    assert.match(alphaBridged[0].body, /\[closing\]/)
    assert.match(alphaBridged[0].body, /1060/)
    assert.ok(rootAgent._followups.length > followupsBefore, 'coordinator should be woken by bridged closing post')

    const alphaSnap = (await service.getApiState('root-1')).swarm.members['bee-alpha']
    assert.equal(alphaSnap.lastStopReason, 'completed')
    assert.equal(alphaSnap.lastSettledSeq, alphaBridged[0].seq)
    assert.ok(alphaSnap.lastSettledAt)
    assert.ok(alphaSnap.lastActivityAt)
    assert.equal(alphaSnap.state, 'waiting')

    // 2. bee-beta fires subagent/end WITH lastAssistantMessage AND THEN activation.result -> MUST deduplicate!
    ctx._agents.get(betaAct.childId).status = 'idle'
    ctx.emit('subagent/end', {
      id: betaAct.childId,
      runId: betaAct.runId,
      stopReason: 'completed',
      lastAssistantMessage: [{ type: 'text', text: 'Top-level count is 68.' }],
    })
    betaAct.resolveResult({
      stopReason: 'completed',
      output: [{ type: 'text', text: 'Top-level count is 68.' }],
    })
    await new Promise((r) => setTimeout(r, 40))

    const board2 = await readTool.execute({ since: 0 }, execFor(rootAgent))
    const betaBridged = board2.posts.filter((p) => p.author === 'bee-beta')
    assert.equal(betaBridged.length, 1, 'subagent/end + activation.result must deduplicate to 1 bridged post')
    assert.match(betaBridged[0].body, /68/)

    // 3. bee-native calls post_message normally -> settlement MUST NOT append duplicate [closing] post
    await postTool.execute({ text: '@coordinator [done] Native report.' }, execFor(nativeAgent))
    nativeAgent.status = 'idle'
    nativeAct.resolveResult({
      stopReason: 'completed',
      output: [{ type: 'text', text: 'All done on my end.' }],
    })
    await new Promise((r) => setTimeout(r, 40))

    const board3 = await readTool.execute({ since: 0 }, execFor(rootAgent))
    const nativePosts = board3.posts.filter((p) => p.author === 'bee-native')
    assert.equal(nativePosts.length, 1, 'tool-using worker must not get duplicate [closing] post')
    assert.doesNotMatch(nativePosts[0].body, /\[closing\]/)

    // 4. Cold-resume turn 2 for bee-alpha: coordinator mentions @bee-alpha, then bee-alpha settles via subagent/end
    await postTool.execute({ text: '@bee-alpha double-check prime 97' }, execFor(rootAgent))
    ctx.emit('subagent/end', {
      id: alphaAct.childId,
      runId: 'run-alpha-turn-2',
      stopReason: 'completed',
      lastAssistantMessage: [{ type: 'text', text: 'Confirmed 97 is included.' }],
    })
    await new Promise((r) => setTimeout(r, 40))

    const board4 = await readTool.execute({ since: 0 }, execFor(rootAgent))
    const alphaPostsTurn2 = board4.posts.filter((p) => p.author === 'bee-alpha')
    assert.equal(alphaPostsTurn2.length, 2, 'cold-resume turn 2 should also auto-bridge closing output')
    assert.match(alphaPostsTurn2[1].body, /97/)

    // 5. D2 manual checkStall via HTTP API: completed workers must NOT be falsely flagged as unanswered_mention!
    ctx.emit('agent/status', { agent: rootAgent, status: 'idle' })
    const stallCheck = await service.executeApiAction({ sessionId: 'root-1', op: 'checkStall' })
    assert.notEqual(stallCheck.target, 'bee-alpha')
    assert.notEqual(stallCheck.target, 'bee-beta')
    assert.notEqual(stallCheck.target, 'bee-native')

    // 6. Regression: a closing output that @-mentions a live *sibling* worker
    // instead of the coordinator must still be prefixed with @coordinator.
    // Previously any live mention suppressed the prefix, so the coordinator
    // silently missed the deliverable.
    await postTool.execute({ text: '@bee-alpha cross-check the totals with beta' }, execFor(rootAgent))
    ctx.emit('subagent/end', {
      id: alphaAct.childId,
      runId: 'run-alpha-turn-3',
      stopReason: 'completed',
      lastAssistantMessage: [{ type: 'text', text: '@bee-beta please cross-check the totals.' }],
    })
    await new Promise((r) => setTimeout(r, 40))

    const board5 = await readTool.execute({ since: 0 }, execFor(rootAgent))
    const alphaTurn3 = board5.posts.filter((p) => p.author === 'bee-alpha')
    assert.equal(alphaTurn3.length, 3, 'sibling-mentioned closing output must still be bridged')
    assert.match(alphaTurn3[2].body, /^@coordinator /, 'bridged post must address the coordinator')
    assert.match(alphaTurn3[2].body, /@bee-beta/, 'original sibling mention must be preserved')
    assert.match(alphaTurn3[2].body, /\[closing\]/)

    // 7. A closing output that already addresses the coordinator must not be
    // double-prefixed.
    await postTool.execute({ text: '@bee-alpha confirm 97 once more' }, execFor(rootAgent))
    ctx.emit('subagent/end', {
      id: alphaAct.childId,
      runId: 'run-alpha-turn-4',
      stopReason: 'completed',
      lastAssistantMessage: [{ type: 'text', text: '@coordinator [done] 97 verified again.' }],
    })
    await new Promise((r) => setTimeout(r, 40))

    const board6 = await readTool.execute({ since: 0 }, execFor(rootAgent))
    const alphaTurn4 = board6.posts.filter((p) => p.author === 'bee-alpha')
    assert.equal(alphaTurn4.length, 4)
    assert.equal(
      (alphaTurn4[3].body.match(/@coordinator/g) || []).length,
      1,
      'coordinator mention must not be duplicated',
    )
  } finally {
    ctx.disposeAll()
    await fs.rm(baseCwd, { recursive: true, force: true })
    await fs.rm(dataDir, { recursive: true, force: true })
  }
})

test('Coordinator quiet delivery: no mid-turn steer, idle digest batching, read-skip, and system notice cooldown/switch', async () => {
  const baseCwd = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-swarm-quiet-cwd-'))
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-swarm-quiet-data-'))
  const ctx = createMockContext(baseCwd)
  const rootAgent = createMockAgent('root-q', { cwd: baseCwd })
  ctx._agents.set(rootAgent.id, rootAgent)

  const service = new SwarmService(ctx, {
    dataDir,
    autoStallWatchdog: false,
    steerCoordinatorWhenWorking: false,
    coordinatorBatchWindowMs: 40,
    systemNoticeCooldownSec: 60,
    notifyCoordinatorOnWorkerError: true,
  })
  const initSym = Object.getOwnPropertySymbols(SwarmService.prototype).find((s) => s.description === 'cordis.init')
    || Symbol.for('cordis.init')
  await service[initSym]()

  try {
    const swarmTool = ctx._tools.get('swarm')
    const postTool = ctx._tools.get('post_message')
    const readTool = ctx._tools.get('read_board')
    const execFor = (agent) => ({ agent, signal: new AbortController().signal, concludeTurn: () => {} })

    await service.startSwarm(rootAgent, { task: 'quiet delivery test' })
    await swarmTool.execute({ action: 'add', name: 'w1', brief: 'worker 1' }, execFor(rootAgent))
    await swarmTool.execute({ action: 'add', name: 'w2', brief: 'worker 2' }, execFor(rootAgent))

    const w1Agent = ctx._agents.get(ctx._activations[0].childId)
    const w2Agent = ctx._agents.get(ctx._activations[1].childId)

    // 1. Coordinator is running -> worker posts must NOT call steer() or followup() mid-turn
    rootAgent.status = 'running'
    const followupsBeforeBusy = rootAgent._followups.length
    const steersBeforeBusy = rootAgent._steers.length
    const p1 = await postTool.execute({ text: '@coordinator progress one' }, execFor(w1Agent))
    await postTool.execute({ text: '@coordinator progress two' }, execFor(w2Agent))
    await new Promise((r) => setTimeout(r, 70))
    assert.equal(rootAgent._steers.length, steersBeforeBusy, 'must not steer running coordinator')
    assert.equal(rootAgent._followups.length, followupsBeforeBusy, 'must queue while coordinator is running')

    // Read only p1 while busy -> only p2 should flush once coordinator becomes idle
    await readTool.execute({ since: Math.max(0, p1.seq - 1), limit: 1 }, execFor(rootAgent))
    rootAgent.status = 'idle'
    ctx.emit('agent/status', { agent: rootAgent, status: 'idle' })
    assert.equal(rootAgent._followups.length, followupsBeforeBusy + 1, 'must flush remaining unread post once on idle')
    assert.match(rootAgent._followups[followupsBeforeBusy].content[0].text, /progress two/)
    assert.doesNotMatch(rootAgent._followups[followupsBeforeBusy].content[0].text, /progress one/)

    // 2. While idle, two @coordinator posts within batch window coalesce into ONE digest wakeup
    const followupsBeforeBatch = rootAgent._followups.length
    await postTool.execute({ text: '@coordinator idle update A' }, execFor(w1Agent))
    await postTool.execute({ text: '@coordinator idle update B' }, execFor(w2Agent))
    assert.equal(rootAgent._followups.length, followupsBeforeBatch, 'should wait for batch window while idle')
    await new Promise((r) => setTimeout(r, 80))
    assert.equal(rootAgent._followups.length, followupsBeforeBatch + 1, 'must coalesce into one batched digest')
    const digestText = rootAgent._followups[followupsBeforeBatch].content[0].text
    assert.match(digestText, /Swarm batch: 2 updates/)
    assert.match(digestText, /idle update A/)
    assert.match(digestText, /idle update B/)

    // 3. System [error] notice cooldown suppresses duplicate notices within window
    const swarm = service.swarms.get('root-q')
    const n1 = await service._postSystemNotice(swarm, '@coordinator [error] first', 'main', 'error', { dedupKey: 'w1' })
    const n2 = await service._postSystemNotice(swarm, '@coordinator [error] second', 'main', 'error', { dedupKey: 'w1' })
    assert.ok(n1?.post, 'first error notice must post')
    assert.equal(n2, null, 'duplicate error notice within cooldown must be suppressed')

    // 4. notifyCoordinatorOnWorkerError=false posts silently (no coordinator wakeup)
    service.config.notifyCoordinatorOnWorkerError = false
    service.config.systemNoticeCooldownSec = 0
    await new Promise((r) => setTimeout(r, 80))
    const followupsBeforeSilent = rootAgent._followups.length
    const silent = await service._postSystemNotice(swarm, '@coordinator [error] silent', 'main', 'error', {
      dedupKey: 'w2',
      skipWakeup: !service.config.notifyCoordinatorOnWorkerError,
    })
    assert.ok(silent?.post, 'silent error notice should still be recorded on board')
    await new Promise((r) => setTimeout(r, 80))
    assert.equal(rootAgent._followups.length, followupsBeforeSilent, 'silent error notice must not wake coordinator')
  } finally {
    ctx.disposeAll()
    await fs.rm(baseCwd, { recursive: true, force: true })
    await fs.rm(dataDir, { recursive: true, force: true })
  }
})
