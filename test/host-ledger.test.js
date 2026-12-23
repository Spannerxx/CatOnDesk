import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createLedger} from '../src/host/ledger.js'
import {createHostStore} from '../src/core/host-store.js'
import {newProfile,totals} from '../src/core/progression.js'
import {selectTask} from '../src/core/tasks.js'
function table(profile){const records=new Map();if(profile)records.set('owner',{profile,migrated:true,receipts:[]});return {records,fail:false,get:id=>records.get(id),async put(id,value){await new Promise(resolve=>setTimeout(resolve,1));if(this.fail)throw Error('disk unavailable');records.set(id,structuredClone(value))}}}
test('two clients migrate once and share serialized interaction cooldowns',async()=>{
 const t=table(),ledger=createLedger(t,()=>100000),old={...newProfile(),bonusXP:80,visible:false}
 await Promise.all([ledger.call('migrate-settings',{profile:old}),ledger.call('migrate-settings',{profile:{...old,visible:true}})])
 const results=await Promise.all(Array.from({length:10},(_,i)=>ledger.call('interact',{id:'pet',requestId:'r'+i})))
 assert.equal(results.filter(r=>!r.error).length,1)
 const p=(await ledger.call('read')).profile;assert.equal(p.bonusXP,8);assert.equal(p.interactions,1);assert.equal(p.visible,false)
 const retry=await ledger.call('interact',{id:'pet',requestId:'r0'});assert.equal(retry.error,null);assert.equal(retry.profile.interactions,1)
})
test('concurrent purchases cannot overspend and restored ledger keeps balances',async()=>{
 const t=table({...newProfile(),bonusXP:10000,bonusPoints:100}),ledger=createLedger(t,()=>100000)
 const a=await Promise.all([ledger.call('buy',{id:'fox',requestId:'a'}),ledger.call('buy',{id:'bunny',requestId:'b'})])
 assert.equal(a[0].error,null);assert.equal(a[1].error,'points')
 const restored=createLedger(t),p=(await restored.call('read')).profile
 assert.equal(totals(p).points,55);assert.ok(p.owned.includes('fox'))
 await assert.rejects(restored.call('patch',{patch:{bonusPoints:999999}}),/not editable/)
})
test('disk failure publishes no reward and transaction queue recovers',async()=>{
 const t=table(),ledger=createLedger(t,()=>100000)
 t.fail=true
 await assert.rejects(ledger.call('interact',{id:'pet',requestId:'a'}),/disk/)
 t.fail=false;assert.equal((await ledger.call('read')).profile.interactions,0)
 assert.equal((await ledger.call('interact',{id:'pet',requestId:'a'})).profile.interactions,1)
})
test('restoring a signed snapshot preserves newly observed session progress',async()=>{
 const ledger=createLedger(table())
 await ledger.call('sync',{snapshots:[['old',{inputs:4}]]})
 const backup=await ledger.call('backup')
 await ledger.call('sync',{snapshots:[['live',{inputs:2}]]})
 const first=await ledger.call('restore',{backup})
 assert.equal(first.profile.metrics.inputs,6)
 assert.equal((await ledger.call('restore',{backup})).profile.metrics.inputs,6)
})
test('browser host store sends commands and rebases setting patches on shared state',async()=>{
 const t=table(),ledger=createLedger(t,()=>100000),legacy={get:()=>newProfile(),dispose(){}}
 const transport=(action,payload)=>ledger.call(action==='migrate'?'migrate-settings':action,payload)
 const a=createHostStore(transport,legacy),b=createHostStore(transport,legacy)
 await Promise.all([a.start(),b.start()])
 await Promise.all([a.command('interact',{id:'pet',requestId:'a'}),b.command('interact',{id:'pet',requestId:'b'})])
 await a.update(p=>({...p,names:{mint:'小咪'}}));await b.update(p=>({...p,visible:false}))
 const p=(await ledger.call('read')).profile
 assert.equal(p.names.mint,'小咪');assert.equal(p.visible,false);assert.equal(p.interactions,1)
 a.dispose();b.dispose()
})
test('task bubble prioritizes actionable tasks and never selects idle rows',()=>{
 assert.equal(selectTask([{id:'a',mood:'coding'},{id:'b',mood:'waiting'},{id:'c',mood:'error'}]).id,'b')
 assert.equal(selectTask([{id:'a',mood:'idle'}]),null)
})

test('client RPC contract requires strict codecs and unwraps DSH result envelopes',async()=>{
 const {PET_REMOTE,unwrapPetResponse}=await import('../src/core/remote-contract.js')
 for(const parameter of PET_REMOTE.descriptors[0].parameters)assert.equal(parameter.codec.mode,'strict')
 assert.deepEqual(unwrapPetResponse({ok:true,value:{profile:{}}}),{profile:{}})
 assert.throws(()=>unwrapPetResponse({ok:false,error:{message:'offline'}}),/offline/)
})
test('a replayed native action across two clients is credited exactly once',async()=>{
 const ledger=createLedger(table(),()=>100000)
 const request={id:'pet',requestId:'desktop:instance:1'}
 const [a,b]=await Promise.all([ledger.call('interact',request),ledger.call('interact',request)])
 assert.equal(a.profile.interactions,1);assert.equal(b.profile.interactions,1)
 assert.equal(b.error,null)
})

test('backup restore is idempotent and cannot erase newer rewards or unlocks',async()=>{
 const ledger=createLedger(table({...newProfile(),bonusXP:10000,bonusPoints:100}),()=>100000)
 const backup=await ledger.call('backup')
 await ledger.call('buy',{id:'fox',requestId:'buy'})
 await ledger.call('interact',{id:'pet',requestId:'pet'})
 await ledger.call('restore',{backup});const again=await ledger.call('restore',{backup})
 assert.ok(again.profile.owned.includes('fox'));assert.equal(again.profile.interactions,1)
 assert.equal(again.profile.bonusXP,10008);assert.equal(again.profile.spent,45)
 await assert.rejects(ledger.call('restore',{backup:{version:999}}),/Invalid pet backup/)
})

test('host store recovers a failed initial connection without reloading or duplicating migration',async()=>{
 const ledger=createLedger(table(),()=>100000),legacy={get:()=>({...newProfile(),bonusXP:80}),dispose(){}}
 let offline=true,migrations=0
 const store=createHostStore(async(action,payload)=>{if(offline)throw Error('host restarting');if(action==='migrate'){migrations++;return ledger.call('migrate-settings',{profile:payload.profile})}if(action==='refresh'){assert.deepEqual(payload,{sessionIds:['task']});return ledger.call('sync',{snapshots:[['task',{inputs:1}]]})}return ledger.call(action,payload)},legacy)
 await assert.rejects(store.start(),/restarting/)
 assert.equal(store.ready(),false)
 offline=false
 await store.sync([['task',{inputs:1}]])
 assert.equal(store.ready(),true);assert.equal(store.error(),'');assert.equal(store.get().metrics.inputs,1)
 await store.command('interact',{id:'pet',requestId:'recovery'})
 assert.equal(store.get().bonusXP,8);assert.equal(migrations,1)
 store.dispose()
})
