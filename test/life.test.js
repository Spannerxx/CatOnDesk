import {test} from 'node:test'
import assert from 'node:assert/strict'
import {newProfile,totals} from '../src/core/progression.js'
import {createLedger} from '../src/host/ledger.js'
import {createClientActions} from '../src/host/client-actions.js'
import {createActivityReader,PET_PROJECTION_VERSION} from '../src/host/activity.js'
import {createIdleDirector} from '../src/core/director.js'
import {lifeView,normalizeLife,observeLife} from '../src/core/life.js'
import {initialState,fold,viewOf} from '../src/core/projection.js'

const start=Date.UTC(2026,11,23,3)
function fixture(profile=newProfile()) {
  let now=start
  const table={row:{profile,migrated:true,receipts:[]},fail:false,get(){return this.row},async put(_,next){if(this.fail)throw Error('disk');this.row=structuredClone(next)}}
  return {table,ledger:createLedger(table,()=>now,()=>.25),advance:ms=>now+=ms,clock:()=>now}
}
const snapshot=(completed,errors=0)=>['session-a',{completed,errors,turns:completed+errors,tokens:completed*1000}]

test('host distinguishes completed, failed and aborted turns through replay',()=>{
  let state=initialState()
  for(const [seq,kind] of ['completed','error','aborted'].entries())state=fold(state,{type:'turn/end',seq,data:{reason:{kind}}})
  assert.deepEqual([viewOf(state).completed,viewOf(state).errors,state.turns],[1,1,3])
  assert.equal(fold(state,{type:'turn/end',seq:0,data:{reason:{kind:'completed'}}}),state)
})

test('client actions expose settings and validated gameplay while restricting host-only accounting',async()=>{
  const f=fixture()
  f.table.row.migrated=false
  const client=createClientActions(f.ledger,{},async ids=>{
    assert.deepEqual(ids,['session-a'])
    return f.ledger.call('read')
  })
  await assert.rejects(client('sync',{}),/not available/)
  const legacy={...newProfile(),visible:false,bonusXP:50000,bonusPoints:90000,owned:['mint','phoenix']}
  await client('migrate',{profile:legacy})
  const {profile}=await client('refresh',{sessionIds:['session-a']})
  assert.equal(profile.visible,false)
  assert.equal(totals(profile).xp,0)
  assert.deepEqual(profile.owned,['mint'])
  assert.equal((await client('buy',{id:'phoenix'})).error,'locked')
  await assert.rejects(client('patch',{patch:{life:{}}}),/not editable/)
})

test('activity refresh uses current host projections and ignores unavailable or old caches',async()=>{
  const f=fixture()
  const live={id:'live'}
  const ctx={
    sessions:new Map([[live.id,live]]),
    get:()=>({stat:async id=>id==='missing'?null:{header:{id}}}),
    sessionProjections:{
      getProjections:()=>({values:{emotionPet:{inputs:2}}}),
      getProjectionsFromCache:header=>({values:{emotionPet:{inputs:3}},meta:{emotionPet:{stateVersion:header.id==='old'?2:PET_PROJECTION_VERSION}}}),
    },
  }
  const refresh=createActivityReader(ctx,f.ledger,f.clock)
  const result=await refresh(['live','cached','old','missing','live'])
  assert.equal(result.profile.metrics.inputs,5)
  assert.equal((await refresh(['live','cached'])).profile.metrics.inputs,5)
  assert.deepEqual(Object.keys(result.profile.sessions).sort(),['cached','live'])
})

test('the original host accepts an intact backup and legacy backup applies display settings only',async()=>{
  const f=fixture()
  await f.ledger.call('interact',{id:'pet'})
  const backup=await f.ledger.call('backup')
  const restored=await f.ledger.call('restore',{backup:JSON.parse(JSON.stringify(backup,null,2))})
  assert.equal(restored.profile.life.habits.pet,1)
  assert.equal(restored.profile.bonusXP,8)
  assert.equal(Object.hasOwn(backup,'backupKey'),false)
  await assert.rejects(f.ledger.call('restore',{backup:{...backup,signature:'0'.repeat(64)}}),/签名/)
  await assert.rejects(fixture().ledger.call('restore',{backup}),/验证/)
  const legacy={schema:backup.schema,version:1,profile:{...backup.profile,visible:false,bonusXP:4000,owned:['mint','phoenix']}}
  const result=await f.ledger.call('restore',{backup:legacy})
  assert.equal(result.settingsOnly,true)
  assert.equal(result.profile.visible,false)
  assert.deepEqual(result.profile.owned,['mint'])
  assert.equal(result.profile.bonusXP,8)
})

test('historical task baselines, repeated events and failed disk writes preserve one-time gifts',async()=>{
  const f=fixture(),l=f.ledger
  await l.call('sync',{snapshots:[snapshot(90,10)]})
  assert.equal((await l.call('read')).profile.life.gifts.length,0)
  f.table.fail=true
  await assert.rejects(l.call('sync',{snapshots:[snapshot(91,10)]}),/disk/)
  f.table.fail=false
  await Promise.all([l.call('sync',{snapshots:[snapshot(91,10)]}),l.call('sync',{snapshots:[snapshot(91,10)]})])
  await l.call('sync',{snapshots:[snapshot(91,11)]})
  for(let completed=92;completed<=95;completed++)await l.call('sync',{snapshots:[snapshot(completed,11)]})
  let {profile}=await l.call('read')
  assert.equal(profile.life.completed,5)
  assert.equal(profile.life.gifts.length,3)
  assert.equal(profile.life.journal.filter(row=>row.kind==='recovery').length,1)
  f.advance(86400000)
  ;({profile}=await l.call('sync',{snapshots:[snapshot(96,11)]}))
  assert.equal(profile.life.gifts.length,4)
})

test('the first live success in a new session is counted once',async()=>{
  const {ledger}=fixture()
  await ledger.call('sync',{snapshots:[snapshot(6)],liveTurn:'completed'})
  const result=await ledger.call('sync',{snapshots:[snapshot(6)],liveTurn:'completed'})
  assert.equal(result.profile.life.completed,1)
  assert.equal(result.profile.life.gifts.length,1)
})

test('owned furnishings, custom colors and project awards stay consistent after backup restore',async()=>{
  const f=fixture(),l=f.ledger
  await l.call('sync',{snapshots:[snapshot(0)]})
  await l.call('project-create',{id:'p1',title:'联调'})
  await l.call('project-bind',{sessionId:'session-a',projectId:'p1'})
  assert.equal((await l.call('project-finish',{id:'p1'})).error,'empty-project')
  const backup=await l.call('backup')
  await l.call('sync',{snapshots:[snapshot(1)]})
  await l.call('project-finish',{id:'p1'})
  await l.call('restore',{backup})
  await l.call('project-finish',{id:'p1'})
  await l.call('home-place',{type:'star',slot:'left'})
  await l.call('home-place',{type:'star',slot:'shelf'})
  assert.equal((await l.call('coat-save',{id:'c1',name:'小猫',baseSkin:'fox',colors:{fur:'#FFAA66'}})).error,'locked')
  const {profile}=await l.call('coat-save',{id:'c1',name:'小猫',baseSkin:'mint',colors:{fur:'#FFAA66',eye2:'#223344'}})
  const visual=lifeView(profile)
  assert.equal(profile.life.gifts.filter(g=>g.id==='project:p1').length,1)
  assert.equal(profile.life.projects[0].completed,1)
  assert.deepEqual(visual.homeItems,[{slot:'shelf',type:'star'}])
  assert.equal(visual.appearance.colors.fur,'#ffaa66')
})

test('journal trimming retains pinned memories and idle invitations yield to tasks',()=>{
  let profile=newProfile()
  profile.life=normalizeLife({startedAt:start,journal:[{id:'keep',at:1,pinned:true,title:'留存'}],seen:{'session-a':{completed:0,errors:0}}})
  for(let n=1;n<=215;n++) profile=observeLife(profile,[snapshot(n)],start+n,1)
  assert.equal(profile.life.journal.length,200)
  assert.ok(profile.life.journal.some(row=>row.id==='keep'))
  const director=createIdleDirector(),idle={mood:'idle',enabled:true}
  assert.equal(director.observe(idle,0),null)
  assert.ok(director.observe(idle,60000))
  assert.equal(director.observe({...idle,mood:'coding'},61000),null)
  assert.equal(director.observe({...idle,reduced:true},300000),null)
})

test('game scoring, interaction cooldown, failed writes and reward retries share the same ledger',async()=>{
  const f=fixture({...newProfile(),bonusXP:10000}),l=f.ledger
  await l.call('interact',{id:'play'})
  assert.equal((await l.call('game-start')).error,'cooldown')
  f.advance(60000)
  let {game}=await l.call('game-start',{})
  assert.equal((await l.call('interact',{id:'play'})).error,'game-active')
  assert.equal((await l.call('game-hit',{id:game.id,round:0,target:game.target})).error,'too-fast')
  for(let n=0;n<4;n++){
    f.advance(250)
    ;({game}=await l.call('game-hit',{id:game.id,round:game.round,target:game.target}))
  }
  f.advance(250)
  const hit={id:game.id,round:game.round,target:game.target,requestId:'winning-hit'}
  f.table.fail=true
  await assert.rejects(l.call('game-hit',hit),/disk/)
  f.table.fail=false
  const result=await l.call('game-hit',hit)
  assert.equal(result.game.rewarded,true)
  assert.equal((await l.call('game-hit',hit)).profile.interactions,2)
  assert.equal((await l.call('interact',{id:'play'})).error,'cooldown')
  assert.equal(result.profile.life.habits.play,2)
})
