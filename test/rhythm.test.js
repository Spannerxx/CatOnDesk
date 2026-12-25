import test from 'node:test'
import assert from 'node:assert/strict'
import {newProfile} from '../src/core/progression.js'
import {trainLife,normalizeLife,mergeLife} from '../src/core/life.js'
import {catRhythm,idleMoment,createIdleDirector} from '../src/core/director.js'
const at=hour=>new Date(2026,10,12,hour,0).getTime()
test('bounded hourly memories use local time and do not multiply on restore',()=>{
  let p=newProfile()
  for(let n=0;n<3;n++)p=trainLife(p,'pet',at(9)+n*60000)
  assert.equal(catRhythm(p.life,at(9)+180000).feeling,'满足')
  assert.equal(catRhythm(p.life,at(9)+1800000).feeling,'期待')
  assert.equal(catRhythm(p.life,at(9)+90000000).feeling,'想念')
  assert.equal(mergeLife(p.life,p.life).hours[9],3)
  assert.deepEqual(normalizeLife({hours:[-1,1e7,...Array(99)]}).hours,[0,10000,...Array(22).fill(0)])
  p.prefs.trackUsage=false
  assert.equal(trainLife(p,'play',at(14)).life.lastTouch,p.life.lastTouch)
})
test('night cues stay quiet, vary in daylight and yield to priority events',()=>{
  const life={habits:{play:12}}
  for(let i=0;i<100;i++)assert.notEqual(idleMoment(life,at(23),()=>i/100)[0],'pounce')
  assert.equal(idleMoment(life,at(15),()=>.99)[0],'pounce')
  const d=createIdleDirector(()=>0),input={enabled:true,mood:'idle',life}
  d.observe(input,at(23))
  assert.ok(d.observe(input,at(23)+61000))
  assert.equal(d.observe({...input,mood:'waiting'},at(23)+62000),null)
})
