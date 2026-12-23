import { number } from './projection.js'
export const MOODS = {
  idle: ['空闲陪伴', 'Resting', '今天也一起创造点什么吧。'],
  coding: ['疯狂打码中', 'Coding', '键盘冒烟了，工具正在执行！'],
  thinking: ['思考中', 'Thinking', '正在寻找下一步的解法…'],
  waiting: ['等你回答', 'Needs you', '有审批或问题需要你处理。'],
  error: ['出错了', 'Error', '遇到问题了，看看任务里的错误信息。'],
  happy: ['任务完成', 'Completed', '完成啦！击个掌再继续吧。'],
  sleeping: ['打盹中', 'Sleeping', '没有任务，先眯一会儿。'],
  loading: ['连接中', 'Connecting', '正在读取 DSH 任务状态…'],
  offline: ['状态不可用', 'Unavailable', '连接恢复后会继续同步。'],
  loved: ['被摸摸了', 'Loved', '收到你的鼓励啦！'], eating: ['开饭啦', 'Eating', '能量补充完毕！'],
  playing: ['追球中', 'Playing', '接住！再来一次！'], dancing: ['跳支舞', 'Dancing', '庆祝今天的小进步。'],
}
export function summarize(list, statuses, available, now) {
  const ids = Array.isArray(list?.ids) ? list.ids : []
  const snapshots = [], tasks = []
  let running = 0, waiting = 0, activeTools = 0, unread = 0, failed = 0, lastAt = 0, last = null
  for (const id of ids) {
    const row = list.byId?.[id], status = statuses?.get?.(id)
    const view = list.projectionsBySession?.[id]?.values?.emotionPet || row?.projectionValues?.emotionPet
    if (view) { snapshots.push([id, view]); const at=number(view.lastAt); if (at <= now && at > lastAt) { lastAt = at; last = view.last } }
    const run = status?.running ?? row?.running
    if(run)activeTools+=number(view?.activeTools)
    running += +Boolean(run); waiting += +Boolean(status?.pendingInteraction); unread += +Boolean(status?.completionUnread)
    failed += +Boolean(status?.completionFailed && status?.completionUnread)
    tasks.push({ id, title: String(row?.title || id).slice(0, 80), completionFailed:Boolean(status?.completionFailed), mood: status?.pendingInteraction ? 'waiting' : run ? (view?.activeTools ? 'coding' : 'thinking') : status?.completionFailed && status?.completionUnread ? 'error' : status?.completionUnread ? 'happy' : 'idle' })
  }
  let mood = 'idle'
  if (!available) mood = 'offline'
  else if (list?.phase !== 'ready') mood = 'loading'
  else if (waiting) mood = 'waiting'
  else if (running) mood = activeTools ? 'coding' : 'thinking'
  else if (failed || (last === 'fail' && now - lastAt < 90000)) mood = 'error'
  else if (unread || (last === 'ok' && now - lastAt < 15000)) mood = 'happy'
  else if (!ids.length) mood = 'sleeping'
  return { mood, running, waiting, failed, tasks, snapshots }
}
