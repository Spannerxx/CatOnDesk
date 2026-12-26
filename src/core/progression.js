import {packShelf} from './packs.js'
import {newLife,normalizeLife} from './life.js'
import { number } from './projection.js'
import { SKINS, FEATURES, ACTIONS } from './catalog.js'
import {normalizeCompanion,DECORATIONS,DECOR_SLOTS,PERSONALITIES} from './companion.js'
export const METRICS = ['tokens','inputs','turns','calls']
export const threshold = level => 25 * (level - 1) * level
export function growth(xp) {
  xp = number(xp)
  const level = Math.min(100, Math.floor((1 + Math.sqrt(1 + 4 * xp / 25)) / 2))
  const base = threshold(level), next = level === 100 ? null : threshold(level + 1)
  return { level, base, next, progress: next === null ? 1 : (xp - base) / (next - base) }
}
export const earnedXP = m => Math.floor(number(m.tokens) / 1000) * 2 + number(m.inputs) * 12 + number(m.turns) * 8 + number(m.calls) * 2
export const earnedPoints = m => Math.floor(number(m.tokens) / 5000) + number(m.inputs) * 3 + number(m.turns) * 2 + Math.floor(number(m.calls) / 5)
export function newProfile() { return { version: 2, packs:packShelf(), metrics: {}, sessions: {}, bonusXP: 0, bonusPoints: 0, spent: 0, interactions: 0, owned: ['mint'], skin: 'mint', cooldowns: {}, recent: [], visible: true, position: { x: 0.8, y: 0.65 }, dock: null, focusUntil: 0, prefs: {followWindow:false,avoid:false,hideFullscreen:false,systemHints:false,wander:false,chase:false,trackUsage:true,focusMinutes:25,breakMinutes:5,layout:"65",keyboard:true,mouse:true,idle:true,opacity:1,top:true,passThrough:false,autoDesktop:true,celebrations:true}, favorites:[], names:{},companion:normalizeCompanion(), life:newLife() } }
export function normalizeProfile(v) {
  const p = newProfile()
  if (!v || typeof v !== 'object') return p
  for (const k of ['bonusXP','bonusPoints','spent','interactions','focusUntil']) p[k] = number(v[k])
  p.packs=packShelf(v.packs)
  p.life=normalizeLife(v.life)
  p.companion=normalizeCompanion(v.companion,p.interactions)
  for (const k of METRICS) p.metrics[k] = number(v.metrics?.[k])
  if (v.sessions && typeof v.sessions === 'object' && !Array.isArray(v.sessions)) p.sessions = Object.fromEntries(Object.entries(v.sessions).map(([id, m]) => [id, Object.fromEntries(METRICS.map(k => [k, number(m?.[k])]))]))
  p.owned = SKINS.filter(s => s.id === 'mint' || (Array.isArray(v.owned) && v.owned.includes(s.id))).map(s => s.id)
  p.skin = p.owned.includes(v.skin) ? v.skin : 'mint'
  p.prefs = { layout:['65','98','104'].includes(v.prefs?.layout) ? v.prefs.layout : '65', keyboard:v.prefs?.keyboard !== false, mouse:v.prefs?.mouse !== false, idle:v.prefs?.idle !== false, top:v.prefs?.top !== false, passThrough:v.prefs?.passThrough === true, autoDesktop:v.prefs?.autoDesktop !== false, opacity:typeof v.prefs?.opacity === 'number' && Number.isFinite(v.prefs.opacity) ? Math.max(.25,Math.min(1,v.prefs.opacity)) : 1 }
  p.favorites = SKINS.filter(s => Array.isArray(v.favorites) && v.favorites.includes(s.id)).map(s => s.id)
  for(const key of ['followWindow', 'avoid', 'hideFullscreen', 'systemHints'])p.prefs[key]=v.prefs?.[key]===true
  p.prefs.wander=v.prefs?.wander===true
  p.prefs.chase=v.prefs?.chase===true
  p.prefs.trackUsage=v.prefs?.trackUsage!==false
  for(const [key,min,max,fallback] of [['focusMinutes',1,120,25],['breakMinutes',0,60,5]]){
    const value=v.prefs?.[key]
    p.prefs[key]=Number.isInteger(value)&&value>=min&&value<=max?value:fallback
  }
  p.prefs.celebrations=v.prefs?.celebrations!==false
  p.names = Object.fromEntries(SKINS.filter(s => typeof v.names?.[s.id] === 'string').map(s => [s.id,v.names[s.id].slice(0,24)]))
  p.visible = v.visible !== false
  p.dock = ['left','right','top','bottom'].includes(v.dock) ? v.dock : null
  const unit = n => typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0.7
  p.position = { x: unit(v.position?.x), y: unit(v.position?.y) }
  p.cooldowns = Object.fromEntries(Object.keys(ACTIONS).map(k => [k, number(v.cooldowns?.[k])]))
  p.recent = Array.isArray(v.recent) ? v.recent.slice(-40).filter(x => x && typeof x.label === 'string').map(x => ({ label: x.label.slice(0, 100), at: number(x.at), xp: number(x.xp), points: Number.isFinite(x.points) ? x.points : 0 })) : []
  return p
}
export function totals(p) {
  const xp = earnedXP(p.metrics) + p.bonusXP
  return { xp, points: Math.max(0, earnedPoints(p.metrics) + p.bonusPoints - p.spent), ...growth(xp) }
}
/** Per-session high water marks survive removal, reconnect, partial snapshots and replay. */
export function reconcile(p, snapshots) {
  let changed = false
  const metrics = { ...p.metrics }, sessions = { ...p.sessions }
  for (const [id, m] of snapshots) {
    const old = Object.hasOwn(sessions,id) ? sessions[id] : {}, next = { ...old }
    for (const k of METRICS) {
      const value = number(m[k]), prev = number(old[k])
      if (value > prev) { next[k] = value; metrics[k] = number(metrics[k]) + value - prev; changed = true }
    }
    Object.defineProperty(sessions,id,{value:next,enumerable:true,writable:true,configurable:true})
  }
  return changed ? { ...p, metrics, sessions } : p
}
function record(p, label, xp, points, now) { return { ...p, recent: [...p.recent, { label, xp, points, at: now }].slice(-40) } }
export function interact(p, id, now = Date.now()) {
  const a = ACTIONS[id], f = FEATURES.find(f => f.id === id), t = totals(p)
  if (!a || !f || t.level < f.level) return { profile: p, error: 'locked' }
  if (now < number(p.cooldowns[id]) + a.cooldown) return { profile: p, error: 'cooldown' }
  if (t.points < a.cost) return { profile: p, error: 'points' }
  const next = record({ ...p, bonusXP: p.bonusXP + a.xp, bonusPoints: p.bonusPoints + a.points, spent: p.spent + a.cost, interactions: p.interactions + 1, cooldowns: { ...p.cooldowns, [id]: now } }, id, a.xp, a.points - a.cost, now)
  const care=normalizeCompanion(p.companion,p.interactions)
  next.companion={...care,affection:Math.min(1000,care.affection+({pet:3,feed:5,play:6,dance:3}[id]||0))}
  return { profile: next, mood: a.mood }
}
export function buySkin(p, id, now = Date.now()) {
  const s = SKINS.find(s => s.id === id), t = totals(p)
  if (!s || t.level < s.level) return { profile: p, error: 'locked' }
  if (p.owned.includes(id)) return { profile: { ...p, skin: id } }
  if (t.points < s.price) return { profile: p, error: 'points' }
  return { profile: record({ ...p, spent: p.spent + s.price, owned: [...p.owned, id], skin: id }, id, 0, -s.price, now) }
}
export function dressCompanion(p,id,slot,now=Date.now()){
 const care=normalizeCompanion(p.companion,p.interactions)
 if(id===null){if(!DECOR_SLOTS.includes(slot))return {profile:p,error:'invalid'};return {profile:{...p,companion:{...care,equipped:{...care.equipped,[slot]:null}}}}}
 const item=DECORATIONS.find(d=>d.id===id),t=totals(p)
 if(!item)return {profile:p,error:'invalid'}
 const owned=care.owned.includes(id)
 if(!owned&&(t.level<item.level||care.affection<item.affection))return {profile:p,error:'locked'}
 if(!owned&&t.points<item.price)return {profile:p,error:'points'}
 const next={...p,spent:p.spent+(owned?0:item.price),companion:{...care,owned:owned?care.owned:[...care.owned,id],equipped:{...care.equipped,[item.slot]:id}}}
 return {profile:owned?next:record(next,item.name,0,-item.price,now)}
}
export function setPersonality(p,id){
 if(!PERSONALITIES.some(item=>item.id===id))return {profile:p,error:'invalid'}
 return {profile:{...p,companion:{...normalizeCompanion(p.companion,p.interactions),personality:id}}}
}
