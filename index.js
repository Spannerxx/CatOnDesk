import {normalizeUsage} from './src/host/usage.js'
import {join} from 'node:path'
import {homedir} from 'node:os'
import {initialState,stateSchema,fold,viewOf,attemptKey} from './src/core/projection.js'
import {normalizeProfile} from './src/core/progression.js'
import {createLedger} from './src/host/ledger.js'
import {createLauncher} from './src/host/launcher.js'
import {createActivityReader,PET_PROJECTION_VERSION} from './src/host/activity.js'
import {validBackupKey} from './src/host/backup.js'
import {normalizeGame} from './src/core/life-game.js'
import {remoteService} from './src/host/remote.js'
export const inject=['sessionProjections','sessions','storageDomain','typertGateway']
export async function apply(ctx){
 const domain=await ctx.storageDomain.open({name:'emotion_pet_account',version:1,layout:'single',tables:{accounts:{valueSchema:{parse:value=>value?{profile:normalizeProfile(value.profile),migrated:value.migrated===true,receipts:Array.isArray(value.receipts)?value.receipts.slice(-256):[],backupKey:validBackupKey(value.backupKey)?value.backupKey:null,game:normalizeGame(value.game),usage:normalizeUsage(value.usage)}:null}}}})
 const ledger=createLedger(domain.table('accounts'))
 ctx.effect(()=>async()=>{await ledger.flush();await domain.close()},'emotion-pet: account storage')
 const desktop=createLauncher(join(process.env.DSH_HOME||join(homedir(),'.dsh'),'emotion-pet'))
 // Native visibility is sampled by the host even when DSH's web view is throttled.
 ctx.effect(()=>{
  let stopped=false,busy=false
  async function sample(){
   if(stopped||busy)return
   busy=true
   try{
    const pet=await desktop.present()
    if(!stopped)await ledger.call('presence',{id:'desktop',pet})
   }catch(error){ctx.logger.warn('CatOnDesk usage: %s',String(error))}
   finally{busy=false}
  }
  const timer=setInterval(sample,5000)
  void sample()
  return ()=>{stopped=true;clearInterval(timer)}
 },'CatOnDesk: desktop usage')
 ctx.plugin(remoteService(ledger,desktop,createActivityReader(ctx,ledger)))
 const projection=await ctx.sessionProjections.register({key:'emotionPet',stateVersion:PET_PROJECTION_VERSION,stateSchema,init:initialState,apply:fold,wire:{viewSchema:{parse:v=>v},view:viewOf,summary:true}})
 ctx.on('session/event',(session,event)=>{
  if(!['user/message','assistant/message','assistant/attempt','tool/call','turn/end'].includes(event.type))return
  const state=projection.stateOf(session)
  if(state)void ledger.call('sync',{snapshots:[[session.id,viewOf(state)]],statEvent:state.seq===event.seq?{type:event.type,seq:event.seq,reason:event.data?.reason?.kind,manual:event.data?.source?.kind==='user',key:attemptKey(event.data,state.retry),tokenDelta:state.tokenDelta}:null,liveTurn:event.type==='turn/end'&&state.seq===event.seq?event.data?.reason?.kind:null}).catch(error=>ctx.logger.warn('emotion-pet: account update failed: %s',String(error)))
 })
}
