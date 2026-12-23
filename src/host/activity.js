const projectionKey = 'emotionPet'
export const PET_PROJECTION_VERSION = 3

/** Browser session IDs are hints only. Every counter comes from the DSH host. */
export function createActivityReader(ctx, ledger, clock = Date.now) {
  const completed = new Map(), pending = new Map()
  let reads = 0
  async function read(id) {
    const live = ctx.sessions?.get(id)
    if (live) return ctx.sessionProjections.getProjections(live, [projectionKey]).values[projectionKey]
    const stored = await ctx.get('sessionPersistence')?.stat(id)
    if (!stored?.header) return null
    const cached = ctx.sessionProjections.getProjectionsFromCache(stored.header, [projectionKey])
    return cached?.meta?.[projectionKey]?.stateVersion === PET_PROJECTION_VERSION ? cached.values?.[projectionKey] : null
  }
  async function collect(id) {
    if (pending.has(id)) return pending.get(id)
    if (reads >= 24 || (completed.get(id) ?? -Infinity) + 30000 > clock()) return null
    reads++
    const result = Promise.resolve().then(() => read(id)).catch(() => null).finally(() => {
      reads--
      pending.delete(id)
      completed.delete(id)
      completed.set(id, clock())
      if (completed.size > 2000) completed.delete(completed.keys().next().value)
    })
    pending.set(id, result)
    return result
  }
  return async ids => {
    if (!Array.isArray(ids) || ids.length > 128 || ids.some(id => typeof id !== 'string' || !/^[A-Za-z0-9_.:-]{1,160}$/.test(id))) throw Error('Invalid pet session selection')
    const snapshots = (await Promise.all([...new Set(ids)].map(async id => [id, await collect(id)]))).filter(([, view]) => view)
    return snapshots.length ? ledger.call('sync', { snapshots }) : ledger.call('read')
  }
}
