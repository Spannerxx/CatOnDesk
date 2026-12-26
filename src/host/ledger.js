import {editShelf,applySettings} from '../core/packs.js'
import {normalizeUsage,mergeUsage,advanceUsage,recordEvent,addUsage} from './usage.js'
import {usageDay} from '../core/usage.js'
import {randomUUID} from 'node:crypto'
import {newProfile,normalizeProfile,reconcile,interact,buySkin,dressCompanion,setPersonality,totals,METRICS} from '../core/progression.js'
import {ACTIONS} from '../core/catalog.js'
import {LIFE_ACTIONS,observeLife,trainLife,manageLife,mergeLife} from '../core/life.js'
import {normalizeGame,startGame,hitGame} from '../core/life-game.js'
import {makeBackupKey,validBackupKey,openBackup,sealBackup} from './backup.js'

const PERSONAL_SETTINGS=['visible','position','dock','prefs','favorites','names']
const EDITABLE_SETTINGS=[...PERSONAL_SETTINGS,'focusUntil']
const RECEIPT_ACTIONS=new Set(['interact','buy','decorate','personality','game-start','game-hit',...LIFE_ACTIONS])

function restoreSettings(profile,old) {
  return {...profile,...Object.fromEntries(PERSONAL_SETTINGS.map(key=>[key,old[key]]))}
}

function mergeProgress(profile,old) {
  const p=reconcile(profile,Object.entries(old.sessions))
  const metrics=Object.fromEntries(METRICS.map(key=>[key,Math.max(p.metrics[key]||0,old.metrics[key]||0)]))
  const maximum=Object.fromEntries(['bonusXP','bonusPoints','spent','interactions'].map(key=>[key,Math.max(p[key],old[key])]))
  const cooldowns=Object.fromEntries(Object.keys(old.cooldowns).map(key=>[key,Math.max(old.cooldowns[key]||0,p.cooldowns[key]||0)]))
  return {
    ...restoreSettings(p,old),packs:old.packs,...maximum,metrics,cooldowns,skin:old.skin,
    owned:[...new Set([...p.owned,...old.owned])],
    companion:{...old.companion,affection:Math.max(p.companion.affection,old.companion.affection),owned:[...new Set([...p.companion.owned,...old.companion.owned])]},
    life:mergeLife(p.life,old.life),
  }
}

/** Serialized host-owned transactions. Publish changes only after a successful write. */
export function createLedger(table,clock=Date.now,random=Math.random) {
  let tail=Promise.resolve(), presence={at:0,sources:new Map()}
  async function settle(action,payload) {
    const saved=table.get('owner')||{profile:newProfile(),migrated:false,receipts:[]}
    let profile=normalizeProfile(saved.profile),game=normalizeGame(saved.game),migrated=saved.migrated===true
    const backupKey=validBackupKey(saved.backupKey)?saved.backupKey:makeBackupKey()
    let receipts=Array.isArray(saved.receipts)?saved.receipts.filter(row=>row&&typeof row.id==='string'):[]
    const requestId=typeof payload.requestId==='string'?payload.requestId.slice(0,100):null
    const duplicate=requestId&&receipts.find(row=>row.id===requestId)
    if(duplicate)return {profile,game,error:duplicate.error||null,mood:duplicate.mood||null}
    const initialInteractions=profile.interactions
    const now=clock()
    let usage=normalizeUsage(saved.usage)
    const due=profile.focusUntil&&profile.focusUntil<=now
    const nextPresence=due||['presence','patch','restore','backup','focus'].includes(action)
      ? advanceUsage(presence,usage,profile,now,action==='presence'?payload:null) : presence
    const activeGame=game&&!game.finished&&now<=game.deadline
    let error=null,mood=null,settingsOnly=false
    switch(action) {
      case 'backup':
      case 'presence':
      case 'usage-report':
        break
      case 'pack':
        profile={...profile,packs:editShelf(profile.packs,payload)}
        break
      case 'sync-settings':
        profile=applySettings(profile,payload.settings,payload.base)
        break
      case 'focus':
        if(totals(profile).level<12)throw Error('Focus feature is locked')
        if(payload.start===true&&!profile.focusUntil)profile.focusUntil=now+profile.prefs.focusMinutes*60000
        if(payload.start===false&&payload.until===profile.focusUntil)profile.focusUntil=0
        break
      case 'restore': {
        const source=openBackup(saved.backupKey,payload.backup)
        const old=normalizeProfile(source.profile)
        settingsOnly=source.settingsOnly
        profile=settingsOnly?restoreSettings(profile,old):mergeProgress(profile,old)
        if(!settingsOnly)usage=mergeUsage(usage,source.profile.usage)
        migrated=true
        break
      }
      case 'migrate-settings':
        if(!migrated)profile=restoreSettings(profile,normalizeProfile(payload.profile))
        migrated=true
        break
      case 'sync': {
        const snapshots=payload.snapshots
        if(!Array.isArray(snapshots)||snapshots.length>10000||snapshots.some(row=>!Array.isArray(row)||typeof row[0]!=='string'||!row[1]||typeof row[1]!=='object'))throw Error('Invalid session snapshots')
        if(profile.prefs.trackUsage&&payload.statEvent&&snapshots.length===1)recordEvent(usage,now,snapshots[0][0],payload.statEvent)
        const priorSessions=profile.sessions
        profile=reconcile(profile,snapshots)
        profile=observeLife(profile,snapshots,now,totals(profile).level,payload.liveTurn,priorSessions)
        break
      }
      case 'interact': {
        if(payload.id==='play'&&activeGame){error='game-active';break}
        const result=interact(profile,payload.id,now)
        ;({profile,error,mood}=result)
        if(!error)profile=trainLife(profile,payload.id,now)
        break
      }
      case 'buy': {
        ;({profile,error}=buySkin(profile,payload.id,now))
        if(!error)profile={...profile,life:{...profile.life,selectedCoat:null}}
        break
      }
      case 'decorate':
        ;({profile,error}=dressCompanion(profile,payload.id,payload.slot,now))
        break
      case 'personality':
        ;({profile,error}=setPersonality(profile,payload.id))
        break
      case 'game-start':
        if(totals(profile).level<4)error='locked'
        else if(!activeGame&&now<profile.cooldowns.play+ACTIONS.play.cooldown)error='cooldown'
        else ({game,error}=startGame(game,now,random,randomUUID()))
        break
      case 'game-hit': {
        const result=hitGame(game,payload,now,random)
        ;({game,error}=result)
        if(result.won){
          const earned=interact(profile,'play',now)
          ;({profile,error,mood}=earned)
          if(!error){profile=trainLife(profile,'play',now);game={...game,rewarded:true}}
        }
        break
      }
      case 'patch': {
        const patch=payload.patch||{}
        if(Object.keys(patch).some(key=>!EDITABLE_SETTINGS.includes(key)))throw Error('Field is not editable')
        if(patch.focusUntil&&totals(profile).level<12)throw Error('Focus feature is locked')
        profile=normalizeProfile({...profile,...patch,focusUntil:patch.focusUntil?Math.min(now+25*60000,patch.focusUntil):patch.focusUntil===0?0:profile.focusUntil})
        break
      }
      case 'read':
      case 'game-state':
        break
      default:
        if(!LIFE_ACTIONS.includes(action))throw Error('Unknown ledger action')
        ;({profile,error}=manageLife(profile,action,payload,now))
        if(!error&&['coat-save','coat-select'].includes(action))profile={...profile,packs:{...profile.packs,active:null}}
    }
    if(requestId&&RECEIPT_ACTIONS.has(action))receipts=[...receipts,{id:requestId,error:error||null,mood:mood||null}].slice(-256)
    if(profile.prefs.trackUsage&&['interact','game-hit'].includes(action)&&profile.interactions>initialInteractions)addUsage(usage,now,'interactions',1)
    if(!profile.prefs.trackUsage)usage.pending={}
    const next={profile,migrated,receipts,backupKey,game,usage}
    if(JSON.stringify(next)!==JSON.stringify(saved))await table.put('owner',next)
    presence=profile.prefs.trackUsage?nextPresence:{at:now,sources:new Map()}
    if(action==='backup')return sealBackup(backupKey,{...profile,usage},now)
    const today=usageDay(now)
    if(action==='presence')return {today,row:usage.days[today]||{}}
    if(action==='usage-report')return {today,days:usage.days}
    return {profile,game,error:error||null,mood:mood||null,settingsOnly}
  }
  return {
    flush:()=>tail,
    call(action,payload={}) {
      const result=tail.then(()=>settle(action,payload))
      tail=result.catch(()=>{})
      return result
    },
  }
}
