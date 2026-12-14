/**
 * Browser client entry for `dsh-swarm`.
 * Registers the Swarm right-sidebar tab, Session Panel activity, defensive tool cards,
 * bilingual dictionaries (zh/en, Chinese-first), and adaptive styles.
 */

import { disposeAllStores, getSessionStore, normalizePost, normalizeSwarmSnapshot } from './api.js'
import { LOCALE_NS, createSwarmTranslator, en, resolveSwarmLocale, zh } from './locales.js'
import { buildSwarmActivityItems, registerSessionPanelSwarm } from './SessionPanelSwarm.jsx'
import { mountSwarmStyles } from './styles.js'
import { SWARM_TAB_ID, SWARM_TAB_KIND, SwarmGuideIcon, SwarmPane, SwarmTabTitle } from './SwarmPane.jsx'
import { buildSwarmToolViewModel, registerSwarmToolCards } from './ToolCards.jsx'

export const inject = ['slots']

function createLocaleBridge(ctx) {
  let raw = ctx.get?.('locale')
  const listeners = new Set()
  const notify = () => {
    for (const fn of Array.from(listeners)) {
      try {
        fn()
      } catch {
        // Keep other subscribers alive.
      }
    }
  }

  if (typeof ctx.inject === 'function') {
    ctx.inject(['locale'], (scope) => {
      raw = scope.locale
      if (typeof scope.locale?.register === 'function') {
        scope.effect(() => scope.locale.register(LOCALE_NS, { zh, en }), 'dsh-swarm: locale dictionaries')
      }
      if (typeof scope.locale?.subscribe === 'function') {
        scope.effect(() => scope.locale.subscribe(notify), 'dsh-swarm: locale subscription')
      }
      notify()
      return () => {
        if (raw === scope.locale) raw = undefined
        notify()
      }
    })
  }

  return {
    get raw() {
      return raw
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

export function apply(ctx) {
  ctx.effect(() => mountSwarmStyles(), 'dsh-swarm: styles')
  ctx.effect(() => () => disposeAllStores(), 'dsh-swarm: api stores')

  const localeSource = createLocaleBridge(ctx)
  const getT = () => createSwarmTranslator(resolveSwarmLocale(localeSource.raw))

  if (typeof ctx.inject === 'function') {
    ctx.inject(['sidebarRightTabs', 'sidebarRight'], (scope) => {
      scope.effect(() => scope.sidebarRightTabs.register({
        id: SWARM_TAB_ID,
        kind: SWARM_TAB_KIND,
        priority: 'extension',
        title: () => getT()('tabTitle'),
        guide: [{
          id: 'overview',
          order: 40,
          title: () => getT()('tabTitle'),
          description: () => getT()('tabDesc'),
          icon: SwarmGuideIcon,
        }],
      }), 'dsh-swarm: sidebar tab type')

      if (scope.slots?.inject) {
        scope.slots.inject('sidebar.right.pane.tab', () => scope.slots.register({
          name: 'sidebar.right.pane.tab',
          key: SWARM_TAB_ID,
          inject: () => ({ localeSource, sidebarRight: scope.sidebarRight }),
        }, SwarmPane))

        scope.slots.inject('sidebar.right.pane.tab.title', () => scope.slots.register({
          name: 'sidebar.right.pane.tab.title',
          key: SWARM_TAB_ID,
          inject: () => ({ localeSource }),
        }, SwarmTabTitle))
      }
    })
  }

  registerSessionPanelSwarm(ctx, localeSource)
  registerSwarmToolCards(ctx, localeSource)
}

export const __test = {
  SWARM_TAB_ID,
  SWARM_TAB_KIND,
  LOCALE_NS,
  zh,
  en,
  createSwarmTranslator,
  resolveSwarmLocale,
  getSessionStore,
  disposeAllStores,
  normalizePost,
  normalizeSwarmSnapshot,
  buildSwarmActivityItems,
  buildSwarmToolViewModel,
  SwarmPane,
  SwarmTabTitle,
  SwarmGuideIcon,
}
