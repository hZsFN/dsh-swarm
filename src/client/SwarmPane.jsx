import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import {
  dispatchSwarmAction,
  getSessionStore,
  postBoardMessage,
  screenshotUrl,
  subagentChatResourceUrl,
} from './api.js'
import { createSwarmTranslator, formatRelativeTime, resolveSwarmLocale } from './locales.js'
import { BeeSprite, SwarmAuthorBadge } from './BeeSprite.jsx'
import { SwarmGraph } from './SwarmGraph.jsx'

export const SWARM_TAB_ID = 'dsh-swarm'
export const SWARM_TAB_KIND = 'swarm'

export function SwarmIcon({ size = 16, className }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle cx="12" cy="5.5" r="2.25" stroke="currentColor" strokeWidth="1.65" />
      <circle cx="5.5" cy="17" r="2.25" stroke="currentColor" strokeWidth="1.65" />
      <circle cx="18.5" cy="17" r="2.25" stroke="currentColor" strokeWidth="1.65" />
      <circle cx="12" cy="13" r="1.8" fill="currentColor" />
      <path
        d="M12 7.75V11.2M10.45 14.1L7.35 15.9M13.55 14.1L16.65 15.9M9.9 6.5L6.5 14.9M14.1 6.5L17.5 14.9M7.75 17H16.25"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function SwarmGuideIcon({ size = 24, className }) {
  return <SwarmIcon size={size} className={className} />
}

function useSwarmT(localeSource) {
  const subscribe = useCallback(
    (listener) => (localeSource && typeof localeSource.subscribe === 'function'
      ? localeSource.subscribe(listener)
      : () => {}),
    [localeSource],
  )
  const getSnapshot = useCallback(
    () => resolveSwarmLocale(localeSource?.raw ?? localeSource),
    [localeSource],
  )
  const locale = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  return useMemo(() => createSwarmTranslator(locale), [locale])
}

const STATE_ORDER = { working: 0, waiting: 1, stopped: 2, killed: 3 }

function sortMembers(membersMap) {
  const list = Object.values(membersMap || {})
  return list.sort((a, b) => {
    if (a.role === 'coordinator' && b.role !== 'coordinator') return -1
    if (b.role === 'coordinator' && a.role !== 'coordinator') return 1
    const oa = STATE_ORDER[a.state] ?? 4
    const ob = STATE_ORDER[b.state] ?? 4
    if (oa !== ob) return oa - ob
    return (a.createdAt || 0) - (b.createdAt || 0) || a.name.localeCompare(b.name)
  })
}

function formatClock(ts) {
  const num = Number(ts)
  if (!Number.isFinite(num) || num <= 0) return ''
  try {
    const d = new Date(num)
    const hh = String(d.getHours()).padStart(2, '0')
    const mm = String(d.getMinutes()).padStart(2, '0')
    const ss = String(d.getSeconds()).padStart(2, '0')
    return `${hh}:${mm}:${ss}`
  } catch {
    return ''
  }
}

function renderRichBody(body, onMentionClick) {
  const text = String(body || '')
  const tokenRe = /(\[(?:done|stall|error)\]|(?<![A-Za-z0-9._+-])@#[a-z0-9][a-z0-9_-]*(?![a-z0-9_-]|\/|\.[A-Za-z0-9])|(?<![A-Za-z0-9._+-])@[a-z0-9][a-z0-9_-]*(?![a-z0-9_-]|\/|\.[A-Za-z0-9]))/gi
  const parts = []
  let lastIndex = 0
  let match
  let idx = 0
  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index))
    }
    const token = match[0]
    const key = `tok-${idx++}`
    if (token === '[done]') {
      parts.push(<span key={key} className="dsh-swarm-tag-pill is-done">[done]</span>)
    } else if (token === '[stall]') {
      parts.push(<span key={key} className="dsh-swarm-tag-pill is-stall">[stall]</span>)
    } else if (token === '[error]') {
      parts.push(<span key={key} className="dsh-swarm-tag-pill is-error">[error]</span>)
    } else if (token.startsWith('@#')) {
      parts.push(<span key={key} className="dsh-swarm-mention-chip">{token}</span>)
    } else {
      const target = token.slice(1)
      parts.push(
        <span
          key={key}
          className={onMentionClick ? 'dsh-swarm-mention-chip is-clickable' : 'dsh-swarm-mention-chip'}
          onClick={onMentionClick ? () => onMentionClick(target) : undefined}
        >
          {token}
        </span>,
      )
    }
    lastIndex = tokenRe.lastIndex
  }
  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex))
  }
  return parts
}

function canOpenMemberChat(member, rootSessionId) {
  return Boolean(member && member.sessionId && member.role !== 'coordinator' && member.sessionId !== rootSessionId)
}

function MemberChip({ member, taskKey, taskText, rootSessionId, onOpenChat, t }) {
  const clickable = canOpenMemberChat(member, rootSessionId)
  const state = member?.state || 'waiting'
  const cls = [
    'dsh-swarm-member-chip',
    clickable ? 'is-clickable' : '',
    state === 'killed' ? 'is-killed' : '',
  ].filter(Boolean).join(' ')
  const displayName = member ? `@${member.name}` : taskKey
  const content = (
    <>
      <span className="dsh-swarm-member-chip-left">
        {member ? (
          <>
            <BeeSprite name={member.name} role={member.role} state={state} size="sm" />
            <span className={`dsh-swarm-dot ${state}`} aria-hidden="true" />
          </>
        ) : null}
        <span className="dsh-swarm-member-chip-name">{displayName}</span>
        {taskText && <span className="dsh-swarm-member-chip-task" title={taskText}>{taskText}</span>}
      </span>
      {clickable && (
        <span className="dsh-swarm-member-chip-arrow" title={t('threads.openChat')}>↗</span>
      )}
    </>
  )
  if (clickable) {
    return (
      <button
        type="button"
        className={cls}
        onClick={() => onOpenChat(member)}
        title={`${displayName} · ${t('threads.openChat')}`}
      >
        {content}
      </button>
    )
  }
  return <div className={cls}>{content}</div>
}

function parseModelEntry(raw, fallbackProvider = '') {
  if (!raw || typeof raw !== 'object') return null
  const id = typeof raw.id === 'string' && raw.id
    ? raw.id
    : (typeof raw.model === 'string' ? raw.model : '')
  if (!id) return null
  const slashIdx = id.indexOf('/')
  const inferredProvider = slashIdx > 0 ? id.slice(0, slashIdx) : ''
  const provider = (typeof raw.provider === 'string' && raw.provider.trim())
    || fallbackProvider
    || inferredProvider
    || ''
  const providerName = (typeof raw.providerName === 'string' && raw.providerName.trim())
    || provider
  const modelId = typeof raw.model === 'string' && raw.model
    ? raw.model
    : (slashIdx > 0 ? id.slice(slashIdx + 1) : id)
  const displayName = (typeof raw.displayName === 'string' && raw.displayName.trim())
    || modelId
    || id
  return { id, modelId, provider, providerName, displayName }
}

/**
 * Group `/dsh-swarm-api/models` entries by provider while preserving `providerName` /
 * `provider`, ensuring duplicate display names across different providers stay distinct.
 */
export function buildWorkerModelGroups(member, models, unknownProviderLabel = 'Other') {
  const parsedList = []
  const seenIds = new Set()
  for (const raw of models || []) {
    const parsed = parseModelEntry(raw)
    if (!parsed || seenIds.has(parsed.id)) continue
    seenIds.add(parsed.id)
    parsedList.push(parsed)
  }

  const memberModel = typeof member?.model === 'string' ? member.model : ''
  const memberProvider = typeof member?.provider === 'string' ? member.provider : ''
  let matchedCurrent = null
  if (memberModel) {
    matchedCurrent = parsedList.find((m) => m.id === memberModel)
      || (memberProvider
        ? parsedList.find((m) => m.provider === memberProvider && (m.modelId === memberModel || m.id === `${memberProvider}/${memberModel}`))
        : null)
      || parsedList.find((m) => m.modelId === memberModel)
      || null
    if (!matchedCurrent) {
      const syntheticId = memberProvider && !memberModel.includes('/')
        ? `${memberProvider}/${memberModel}`
        : memberModel
      const fallbackParsed = parseModelEntry({
        id: syntheticId,
        model: memberModel,
        provider: memberProvider,
        providerName: memberProvider,
        displayName: memberModel,
      })
      if (fallbackParsed) {
        matchedCurrent = fallbackParsed
        parsedList.unshift(fallbackParsed)
      }
    }
  }

  const groupMap = new Map()
  for (const opt of parsedList) {
    const groupKey = opt.provider || '__other__'
    const label = opt.providerName || opt.provider || unknownProviderLabel
    let group = groupMap.get(groupKey)
    if (!group) {
      group = { key: groupKey, label, options: [] }
      groupMap.set(groupKey, group)
    }
    group.options.push(opt)
  }

  return {
    groups: Array.from(groupMap.values()),
    currentOption: matchedCurrent,
    currentId: matchedCurrent?.id || '',
  }
}

function formatModelTagLabel(option, fallbackModel, fallbackProvider) {
  const display = option?.displayName || fallbackModel || ''
  if (!display) return ''
  const provider = option?.providerName || option?.provider || fallbackProvider || ''
  if (provider && !display.toLowerCase().includes(provider.toLowerCase())) {
    return `${provider} · ${display}`
  }
  return display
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
  now,
}) {
  const isCoord = member.role === 'coordinator'
  const clickable = canOpenMemberChat(member, rootSessionId)
  const canSwitchModel = !isCoord && (member.state === 'waiting' || member.state === 'stopped')
  const roleKey = `roster.role.${member.role}`
  const roleLabel = t(roleKey) === roleKey ? member.role : t(roleKey)
  const stateKey = `status.${member.state}`
  const stateLabel = t(stateKey) === stateKey ? member.state : t(stateKey)
  const wsKey = `roster.workspace.${member.workspaceMode}`
  const wsLabel = t(wsKey) === wsKey ? member.workspaceMode : t(wsKey)
  const brief = taskText || member.briefPreview || t('roster.noBrief')

  const modelCatalog = useMemo(
    () => buildWorkerModelGroups(member, models, t('roster.modelUnknownProvider')),
    [member, models, t],
  )

  const [editingModel, setEditingModel] = useState(false)
  const [pendingModel, setPendingModel] = useState(modelCatalog.currentId)

  useEffect(() => {
    if (!canSwitchModel && editingModel) {
      setEditingModel(false)
    }
  }, [canSwitchModel, editingModel])

  useEffect(() => {
    if (!editingModel) {
      setPendingModel(modelCatalog.currentId)
    }
  }, [editingModel, modelCatalog.currentId])

  const isSwitchingModel = busyAction === `model:${member.name}`
  const currentModelLabel = formatModelTagLabel(modelCatalog.currentOption, member.model, member.provider)

  const cardCls = [
    'dsh-swarm-member-card',
    member.state === 'working' ? 'is-working' : '',
    member.state === 'killed' ? 'is-killed' : '',
  ].filter(Boolean).join(' ')

  return (
    <div className={cardCls} data-swarm-member={member.name} data-swarm-state={member.state}>
      <div className="dsh-swarm-member-head">
        <div className="dsh-swarm-member-ident">
          <span className="dsh-swarm-member-bee">
            <BeeSprite name={member.name} role={member.role} state={member.state} size="md" />
          </span>
          <span className={`dsh-swarm-dot ${member.state}`} aria-hidden="true" />
          <span className="dsh-swarm-member-name">@{member.name}</span>
          <span className="dsh-swarm-role-tag">{roleLabel}</span>
        </div>
        <span className={`dsh-swarm-pill is-${member.state}`}>
          {stateLabel}
        </span>
      </div>

      <p className="dsh-swarm-member-brief" title={brief}>{brief}</p>

      <div className="dsh-swarm-member-meta">
        {currentModelLabel && (
          <span
            className="dsh-swarm-tag is-model"
            title={`${t('roster.model')}: ${currentModelLabel}${member.model ? ` (${member.model})` : ''}`}
          >
            {currentModelLabel}
          </span>
        )}

        <span
          className="dsh-swarm-tag"
          title={[member.workspacePath, member.branchName ? `分支: ${member.branchName}` : ''].filter(Boolean).join('\n')}
        >
          {wsLabel}{member.branchName ? ` · ${member.branchName}` : ''}
        </span>

        {(member.channels || []).map((ch) => (
          <span key={ch} className="dsh-swarm-tag is-channel">#{ch}</span>
        ))}
      </div>

      {canSwitchModel && editingModel && (
        <div className="dsh-swarm-model-editor" data-swarm-model-editor={member.name}>
          <div className="dsh-swarm-model-editor-head">
            <span className="dsh-swarm-model-editor-title">
              {t('roster.switchModelTitle', { name: member.name })}
            </span>
          </div>
          <div className="dsh-swarm-model-editor-hint">
            {t('roster.switchModelHint')}
          </div>
          {!modelsLoaded && modelCatalog.groups.length === 0 ? (
            <div className="dsh-swarm-model-editor-hint">{t('roster.loadingModels')}</div>
          ) : (
            <div className="dsh-swarm-model-editor-row">
              <select
                className="dsh-swarm-model-select"
                aria-label={t('roster.switchModelTitle', { name: member.name })}
                value={pendingModel || modelCatalog.currentId}
                disabled={isSwitchingModel}
                onChange={(e) => setPendingModel(e.target.value)}
              >
                {modelCatalog.groups.map((grp) => (
                  <optgroup key={grp.key} label={grp.label}>
                    {grp.options.map((opt) => (
                      <option
                        key={opt.id}
                        value={opt.id}
                        title={`${grp.label} · ${opt.displayName} (${opt.id})`}
                      >
                        {opt.displayName}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <button
                type="button"
                className="dsh-swarm-btn is-sm is-primary"
                disabled={isSwitchingModel || !pendingModel || pendingModel === modelCatalog.currentId}
                onClick={async () => {
                  const ok = await onSwitchModel(member.name, pendingModel)
                  if (ok) setEditingModel(false)
                }}
              >
                {isSwitchingModel ? t('roster.switchingModel') : t('roster.switchModelConfirm')}
              </button>
              <button
                type="button"
                className="dsh-swarm-btn is-sm"
                disabled={isSwitchingModel}
                onClick={() => {
                  setPendingModel(modelCatalog.currentId)
                  setEditingModel(false)
                }}
              >
                {t('roster.action.cancel')}
              </button>
            </div>
          )}
        </div>
      )}

      <div className="dsh-swarm-member-foot">
        <span className="dsh-swarm-member-seq">
          {member.lastPostSeq > 0
            ? `${t('roster.lastPost', { seq: member.lastPostSeq })}${member.lastPostAt ? ` · ${formatRelativeTime(member.lastPostAt, t, now)}` : ''}`
            : t('roster.noPost')}
        </span>
        <div className="dsh-swarm-member-actions">
          {clickable && (
            <button
              type="button"
              className="dsh-swarm-btn is-sm"
              onClick={() => onOpenChat(member)}
            >
              {t('roster.action.chat')} ↗
            </button>
          )}
          {canSwitchModel && !editingModel && (
            <button
              type="button"
              className="dsh-swarm-btn is-sm"
              title={t('roster.switchModelTooltip', { name: member.name })}
              disabled={isSwitchingModel}
              onClick={() => {
                setPendingModel(modelCatalog.currentId)
                setEditingModel(true)
                if (!modelsLoaded) onRefreshModels?.()
              }}
            >
              {t('roster.switchModel')}
            </button>
          )}
          {!isCoord && member.state === 'working' && (
            <button
              type="button"
              className="dsh-swarm-btn is-sm"
              disabled={busyAction === `interrupt:${member.name}`}
              onClick={() => onInterrupt(member.name)}
            >
              {t('roster.action.interrupt')}
            </button>
          )}
          {!isCoord && member.state !== 'killed' && (
            killConfirm === member.name ? (
              <>
                <button
                  type="button"
                  className="dsh-swarm-btn is-sm is-danger"
                  disabled={busyAction === `kill:${member.name}`}
                  onClick={() => onConfirmKill(member.name)}
                >
                  {t('roster.action.confirmKill')}
                </button>
                <button
                  type="button"
                  className="dsh-swarm-btn is-sm"
                  onClick={onCancelKill}
                >
                  {t('roster.action.cancel')}
                </button>
              </>
            ) : (
              <button
                type="button"
                className="dsh-swarm-btn is-sm is-danger"
                onClick={() => onRequestKill(member.name)}
              >
                {t('roster.action.kill')}
              </button>
            )
          )}
        </div>
      </div>
    </div>
  )
}

function ScreenshotLightbox({ shots, index, sessionId, onSelectIndex, onClose, t }) {
  useEffect(() => {
    if (index === null || index < 0 || typeof document === 'undefined') return undefined
    const onKeyDown = (ev) => {
      if (ev.key === 'Escape') {
        ev.preventDefault()
        onClose()
      } else if (ev.key === 'ArrowLeft' && shots.length > 1) {
        ev.preventDefault()
        onSelectIndex((index - 1 + shots.length) % shots.length)
      } else if (ev.key === 'ArrowRight' && shots.length > 1) {
        ev.preventDefault()
        onSelectIndex((index + 1) % shots.length)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [index, shots.length, onClose, onSelectIndex])

  if (index === null || index < 0 || index >= shots.length) return null
  const shot = shots[index]
  return (
    <div
      className="dsh-swarm-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={shot.caption || shot.id}
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) onClose()
      }}
    >
      <img
        className="dsh-swarm-lightbox-img"
        src={screenshotUrl(sessionId, shot.id)}
        alt={shot.caption || `Screenshot #${shot.seq}`}
      />
      <div className="dsh-swarm-lightbox-bar">
        <div className="dsh-swarm-lightbox-meta">
          <div className="dsh-swarm-lightbox-author">
            #{shot.seq} · @{shot.author || 'unknown'}
            {shot.ts ? ` · ${formatClock(shot.ts)}` : ''}
          </div>
          {shot.caption && (
            <div className="dsh-swarm-lightbox-caption">{shot.caption}</div>
          )}
        </div>
        <div className="dsh-swarm-actions-row">
          {shots.length > 1 && (
            <>
              <button
                type="button"
                className="dsh-swarm-btn is-sm"
                onClick={() => onSelectIndex((index - 1 + shots.length) % shots.length)}
              >
                {t('timeline.prev')}
              </button>
              <button
                type="button"
                className="dsh-swarm-btn is-sm"
                onClick={() => onSelectIndex((index + 1) % shots.length)}
              >
                {t('timeline.next')}
              </button>
            </>
          )}
          <button type="button" className="dsh-swarm-btn is-sm" onClick={onClose}>
            {t('timeline.close')}
          </button>
        </div>
      </div>
    </div>
  )
}

export function SwarmTabTitle({ sessionId, useTabInfo, localeSource }) {
  const t = useSwarmT(localeSource)
  const tabInfo = typeof useTabInfo === 'function' ? useTabInfo() : null
  const effectiveSessionId = sessionId || tabInfo?.tab?.sessionId
  const store = useMemo(() => getSessionStore(effectiveSessionId), [effectiveSessionId])
  const snap = useSyncExternalStore(
    useCallback((cb) => store.subscribe(cb), [store]),
    useCallback(() => store.getSnapshot(), [store]),
    useCallback(() => store.getSnapshot(), [store]),
  )
  const workingCount = useMemo(() => {
    if (!snap?.swarm?.members) return 0
    return Object.values(snap.swarm.members).filter((m) => m.state === 'working').length
  }, [snap])

  return (
    <span className="dsh-swarm-tab-title">
      <SwarmIcon size={15} className="dsh-swarm-tab-icon" />
      <span>{t('tabTitle')}</span>
      {workingCount > 0 && (
        <span className="dsh-swarm-tab-badge">{workingCount}</span>
      )}
    </span>
  )
}

export function SwarmPane({ sessionId: propSessionId, useTabInfo, localeSource, sidebarRight, hostSurface }) {
  const t = useSwarmT(localeSource)
  const tabInfo = typeof useTabInfo === 'function' ? useTabInfo() : null
  const sessionId = propSessionId || tabInfo?.tab?.sessionId
  const store = useMemo(() => getSessionStore(sessionId), [sessionId])
  const snap = useSyncExternalStore(
    useCallback((cb) => store.subscribe(cb), [store]),
    useCallback(() => store.getSnapshot(), [store]),
    useCallback(() => store.getSnapshot(), [store]),
  )

  const [view, setView] = useState('overview')
  const [now, setNow] = useState(() => Date.now())
  const [notice, setNotice] = useState(null)
  const [busyAction, setBusyAction] = useState('')
  const [editingTitle, setEditingTitle] = useState(false)
  const [titleDraft, setTitleDraft] = useState('')
  const [confirmStopSwarm, setConfirmStopSwarm] = useState(false)
  const [killConfirm, setKillConfirm] = useState(null)

  // Board state
  const [channelFilter, setChannelFilter] = useState('__all__')
  const [searchQuery, setSearchQuery] = useState('')
  const [mentionsOnly, setMentionsOnly] = useState(false)
  const [autoScroll, setAutoScroll] = useState(true)
  const [composerChannel, setComposerChannel] = useState('main')
  const [composerText, setComposerText] = useState('')
  const [sending, setSending] = useState(false)
  const feedRef = useRef(null)
  const composerRef = useRef(null)
  const lastSeqRef = useRef(0)

  // Timeline & lightbox state
  const [shotSortNewest, setShotSortNewest] = useState(true)
  const [lightboxShots, setLightboxShots] = useState([])
  const [lightboxIndex, setLightboxIndex] = useState(null)

  const swarm = snap.swarm
  const posts = snap.posts || []

  // Refresh relative timestamps gently every 15s while mounted.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000)
    return () => clearInterval(timer)
  }, [])

  // Fetch models list lazily once an active swarm exists.
  useEffect(() => {
    if (swarm && !snap.modelsLoaded) {
      void store.loadModels()
    }
  }, [swarm, snap.modelsLoaded, store])

  // Clear stale notices automatically.
  useEffect(() => {
    if (!notice) return undefined
    const timer = setTimeout(() => setNotice(null), 5_000)
    return () => clearTimeout(timer)
  }, [notice])

  // Keep composer channel aligned when clicking a specific channel pill.
  useEffect(() => {
    if (channelFilter !== '__all__') {
      setComposerChannel(channelFilter)
    }
  }, [channelFilter])

  // Auto-scroll board feed on new posts.
  useEffect(() => {
    const newestSeq = posts.length > 0 ? posts[posts.length - 1].seq : 0
    if (view === 'board' && autoScroll && newestSeq > lastSeqRef.current && feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight
    }
    lastSeqRef.current = newestSeq
  }, [posts, view, autoScroll])

  const members = useMemo(() => sortMembers(swarm?.members), [swarm?.members])

  const counts = useMemo(() => {
    let working = 0
    let waiting = 0
    let stopped = 0
    let killed = 0
    for (const m of members) {
      if (m.state === 'working') working += 1
      else if (m.state === 'waiting') waiting += 1
      else if (m.state === 'stopped') stopped += 1
      else if (m.state === 'killed') killed += 1
    }
    return { working, waiting, stopped, killed, total: members.length }
  }, [members])

  const allChannels = useMemo(() => {
    const set = new Set(['main', ...(swarm?.channels || [])])
    for (const p of posts) {
      if (p.channel) set.add(p.channel)
    }
    return Array.from(set)
  }, [swarm?.channels, posts])

  const allShots = useMemo(() => {
    const byId = new Map()
    for (const s of swarm?.screenshots || []) {
      if (s?.id) byId.set(s.id, s)
    }
    for (const p of posts) {
      for (const s of p.screenshots || []) {
        if (s?.id && !byId.has(s.id)) {
          byId.set(s.id, {
            id: s.id,
            seq: p.seq,
            author: p.author,
            path: s.path || '',
            caption: s.caption || '',
            ts: p.ts,
          })
        }
      }
    }
    const list = Array.from(byId.values()).sort((a, b) => a.seq - b.seq || a.ts - b.ts)
    return list
  }, [swarm?.screenshots, posts])

  const sortedTimelineShots = useMemo(
    () => (shotSortNewest ? [...allShots].reverse() : allShots),
    [allShots, shotSortNewest],
  )

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return posts.filter((p) => {
      if (channelFilter !== '__all__' && p.channel !== channelFilter) return false
      if (mentionsOnly) {
        const hasMention = p.all || p.mentions.length > 0 || /@[a-zA-Z0-9_-]+/.test(p.body)
        if (!hasMention) return false
      }
      if (q) {
        const hay = `${p.author} #${p.seq} #${p.channel} ${p.body}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [posts, channelFilter, mentionsOnly, searchQuery])

  const openMemberChat = useCallback((member) => {
    if (!canOpenMemberChat(member, swarm?.rootSessionId)) return
    const addr = subagentChatResourceUrl(member.sessionId, swarm?.rootSessionId || sessionId, 'continuable')
    const openResource = tabInfo?.tab?.actions?.openResource || sidebarRight?.openResource
    if (typeof openResource === 'function') {
      openResource(addr, { preferNewPane: true })
    }
  }, [swarm?.rootSessionId, sessionId, tabInfo, sidebarRight])

  const runAction = useCallback(async (actionKey, payload, okMessage) => {
    setBusyAction(actionKey)
    try {
      const res = await dispatchSwarmAction(sessionId, payload)
      if (okMessage) {
        setNotice({ type: 'info', text: okMessage })
      }
      void store.refresh()
      return res
    } catch (err) {
      setNotice({
        type: 'error',
        text: t('notice.errorPrefix', { message: err instanceof Error ? err.message : String(err) }),
      })
      return null
    } finally {
      setBusyAction('')
    }
  }, [sessionId, store, t])

  const handleSaveTitle = async (ev) => {
    ev.preventDefault()
    const trimmed = titleDraft.trim()
    if (!trimmed) {
      setEditingTitle(false)
      return
    }
    await runAction('setTitle', { op: 'setTitle', title: trimmed })
    setEditingTitle(false)
  }

  const handleCheckStall = async () => {
    const res = await runAction('checkStall', { op: 'checkStall' })
    if (res) {
      setNotice({
        type: 'info',
        text: res.stalled ? t('notice.stallChecked') : t('notice.stallOk'),
      })
    }
  }

  const handleSendPost = async () => {
    const body = composerText.trim()
    if (!body || sending) return
    setSending(true)
    try {
      await postBoardMessage(sessionId, body, composerChannel || 'main')
      setComposerText('')
      void store.refresh()
    } catch (err) {
      setNotice({
        type: 'error',
        text: t('notice.errorPrefix', { message: err instanceof Error ? err.message : String(err) }),
      })
    } finally {
      setSending(false)
    }
  }

  const insertMention = (token) => {
    const el = composerRef.current
    const insert = `${token} `
    if (!el || typeof el.selectionStart !== 'number') {
      setComposerText((prev) => (prev && !prev.endsWith(' ') ? `${prev} ${insert}` : `${prev}${insert}`))
      return
    }
    const start = el.selectionStart
    const end = el.selectionEnd ?? start
    setComposerText((prev) => prev.slice(0, start) + insert + prev.slice(end))
    requestAnimationFrame(() => {
      try {
        el.focus()
        const pos = start + insert.length
        el.setSelectionRange(pos, pos)
      } catch {
        // Ignore selection errors.
      }
    })
  }

  const openShotLightbox = (shotsList, targetId) => {
    const idx = shotsList.findIndex((s) => s.id === targetId)
    setLightboxShots(shotsList)
    setLightboxIndex(idx >= 0 ? idx : 0)
  }

  const rootSurfaceProps = {
    className: 'dsh-swarm-root',
    'data-swarm-surface': hostSurface === 'conversation-view' ? 'conversation-view' : 'sidebar-right',
    ...(hostSurface === 'conversation-view' ? { 'data-conversation-composer-overlay': '' } : {}),
  }

  // Empty / Inactive State
  if (!swarm) {
    return (
      <div {...rootSurfaceProps} data-dsh-swarm-pane="empty">
        <div className="dsh-swarm-empty-wrap">
          <div className="dsh-swarm-empty-card">
            <div className="dsh-swarm-empty-bee">
              <BeeSprite name="coordinator" role="coordinator" state="working" size="lg" />
            </div>
            <h3 className="dsh-swarm-empty-title">
              {snap.loading && !snap.loaded ? t('empty.loading') : t('empty.title')}
            </h3>
            <p className="dsh-swarm-empty-sub">{t('empty.subtitle')}</p>
            <code className="dsh-swarm-empty-cmd">{t('empty.command')}</code>
            <div className="dsh-swarm-empty-badges">
              <span className="dsh-swarm-feature-pill">{t('empty.badge.board')}</span>
              <span className="dsh-swarm-feature-pill">{t('empty.badge.workspace')}</span>
              <span className="dsh-swarm-feature-pill">{t('empty.badge.monitor')}</span>
              <span className="dsh-swarm-feature-pill">{t('empty.badge.model')}</span>
            </div>
            {snap.error && (
              <div className="dsh-swarm-notice is-error is-full">
                <span>{snap.error}</span>
              </div>
            )}
            <button
              type="button"
              className="dsh-swarm-btn"
              disabled={snap.loading}
              onClick={() => store.refresh()}
            >
              {t('empty.refresh')}
            </button>
          </div>
        </div>
      </div>
    )
  }

  const headerTitle = swarm.title || swarm.plan?.goal?.title || t('goal.defaultTitle')
  const headerStateClass = swarm.done ? 'is-done' : swarm.active ? 'is-working' : ''
  const headerStateLabel = swarm.done ? t('status.done') : swarm.active ? t('status.active') : t('status.paused')

  const activeTotal = Math.max(1, counts.working + counts.waiting + counts.stopped)
  const goalTitle = swarm.plan?.goal?.title || swarm.title || t('goal.defaultTitle')
  const goalLine = swarm.plan?.goal?.line || (swarm.done && swarm.doneSummary ? swarm.doneSummary : t('goal.defaultLine'))

  const quickMentionTargets = [
    '@all',
    '@coordinator',
    ...members.filter((m) => m.role !== 'coordinator' && m.state !== 'killed').slice(0, 5).map((m) => `@${m.name}`),
  ]

  return (
    <div {...rootSurfaceProps} data-dsh-swarm-pane="active">
      <div className="dsh-swarm-header">
        <div className="dsh-swarm-header-top">
          <div className="dsh-swarm-title-group">
            {editingTitle ? (
              <form className="dsh-swarm-title-edit-form" onSubmit={handleSaveTitle}>
                <input
                  type="text"
                  className="dsh-swarm-input"
                  value={titleDraft}
                  placeholder={t('header.titlePlaceholder')}
                  autoFocus
                  onChange={(e) => setTitleDraft(e.target.value)}
                />
                <button type="submit" className="dsh-swarm-btn is-sm is-primary" disabled={busyAction === 'setTitle'}>
                  {t('header.save')}
                </button>
                <button type="button" className="dsh-swarm-btn is-sm" onClick={() => setEditingTitle(false)}>
                  {t('header.cancel')}
                </button>
              </form>
            ) : (
              <>
                <h2 className="dsh-swarm-title" title={headerTitle}>{headerTitle}</h2>
                <button
                  type="button"
                  className="dsh-swarm-btn is-icon is-sm"
                  title={t('header.editTitle')}
                  aria-label={t('header.editTitle')}
                  onClick={() => {
                    setTitleDraft(headerTitle)
                    setEditingTitle(true)
                  }}
                >
                  ✎
                </button>
              </>
            )}
          </div>

          <div className="dsh-swarm-actions-row">
            {swarm.active && (
              <button
                type="button"
                className="dsh-swarm-btn is-sm"
                disabled={busyAction === 'checkStall'}
                onClick={handleCheckStall}
              >
                {busyAction === 'checkStall' ? t('header.checkingStall') : t('header.checkStall')}
              </button>
            )}
            {swarm.active && (
              confirmStopSwarm ? (
                <>
                  <button
                    type="button"
                    className="dsh-swarm-btn is-sm is-danger"
                    disabled={busyAction === 'stopSwarm'}
                    onClick={async () => {
                      await runAction('stopSwarm', { op: 'stopSwarm' })
                      setConfirmStopSwarm(false)
                    }}
                  >
                    {t('header.confirmStopSwarm')}
                  </button>
                  <button
                    type="button"
                    className="dsh-swarm-btn is-sm"
                    onClick={() => setConfirmStopSwarm(false)}
                  >
                    {t('header.cancel')}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="dsh-swarm-btn is-sm is-danger"
                  onClick={() => setConfirmStopSwarm(true)}
                >
                  {t('header.stopSwarm')}
                </button>
              )
            )}
          </div>
        </div>

        <div className="dsh-swarm-header-meta">
          <div className="dsh-swarm-pills">
            <span className={`dsh-swarm-pill ${headerStateClass}`}>
              <span className={`dsh-swarm-dot ${swarm.done ? 'stopped' : swarm.active ? 'working' : 'stopped'}`} />
              {headerStateLabel}
            </span>
            {counts.working > 0 && (
              <span className="dsh-swarm-pill is-working">{t('count.working', { count: counts.working })}</span>
            )}
            {counts.waiting > 0 && (
              <span className="dsh-swarm-pill is-waiting">{t('count.waiting', { count: counts.waiting })}</span>
            )}
            {counts.stopped > 0 && (
              <span className="dsh-swarm-pill">{t('count.stopped', { count: counts.stopped })}</span>
            )}
            <span className="dsh-swarm-pill is-seq">#{swarm.latestSeq || 0}</span>
          </div>
          <span
            className="dsh-swarm-pill"
            title={snap.connected ? t('header.sseLive') : t('header.sseReconnecting')}
          >
            <span className={`dsh-swarm-dot ${snap.connected ? 'working' : 'waiting'}`} />
            {snap.connected ? t('header.sseLive') : t('header.sseReconnecting')}
          </span>
        </div>

        <div className="dsh-swarm-seg" role="tablist" aria-label={t('tabTitle')}>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'overview'}
            className={`dsh-swarm-seg-btn ${view === 'overview' ? 'is-active' : ''}`}
            onClick={() => setView('overview')}
          >
            <span>{t('nav.overview')}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'graph'}
            className={`dsh-swarm-seg-btn ${view === 'graph' ? 'is-active' : ''}`}
            onClick={() => setView('graph')}
          >
            <span>{t('nav.graph')}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'board'}
            className={`dsh-swarm-seg-btn ${view === 'board' ? 'is-active' : ''}`}
            onClick={() => setView('board')}
          >
            <span>{t('nav.board')}</span>
            {posts.length > 0 && <span className="dsh-swarm-seg-count">{posts.length}</span>}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'timeline'}
            className={`dsh-swarm-seg-btn ${view === 'timeline' ? 'is-active' : ''}`}
            onClick={() => setView('timeline')}
          >
            <span>{t('nav.timeline')}</span>
            {allShots.length > 0 && <span className="dsh-swarm-seg-count">{allShots.length}</span>}
          </button>
        </div>
      </div>

      {notice && (
        <div className={`dsh-swarm-notice ${notice.type === 'error' ? 'is-error' : ''}`} role="status">
          <span>{notice.text}</span>
          <button type="button" className="dsh-swarm-link-btn" onClick={() => setNotice(null)}>×</button>
        </div>
      )}

      {view === 'overview' && (
        <div className="dsh-swarm-body">
          {/* Goal Card */}
          <div className="dsh-swarm-goal-card">
            <span className="dsh-swarm-goal-eyebrow">{t('goal.label')}</span>
            <h3 className="dsh-swarm-goal-title">{goalTitle}</h3>
            {goalLine && <p className="dsh-swarm-goal-line">{goalLine}</p>}
            {swarm.done && swarm.doneSummary && swarm.doneSummary !== goalLine && (
              <p className="dsh-swarm-goal-line">{t('goal.doneSummary', { summary: swarm.doneSummary })}</p>
            )}
            <div className="dsh-swarm-progress-track" aria-hidden="true">
              {counts.working > 0 && (
                <div className="dsh-swarm-progress-seg working" style={{ flex: counts.working / activeTotal }} />
              )}
              {counts.waiting > 0 && (
                <div className="dsh-swarm-progress-seg waiting" style={{ flex: counts.waiting / activeTotal }} />
              )}
              {counts.stopped > 0 && (
                <div className="dsh-swarm-progress-seg stopped" style={{ flex: counts.stopped / activeTotal }} />
              )}
            </div>
            <div className="dsh-swarm-goal-foot">
              {t('goal.progress', { working: counts.working, waiting: counts.waiting, total: counts.total })}
            </div>
          </div>

          {/* Work Threads */}
          {swarm.plan?.threads?.length > 0 && (
            <section className="dsh-swarm-section">
              <div className="dsh-swarm-section-head">
                <h4 className="dsh-swarm-section-title">{t('threads.title')}</h4>
              </div>
              <div className="dsh-swarm-threads">
                {swarm.plan.threads.map((thread) => (
                  <div key={thread.id} className="dsh-swarm-thread-card">
                    <div>
                      <h5 className="dsh-swarm-thread-title">{thread.title}</h5>
                      {thread.goal && <p className="dsh-swarm-thread-goal">{thread.goal}</p>}
                    </div>
                    {thread.tasks.length > 0 && (
                      <div className="dsh-swarm-thread-tasks">
                        {thread.tasks.map((taskKey) => {
                          const member = swarm.members?.[taskKey] || null
                          const taskText = swarm.plan?.tasks?.[taskKey] || member?.briefPreview || ''
                          return (
                            <MemberChip
                              key={taskKey}
                              member={member}
                              taskKey={taskKey}
                              taskText={taskText}
                              rootSessionId={swarm.rootSessionId}
                              onOpenChat={openMemberChat}
                              t={t}
                            />
                          )
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Screenshot Filmstrip in Overview */}
          {allShots.length > 0 && (
            <section className="dsh-swarm-section">
              <div className="dsh-swarm-section-head">
                <h4 className="dsh-swarm-section-title">{t('timeline.title')}</h4>
                <button
                  type="button"
                  className="dsh-swarm-link-btn"
                  onClick={() => setView('timeline')}
                >
                  {t('timeline.viewAll', { count: allShots.length })}
                </button>
              </div>
              <div className="dsh-swarm-filmstrip">
                {allShots.map((shot) => (
                  <button
                    key={shot.id}
                    type="button"
                    className="dsh-swarm-shot-card"
                    onClick={() => openShotLightbox(allShots, shot.id)}
                  >
                    <div className="dsh-swarm-shot-thumb-wrap">
                      <img
                        className="dsh-swarm-shot-thumb"
                        src={screenshotUrl(sessionId, shot.id)}
                        alt={shot.caption || `#${shot.seq}`}
                        loading="lazy"
                      />
                      <div className="dsh-swarm-shot-badges">
                        <span className="dsh-swarm-shot-badge">#{shot.seq}</span>
                        {shot.author && <span className="dsh-swarm-shot-badge">@{shot.author}</span>}
                      </div>
                    </div>
                    <div className="dsh-swarm-shot-caption">{shot.caption || `#${shot.seq}`}</div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Roster */}
          <section className="dsh-swarm-section">
            <div className="dsh-swarm-section-head">
              <h4 className="dsh-swarm-section-title">{t('roster.title')}</h4>
              <span className="dsh-swarm-member-seq">{t('count.members', { count: members.length })}</span>
            </div>
            {members.length === 0 ? (
              <p className="dsh-swarm-empty-sub">{t('roster.empty')}</p>
            ) : (
              <div className="dsh-swarm-roster">
                {members.map((m) => (
                  <MemberCard
                    key={m.name}
                    member={m}
                    taskText={swarm.plan?.tasks?.[m.name] || ''}
                    rootSessionId={swarm.rootSessionId}
                    models={snap.models}
                    modelsLoaded={snap.modelsLoaded}
                    busyAction={busyAction}
                    killConfirm={killConfirm}
                    onRequestKill={(name) => setKillConfirm(name)}
                    onCancelKill={() => setKillConfirm(null)}
                    onConfirmKill={async (name) => {
                      await runAction(`kill:${name}`, { op: 'kill', name })
                      setKillConfirm(null)
                    }}
                    onInterrupt={(name) => runAction(`interrupt:${name}`, { op: 'interrupt', name })}
                    onSwitchModel={async (name, model) => {
                      const res = await runAction(`model:${name}`, { op: 'switchModel', name, model })
                      return Boolean(res)
                    }}
                    onRefreshModels={() => { void store.loadModels(true) }}
                    onOpenChat={openMemberChat}
                    t={t}
                    now={now}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {view === 'graph' && (
        <SwarmGraph
          swarm={swarm}
          posts={posts}
          onOpenChat={openMemberChat}
          t={t}
          now={now}
        />
      )}

      {view === 'board' && (
        <div className="dsh-swarm-board-wrap">
          <div className="dsh-swarm-board-filters">
            <div className="dsh-swarm-channel-row">
              <button
                type="button"
                className={`dsh-swarm-chip-btn ${channelFilter === '__all__' ? 'is-active' : ''}`}
                onClick={() => setChannelFilter('__all__')}
              >
                {t('board.allChannels')}
              </button>
              {allChannels.map((ch) => (
                <button
                  key={ch}
                  type="button"
                  className={`dsh-swarm-chip-btn ${channelFilter === ch ? 'is-active' : ''}`}
                  onClick={() => setChannelFilter(ch)}
                >
                  #{ch}
                </button>
              ))}
            </div>
            <div className="dsh-swarm-filter-tools">
              <input
                type="text"
                className="dsh-swarm-input"
                value={searchQuery}
                placeholder={t('board.searchPlaceholder')}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <button
                type="button"
                className={`dsh-swarm-chip-btn ${mentionsOnly ? 'is-active' : ''}`}
                onClick={() => setMentionsOnly((v) => !v)}
              >
                {t('board.mentionsOnly')}
              </button>
              <button
                type="button"
                className={`dsh-swarm-chip-btn ${autoScroll ? 'is-active' : ''}`}
                onClick={() => setAutoScroll((v) => !v)}
              >
                {t('board.autoScroll')}
              </button>
            </div>
          </div>

          <div className="dsh-swarm-feed" ref={feedRef}>
            {filteredPosts.length === 0 ? (
              <div className="dsh-swarm-empty-wrap">
                <p className="dsh-swarm-empty-sub">
                  {posts.length === 0 ? t('board.empty') : t('board.emptyFiltered')}
                </p>
              </div>
            ) : (
              filteredPosts.map((post) => {
                const hasDone = /\[done\]/.test(post.body)
                const hasStall = /\[stall\]/.test(post.body)
                const hasErr = /\[error\]/.test(post.body)
                const postCls = [
                  'dsh-swarm-post',
                  hasErr ? 'is-error' : hasStall ? 'is-stall' : hasDone ? 'is-done' : '',
                ].filter(Boolean).join(' ')
                return (
                  <article key={post.seq} className={postCls} data-swarm-seq={post.seq}>
                    <header className="dsh-swarm-post-head">
                      <div className="dsh-swarm-post-author-wrap">
                        {post.author === 'user' || post.author === 'system' ? (
                          <SwarmAuthorBadge kind={post.author} />
                        ) : (
                          <BeeSprite
                            name={post.author}
                            role={swarm.members?.[post.author]?.role}
                            state="waiting"
                            landed
                            size="sm"
                          />
                        )}
                        <span className="dsh-swarm-post-author">@{post.author}</span>
                        <span className="dsh-swarm-post-seq">#{post.seq}</span>
                        {post.channel && post.channel !== 'main' && (
                          <span className="dsh-swarm-tag is-channel">#{post.channel}</span>
                        )}
                      </div>
                      <span className="dsh-swarm-post-time" title={formatClock(post.ts)}>
                        {formatRelativeTime(post.ts, t, now) || formatClock(post.ts)}
                      </span>
                    </header>

                    <div className="dsh-swarm-post-body">
                      {renderRichBody(post.body, (target) => {
                        if (target !== 'all') setSearchQuery(`@${target}`)
                      })}
                    </div>

                    {post.screenshots?.length > 0 && (
                      <div className="dsh-swarm-post-shots">
                        {post.screenshots.map((shot) => (
                          <button
                            key={shot.id}
                            type="button"
                            className="dsh-swarm-post-shot-btn"
                            title={shot.caption || shot.path || `#${post.seq}`}
                            onClick={() => openShotLightbox(allShots, shot.id)}
                          >
                            <img
                              src={screenshotUrl(sessionId, shot.id)}
                              alt={shot.caption || `#${post.seq}`}
                              loading="lazy"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </article>
                )
              })
            )}
          </div>

          <div className="dsh-swarm-composer">
            <div className="dsh-swarm-composer-bar">
              <select
                className="dsh-swarm-channel-select"
                aria-label="Channel"
                value={composerChannel}
                onChange={(e) => setComposerChannel(e.target.value)}
              >
                {allChannels.map((ch) => (
                  <option key={ch} value={ch}>#{ch}</option>
                ))}
              </select>
              {quickMentionTargets.map((tok) => (
                <button
                  key={tok}
                  type="button"
                  className="dsh-swarm-chip-btn is-sm"
                  onClick={() => insertMention(tok)}
                >
                  {tok}
                </button>
              ))}
            </div>
            <div className="dsh-swarm-composer-row">
              <textarea
                ref={composerRef}
                className="dsh-swarm-textarea"
                rows={2}
                value={composerText}
                placeholder={t('board.composerPlaceholder')}
                onChange={(e) => setComposerText(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !e.nativeEvent?.isComposing) {
                    e.preventDefault()
                    void handleSendPost()
                  }
                }}
              />
              <button
                type="button"
                className="dsh-swarm-btn is-primary"
                disabled={sending || !composerText.trim()}
                onClick={handleSendPost}
              >
                {sending ? t('board.sending') : t('board.send')}
              </button>
            </div>
          </div>
        </div>
      )}

      {view === 'timeline' && (
        <div className="dsh-swarm-body">
          <div className="dsh-swarm-section-head">
            <h4 className="dsh-swarm-section-title">{t('timeline.title')}</h4>
            {allShots.length > 1 && (
              <button
                type="button"
                className="dsh-swarm-btn is-sm"
                onClick={() => setShotSortNewest((v) => !v)}
              >
                {shotSortNewest ? t('timeline.sortNewest') : t('timeline.sortChrono')}
              </button>
            )}
          </div>
          {sortedTimelineShots.length === 0 ? (
            <div className="dsh-swarm-empty-wrap">
              <p className="dsh-swarm-empty-sub is-centered">
                {t('timeline.empty')}
              </p>
            </div>
          ) : (
            <div className="dsh-swarm-timeline-grid">
              {sortedTimelineShots.map((shot) => (
                <button
                  key={shot.id}
                  type="button"
                  className="dsh-swarm-shot-card"
                  onClick={() => openShotLightbox(sortedTimelineShots, shot.id)}
                >
                  <div className="dsh-swarm-shot-thumb-wrap">
                    <img
                      className="dsh-swarm-shot-thumb"
                      src={screenshotUrl(sessionId, shot.id)}
                      alt={shot.caption || `#${shot.seq}`}
                      loading="lazy"
                    />
                    <div className="dsh-swarm-shot-badges">
                      <span className="dsh-swarm-shot-badge">#{shot.seq}</span>
                      {shot.author && <span className="dsh-swarm-shot-badge">@{shot.author}</span>}
                    </div>
                  </div>
                  <div className="dsh-swarm-shot-caption" title={shot.caption || shot.path}>
                    {shot.caption || shot.path || `#${shot.seq}`}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <ScreenshotLightbox
        shots={lightboxShots}
        index={lightboxIndex}
        sessionId={sessionId}
        onSelectIndex={setLightboxIndex}
        onClose={() => setLightboxIndex(null)}
        t={t}
      />
    </div>
  )
}
