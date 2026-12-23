import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mount3DPet, COAT_MAP } from '../src/ui/three-pet.js'
import { newProfile, normalizeProfile } from '../src/core/progression.js'
import { SKINS } from '../src/core/catalog.js'
test('3D lifecycle maps stable skin IDs, updates moods/options and destroys resources',()=>{
  const previousMatch=globalThis.matchMedia,previousDPR=globalThis.devicePixelRatio
  globalThis.matchMedia=()=>({matches:false});globalThis.devicePixelRatio=1
  const log=[];const api=Object.fromEntries(['setOptions','setLayout','setTaskMood','switchCoat','destroy','tap','mouseMoved','releasePet'].map(name=>[name,(...args)=>log.push([name,...args])]))
  api.headSideAt=()=>1
  let control
  try{
    control=mount3DPet({style:{}},{skin:'mint',mood:'idle',prefs:{layout:'65'}},null,(_,options)=>{assert.equal(options.coat,'siamese');return api})
    const before=log.filter(row=>row[0]==='setOptions').length
    control.update({skin:'mint',mood:'coding',prefs:{layout:'65'}})
    assert.equal(log.filter(row=>row[0]==='setOptions').length,before+1)
    assert.ok(log.some(row=>row[0]==='setOptions' && row[1].sleepMinutes===0 && row[1].idleActions===false))
    control.update({skin:'mint',mood:'coding',prefs:{layout:'65'}})
    assert.equal(log.filter(row=>row[0]==='setOptions').length,before+1)
    control.update({skin:'phoenix',mood:'error',prefs:{layout:'104',opacity:.5}})
    assert.ok(log.some(row=>row[0]==='switchCoat'&&row[1]==='black'))
    assert.ok(log.some(row=>row[0]==='setTaskMood'&&row[1]==='error'))
    assert.equal(control.headAt(0,0),1);control.releasePet()
    control.typingPulse();assert.ok(log.some(row=>row[0]==='tap'))
    control.update({skin:'phoenix',mood:'idle',prefs:{keyboard:false}})
    const taps=log.filter(row=>row[0]==='tap').length
    control.typingPulse();assert.equal(log.filter(row=>row[0]==='tap').length,taps)
    for(const skin of SKINS)assert.ok(COAT_MAP[skin.id])
  }finally{control?.dispose();globalThis.matchMedia=previousMatch;globalThis.devicePixelRatio=previousDPR}
  assert.ok(log.some(row=>row[0]==='destroy'))
})
test('appearance preferences, nicknames and favorites validate and survive persistence',()=>{
 assert.equal(newProfile().prefs.autoDesktop,true)
 assert.equal(normalizeProfile({prefs:{autoDesktop:false}}).prefs.autoDesktop,false)
 const p=newProfile();p.prefs.layout='104';p.favorites=['mint'];p.names={mint:'咪咪'}
 const restored=normalizeProfile(JSON.parse(JSON.stringify(p)))
 assert.equal(restored.prefs.layout,'104');assert.equal(restored.names.mint,'咪咪');assert.deepEqual(restored.favorites,['mint'])
 const malformed=normalizeProfile({prefs:{layout:'evil',opacity:Infinity},favorites:['bad'],names:{bad:'oops'}})
 assert.equal(malformed.prefs.layout,'65');assert.equal(malformed.prefs.opacity,1);assert.deepEqual(malformed.favorites,[])
})

test('page keyboard tracks chords and releases, ignores repeat/composition, clears on blur/hidden and removes listeners', async()=>{
 const {bindPageKeyboard}=await import('../src/ui/three-pet.js')
 function source(){const listeners=new Map();return {hidden:false,addEventListener:(name,fn)=>listeners.set(name,fn),removeEventListener:name=>listeners.delete(name),emit:(name,event={})=>listeners.get(name)?.(event),listeners}}
 const target=source(),page=source(),states=[]
 const unbind=bindPageKeyboard(keys=>states.push([...keys].sort()),target,page)
 target.emit('keydown',{code:'KeyA'});assert.deepEqual(states.at(-1),['KeyA'])
 target.emit('keydown',{code:'KeyA',repeat:true});assert.equal(states.length,1)
 target.emit('keydown',{code:'ShiftLeft'});assert.deepEqual(states.at(-1),['KeyA','ShiftLeft'])
 target.emit('keyup',{code:'KeyA'});assert.deepEqual(states.at(-1),['ShiftLeft'])
 target.emit('keydown',{code:'KeyB',isComposing:true});assert.equal(states.length,3)
 target.emit('blur');assert.deepEqual(states.at(-1),[])
 target.emit('keydown',{code:'Space'});page.hidden=true;page.emit('visibilitychange');assert.deepEqual(states.at(-1),[])
 unbind();assert.equal(target.listeners.size,0);assert.equal(page.listeners.size,0)
})
