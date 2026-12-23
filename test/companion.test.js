import {test} from 'node:test'
import assert from 'node:assert/strict'
import {STAGES,DECORATIONS,normalizeCompanion,stageFor,companionView,behaviorProfile} from '../src/core/companion.js'
import {newProfile,normalizeProfile,interact,dressCompanion,setPersonality,totals} from '../src/core/progression.js'
import {createLedger} from '../src/host/ledger.js'
import {createCompletionTracker} from '../src/core/celebrations.js'
test('growth boundaries change proportions and behavior without changing account balances',()=>{
 for(const [level,id]of [[1,'kitten'],[9,'kitten'],[10,'junior'],[24,'junior'],[25,'adult'],[100,'adult']])assert.equal(stageFor(level).id,id)
 assert.ok(STAGES[0].scale<STAGES[2].scale);assert.ok(STAGES[0].head>STAGES[2].head)
 const p=newProfile();assert.equal(companionView(p,25).stage,'adult');assert.equal(totals(p).xp,0)
 assert.equal(behaviorProfile({stage:'kitten'}).pool.includes('pounce'),false)
 assert.ok(behaviorProfile({stage:'junior'}).pool.includes('pounce'))
 assert.ok(behaviorProfile({stage:'adult'}).pool.includes('curl'))
 assert.ok(behaviorProfile({stage:'adult',personality:'playful'}).min<behaviorProfile({stage:'adult',personality:'gentle'}).min)
})
test('legacy profiles keep affection, safe defaults and owned slot validation',()=>{
 const p=normalizeProfile({interactions:20,companion:undefined})
 assert.equal(p.companion.affection,60);assert.equal(p.companion.equipped.home,'bed-cloud')
 const malformed=normalizeCompanion({affection:Infinity,personality:'__proto__',owned:['unknown'],equipped:{head:'scarf-cream',neck:'crown-moon',home:null}})
 assert.equal(malformed.personality,'gentle');assert.equal(malformed.equipped.head,null);assert.equal(malformed.equipped.neck,'collar-sage');assert.equal(malformed.equipped.home,null)
 assert.equal(normalizeCompanion({affection:5000}).affection,1000)
 assert.equal(normalizeProfile(p).companion.affection,60)
})
test('interaction affection shares cooldown and failed interaction never grants affection',()=>{
 const p=newProfile(),result=interact(p,'pet',100000)
 assert.equal(result.profile.companion.affection,3)
 assert.equal(interact(result.profile,'pet',100001).profile.companion.affection,3)
 assert.equal(interact(p,'feed',100000).profile.companion.affection,0)
 p.companion.affection=999;assert.equal(interact(p,'pet',100000).profile.companion.affection,1000)
 assert.equal(setPersonality(p,'playful').profile.companion.personality,'playful')
 assert.equal(setPersonality(p,'invalid').error,'invalid')
})
test('decorations enforce level, affection and price and never charge again for dressing',()=>{
 const p={...newProfile(),bonusXP:20000,bonusPoints:500}
 assert.equal(dressCompanion(p,'bow-rose').error,'locked')
 p.companion.affection=500
 const result=dressCompanion(p,'bow-rose').profile
 assert.equal(result.spent,30);assert.equal(result.companion.equipped.neck,'bow-rose')
 assert.equal(dressCompanion(result,'bow-rose').profile.spent,30)
 assert.equal(dressCompanion(result,null,'neck').profile.companion.equipped.neck,null)
 assert.equal(dressCompanion(result,null,'__proto__').error,'invalid')
 assert.equal(dressCompanion({...p,bonusPoints:0},'crown-moon').error,'points')
 for(const item of DECORATIONS)assert.ok(['neck','head','home'].includes(item.slot))
})
test('concurrent wardrobe transactions, receipt replay and restore preserve new growth',async()=>{
 const data=new Map(),ledger=createLedger({get:id=>data.get(id),put:async(id,v)=>data.set(id,structuredClone(v))},()=>100000)
 const p={...newProfile(),bonusXP:20000,bonusPoints:100};p.companion.affection=200
 data.set('owner',{profile:p,migrated:true,receipts:[]})
 const backup=await ledger.call('backup')
 const [a,b]=await Promise.all([ledger.call('decorate',{id:'bow-rose',requestId:'a'}),ledger.call('decorate',{id:'beret-lavender',requestId:'b'})])
 assert.equal(a.error,null);assert.equal(b.error,'points')
 assert.equal((await ledger.call('decorate',{id:'bow-rose',requestId:'a'})).profile.spent,30)
 await ledger.call('interact',{id:'pet',requestId:'pet'})
 await ledger.call('restore',{backup})
 const restored=(await ledger.call('read')).profile
 assert.equal(restored.spent,30);assert.equal(restored.companion.affection,203);assert.ok(restored.companion.owned.includes('bow-rose'))
 await assert.rejects(ledger.call('patch',{patch:{companion:{affection:999}}}),/not editable/)
})
function summary(mood,turns,tokens=0,failed=false){return {mood:'idle',tasks:[{id:'task',title:'测试任务',mood,completionFailed:failed}],snapshots:[['task',{turns,tokens,inputs:1,calls:0}]]}}
test('completion celebrates only observed successful transitions, never initial history or heartbeat replay',()=>{
 const tracker=createCompletionTracker()
 assert.deepEqual(tracker.observe(summary('happy',10)),[])
 tracker.observe(summary('thinking',10))
 const events=tracker.observe(summary('happy',11,1000),1000)
 assert.equal(events.length,1);assert.equal(events[0].xp,10);assert.equal(events[0].points,2);assert.equal(events[0].until,6000)
 assert.deepEqual(tracker.observe(summary('happy',11,1000)),[])
 tracker.observe(summary('coding',11,1000));assert.deepEqual(tracker.observe(summary('error',12,2000,true)),[])
 tracker.observe(summary('thinking',12,2000));assert.deepEqual(tracker.observe(summary('idle',13,3000,true)),[])
 tracker.observe({mood:'offline'});assert.deepEqual(tracker.observe(summary('happy',15)),[])
})
test('completion tolerates status lag after the turn projection and recognizes a read completion',()=>{
 const tracker=createCompletionTracker();tracker.observe(summary('idle',2));tracker.observe(summary('coding',2))
 tracker.observe(summary('coding',3,1000))
 assert.equal(tracker.observe(summary('idle',3,1000)).length,1)
 assert.deepEqual(tracker.observe(summary('idle',2)),[])
 assert.deepEqual(tracker.observe(summary('happy',3,1000)),[])
})

test('completion waits briefly for counters after status settles and cancels failed or stale settlements',()=>{
 const tracker=createCompletionTracker()
 tracker.observe(summary('coding',2),1000)
 assert.deepEqual(tracker.observe(summary('idle',2),2000),[])
 const events=tracker.observe(summary('happy',3,1000),3000)
 assert.equal(events.length,1);assert.equal(events[0].xp,10)
 assert.deepEqual(tracker.observe(summary('happy',3,1000),4000),[])
 tracker.observe(summary('coding',3,1000),5000)
 tracker.observe(summary('error',3,1000,true),6000)
 assert.deepEqual(tracker.observe(summary('idle',4,2000),7000),[])
 tracker.observe(summary('coding',4,2000),8000)
 tracker.observe(summary('idle',4,2000),9000)
 assert.deepEqual(tracker.observe(summary('happy',5,3000),25000),[])
})
