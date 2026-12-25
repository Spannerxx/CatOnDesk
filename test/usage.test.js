import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createLedger} from '../src/host/ledger.js'
import {createClientActions} from '../src/host/client-actions.js'
import {usageDay,usageDates,sumUsage,usageDuration} from '../src/core/usage.js'
import {watchPresence,usageCsv} from '../src/ui/usage-panel.js'
import {fold,initialState,stateSchema} from '../src/core/projection.js'

function fixture(now=new Date(2026,8,1,10).getTime()){
  let saved,fail=false,ledger
  const table={get:()=>saved,put:async(_,row)=>{if(fail)throw Error('disk');saved=structuredClone(row)}}
  const restart=()=>{ledger=createLedger(table,()=>now)}
  restart()
  return {call:(...args)=>ledger.call(...args),tick:n=>{now+=n},restart,fail:v=>{fail=v},
    report:async()=>{const {days,today}=await ledger.call('usage-report');return days[today]||{}},
    sample:(id,client=false,pet=false,agent=false)=>ledger.call('presence',{id,client,pet,agent})}
}
test('usage union survives overlapping windows, inline to native handoff, midnight and suspension',async()=>{
  const f=fixture(new Date(2026,11,31,23,59,57).getTime())
  await f.sample('A',true,true,true)
  f.tick(1000);await f.sample('B',true,true,true)
  f.tick(2000);await f.sample('desktop',false,true)
  f.tick(1000);await Promise.all([f.sample('A'),f.sample('B')])
  f.tick(3000);await f.sample('desktop')
  const {days}=await f.call('usage-report')
  assert.deepEqual(days['2026-12-31'],{clientMs:3000,petMs:3000,agentMs:3000})
  assert.deepEqual(days['2027-01-01'],{clientMs:1000,petMs:4000,agentMs:1000})
  await f.sample('A',true,true)
  f.tick(86400000);await f.sample('A',true,true)
  assert.deepEqual(await f.report(),{})
  f.tick(5000);await f.sample('A',true,true)
  f.restart();f.tick(4000);await f.sample('A',true,true)
  assert.deepEqual(await f.report(),{clientMs:5000,petMs:5000})
})
test('stale sources expire, failures retry once, opt-out and signed restores do not multiply usage',async()=>{
  const f=fixture()
  await f.sample('A',true,true)
  f.tick(5000);f.fail(true);await assert.rejects(f.sample('B'),/disk/);f.fail(false)
  await f.sample('B')
  const backup=await f.call('backup')
  for(let i=0;i<3;i++){f.tick(5000);await f.sample('B')}
  assert.equal((await f.report()).clientMs,12500)
  await f.call('restore',{backup});await f.call('restore',{backup})
  assert.equal((await f.report()).clientMs,12500)
  await f.call('patch',{patch:{prefs:{trackUsage:false}}})
  await f.sample('A',true,true);f.tick(5000);await f.sample('A',true,true)
  assert.equal((await f.report()).clientMs,12500)
  await assert.rejects(f.call('patch',{patch:{usage:{}}}),/not editable/)
})
test('live deltas exclude historic counters and do not double count attempts or replay',async()=>{
  const f=fixture()
  const snapshots=[['s',{tokens:5000,turns:100}]]
  await f.call('sync',{snapshots})
  assert.deepEqual(await f.report(),{})
  let state=initialState()
  for(const [seq,type,tokens] of [[0,'assistant/attempt',120],[1,'assistant/message',110],[2,'turn/end',0]]){
    state=stateSchema.parse(fold(state,{seq,type,data:{usage:{inputTokens:tokens},reason:{kind:'completed'}}}))
    const statEvent={seq,type,reason:'completed',tokenDelta:state.tokenDelta}
    await f.call('sync',{snapshots,statEvent});await f.call('sync',{snapshots,statEvent})
  }
  await f.call('interact',{id:'pet',requestId:'abc'});await f.call('interact',{id:'pet',requestId:'abc'})
  assert.deepEqual(await f.report(),{tokens:110,turns:1,completed:1,interactions:1})
})
test('host validates focus, attributes only active periods and does not award early stops',async()=>{
  const f=fixture()
  await assert.rejects(f.call('focus',{start:true}),/locked/)
  await f.call('sync',{snapshots:[['s',{inputs:1000}]]})
  await f.call('patch',{patch:{prefs:{focusMinutes:1}}})
  await f.sample('A',true)
  const first=await f.call('focus',{start:true})
  f.tick(6000);await f.call('focus',{start:false,until:first.profile.focusUntil})
  assert.deepEqual(await f.report(),{focusMs:6000,clientMs:6000})
  await f.call('focus',{start:true})
  for(let i=0;i<12;i++){f.tick(5000);await f.sample('A',true)}
  assert.deepEqual(await f.report(),{clientMs:66000,focusMs:66000,focusCount:1})
  assert.equal((await f.call('read')).profile.focusUntil,0)
})
test('renderer sends booleans only and closes its lease on pagehide and cleanup',()=>{
  const win=new EventTarget(),doc=new EventTarget(),samples=[]
  let timer,now=1
  win.setInterval=fn=>{timer=fn};win.clearInterval=()=>{timer=null}
  doc.hasFocus=()=>true
  const stop=watchPresence(()=>({visible:true,native:false,running:false}),v=>samples.push(v),win,doc,()=>now)
  assert.equal(samples[0].pet,true)
  now+=300000;timer();assert.equal(samples.at(-1).client,false)
  win.dispatchEvent(new Event('pointermove'));assert.equal(samples.at(-1).client,true)
  doc.hidden=true;doc.dispatchEvent(new Event('visibilitychange'));assert.equal(samples.at(-1).pet,false)
  win.dispatchEvent(new Event('pagehide'));stop();assert.equal(timer,null)
  assert.deepEqual(Object.keys(samples.at(-1)),['id','client','pet','agent'])
})
test('owner RPC ignores forged durations and rejects direct statistics injection',async()=>{
  const f=fixture(),call=createClientActions(f)
  await call('presence',{id:'a',client:true,clientMs:100000,now:0})
  f.tick(3000);await call('presence',{id:'a',client:false})
  assert.deepEqual(await f.report(),{clientMs:3000})
  await assert.rejects(call('sync',{statEvent:{}}),/not available/)
})
test('calendar, report and CSV preserve leap day and seconds',()=>{
  assert.deepEqual(usageDates('2024-03-01',3),['2024-02-28','2024-02-29','2024-03-01'])
  assert.equal(usageDay(new Date(2024,1,29)),'2024-02-29')
  assert.equal(sumUsage([{clientMs:100},undefined,{clientMs:900}]).clientMs,1000)
  assert.match(usageCsv({'2024-02-29':{petMs:1500}},['2024-02-29']),/2024-02-29,0,1.5,/)
  assert.equal(usageDuration(3900000),'1 小时 5 分')
})
