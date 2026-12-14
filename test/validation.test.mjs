import test from 'node:test'
import assert from 'node:assert/strict'
import os from 'node:os'
import path from 'node:path'

import { SwarmError, SWARM_ERROR_CODES } from '../src/shared/errors.js'
import {
  validateWorkerName,
  validateChannelName,
  parseMentions,
  parseScreenshots,
} from '../src/shared/validation.js'
import {
  DEFAULT_CONFIG,
  Config,
  resolveConfig,
  resolveDataDir,
} from '../src/shared/config.js'

test('SwarmError exports expected codes and Error semantics', () => {
  const requiredCodes = [
    'SWARM_NOT_ACTIVE',
    'SWARM_INVALID_NAME',
    'SWARM_DUPLICATE_MEMBER',
    'SWARM_MEMBER_NOT_FOUND',
    'SWARM_MEMBER_KILLED',
    'SWARM_MEMBER_BUSY',
    'SWARM_PERMISSION_DENIED',
    'SWARM_MAX_WORKERS_REACHED',
    'SWARM_WORKSPACE_ERROR',
    'SWARM_MODEL_NOT_FOUND',
    'SWARM_CHANNEL_DENIED',
    'SWARM_CHANNEL_ARCHIVED',
    'SWARM_FORK_UNAVAILABLE',
  ]
  for (const code of requiredCodes) {
    assert.equal(SWARM_ERROR_CODES[code], code, `missing SWARM_ERROR_CODES.${code}`)
  }

  const err = new SwarmError('SWARM_INVALID_NAME', 'bad name')
  assert.ok(err instanceof Error)
  assert.ok(err instanceof SwarmError)
  assert.equal(err.code, 'SWARM_INVALID_NAME')
  assert.match(err.message, /bad name/)
})

test('validateWorkerName accepts valid names and enforces suffixMax length budget', () => {
  assert.equal(validateWorkerName('coder'), 'coder')
  assert.equal(validateWorkerName('worker-1'), 'worker-1')
  assert.equal(validateWorkerName('a_b-2'), 'a_b-2')
  assert.equal(validateWorkerName('0worker'), '0worker')
  // Exactly 24 chars
  assert.equal(validateWorkerName('a'.repeat(24)), 'a'.repeat(24))
  // With suffixMax = 10 -> "-10" adds 3 chars, max base len = 21
  assert.equal(validateWorkerName('a'.repeat(21), { suffixMax: 10 }), 'a'.repeat(21))
})

test('validateWorkerName rejects invalid, reserved, uppercase, and over-length names', () => {
  const invalid = [
    '',
    '   ',
    null,
    undefined,
    123,
    'Coder',
    'UPPER',
    '-lead',
    '_under',
    'bad name',
    'bad.name',
    'bad/name',
    'all',
    'coordinator',
    'coordinator-1',
    'coordinator-helper',
    'a'.repeat(25),
  ]

  for (const name of invalid) {
    assert.throws(
      () => validateWorkerName(name),
      (err) => err instanceof SwarmError && err.code === 'SWARM_INVALID_NAME',
      `expected SWARM_INVALID_NAME for ${JSON.stringify(name)}`,
    )
  }

  // Over-length with suffixMax
  assert.throws(
    () => validateWorkerName('a'.repeat(22), { suffixMax: 10 }),
    (err) => err instanceof SwarmError && err.code === 'SWARM_INVALID_NAME',
  )
})

test('validateChannelName accepts valid channels and rejects malformed ones', () => {
  assert.equal(validateChannelName('main'), 'main')
  assert.equal(validateChannelName('ui-review_1'), 'ui-review_1')
  assert.equal(validateChannelName('a'.repeat(32)), 'a'.repeat(32))

  const invalid = ['', 'Main', '-bad', '_bad', 'bad space', 'bad/slash', '#main', 'a'.repeat(33), null]
  for (const ch of invalid) {
    assert.throws(
      () => validateChannelName(ch),
      (err) => err instanceof SwarmError && err.code === 'SWARM_INVALID_NAME',
      `expected SWARM_INVALID_NAME for channel ${JSON.stringify(ch)}`,
    )
  }
})

test('parseMentions extracts @name, @#channel, @all while ignoring code blocks and emails', () => {
  const body = [
    'Hey @coder-1 and @verifier, please check @#ui-fixes and @all!',
    'Contact foo@bar.com or test_user@example.org for details.',
    'Inline code `@ignored-inline` and `@#ignored-ch` and `@all` should not match.',
    '```js',
    '// @ignored-fenced @#ignored-fenced-ch @all',
    'const x = "@also-ignored"',
    '```',
    'Duplicate @coder-1 mention should be deduplicated.',
  ].join('\n')

  const parsed = parseMentions(body)
  assert.deepEqual(parsed.mentions, ['coder-1', 'verifier'])
  assert.deepEqual(parsed.channels, ['ui-fixes'])
  assert.equal(parsed.all, true)

  // Verify @all inside code block alone does NOT trigger all=true
  const codeOnlyAll = 'Check `@all` and:\n```\n@all @worker-1 @#backend\n```\ndone.'
  const parsed2 = parseMentions(codeOnlyAll)
  assert.deepEqual(parsed2.mentions, [])
  assert.deepEqual(parsed2.channels, [])
  assert.equal(parsed2.all, false)

  // Verify empty/non-string safety
  assert.deepEqual(parseMentions(''), { mentions: [], channels: [], all: false })
})

test('parseScreenshots extracts valid Screenshot lines and ignores unrelated text', () => {
  const body = [
    'Updated overview card.',
    'Screenshot: /tmp/shot1.png | Swarm Overview Desktop',
    'Screenshot:   C:\\work\\out\\board.png   |   Board View with @mentions  ',
    'Not a screenshot: foo.png | bar',
    'Screenshot: missing-pipe-line',
  ].join('\n')

  const shots = parseScreenshots(body)
  assert.equal(shots.length, 2)
  assert.deepEqual(shots[0], { path: '/tmp/shot1.png', caption: 'Swarm Overview Desktop' })
  assert.deepEqual(shots[1], { path: 'C:\\work\\out\\board.png', caption: 'Board View with @mentions' })
})

test('config defaults, resolveConfig clamping, and resolveDataDir', () => {
  assert.equal(DEFAULT_CONFIG.maxWorkers, 8)
  assert.equal(DEFAULT_CONFIG.maxHelperDepth, 3)
  assert.equal(DEFAULT_CONFIG.stallCheckIntervalSec, 180)
  assert.equal(DEFAULT_CONFIG.autoStallWatchdog, true)
  assert.equal(DEFAULT_CONFIG.maxBoardEntriesPerRead, 50)
  assert.equal(DEFAULT_CONFIG.allowNonGitWorkspaceCopy, true)
  assert.ok(Config, 'Config schema should be exported')

  const resolved = resolveConfig({ maxWorkers: 12, defaultWorkerModel: 'deepseek/chat' })
  assert.equal(resolved.maxWorkers, 12)
  assert.equal(resolved.defaultWorkerModel, 'deepseek/chat')
  assert.equal(resolved.maxHelperDepth, DEFAULT_CONFIG.maxHelperDepth)

  const customDir = resolveDataDir({ dataDir: '/custom/swarm-data' })
  assert.equal(customDir, path.resolve('/custom/swarm-data'))

  const origDshHome = process.env.DSH_HOME
  try {
    process.env.DSH_HOME = path.join(os.tmpdir(), 'dsh-test-home')
    assert.equal(resolveDataDir({}), path.join(process.env.DSH_HOME, 'dsh-swarm'))
  } finally {
    if (origDshHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = origDshHome
  }
})
