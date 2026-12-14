import React, { useMemo, useState, useSyncExternalStore } from 'react'
import { createSwarmTranslator, resolveSwarmLocale } from './locales.js'
import { SwarmIcon } from './SwarmPane.jsx'

export const SWARM_TOOL_NAMES = [
  'swarm',
  'post_message',
  'read_board',
  'swarm_wait',
  'swarm_plan',
]

function tryParseJson(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return null
  try {
    const val = JSON.parse(raw)
    return val && typeof val === 'object' ? val : null
  } catch {
    return null
  }
}

function readArgString(argsObj, blockArgs, key) {
  if (argsObj && typeof argsObj[key] === 'string' && argsObj[key]) return argsObj[key]
  if (blockArgs && typeof blockArgs.text === 'function') {
    try {
      const text = blockArgs.text(key)
      if (typeof text === 'string' && text) return text
    } catch {
      // Defensive: legacy or partial ToolArgs may throw.
    }
  }
  return ''
}

function getMetaObject(block) {
  return block && typeof block === 'object' && block.meta && typeof block.meta === 'object' && !Array.isArray(block.meta)
    ? block.meta
    : null
}

function readMetaString(meta, key) {
  return meta && typeof meta[key] === 'string' && meta[key] ? meta[key] : ''
}

function readMetaNumber(meta, key) {
  if (!meta || meta[key] === null || meta[key] === undefined) return null
  const num = Number(meta[key])
  return Number.isFinite(num) ? num : null
}

function extractArgsAndRaw(block) {
  if (!block || typeof block !== 'object') return { argsObj: null, argsRaw: null }
  const isSettled = 'kind' in block
  let argsRaw = null
  if (isSettled) {
    argsRaw = typeof block.call?.argsRaw === 'string' ? block.call.argsRaw : null
  } else if (typeof block.argsRaw === 'string') {
    argsRaw = block.argsRaw
  }
  let argsObj = tryParseJson(argsRaw)
  if (!argsObj && block.args && typeof block.args === 'object' && typeof block.args.text !== 'function') {
    argsObj = block.args
  }
  return { argsObj, argsRaw }
}

function extractOutputText(block) {
  if (!block || typeof block !== 'object' || !('kind' in block)) return null
  const parts = []
  if (Array.isArray(block.content)) {
    for (const item of block.content) {
      if (item && typeof item === 'object' && item.type === 'text' && typeof item.text === 'string') {
        parts.push(item.text)
      } else if (item && typeof item === 'object') {
        try {
          parts.push(JSON.stringify(item, null, 2))
        } catch {
          // Ignore non-serializable legacy items.
        }
      }
    }
  }
  if (parts.length === 0 && block.error && typeof block.error === 'object') {
    const errName = typeof block.error.name === 'string' ? block.error.name : 'Error'
    const errCode = typeof block.error.code === 'string' ? block.error.code : ''
    const errMsg = typeof block.error.message === 'string' ? block.error.message : ''
    parts.push([errName, errCode, errMsg].filter(Boolean).join(': '))
  }
  const text = parts.join('\n').trim()
  return text || null
}

function firstLine(str, maxLen = 84) {
  if (typeof str !== 'string') return ''
  const line = str.split(/\r?\n/, 1)[0].trim()
  return line.length > maxLen ? `${line.slice(0, maxLen - 1)}…` : line
}

function deriveState(phase, block) {
  if (!block || typeof block !== 'object') return 'ok'
  if (!('kind' in block)) {
    return phase === 'preparing' || block.phase === 'preparing' ? 'preparing' : 'running'
  }
  if (block.error?.code === 'interrupted') return 'stopped'
  const stopped = block.meta && typeof block.meta === 'object' && block.meta.stopped === true
  if (block.isError || stopped) return 'error'
  return 'ok'
}

/**
 * Pure defensive presenter model for all 5 `dsh-swarm` tools.
 * Performs zero I/O, zero clocks, and never throws on malformed or legacy snapshots.
 */
export function buildSwarmToolViewModel(toolName, phase, block, t) {
  const safeName = typeof toolName === 'string' && toolName ? toolName : 'swarm'
  const state = deriveState(phase, block)
  const { argsObj, argsRaw } = extractArgsAndRaw(block)
  const blockArgs = block && typeof block === 'object' ? block.args : null
  const meta = getMetaObject(block)
  const outputText = extractOutputText(block)
  const outputJson = tryParseJson(outputText)

  const titleKey = `tool.${safeName}`
  const title = t(titleKey) === titleKey ? safeName : t(titleKey)
  let summary = ''

  if (safeName === 'swarm') {
    const action = readArgString(argsObj, blockArgs, 'action') || readMetaString(meta, 'action')
    const name = readArgString(argsObj, blockArgs, 'name') || readMetaString(meta, 'name')
    const model = readArgString(argsObj, blockArgs, 'model') || readMetaString(meta, 'model')
    const titleArg = readArgString(argsObj, blockArgs, 'title') || readMetaString(meta, 'title')
    const nVal = Number(argsObj?.n)
    const tasksCount = Array.isArray(argsObj?.tasks) ? argsObj.tasks.length : 0
    const metaCount = readMetaNumber(meta, 'count')
    const batchCount = tasksCount > 0
      ? tasksCount
      : (Number.isFinite(nVal) && nVal > 1 ? nVal : (metaCount !== null && metaCount > 1 ? metaCount : 0))

    if (action === 'add') {
      if (batchCount > 0) {
        summary = t('tool.swarm.addBatch', { name: name || 'worker', count: batchCount })
      } else {
        summary = t('tool.swarm.add', { name: name || 'worker' })
        if (model) summary += ` (${model})`
      }
    } else if (action === 'kill') {
      summary = t('tool.swarm.kill', { name: name || '?' })
    } else if (action === 'model') {
      summary = t('tool.swarm.model', { name: name || '@self', model: model || 'default' })
    } else if (action === 'status') {
      summary = t('tool.swarm.status')
    } else if (action === 'models') {
      summary = t('tool.swarm.models')
    } else if (action === 'title') {
      summary = t('tool.swarm.title', { title: titleArg || '' })
    } else if (action === 'channel') {
      const op = readArgString(argsObj, blockArgs, 'op') || readMetaString(meta, 'op') || 'list'
      const opKey = `tool.swarm.channelOp.${op}`
      const opLabel = t(opKey) === opKey ? op : t(opKey)
      const ch = readArgString(argsObj, blockArgs, 'channel') || readMetaString(meta, 'channel')
      const channel = ch ? ` #${ch}` : ''
      summary = t('tool.swarm.channel', { op: opLabel, channel })
    } else if (action === 'stop') {
      summary = t('tool.swarm.stop')
    } else {
      summary = action || t('tool.swarm.generic')
    }
  } else if (safeName === 'post_message') {
    const metaSeq = readMetaNumber(meta, 'seq')
    const seqNum = metaSeq !== null
      ? metaSeq
      : (outputJson && Number.isFinite(Number(outputJson.seq)) ? Number(outputJson.seq) : null)
    const seq = seqNum !== null ? ` #${seqNum}` : ''
    const ch = readArgString(argsObj, blockArgs, 'channel') || readMetaString(meta, 'channel')
    const channel = ch && ch !== 'main' ? ` · #${ch}` : ''
    const body = readArgString(argsObj, blockArgs, 'text')
      || readArgString(argsObj, blockArgs, 'body')
      || readArgString(argsObj, blockArgs, 'message')
    const preview = body ? `：${firstLine(body, 64)}` : ''
    summary = t('tool.post.summary', { seq, channel, preview })
  } else if (safeName === 'read_board') {
    const isStatus = argsObj?.status === true || readMetaString(meta, 'mode') === 'status'
    const ch = readArgString(argsObj, blockArgs, 'channel') || readMetaString(meta, 'channel')
    const channel = ch ? ` (#${ch})` : ''
    if (isStatus) {
      summary = t('tool.read.status')
    } else if (Array.isArray(argsObj?.seqs) && argsObj.seqs.length > 0) {
      const seqs = argsObj.seqs.slice(0, 5).map((s) => `#${s}`).join(', ')
      summary = t('tool.read.seqs', { seqs })
    } else if (argsObj?.since !== undefined && argsObj?.since !== null) {
      summary = t('tool.read.since', { since: argsObj.since, channel })
    } else {
      summary = t('tool.read.latest', { channel })
    }
    const count = readMetaNumber(meta, 'count')
      ?? (outputJson && Array.isArray(outputJson.messages) ? outputJson.messages.length : null)
    if (!isStatus && count !== null) {
      summary += t('tool.read.count', { count })
    }
  } else if (safeName === 'swarm_wait') {
    const metaStatus = readMetaString(meta, 'status')
    if (state === 'ok' && (metaStatus || outputJson)) {
      if (metaStatus === 'parked') {
        const parkedSince = readMetaNumber(meta, 'parkedSince') ?? argsObj?.since
        const since = parkedSince !== undefined && parkedSince !== null ? ` (#${parkedSince})` : ''
        summary = t('tool.wait.parked', { since })
      } else {
        const unreadCount = readMetaNumber(meta, 'unreadCount')
        const msgCount = unreadCount !== null
          ? unreadCount
          : (outputJson && Array.isArray(outputJson.messages) ? outputJson.messages.length : 0)
        const countText = msgCount > 0 ? t('tool.read.count', { count: msgCount }) : ''
        summary = t('tool.wait.woke', { count: countText })
      }
    } else {
      const since = argsObj?.since !== undefined && argsObj?.since !== null ? ` (#${argsObj.since})` : ''
      summary = t('tool.wait.waiting', { since })
    }
  } else if (safeName === 'swarm_plan') {
    const goalTitle = (typeof argsObj?.goal?.title === 'string' && argsObj.goal.title
      ? argsObj.goal.title
      : readArgString(argsObj, blockArgs, 'title')) || readMetaString(meta, 'title')
    summary = goalTitle
      ? t('tool.plan.update', { title: firstLine(goalTitle, 48) })
      : t('tool.plan.updateDefault')
  }

  if (state === 'preparing' && !summary) {
    summary = t('tool.state.preparing')
  } else if (state === 'error' && outputText) {
    summary = firstLine(outputText, 88)
  } else if (state === 'stopped' && !summary) {
    summary = t('tool.state.stopped')
  }

  let formattedInput = null
  if (argsObj) {
    try {
      formattedInput = JSON.stringify(argsObj, null, 2)
    } catch {
      formattedInput = argsRaw
    }
  } else if (argsRaw) {
    formattedInput = argsRaw
  }

  return {
    title,
    summary,
    state,
    formattedInput,
    outputText,
  }
}

function ToolRowIcon({ toolName }) {
  if (toolName === 'post_message' || toolName === 'read_board') {
    return (
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path
          d="M2.5 3.5C2.5 2.95 2.95 2.5 3.5 2.5H12.5C13.05 2.5 13.5 2.95 13.5 3.5V10C13.5 10.55 13.05 11 12.5 11H6L3.2 13.4C2.88 13.68 2.5 13.45 2.5 13.03V3.5Z"
          stroke="currentColor"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
        <path d="M5 6H11M5 8.5H9" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      </svg>
    )
  }
  if (toolName === 'swarm_wait') {
    return (
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <circle cx="8" cy="8" r="5.5" stroke="currentColor" strokeWidth="1.3" />
        <path d="M8 5V8.2L10.3 9.6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }
  if (toolName === 'swarm_plan') {
    return (
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <rect x="2.5" y="2.5" width="11" height="11" rx="2" stroke="currentColor" strokeWidth="1.3" />
        <path d="M5 6H11M5 8.5H11M5 11H8.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      </svg>
    )
  }
  return <SwarmIcon size={14} />
}

function createToolCardComponent(localeSource) {
  return function SwarmToolCard({ toolName, phase, block, inspect, useDisclosure, t: injectedT }) {
    const [fallbackExpanded, setFallbackExpanded] = useState(false)
    const disclosure = typeof useDisclosure === 'function' ? useDisclosure() : null
    const expanded = disclosure ? Boolean(disclosure.expanded) : fallbackExpanded
    const toggle = disclosure?.toggle || (() => setFallbackExpanded((v) => !v))

    const locale = useSyncExternalStore(
      (listener) => (localeSource?.subscribe ? localeSource.subscribe(listener) : () => {}),
      () => resolveSwarmLocale(localeSource?.raw ?? localeSource),
      () => resolveSwarmLocale(localeSource?.raw ?? localeSource),
    )

    const t = useMemo(
      () => (typeof injectedT === 'function' ? injectedT : createSwarmTranslator(locale)),
      [injectedT, locale],
    )

    const model = useMemo(
      () => buildSwarmToolViewModel(toolName, phase, block, t),
      [toolName, phase, block, t],
    )

    const expandable = model.state !== 'preparing' && (model.formattedInput !== null || model.outputText !== null)
    const isOpen = expanded && expandable

    const summaryCls = [
      'dsh-swarm-tool-summary',
      model.state === 'error' ? 'is-error' : '',
      model.state === 'stopped' ? 'is-stopped' : '',
      model.state === 'running' || model.state === 'preparing' ? 'is-running' : '',
    ].filter(Boolean).join(' ')

    return (
      <div className="dsh-swarm-tool-root" data-dsh-swarm-tool={toolName} data-state={model.state}>
        <div
          className={`dsh-swarm-tool-row ${expandable ? 'is-expandable' : ''}`}
          role={expandable ? 'button' : undefined}
          tabIndex={expandable ? 0 : undefined}
          aria-expanded={expandable ? isOpen : undefined}
          onClick={expandable ? toggle : undefined}
          onKeyDown={expandable ? (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              toggle()
            }
          } : undefined}
        >
          <span className="dsh-swarm-tool-leading">
            <ToolRowIcon toolName={toolName} />
          </span>
          <span className="dsh-swarm-tool-title">{model.title}</span>
          {model.summary && (
            <>
              <span className="dsh-swarm-tool-sep" aria-hidden="true" />
              <span className={summaryCls}>{model.summary}</span>
            </>
          )}
        </div>

        {isOpen && (
          <div className="dsh-swarm-tool-card">
            {model.formattedInput !== null && (
              <div className="dsh-swarm-tool-section">
                <span className="dsh-swarm-tool-label">{t('tool.io.input')}</span>
                <span className="dsh-swarm-tool-text">{model.formattedInput}</span>
              </div>
            )}
            {model.outputText !== null && (
              <div className="dsh-swarm-tool-section">
                <span className="dsh-swarm-tool-label">{t('tool.io.output')}</span>
                <span className={`dsh-swarm-tool-text ${model.state === 'error' ? 'is-error' : ''}`}>
                  {model.outputText}
                </span>
              </div>
            )}
            {typeof inspect === 'function' && (
              <div className="dsh-swarm-tool-section">
                <span className="dsh-swarm-tool-label" />
                <div>
                  <button
                    type="button"
                    className="dsh-swarm-btn is-sm"
                    onClick={inspect}
                  >
                    {t('tool.io.inspect')}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    )
  }
}

export function registerSwarmToolCards(ctx, localeSource) {
  if (!ctx.slots?.inject) return () => {}
  const Card = createToolCardComponent(localeSource)
  return ctx.slots.inject('tool.call.toolview', function* () {
    for (const key of SWARM_TOOL_NAMES) {
      yield ctx.slots.register({ name: 'tool.call.toolview', key }, Card)
    }
  })
}
