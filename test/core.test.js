import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initialState, stateSchema, fold, viewOf } from '../src/core/projection.js'
import { newProfile, normalizeProfile, reconcile, totals, interact, buySkin, growth, threshold } from '../src/core/progression.js'
import { summarize } from '../src/core/status.js'
import { SKINS, FEATURES } from '../src/core/catalog.js'
import { createStore } from '../src/core/store.js'
import { drop, place } from '../src/ui/geometry.js'
import { createArt } from '../src/ui/art.js'
const event = (type,data,seq,time=100000) => ({ type,data,seq,time })
test('host replay, user provenance, fork ownership, attempt replacement and retries', () => {
  let s = initialState()
  const events = [event('user/message',{ source:{ kind:'user' } },0), event('user/message',{ source:{ kind:'schedule' } },1), event('step/start',{ turn:1,step:1 },2), event('assistant/attempt',{ turn:1,step:1,stream:[{ type:'chunk',chunk:{ type:'usage',usage:{ inputTokens:100,outputTokens:20,cacheReadTokens:80 } } }] },3), event('assistant/message',{ turn:1,step:1,usage:{ inputTokens:100,outputTokens:30 } },4), event('llm/retry-started',{ turn:1,step:1 },5), event('assistant/message',{ turn:1,step:1,usage:{ inputTokens:100,outputTokens:10 } },6), event('tool/call',{ callId:'a',name:'exec' },7), event('tool/result',{ message:{ source:{ callId:'a' },isError:true } },8), event('turn/end',{ reason:{ kind:'completed' } },9)]
  for (const e of events) s = fold(s,e)
  assert.equal(s.inputs,1); assert.equal(s.tokens,240); assert.equal(s.calls,1); assert.equal(s.fail,1); assert.equal(s.turns,1)
  assert.deepEqual(fold(s,events[9]),s)
  assert.equal(viewOf(s).activeTools,0)
  assert.equal(fold(s,event('session/end-seed',{ inherited:true },10)).tokens,0)
})
test('turn error is distinct from successful tool, pending tools clear on abort', () => {
  let s = fold(initialState(),event('tool/call',{ callId:'x',name:'exec' },0))
  s = fold(s,event('turn/end',{ reason:{ kind:'error' } },1))
  assert.equal(s.last,'fail'); assert.equal(viewOf(s).activeTools,0)
  assert.equal(fold(s,event('tool/result',{ message:{ source:{ callId:'unknown' } } },2)).ok,0)
})
test('checkpoint normalization rejects NaN, negative values, and unsafe pending keys', () => {
  const s = stateSchema.parse({ tokens:NaN, turns:-4, calls:Infinity, pending:JSON.parse('{"__proto__":"exec"}') })
  assert.equal(s.tokens,0); assert.equal(s.calls,0); assert.equal(Object.getPrototypeOf(s.pending),Object.prototype)
})
test('all activity sources earn growth, replay/removal/reconnect never double award', () => {
  let p = reconcile(newProfile(),[['a',{ tokens:10000,inputs:10,turns:10,calls:10 }]])
  assert.equal(totals(p).xp,240); assert.equal(totals(p).points,54)
  assert.equal(reconcile(p,[['a',{ tokens:5000,inputs:2 }]]),p)
  assert.equal(reconcile(p,[]),p)
  p = reconcile(p,[['a',{ tokens:11000,inputs:11,turns:11,calls:11 }]])
  assert.equal(totals(p).xp,264)
  assert.deepEqual(normalizeProfile(JSON.parse(JSON.stringify(p))).metrics,p.metrics)
})
test('every level threshold, cap, spending and unlock gates', () => {
  for(let l=1;l<=100;l++){ assert.equal(growth(threshold(l)).level,l); if(l>1) assert.equal(growth(threshold(l)-1).level,l-1) }
  let p = newProfile()
  assert.equal(interact(p,'feed',100000).error,'locked')
  assert.equal(buySkin(p,'fox').error,'locked')
  p = { ...p, bonusXP:100000, bonusPoints:20000 }
  const before = totals(p).xp
  for (const skin of SKINS) { const result = buySkin(p,skin.id); assert.equal(result.error,undefined); p = result.profile }
  assert.equal(p.owned.length,10); assert.equal(totals(p).xp,before)
  const spent = p.spent; p = buySkin(p,'fox').profile; assert.equal(p.spent,spent)
  assert.equal(growth(Number.MAX_SAFE_INTEGER).level,100)
})
test('interactions reward once, cooldown, insufficient funds and no negative balances', () => {
  let p = { ...newProfile(), bonusXP:10000 }
  assert.equal(interact(p,'feed',100000).error,'points')
  const result = interact(p,'pet',100000); p = result.profile
  assert.equal(p.interactions,1); assert.equal(totals(p).points,2)
  assert.equal(interact(p,'pet',100001).error,'cooldown')
  assert.equal(interact(p,'invalid',100001).profile,p)
  assert.equal(interact(p,'pet',120000).profile.interactions,2)
})
test('status priority loading, approval, running tools, thinking, error and complete', () => {
  const list = { ids:['a'],phase:'ready',byId:{a:{}},projectionsBySession:{a:{values:{emotionPet:{activeTools:1}}}} }
  const status = new Map([['a',{ running:true,pendingInteraction:true,completionUnread:true,completionFailed:true }]])
  assert.equal(summarize(list,status,true,100000).mood,'waiting')
  status.get('a').pendingInteraction = false
  assert.equal(summarize(list,status,true,100000).mood,'coding')
  list.projectionsBySession.a.values.emotionPet.activeTools = 0
  assert.equal(summarize(list,status,true,100000).mood,'thinking')
  status.get('a').running = false
  assert.equal(summarize(list,status,true,100000).mood,'error')
  status.get('a').completionFailed = false
  assert.equal(summarize(list,status,true,100000).mood,'happy')
  assert.equal(summarize(list,status,false,100000).mood,'offline')
  assert.equal(summarize({...list,phase:'pending'},status,true,100000).mood,'loading')
  assert.equal(summarize({ids:[],phase:'ready'},new Map(),true,100000).mood,'sleeping')
})
test('old bonus migration, storage failure and transaction refresh', () => {
  const data = new Map([['dsh.emotion-pet.v1',JSON.stringify({bonus:120})]])
  const storage = {getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}
  const a = createStore(storage), b = createStore(storage)
  assert.equal(totals(a.get()).xp,120)
  a.update(p=>interact(p,'pet',100000).profile)
  b.update(p=>interact(p,'pet',100001).profile)
  assert.equal(b.get().interactions,1)
  const bad = createStore({getItem(){throw Error()},setItem(){throw Error()}})
  bad.update(p=>({...p,bonusXP:10})); assert.equal(bad.persisted(),false); assert.equal(totals(bad.get()).xp,10)
})
test('geometry restores on small displays, snaps four edges and clamps', () => {
  assert.equal(drop(-30,100,1000,800).dock,'left')
  assert.equal(drop(999,100,1000,800).dock,'right')
  assert.equal(drop(300,-20,1000,800).dock,'top')
  assert.equal(drop(300,999,1000,800).dock,'bottom')
  assert.equal(drop(300,300,1000,800).dock,null)
  assert.deepEqual(place({x:1,y:1},100,100),{x:0,y:0})
})
test('ten stable cat skins render articulated poses and a real keyboard', () => {
  const h = (tag,props,...children) => ({tag,props,children})
  const Art = createArt(h), rigs = new Set()
  for(const skin of SKINS) {
    rigs.add(skin.rig)
    for(const mood of ['idle','coding','thinking','waiting','error','happy','sleeping','loved','eating','playing','dancing']) {
      const tree = Art({skin,mood}); assert.equal(tree.tag,'svg'); assert.match(JSON.stringify(tree),/ep-body/); assert.match(JSON.stringify(tree),/ep-paw-left/); assert.match(JSON.stringify(tree),/ep-keyboard/); assert.match(JSON.stringify(tree),/clipPath/)
    }
  }
  assert.equal(rigs.size,10); assert.equal(FEATURES.length,5)
})

test('failed storage write retains in-memory progress and can retry saving',()=>{
 let raw=JSON.stringify(newProfile()),fail=false
 const storage={getItem:k=>k==='dsh.emotion-pet.v2'?raw:null,setItem:(k,v)=>{if(fail)throw Error('quota');raw=v}}
 const store=createStore(storage)
 fail=true;store.update(p=>({...p,bonusXP:10}));assert.equal(store.persisted(),false)
 store.update(p=>({...p,bonusXP:p.bonusXP+10}));assert.equal(store.get().bonusXP,20)
 fail=false;store.update(p=>p);assert.equal(store.persisted(),true);assert.equal(JSON.parse(raw).bonusXP,20)
})
test('malformed ownership and prototype-shaped session IDs do not corrupt progression',()=>{
 assert.deepEqual(normalizeProfile({owned:{includes:4}}).owned,['mint'])
 const p=reconcile(newProfile(),[['__proto__',{inputs:1}]])
 assert.equal(p.metrics.inputs,1);assert.equal(Object.getPrototypeOf(p.sessions),Object.prototype)
 assert.equal(reconcile(p,[['__proto__',{inputs:1}]]),p)
})

test('stale tools from an idle session cannot make another thinking session appear coding',()=>{
 const list={ids:['a','b'],phase:'ready',byId:{},projectionsBySession:{a:{values:{emotionPet:{activeTools:3}}},b:{values:{emotionPet:{activeTools:0}}}}}
 const statuses=new Map([['a',{running:false}],['b',{running:true}]])
 assert.equal(summarize(list,statuses,true,100000).mood,'thinking')
 statuses.get('a').running=true
 assert.equal(summarize(list,statuses,true,100000).mood,'coding')
})
test('in-flight attempt keys from an existing checkpoint remain compatible across upgrade',()=>{
 const checkpoint=stateSchema.parse({seq:10,tokens:100,attempts:{'undefined:undefined:0':100}})
 const next=fold(checkpoint,event('assistant/message',{usage:{inputTokens:90}},11))
 assert.equal(next.tokens,90)
 assert.equal(next.tokenDelta,-10)
})
