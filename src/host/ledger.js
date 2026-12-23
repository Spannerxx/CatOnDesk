import {newProfile,normalizeProfile,reconcile,interact,buySkin,dressCompanion,setPersonality,totals,METRICS} from '../core/progression.js'
/** Serialized host-owned transactions; a failed disk write never publishes a new balance. */
export function createLedger(table,clock=Date.now){
 let tail=Promise.resolve()
 const serial=fn=>{const result=tail.then(fn);tail=result.catch(()=>{});return result}
 return {flush:()=>tail,call(action,payload={}){return serial(async()=>{
  const record=table.get('owner')||{profile:newProfile(),migrated:false,receipts:[]}
  let p=normalizeProfile(record.profile),migrated=record.migrated,receipts=Array.isArray(record.receipts)?record.receipts.filter(r=>r&&typeof r.id==='string'):[],error
  const requestId=typeof payload.requestId==='string'?payload.requestId.slice(0,100):null
  const duplicate=requestId&&receipts.find(r=>r.id===requestId)
  if(duplicate)return {profile:p,error:duplicate.error||null,mood:duplicate.mood||null}
  let result={}
  if(action==='backup')return {schema:'emotion-pet-backup',version:1,exportedAt:clock(),profile:p}
  if(action==='restore'||(action==='migrate'&&!migrated)){
   if(action==='restore'&&(payload.backup?.schema!=='emotion-pet-backup'||payload.backup.version!==1||!payload.backup.profile||typeof payload.backup.profile!=='object'))throw Error('Invalid pet backup')
   const old=normalizeProfile(action==='restore'?payload.backup.profile:payload.profile)
   p=reconcile(p,Object.entries(old.sessions))
   for(const key of METRICS)p.metrics[key]=Math.max(p.metrics[key]||0,old.metrics[key]||0)
   p={...old,...p,bonusXP:Math.max(p.bonusXP,old.bonusXP),bonusPoints:Math.max(p.bonusPoints,old.bonusPoints),spent:Math.max(p.spent,old.spent),interactions:Math.max(p.interactions,old.interactions),owned:[...new Set([...p.owned,...old.owned])],skin:old.skin,prefs:old.prefs,position:old.position,visible:old.visible,favorites:old.favorites,names:old.names,cooldowns:Object.fromEntries(Object.keys(old.cooldowns).map(k=>[k,Math.max(old.cooldowns[k]||0,p.cooldowns[k]||0)]))}
   p.companion={...old.companion,affection:Math.max(p.companion.affection,old.companion.affection),owned:[...new Set([...p.companion.owned,...old.companion.owned])]}
   migrated=true
  }else if(action==='sync'){
   const snapshots=Array.isArray(payload.snapshots)?payload.snapshots:[]
   if(snapshots.length>10000)throw Error('Too many session snapshots')
   for(const row of snapshots)if(!Array.isArray(row)||typeof row[0]!=='string'||!row[1]||typeof row[1]!=='object')throw Error('Invalid session snapshot')
   p=reconcile(p,snapshots)
  }else if(action==='interact'){result=interact(p,payload.id,clock());p=result.profile;error=result.error}
  else if(action==='buy'){result=buySkin(p,payload.id,clock());p=result.profile;error=result.error}
  else if(action==='decorate'){result=dressCompanion(p,payload.id,payload.slot,clock());p=result.profile;error=result.error}
  else if(action==='personality'){result=setPersonality(p,payload.id);p=result.profile;error=result.error}
  else if(action==='patch'){
   const allowed=['visible','position','dock','prefs','favorites','names','focusUntil']
   const patch=payload.patch||{}
   if(Object.keys(patch).some(k=>!allowed.includes(k)))throw Error('Field is not editable')
   if(patch.focusUntil && totals(p).level<12)throw Error('Focus feature is locked')
   p=normalizeProfile({...p,...patch,focusUntil:patch.focusUntil?Math.min(clock()+25*60000,patch.focusUntil):patch.focusUntil===0?0:p.focusUntil})
  }else if(!['read','migrate'].includes(action))throw Error('Unknown ledger action')
  if(requestId&&['interact','buy','decorate','personality'].includes(action))receipts=[...receipts,{id:requestId,error:error||null,mood:result.mood||null}].slice(-256)
  const next={profile:p,migrated,receipts}
  if(JSON.stringify(next)!==JSON.stringify(record))await table.put('owner',next)
  return {profile:p,error:error||null,mood:result.mood||null}
 })}}
}
