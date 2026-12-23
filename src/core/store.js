import { newProfile, normalizeProfile } from './progression.js'
export function createStore(storage, events) {
  const key = 'dsh.emotion-pet.v2'
  let state, lastRaw, persisted = true
  try {
    const raw = storage.getItem(key)
    lastRaw = raw
    if (raw) state = normalizeProfile(JSON.parse(raw))
    else {
      state = newProfile()
      const legacy = JSON.parse(storage.getItem('dsh.emotion-pet.v1') || 'null')
      if (legacy) state.bonusXP = typeof legacy.bonus === 'number' && Number.isFinite(legacy.bonus) ? Math.max(0, Math.floor(legacy.bonus)) : 0
    }
  } catch { state = newProfile(); persisted = false }
  const listeners = new Set()
  const notify = () => listeners.forEach(fn => fn())
  const sync = e => { if (e.key === key && e.newValue) { try { state = normalizeProfile(JSON.parse(e.newValue)); lastRaw = e.newValue; notify() } catch { /* retain valid state */ } } }
  events?.addEventListener('storage', sync)
  return {
    get: () => state, persisted: () => persisted,
    subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn) },
    update(fn) {
      // Refresh before every transaction so a second window does not spend stale points.
      try { const raw = storage.getItem(key); if (persisted && raw && raw !== lastRaw) { state = normalizeProfile(JSON.parse(raw)); lastRaw = raw } } catch { persisted = false }
      const next = fn(state)
      if (next === state && persisted) return
      state = next
      try { const candidate = JSON.stringify(state); storage.setItem(key, candidate); lastRaw = candidate; persisted = true } catch { persisted = false }
      notify()
    },
    dispose() { events?.removeEventListener('storage', sync); listeners.clear() },
  }
}
