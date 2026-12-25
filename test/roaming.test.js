import {test} from 'node:test'
import assert from 'node:assert/strict'
import {planWalk,walkFrame,createRoaming} from '../desktop/roaming.js'
const area={x:-1920,y:20,width:1920,height:1060}
const origin={x:-1400,y:500,width:220,height:330}
test('walking never changes size or crosses the screen seam and chase ends short of the cursor',()=>{
  const point={x:-880,y:620}
  const plan=planWalk(origin,area,point,'chase')
  assert.ok(plan.x+origin.width<point.x)
  for(let t=0;t<=plan.duration;t+=16){
    const {bounds:b}=walkFrame(plan,t)
    assert.equal(b.width,220);assert.equal(b.height,330)
    assert.ok(b.x>=area.x+30&&b.x+b.width<=-30)
  }
  assert.equal(walkFrame(plan,plan.duration).done,true)
  assert.equal(planWalk(origin,area,{x:-1260,y:600},'chase'),null)
})
test('walking stops at hover and cannot start during a busy task or with reduced motion',()=>{
  let now=0,enabled=false,b=origin
  const events=[],roam=createRoaming({getBounds:()=>b,setBounds:value=>{b=value}},{getDisplayMatching:()=>({workArea:area})},()=>enabled,event=>events.push(event.kind),()=>now)
  const tick=(x,y)=>roam.tick({x,y},{wander:true,chase:true})
  now=40000;tick(-100,100)
  assert.equal(events.length,0)
  enabled=true;tick(-100,100);now+=500;tick(-100,100)
  assert.ok(b.x>origin.x)
  tick(b.x+110,b.y+80)
  assert.deepEqual(events,['wander','stop'])
})
