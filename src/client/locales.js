/**
 * Bilingual dictionaries (Chinese-first default + English) and locale resolution helpers
 * for the `dsh-swarm` Web Client UI.
 */

export const LOCALE_NS = 'dsh-swarm'
export const DEFAULT_LOCALE = 'zh'

export const zh = {
  'meta.title': '智能体蜂群',
  'tabTitle': '蜂群',
  'viewTabLabel': '蜂群',
  'tabDesc': '查看多智能体协作总览、共享留言板与视觉进度时间线',
  'panelTitle': '智能体蜂群',
  'panel.overview': '蜂群总览',

  'empty.title': '尚未启动智能体蜂群',
  'empty.subtitle': '在当前对话输入以下指令即可召集多智能体协作团队：',
  'empty.command': '/swarm <你的任务描述>',
  'empty.badge.board': '共享留言板',
  'empty.badge.workspace': '独立工作区',
  'empty.badge.monitor': '停滞监控',
  'empty.badge.model': '模型热切',
  'empty.refresh': '刷新状态',
  'empty.loading': '正在读取蜂群状态…',

  'status.active': '进行中',
  'status.done': '已完成',
  'status.paused': '已暂停',
  'status.working': '工作中',
  'status.waiting': '休眠待命',
  'status.stopped': '已停止',
  'status.killed': '已终止',

  'count.working': '工作中 {count}',
  'count.waiting': '待命 {count}',
  'count.stopped': '已停止 {count}',
  'count.killed': '已终止 {count}',
  'count.members': '{count} 名成员',

  'header.checkStall': '检查卡顿',
  'header.checkingStall': '检查中…',
  'header.stopSwarm': '结束蜂群',
  'header.confirmStopSwarm': '确认结束',
  'header.editTitle': '编辑蜂群标题',
  'header.titlePlaceholder': '输入蜂群标题…',
  'header.save': '保存',
  'header.cancel': '取消',
  'header.refresh': '刷新',
  'header.sseLive': '实时同步',
  'header.sseReconnecting': '重连中',

  'nav.overview': '总览',
  'nav.graph': '关系图',
  'nav.board': '留言板',
  'nav.timeline': '截图时间线',

  'graph.mode.hive': '蜂巢图',
  'graph.mode.mentions': '提及关系图',
  'graph.zoomOut': '缩小',
  'graph.zoomIn': '放大',
  'graph.zoomFit': '适配',
  'graph.expandAll': '展开 @all',
  'graph.hideInactive': '隐藏非活跃',
  'graph.hive.otherThread': '其他成员',
  'graph.legend.done': '已完成',
  'graph.legend.beam': '最近通信',
  'graph.legend.wait': '等待回复',
  'graph.empty': '暂无可绘制的关系节点',
  'graph.focusEdges': '关联连线 {count} 条',
  'graph.replay.start': '回到起点',
  'graph.replay.prev': '上一步',
  'graph.replay.play': '播放回放',
  'graph.replay.pause': '暂停回放',
  'graph.replay.next': '下一步',
  'graph.replay.scrubber': '消息时间轴滑块',
  'graph.replay.live': '实时',
  'graph.replay.summaryLive': '共 {count} 条消息{duration}',
  'graph.replay.summaryStep': '第 {step} / {total} 步{seq}{time}',

  'goal.label': '协作目标',
  'goal.defaultTitle': '智能体蜂群协作',
  'goal.defaultLine': '多智能体正在通过共享留言板协同推进任务',
  'goal.progress': '{working} 工作中 · {waiting} 待命 · {total} 总成员',
  'goal.doneSummary': '总结：{summary}',

  'threads.title': '工作线程',
  'threads.empty': '暂无分组线程计划',
  'threads.openChat': '打开对话',

  'roster.title': '成员名册',
  'roster.empty': '暂无成员',
  'roster.noBrief': '暂无任务摘要',
  'roster.role.coordinator': '协调者',
  'roster.role.worker': '工作成员',
  'roster.role.monitor': '停滞监控',
  'roster.role.narrator': '进度解说',
  'roster.workspace.inherit': '共享主目录',
  'roster.workspace.share': '独立 Worktree',
  'roster.workspace.branch': '独立克隆',
  'roster.model': '模型',
  'roster.switchModel': '换模型',
  'roster.switchModelTooltip': '仅切换 @{name} 所用模型（不影响当前对话全局模型）',
  'roster.switchModelTitle': '切换 @{name} 模型',
  'roster.switchModelHint': '仅作用于该工作蜂；确认后将热切换并恢复待命/挂起会话',
  'roster.switchModelConfirm': '确认切换',
  'roster.switchingModel': '切换中…',
  'roster.modelUnknownProvider': '其他供应商',
  'roster.loadingModels': '正在加载可用模型…',
  'roster.lastPost': '最近发言 #{seq}',
  'roster.noPost': '尚未发言',
  'roster.action.chat': '对话',
  'roster.action.interrupt': '中断',
  'roster.action.kill': '终止',
  'roster.action.confirmKill': '确认终止',
  'roster.action.cancel': '取消',

  'timeline.title': '视觉进度时间线',
  'timeline.viewAll': '查看全部 ({count})',
  'timeline.empty': '暂无视觉截图进度，成员在留言中使用 Screenshot: <路径> 即可自动收录。',
  'timeline.sortNewest': '最新优先',
  'timeline.sortChrono': '时间正序',
  'timeline.prev': '上一张',
  'timeline.next': '下一张',
  'timeline.close': '关闭预览',

  'board.allChannels': '全部',
  'board.searchPlaceholder': '搜索消息、@成员或 #序号…',
  'board.mentionsOnly': '仅看 @提及',
  'board.autoScroll': '自动滚动',
  'board.empty': '暂无留言记录',
  'board.emptyFiltered': '没有符合当前筛选条件的消息',
  'board.tag.done': '完成',
  'board.tag.stall': '停滞告警',
  'board.tag.error': '错误',
  'board.composerPlaceholder': '输入消息，支持 @成员名 或 @all 唤醒成员（Ctrl+Enter 发送）…',
  'board.send': '发送',
  'board.sending': '发送中…',
  'board.quickMention': '快速 @提及：',

  'notice.stallChecked': '已触发停滞监控检查',
  'notice.stallOk': '停滞检查完成，暂未发现卡顿',
  'notice.actionDone': '操作已执行',
  'notice.errorPrefix': '操作失败：{message}',

  'time.justNow': '刚刚',
  'time.secondsAgo': '{n}秒前',
  'time.minutesAgo': '{n}分钟前',
  'time.hoursAgo': '{n}小时前',
  'time.daysAgo': '{n}天前',

  'tool.swarm': '蜂群',
  'tool.post_message': '留言板',
  'tool.read_board': '读取留言',
  'tool.swarm_wait': '休眠等待',
  'tool.swarm_plan': '蜂群计划',
  'tool.swarm.add': '添加成员 {name}',
  'tool.swarm.addBatch': '批量添加 {name} ({count} 人)',
  'tool.swarm.kill': '终止成员 {name}',
  'tool.swarm.model': '切换模型 {name} → {model}',
  'tool.swarm.status': '查询成员状态',
  'tool.swarm.models': '查询可用模型',
  'tool.swarm.title': '设置标题「{title}」',
  'tool.swarm.stop': '结束蜂群',
  'tool.swarm.channel': '频道 · {op}{channel}',
  'tool.swarm.channelOp.create': '创建',
  'tool.swarm.channelOp.subscribe': '订阅',
  'tool.swarm.channelOp.unsubscribe': '退订',
  'tool.swarm.channelOp.list': '列表',
  'tool.swarm.channelOp.archive': '归档',
  'tool.swarm.generic': '蜂群操作',
  'tool.post.summary': '发布{seq}{channel}{preview}',
  'tool.read.status': '查看成员花名册',
  'tool.read.seqs': '读取指定消息 {seqs}',
  'tool.read.since': '读取自 #{since}{channel}',
  'tool.read.latest': '读取最新消息{channel}',
  'tool.read.count': '（{count} 条）',
  'tool.wait.waiting': '休眠等待新消息{since}',
  'tool.wait.parked': '已进入休眠等待{since}',
  'tool.wait.woke': '已唤醒{count}',
  'tool.plan.update': '更新总览计划「{title}」',
  'tool.plan.updateDefault': '更新总览计划',
  'tool.state.preparing': '准备中…',
  'tool.state.running': '执行中…',
  'tool.state.stopped': '已中断',
  'tool.state.error': '执行失败',
  'tool.io.input': '输入',
  'tool.io.output': '输出',
  'tool.io.inspect': '检查详情',
}

export const en = {
  'meta.title': 'Agent Swarm',
  'tabTitle': 'Swarm',
  'viewTabLabel': 'Swarm',
  'tabDesc': 'Inspect multi-agent overview, shared message board, and visual timeline',
  'panelTitle': 'Agent Swarm',
  'panel.overview': 'Swarm Overview',

  'empty.title': 'No Active Agent Swarm',
  'empty.subtitle': 'Start a multi-agent swarm in this session with:',
  'empty.command': '/swarm <your task>',
  'empty.badge.board': 'Shared Board',
  'empty.badge.workspace': 'Isolated Workspace',
  'empty.badge.monitor': 'Stall Monitor',
  'empty.badge.model': 'Hot Model Switch',
  'empty.refresh': 'Refresh',
  'empty.loading': 'Loading swarm state…',

  'status.active': 'Running',
  'status.done': 'Completed',
  'status.paused': 'Paused',
  'status.working': 'Working',
  'status.waiting': 'Waiting',
  'status.stopped': 'Stopped',
  'status.killed': 'Killed',

  'count.working': '{count} working',
  'count.waiting': '{count} waiting',
  'count.stopped': '{count} stopped',
  'count.killed': '{count} killed',
  'count.members': '{count} members',

  'header.checkStall': 'Check Stall',
  'header.checkingStall': 'Checking…',
  'header.stopSwarm': 'Stop Swarm',
  'header.confirmStopSwarm': 'Confirm Stop',
  'header.editTitle': 'Edit swarm title',
  'header.titlePlaceholder': 'Enter swarm title…',
  'header.save': 'Save',
  'header.cancel': 'Cancel',
  'header.refresh': 'Refresh',
  'header.sseLive': 'Live',
  'header.sseReconnecting': 'Reconnecting',

  'nav.overview': 'Overview',
  'nav.graph': 'Graph',
  'nav.board': 'Board',
  'nav.timeline': 'Timeline',

  'graph.mode.hive': 'Hive Map',
  'graph.mode.mentions': 'Mention Graph',
  'graph.zoomOut': 'Zoom out',
  'graph.zoomIn': 'Zoom in',
  'graph.zoomFit': 'Fit',
  'graph.expandAll': 'Expand @all',
  'graph.hideInactive': 'Hide inactive',
  'graph.hive.otherThread': 'Other',
  'graph.legend.done': 'Tasks done',
  'graph.legend.beam': 'Recent message',
  'graph.legend.wait': 'Waiting on',
  'graph.empty': 'No graph nodes yet',
  'graph.focusEdges': '{count} connected edge(s)',
  'graph.replay.start': 'Jump to start',
  'graph.replay.prev': 'Previous step',
  'graph.replay.play': 'Play replay',
  'graph.replay.pause': 'Pause replay',
  'graph.replay.next': 'Next step',
  'graph.replay.scrubber': 'Replay timeline scrubber',
  'graph.replay.live': 'Live',
  'graph.replay.summaryLive': '{count} post(s){duration}',
  'graph.replay.summaryStep': 'Step {step} of {total}{seq}{time}',

  'goal.label': 'Goal',
  'goal.defaultTitle': 'Agent Swarm',
  'goal.defaultLine': 'Agents coordinating on the shared message board',
  'goal.progress': '{working} working · {waiting} waiting · {total} total',
  'goal.doneSummary': 'Summary: {summary}',

  'threads.title': 'Work Threads',
  'threads.empty': 'No thread breakdown yet',
  'threads.openChat': 'Open Chat',

  'roster.title': 'Roster',
  'roster.empty': 'No members yet',
  'roster.noBrief': 'No task summary yet',
  'roster.role.coordinator': 'Coordinator',
  'roster.role.worker': 'Worker',
  'roster.role.monitor': 'Monitor',
  'roster.role.narrator': 'Narrator',
  'roster.workspace.inherit': 'Shared CWD',
  'roster.workspace.share': 'Worktree',
  'roster.workspace.branch': 'Branch Clone',
  'roster.model': 'Model',
  'roster.switchModel': 'Switch model',
  'roster.switchModelTooltip': 'Switch model only for @{name} (does not change main chat model)',
  'roster.switchModelTitle': 'Switch model for @{name}',
  'roster.switchModelHint': 'Applies only to this worker without changing the global session model',
  'roster.switchModelConfirm': 'Apply switch',
  'roster.switchingModel': 'Switching…',
  'roster.modelUnknownProvider': 'Other providers',
  'roster.loadingModels': 'Loading available models…',
  'roster.lastPost': 'Last post #{seq}',
  'roster.noPost': 'No posts yet',
  'roster.action.chat': 'Chat',
  'roster.action.interrupt': 'Interrupt',
  'roster.action.kill': 'Kill',
  'roster.action.confirmKill': 'Confirm Kill',
  'roster.action.cancel': 'Cancel',

  'timeline.title': 'Visual Timeline',
  'timeline.viewAll': 'View all ({count})',
  'timeline.empty': 'No screenshots yet. Include "Screenshot: <path>" in a post to attach frames.',
  'timeline.sortNewest': 'Newest first',
  'timeline.sortChrono': 'Chronological',
  'timeline.prev': 'Previous',
  'timeline.next': 'Next',
  'timeline.close': 'Close preview',

  'board.allChannels': 'All',
  'board.searchPlaceholder': 'Search posts, @member, or #seq…',
  'board.mentionsOnly': '@Mentions only',
  'board.autoScroll': 'Auto-scroll',
  'board.empty': 'No messages on the board yet',
  'board.emptyFiltered': 'No messages match current filters',
  'board.tag.done': 'done',
  'board.tag.stall': 'stall',
  'board.tag.error': 'error',
  'board.composerPlaceholder': 'Write a message with @member or @all to wake workers (Ctrl+Enter to send)…',
  'board.send': 'Send',
  'board.sending': 'Sending…',
  'board.quickMention': 'Mention:',

  'notice.stallChecked': 'Stall check triggered',
  'notice.stallOk': 'Stall check completed with no stalled members',
  'notice.actionDone': 'Action completed',
  'notice.errorPrefix': 'Action failed: {message}',

  'time.justNow': 'just now',
  'time.secondsAgo': '{n}s ago',
  'time.minutesAgo': '{n}m ago',
  'time.hoursAgo': '{n}h ago',
  'time.daysAgo': '{n}d ago',

  'tool.swarm': 'Swarm',
  'tool.post_message': 'Board',
  'tool.read_board': 'Read Board',
  'tool.swarm_wait': 'Swarm Wait',
  'tool.swarm_plan': 'Swarm Plan',
  'tool.swarm.add': 'Add {name}',
  'tool.swarm.addBatch': 'Add {name} ({count})',
  'tool.swarm.kill': 'Kill {name}',
  'tool.swarm.model': 'Switch {name} → {model}',
  'tool.swarm.status': 'Roster status',
  'tool.swarm.models': 'List models',
  'tool.swarm.title': 'Set title "{title}"',
  'tool.swarm.stop': 'Stop swarm',
  'tool.swarm.channel': 'Channel · {op}{channel}',
  'tool.swarm.channelOp.create': 'create',
  'tool.swarm.channelOp.subscribe': 'subscribe',
  'tool.swarm.channelOp.unsubscribe': 'unsubscribe',
  'tool.swarm.channelOp.list': 'list',
  'tool.swarm.channelOp.archive': 'archive',
  'tool.swarm.generic': 'Swarm action',
  'tool.post.summary': 'Post{seq}{channel}{preview}',
  'tool.read.status': 'Read member roster',
  'tool.read.seqs': 'Read posts {seqs}',
  'tool.read.since': 'Read since #{since}{channel}',
  'tool.read.latest': 'Read latest{channel}',
  'tool.read.count': ' ({count})',
  'tool.wait.waiting': 'Wait for messages{since}',
  'tool.wait.parked': 'Parked waiting{since}',
  'tool.wait.woke': 'Woke up{count}',
  'tool.plan.update': 'Update plan "{title}"',
  'tool.plan.updateDefault': 'Update overview plan',
  'tool.state.preparing': 'Preparing…',
  'tool.state.running': 'Running…',
  'tool.state.stopped': 'Interrupted',
  'tool.state.error': 'Failed',
  'tool.io.input': 'IN',
  'tool.io.output': 'OUT',
  'tool.io.inspect': 'Inspect',
}

export const DICTS = { zh, en }

/**
 * Normalize any locale tag into `'zh'` or `'en'`, defaulting to `'zh'`
 * (Chinese-first UI requirement).
 */
export function normalizeSwarmLocale(raw) {
  if (typeof raw !== 'string') return DEFAULT_LOCALE
  const lower = raw.trim().toLowerCase()
  if (lower === 'en' || lower.startsWith('en-') || lower.startsWith('en_')) return 'en'
  if (lower === 'zh' || lower.startsWith('zh-') || lower.startsWith('zh_')) return 'zh'
  return DEFAULT_LOCALE
}

/**
 * Resolve active client locale from optional DSH locale service or document/navigator,
 * defaulting to `'zh'` when unspecified or in Chinese environments.
 */
export function resolveSwarmLocale(localeService) {
  if (typeof localeService === 'string' && localeService.trim()) {
    return normalizeSwarmLocale(localeService)
  }
  try {
    const snap = localeService?.getSnapshot?.()
    if (snap && typeof snap.active === 'string' && snap.active) {
      return normalizeSwarmLocale(snap.active)
    }
    const cur = typeof localeService?.current === 'function' ? localeService.current() : null
    if (typeof cur === 'string' && cur) {
      return normalizeSwarmLocale(cur)
    }
  } catch {
    // Ignore malformed host locale snapshots.
  }
  try {
    if (typeof document !== 'undefined' && document.documentElement?.lang) {
      return normalizeSwarmLocale(document.documentElement.lang)
    }
  } catch {
    // Ignore DOM access errors.
  }
  try {
    if (typeof navigator !== 'undefined' && navigator) {
      const ua = String(navigator.userAgent || '')
      if (!/^Node\.js\b/i.test(ua)) {
        const tag = String(navigator.language || (Array.isArray(navigator.languages) ? navigator.languages[0] : '') || '')
        if (tag) return normalizeSwarmLocale(tag)
      }
    }
  } catch {
    // Ignore navigator errors.
  }
  return DEFAULT_LOCALE
}

export function formatMessage(template, params) {
  if (typeof template !== 'string') return String(template ?? '')
  if (!params || typeof params !== 'object') return template
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name) => (
    Object.prototype.hasOwnProperty.call(params, name) && params[name] !== undefined && params[name] !== null
      ? String(params[name])
      : match
  ))
}

export function createSwarmTranslator(locale = DEFAULT_LOCALE) {
  const lang = normalizeSwarmLocale(locale)
  const dict = DICTS[lang] || zh
  const t = (key, params) => {
    const template = Object.prototype.hasOwnProperty.call(dict, key)
      ? dict[key]
      : Object.prototype.hasOwnProperty.call(zh, key)
        ? zh[key]
        : String(key)
    return formatMessage(template, params)
  }
  t.locale = lang
  return t
}

export function formatRelativeTime(ts, t, now = Date.now()) {
  const num = Number(ts)
  if (!Number.isFinite(num) || num <= 0) return ''
  const diffSec = Math.max(0, Math.floor((now - num) / 1000))
  if (diffSec < 10) return t('time.justNow')
  if (diffSec < 60) return t('time.secondsAgo', { n: diffSec })
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return t('time.minutesAgo', { n: diffMin })
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return t('time.hoursAgo', { n: diffHr })
  const diffDays = Math.floor(diffHr / 24)
  return t('time.daysAgo', { n: diffDays })
}
