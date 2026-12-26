/** Pure event projection. No prompt bodies, tool arguments or secrets are retained. */
export const number = v => typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.floor(v))) : 0
export const initialState = () => ({ calls: 0, ok: 0, fail: 0, turns: 0, completed:0, errors:0, inputs: 0, tokens: 0, last: null, lastTool: null, lastAt: 0, pending: {}, attempts: {}, retry: 0, turn: -1, step: -1, seq: -1 })
export const stateSchema = { parse(v) {
  const s = initialState()
  if (!v || typeof v !== 'object') return s
  for (const k of ['calls','ok','fail','turns','completed','errors','inputs','tokens','lastAt','retry']) s[k] = number(v[k])
  for (const k of ['turn','step','seq']) s[k] = Number.isSafeInteger(v[k]) ? v[k] : -1
  s.tokenDelta=Number.isSafeInteger(v.tokenDelta)?v.tokenDelta:0
  s.last = ['ok','fail'].includes(v.last) ? v.last : null
  s.lastTool = typeof v.lastTool === 'string' ? v.lastTool.slice(0, 120) : null
  for (const k of ['pending','attempts']) if (v[k] && typeof v[k] === 'object' && !Array.isArray(v[k])) s[k] = Object.fromEntries(Object.entries(v[k]).filter(([,val]) => k === 'pending' ? typeof val === 'string' : Number.isSafeInteger(val) && val >= 0))
  return s
} }
export function attemptKey(data,retry){
  // Match the identity stored by existing DSH checkpoints, including missing indices.
  return `${data?.turn}:${data?.step}:${retry}`
}
export function fold(input, event) {
  if (Number.isSafeInteger(event.seq) && event.seq <= input.seq) return input
  let s = { ...input, tokenDelta:0, seq: Number.isSafeInteger(event.seq) ? event.seq : input.seq }
  const d = event.data || {}
  if (event.type === 'session/end-seed' && d.inherited === true) return { ...initialState(), seq: s.seq }
  if (event.type === 'step/start') s = { ...s, turn: d.turn, step: d.step, retry: 0, attempts: {} }
  if (event.type === 'llm/retry-started') s = { ...s, retry: s.retry + 1 }
  if (event.type === 'user/message' && d.source?.kind === 'user') s.inputs++
  if (event.type === 'tool/call' && typeof d.callId === 'string' && typeof d.name === 'string' && !Object.hasOwn(s.pending, d.callId)) s = { ...s, calls: s.calls + 1, pending: { ...s.pending, [d.callId]: d.name } }
  if (event.type === 'tool/result') {
    const id = d.message?.source?.callId
    const known = typeof id === 'string' && Object.hasOwn(s.pending, id)
    if (known) {
      const failed = Boolean(d.error || d.message?.isError)
      s = { ...s, pending: { ...s.pending }, ok: s.ok + +!failed, fail: s.fail + +failed, last: failed ? 'fail' : 'ok', lastTool: s.pending[id], lastAt: number(event.time) }
      delete s.pending[id]
    }
  }
  if (event.type === 'assistant/message' || event.type === 'assistant/attempt') {
    const frames = Array.isArray(d.stream) ? d.stream : []
    const usage = d.usage ?? frames.filter(f => f?.type === 'chunk' && f.chunk?.type === 'usage').at(-1)?.chunk?.usage
    if (usage) {
      // Cache tokens can be a subset of input: never add them a second time.
      const total = number(usage.inputTokens) + number(usage.outputTokens)
      const key = attemptKey(d,s.retry)
      const old = s.attempts[key] || 0
      s = { ...s, tokenDelta:total-old, tokens: Math.max(0, s.tokens + total - old), attempts: { ...s.attempts, [key]: total } }
    }
  }
  if (event.type === 'turn/end') {
    s = { ...s, turns: s.turns + 1, pending: {}, attempts: {} }
    if (d.reason?.kind === 'completed') s.completed++
    if (d.reason?.kind === 'error') s = { ...s, errors:s.errors+1, last: 'fail', lastAt: number(event.time), lastTool: null }
  }
  return s
}
export function viewOf(s) {
  const { pending, attempts, seq, retry, turn, step, tokenDelta, ...view } = s
  return { ...view, eventSeq:seq, activeTools: Object.keys(pending).length }
}
