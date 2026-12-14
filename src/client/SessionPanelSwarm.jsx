import React from 'react'
import { dispatchSwarmAction, getSessionStore, subagentChatResourceUrl } from './api.js'
import { createSwarmTranslator, resolveSwarmLocale } from './locales.js'
import { SWARM_TAB_KIND, SwarmIcon } from './SwarmPane.jsx'

export const SWARM_ACTIVITY_ID = 'dsh-swarm'
export const SWARM_ACTIVITY_ORDER = 210

const EMPTY_ITEMS = Object.freeze([])

const MEMBER_STATUS_MAP = {
  working: 'running',
  waiting: 'waiting',
  stopped: 'inactive',
  killed: 'canceled',
}

const STATE_RANK = {
  working: 0,
  waiting: 1,
  stopped: 2,
  killed: 3,
}

function openSwarmTab(ctx, sessionId) {
  const sr = ctx?.sidebarRight
  if (!sr) return
  try {
    const mountedId = sr.mounted?.getSnapshot?.()
    if (mountedId === sessionId || typeof sr.openTabIn !== 'function') {
      sr.openTab?.(SWARM_TAB_KIND)
    } else {
      sr.openTabIn(sessionId, SWARM_TAB_KIND)
    }
  } catch {
    // Fallback if surface is not mounted yet.
    try {
      sr.openTab?.(SWARM_TAB_KIND)
    } catch {
      // Ignore navigation errors.
    }
  }
}

function openWorkerAside(ctx, childSessionId, rootSessionId) {
  const sr = ctx?.sidebarRight
  if (!sr || typeof sr.openResource !== 'function' || !childSessionId) return
  const addr = subagentChatResourceUrl(childSessionId, rootSessionId, 'continuable')
  try {
    sr.openResource(addr, { preferNewPane: true })
  } catch {
    // Ignore navigation errors when sidebar is unavailable.
  }
}

/**
 * Pure projection from a Swarm snapshot to DSH `SessionPanelActivityItem[]`.
 * Returns `[]` cleanly when no Swarm exists for the session so Session Panel hides the section.
 */
export function buildSwarmActivityItems(swarm, sessionId, t, actions = {}) {
  if (!swarm || typeof swarm !== 'object') return EMPTY_ITEMS
  const members = Object.values(swarm.members || {})
  let workingCount = 0
  let waitingCount = 0
  for (const m of members) {
    if (m.state === 'working') workingCount += 1
    else if (m.state === 'waiting') waitingCount += 1
  }

  const overviewStatus = swarm.done
    ? 'done'
    : (workingCount > 0 || swarm.active ? 'running' : 'inactive')
  const overviewStatusText = swarm.done
    ? t('status.done')
    : swarm.active
      ? t('status.active')
      : t('status.paused')

  const overviewTitle = swarm.title || swarm.plan?.goal?.title || t('panel.overview')
  const overviewItems = [
    {
      id: 'swarm:overview',
      status: overviewStatus,
      text: `${overviewTitle} · #${swarm.latestSeq || 0}`,
      time: swarm.updatedAt || swarm.createdAt || null,
      action: actions.openOverview
        ? { kind: 'goto', onClick: actions.openOverview }
        : undefined,
      details: {
        title: overviewTitle,
        statusText: overviewStatusText,
        description: [
          swarm.plan?.goal?.line,
          t('goal.progress', { working: workingCount, waiting: waitingCount, total: members.length }),
        ].filter(Boolean),
      },
      weight: 2,
    },
  ]

  const workers = members
    .filter((m) => m.role !== 'coordinator')
    .sort((a, b) => (STATE_RANK[a.state] ?? 4) - (STATE_RANK[b.state] ?? 4) || a.name.localeCompare(b.name))

  for (const m of workers) {
    const taskSnippet = swarm.plan?.tasks?.[m.name] || m.briefPreview || ''
    const status = MEMBER_STATUS_MAP[m.state] || 'inactive'
    const stateKey = `status.${m.state}`
    const stateLabel = t(stateKey) === stateKey ? m.state : t(stateKey)
    const canOpenChat = Boolean(m.sessionId && m.sessionId !== swarm.rootSessionId)

    overviewItems.push({
      id: `member:${m.name}`,
      status,
      text: taskSnippet ? `@${m.name} · ${taskSnippet}` : `@${m.name}`,
      time: m.lastPostAt || m.createdAt || null,
      action: canOpenChat && actions.openWorker
        ? { kind: 'goto', onClick: () => actions.openWorker(m) }
        : undefined,
      onStop: m.state === 'working' && actions.interruptWorker
        ? () => actions.interruptWorker(m.name)
        : undefined,
      details: {
        title: `@${m.name}`,
        statusText: stateLabel,
        description: [m.model, taskSnippet].filter(Boolean),
      },
      weight: 1,
    })
  }

  return overviewItems
}

export function SwarmActivityIcon() {
  return <SwarmIcon size={16} />
}

export function registerSessionPanelSwarm(ctx, localeSource) {
  const getT = () => createSwarmTranslator(resolveSwarmLocale(localeSource?.raw ?? localeSource))

  const disposers = []

  if (ctx.slots?.inject) {
    disposers.push(
      ctx.slots.inject('conversation.session.panel.activity.icon', () => ctx.slots.register({
        name: 'conversation.session.panel.activity.icon',
        key: SWARM_ACTIVITY_ID,
      }, SwarmActivityIcon)),
    )
  }

  ctx.inject(['sessionPanelActivities'], (scope) => {
    scope.effect(() => scope.sessionPanelActivities.register({
      id: SWARM_ACTIVITY_ID,
      order: SWARM_ACTIVITY_ORDER,
      showOnIsland: true,
      title: () => getT()('panelTitle'),
      observe: (sessionId) => {
        const store = getSessionStore(sessionId)
        let cachedSnap
        let cachedLocale = ''
        let cachedItems = EMPTY_ITEMS

        const openOverview = () => openSwarmTab(ctx, sessionId)
        const openWorker = (member) => openWorkerAside(ctx, member.sessionId, store.getSnapshot().swarm?.rootSessionId || sessionId)
        const interruptWorker = async (name) => {
          try {
            const res = await dispatchSwarmAction(sessionId, { op: 'interrupt', name })
            return res?.ok !== false
          } catch {
            return false
          }
        }

        const read = () => {
          const snap = store.getSnapshot()
          const locale = resolveSwarmLocale(localeSource?.raw ?? localeSource)
          if (snap !== cachedSnap || locale !== cachedLocale) {
            cachedSnap = snap
            cachedLocale = locale
            cachedItems = buildSwarmActivityItems(
              snap.swarm,
              sessionId,
              createSwarmTranslator(locale),
              { openOverview, openWorker, interruptWorker },
            )
          }
          return cachedItems
        }

        return {
          getSnapshot: read,
          subscribe: (listener) => {
            const offStore = store.subscribe(listener)
            const offLocale = localeSource?.subscribe ? localeSource.subscribe(listener) : () => {}
            return () => {
              offStore()
              offLocale()
            }
          },
        }
      },
    }), 'dsh-swarm: session panel activity')
  })

  return () => {
    for (const dispose of disposers) {
      try {
        dispose?.()
      } catch {
        // Ignore teardown errors.
      }
    }
  }
}
