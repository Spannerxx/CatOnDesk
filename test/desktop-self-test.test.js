import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,readFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {runNativeSelfTest} from '../desktop/self-test.js'
test('native self-test validates every reported monitor and diagnostics never include the pairing key',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'pet-native-smoke-')),reportPath=join(directory,'report.json'),savedFetch=globalThis.fetch
 let visible=true,bounds={x:0,y:0,width:220,height:330}
 const sent=[]
 const win={getParentWindow:()=>null,isVisible:()=>visible,hide:()=>{visible=false},webContents:{isLoading:()=>false,send:(channel,edge)=>{assert.equal(channel,'pet:dock');sent.push(edge)}},getBounds:()=>({...bounds}),setBounds:v=>{bounds={...v}}}
 const displays=[{id:1,workArea:{x:0,y:0,width:1920,height:1040}},{id:2,workArea:{x:-1920,y:-100,width:1920,height:1080}}]
 try{
  globalThis.fetch=async(url,options)=>{assert.equal(options.headers.Authorization,'Bearer private-test-value');if(url.endsWith('/health'))return {ok:true,json:async()=>({version:'2.3.0'})};assert.match(url,/\/show$/);visible=true;return {ok:true}}
  const report=await runNativeSelfTest({win,screen:{getAllDisplays:()=>displays},port:12345,version:'2.3.0',token:'private-test-value',reportPath})
  assert.equal(report.passed,true);assert.equal(report.displays,2)
  assert.equal(report.checks.filter(c=>c.name.startsWith('move-to-display')).length,2)
  assert.equal(report.checks.filter(c=>c.name.startsWith('dock-')).length,8)
  assert.equal(report.checks.filter(c=>c.name.startsWith('expand-')).length,8)
  assert.deepEqual(sent.slice(0,8),['left',null,'right',null,'top',null,'bottom',null])
  assert.deepEqual(bounds,{x:0,y:0,width:220,height:330})
  assert.equal((await readFile(reportPath,'utf8')).includes('private-test-value'),false)
  win.setBounds=v=>{bounds={...v,width:220,height:330}}
  await assert.rejects(runNativeSelfTest({win,screen:{getAllDisplays:()=>displays},port:12345,version:'2.3.0',token:'private-test-value',reportPath}),/dock-left/)
  assert.deepEqual(bounds,{x:0,y:0,width:220,height:330})
  assert.equal(sent.at(-1),null)
  win.getParentWindow=()=>({})
  await assert.rejects(runNativeSelfTest({win,screen:{getAllDisplays:()=>displays},port:12345,version:'2.3.0',token:'private-test-value',reportPath}),/independent-system-window/)
  assert.equal(JSON.parse(await readFile(reportPath,'utf8')).passed,false)
 }finally{globalThis.fetch=savedFetch}
})
