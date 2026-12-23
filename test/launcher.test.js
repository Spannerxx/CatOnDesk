import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,writeFile} from 'node:fs/promises'
import {writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {EventEmitter} from 'node:events'
import {createLauncher} from '../src/host/launcher.js'
test('concurrent cold launches spawn once, wait after macOS open exits, and reuse authenticated live metadata',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'emotion-launch-'));let spawns=0,checks=0
 const token='a'.repeat(48),pid=987654
 const launcher=createLauncher(directory,{
  executable:()=>'/runtime/Electron.app/Contents/MacOS/Electron',wait:async()=>{},access:async()=>{throw Error('no packaged app')},
  fetch:async(url,options)=>{assert.equal(options.headers.Authorization,'Bearer '+token);return {ok:++checks>1,json:async()=>({pid})}},
  spawn(program,args,options){spawns++;assert.equal(options.env.ELECTRON_RUN_AS_NODE,undefined);assert.equal(options.env.NODE_OPTIONS,undefined);if(process.platform==='darwin'){assert.equal(program,'/usr/bin/open');assert.ok(args.includes('--args'))}
   writeFileSync(join(directory,'companion.json'),JSON.stringify({token,pid}),{mode:0o600})
   const child=new EventEmitter();child.stderr=new EventEmitter();child.unref=()=>{};child.exitCode=0;return child
  },
 })
 const [a,b]=await Promise.all([launcher.launch(),launcher.launch()]);assert.equal(a.token,token);assert.equal(b.token,token);assert.equal(spawns,1)
 assert.equal((await launcher.launch()).token,token);assert.equal(spawns,1)
})
test('stale pairing metadata never counts as a running companion',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'emotion-stale-'))
 await writeFile(join(directory,'companion.json'),JSON.stringify({token:'b'.repeat(48),pid:100}))
 let spawned=false
 const launcher=createLauncher(directory,{platform:'darwin',access:async()=>{throw Error('no packaged app')},executable:()=>{spawned=true;throw Error('missing runtime')},fetch:async()=>({ok:false}),wait:async()=>{}})
 await assert.rejects(launcher.launch(),/依赖尚未安装/);assert.equal(spawned,true)
})
test('Windows missing runtime explains the complete package layout instead of claiming a global window is running',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'emotion-missing-win-'))
 const launcher=createLauncher(directory,{platform:'win32',access:async()=>{throw Error('missing')},executable:()=>{throw Error('missing')}})
 await assert.rejects(launcher.launch(),/Windows.*EmotionPet-win/)
})
for(const platform of ['darwin','win32'])test(platform+' packaged launch works without development Electron dependencies',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'emotion-packaged-'));const token='c'.repeat(48),pid=321
 let launched=false
 const launcher=createLauncher(directory,{platform,access:async()=>{},executable:()=>{throw Error('must not load dev dependencies')},wait:async()=>{},fetch:async()=>({ok:true,json:async()=>({pid})}),spawn(program,args,options){
  launched=true;assert.equal(options.windowsHide,true);assert.equal(args.includes('--args'),false)
  if(platform==='win32'){assert.ok(program.endsWith('EmotionPet.exe'));assert.deepEqual(args,[])}
  writeFileSync(join(directory,'companion.json'),JSON.stringify({token,pid}))
  const child=new EventEmitter();child.stderr=new EventEmitter();child.unref=()=>{};child.exitCode=null;return child
 }})
 assert.equal((await launcher.launch()).token,token);assert.equal(launched,true)
})
