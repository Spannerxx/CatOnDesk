import {usageDay,usageFields} from '../core/usage.js'
import {number} from '../core/projection.js'

export function normalizeUsage(raw) {
  const days={}
  for(const day of Object.keys(raw?.days||{}).filter(key=>/^\d{4}-\d{2}-\d{2}$/.test(key)).sort().slice(-1100)){
    const row=raw.days[day]
    days[day]=Object.fromEntries(usageFields.filter(k=>number(row?.[k])).map(k=>[k,number(row[k])]))
  }
  const seq=Object.fromEntries(Object.entries(raw?.seq||{}).filter(([id,n])=>id.length<=160&&Number.isSafeInteger(n)).slice(-2000))
  return {days,seq}
}
export function mergeUsage(current,backup) {
  const old=normalizeUsage(backup)
  for(const [day,row] of Object.entries(old.days)){
    const target=current.days[day]??={}
    for(const [key,value] of Object.entries(row))target[key]=Math.max(target[key]||0,value)
  }
  return normalizeUsage(current)
}
export function addUsage(usage,at,key,amount=1){
  if(!amount)return
  const row=usage.days[usageDay(at)]??={}
  row[key]=number((row[key]||0)+amount)
}
// Only live host events enter daily totals. Replaying cached lifetime totals
// during installation or reconnect must not inflate today's report.
export function recordEvent(usage,at,id,event) {
  if(!event||!Number.isSafeInteger(event.seq)||event.seq<=(Object.hasOwn(usage.seq,id)?usage.seq[id]:-1))return
  delete usage.seq[id]
  Object.defineProperty(usage.seq,id,{value:event.seq,enumerable:true,configurable:true})
  if(event.type==='turn/end'){
    addUsage(usage,at,'turns')
    if(event.reason==='completed')addUsage(usage,at,'completed')
    if(event.reason==='error')addUsage(usage,at,'errors')
  }
  if(event.type==='user/message'&&event.manual)addUsage(usage,at,'inputs')
  if(event.type==='tool/call')addUsage(usage,at,'calls')
  if(event.type.startsWith('assistant/')&&Number.isSafeInteger(event.tokenDelta))addUsage(usage,at,'tokens',event.tokenDelta)
}
const lease=12500
// Keep leases in memory. Each transaction settles the union of all windows
// against a single host clock, then publishes its next leases after the write.
export function advanceUsage(previous,usage,profile,now,sample){
  const gap=now-previous.at
  const sources=gap>=0&&gap<=lease?new Map(previous.sources):new Map()
  let start=sources.size?previous.at:now
  const until={clientMs:0,petMs:0,agentMs:0}
  for(const [id,source] of sources){
    for(const key of Object.keys(until))if(source[key])until[key]=Math.max(until[key],source.expires)
    if(source.expires<=now)sources.delete(id)
  }
  if(profile.prefs.trackUsage){
    while(start<now){
      const midnight=new Date(start)
      midnight.setHours(24,0,0,0)
      const end=Math.min(now,midnight.getTime())
      for(const [key,expires] of Object.entries(until))addUsage(usage,start,key,Math.max(0,Math.min(end,expires)-start))
      const present=Math.max(until.clientMs,until.petMs)
      addUsage(usage,start,'focusMs',Math.max(0,Math.min(end,present,profile.focusUntil)-start))
      start=end
    }
    if(sample){
      const {id,client,pet,agent}=sample
      if(typeof id!=='string'||!id.length||id.length>80)throw Error('Invalid usage source')
      sources.delete(id)
      if(client===true||pet===true||agent===true){
        if(sources.size>=64)sources.delete(sources.keys().next().value)
        sources.set(id,{clientMs:client===true,petMs:pet===true,agentMs:agent===true,expires:now+lease})
      }
    }
  }else sources.clear()
  if(profile.focusUntil&&profile.focusUntil<=now){
    if(profile.prefs.trackUsage&&gap>=0&&gap<=lease&&profile.focusUntil>previous.at&&Math.max(until.clientMs,until.petMs)>=profile.focusUntil)
      addUsage(usage,profile.focusUntil-1,'focusCount')
    profile.focusUntil=0
  }
  return {at:now,sources}
}
