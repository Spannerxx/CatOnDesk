import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {newProfile,normalizeProfile} from '../src/core/progression.js'
import {currentPack,definePack,RESOURCE_CATALOG,portableSettings,checkSettings,applySettings} from '../src/core/packs.js'
import {createSettingsSync,readResource} from '../src/ui/folder-sync.js'
import {companionView} from '../src/core/companion.js'
import {createLedger} from '../src/host/ledger.js'
import {createClientActions} from '../src/host/client-actions.js'
import {idleMoment} from '../src/core/director.js'

const pack=RESOURCE_CATALOG[0]
test('SDK documentation and catalog validate, unknown fields and unbounded sets are rejected',async()=>{
 const md=await readFile(new URL('../docs/PACKS.md',import.meta.url),'utf8')
 assert.equal(definePack(JSON.parse(md.split('\x60\x60\x60json')[1].split('\x60\x60\x60')[0])).id,'my-sunbeam')
 for(const sample of RESOURCE_CATALOG)assert.deepEqual(definePack(sample),sample)
 for(const bad of [{id:'../path'},{version:0},{colors:{fur:'url(bad)'}},{script:'test'},{moments:[{action:'exec',caption:'ok'}]},{moments:Array(9).fill(pack.moments[0])}])
   assert.throws(()=>definePack({...pack,...bad}))
 await assert.rejects(readResource({size:131073}))
 const profile=normalizeProfile({packs:{active:'absent',items:[null,pack,pack]}})
 assert.deepEqual(profile.packs,{active:null,items:[pack]})
})
test('host install, enable, upgrade, restore and removal affect the 3D coat and day cues only',async()=>{
 let row
 const ledger=createLedger({get:()=>row,put:async(_,v)=>{row=v}}),call=createClientActions(ledger)
 await call('pack',{op:'install',pack})
 const {profile}=await call('pack',{op:'activate',id:pack.id})
 assert.deepEqual(companionView(profile,1).appearance,{baseSkin:'mint',colors:pack.colors})
 const time=h=>new Date(2026,10,20,h).getTime()
 assert.equal(idleMoment(profile.life,time(17),()=>.999,currentPack(profile))[1],pack.moments[0].caption)
 assert.notEqual(idleMoment(profile.life,time(23),()=>.999,currentPack(profile))[1],pack.moments[0].caption)
 const backup=await call('backup')
 await assert.rejects(call('pack',{op:'install',pack}))
 await call('pack',{op:'install',pack:{...pack,version:2}})
 assert.equal(currentPack(row.profile).version,2)
 await call('pack',{op:'remove',id:pack.id})
 assert.equal(companionView(row.profile,1).appearance,null)
 await call('restore',{backup})
 assert.equal(currentPack(row.profile).id,pack.id)
 assert.equal(row.profile.bonusXP,0)
})
test('sync contract excludes account, sessions, tracking and permissions and rejects a stale base',async()=>{
 const p=newProfile()
 p.prefs.trackUsage=false;p.sessions={secret:{turns:1}};p.bonusXP=40
 const portable=portableSettings(p)
 assert.doesNotMatch(JSON.stringify(portable),/secret|bonusXP|trackUsage|autoDesktop|passThrough|systemHints|followWindow/)
 assert.throws(()=>checkSettings({...portable,bonusXP:123}))
 assert.throws(()=>checkSettings({...portable,prefs:{...portable.prefs,trackUsage:true}}))
 const base=JSON.stringify(portable)
 portable.prefs.opacity=.5
 assert.throws(()=>applySettings(p,portable,'stale'))
 const updated=applySettings(p,portable,base)
 assert.equal(updated.bonusXP,40)
 assert.equal(updated.prefs.trackUsage,false)
 assert.equal(updated.prefs.opacity,.5)
})
function sharedFolder(){
 let text=null
 const handle={
  getFile:async()=>new File([text],'settings.json'),
  async createWritable(){
   let next
   return {async write(value){next=value},async close(){text=next},async abort(){}}
  }
 }
 return {name:'shared',set(value){text=value},read:()=>text,async getFileHandle(name,options){
   assert.equal(name,'CatOnDesk-settings-v1.json')
   if(text===null&&!options?.create)throw new DOMException('missing','NotFoundError')
   if(text===null)text=''
   return handle
 }}
}
function device(t){
 let p=newProfile()
 const sync=createSettingsSync({get:()=>p,command:async(action,{base,settings})=>{
  assert.equal(action,'sync-settings')
  p=applySettings(p,settings,base)
 }})
 t.after(()=>sync.stop())
 return {sync,get:()=>p,name:n=>{p.names={mint:n}}}
}
test('two devices exchange settings both ways, preserve conflicts and recheck before overwrite',async t=>{
 const a=device(t),b=device(t),dir=sharedFolder()
 a.name('one')
 await a.sync.connect(dir)
 await b.sync.connect(dir)
 assert.ok(b.sync.get().conflict)
 await b.sync.tick('pull')
 assert.equal(b.get().names.mint,'one')
 b.name('two')
 await b.sync.tick();await a.sync.tick()
 assert.equal(a.get().names.mint,'two')
 a.name('three');b.name('four')
 await a.sync.tick();await b.sync.tick()
 assert.equal(b.get().names.mint,'four')
 assert.ok(b.sync.get().conflict)
 a.name('five');await a.sync.tick()
 await b.sync.tick('push')
 assert.ok(b.sync.get().conflict)
 assert.equal(JSON.parse(dir.read()).names.mint,'five')
 await b.sync.tick('push');await a.sync.tick()
 assert.equal(a.get().names.mint,'four')
 dir.set('corrupt');await b.sync.tick()
 assert.equal(b.sync.get().connected,false)
 assert.equal(dir.read(),'corrupt')
})
test('deleted shared file needs explicit republishing and disconnect stops writes',async t=>{
 const a=device(t),dir=sharedFolder()
 await a.sync.connect(dir);dir.set(null);await a.sync.tick()
 assert.equal(a.sync.get().conflict.remote,null)
 assert.equal(dir.read(),null)
 await a.sync.tick('push')
 assert.ok(dir.read())
 a.sync.stop();a.name('private');await a.sync.tick()
 assert.ok(!dir.read().includes('private'))
})
test('disconnect while reading a sync folder prevents late writes',async t=>{
 const a=device(t),dir=sharedFolder(),lookup=Promise.withResolvers()
 let writes=0
 dir.getFileHandle=async(_,opts)=>{if(opts?.create)writes++;return lookup.promise}
 const pending=a.sync.connect(dir)
 a.sync.stop()
 lookup.reject(new DOMException('missing','NotFoundError'))
 await pending
 assert.equal(writes,0)
 assert.equal(a.sync.get().connected,false)
})
test('another device changing the file between read and write cannot be overwritten',async t=>{
 const a=device(t),dir=sharedFolder()
 await a.sync.connect(dir)
 a.name('local')
 const open=dir.getFileHandle
 const next=JSON.parse(dir.read())
 next.names.mint='another-device'
 dir.getFileHandle=async(name,options)=>{
  if(options?.create)dir.set(JSON.stringify(next))
  return open(name,options)
 }
 await a.sync.tick()
 assert.equal(JSON.parse(dir.read()).names.mint,'another-device')
 assert.equal(a.get().names.mint,'local')
 assert.equal(a.sync.get().connected,false)
})
