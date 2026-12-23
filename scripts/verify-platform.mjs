import {spawnSync} from 'node:child_process'
import {mkdir,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {createGlobalInput} from '../desktop/global-input.js'
const root=fileURLToPath(new URL('../',import.meta.url))
const report={platform:process.platform,architecture:process.arch,node:process.version,at:new Date().toISOString(),steps:[],nativeInput:'not-tested',overall:'failed'}
try{
 for(const [name,script]of [['regressions','check.mjs'],['native-compile','build-native.mjs'],['desktop-package','package-desktop.mjs']]){
  const result=spawnSync(process.execPath,[join(root,'scripts',script)],{cwd:root,stdio:'inherit',windowsHide:true})
  report.steps.push({name,passed:result.status===0})
  if(result.status!==0)throw Error(name+': '+(result.error?.message||'exit '+result.status))
 }
 const executable=process.platform==='win32'?join(root,'desktop/dist/EmotionPet-win/resources/app/desktop/native/bin/keyboard-monitor.exe'):join(root,'desktop/dist/EmotionPet.app/Contents/Resources/app/desktop/native/bin/keyboard-monitor')
 report.nativeInput=await new Promise(resolve=>{
  let finished=false,timer
  const finish=value=>{if(finished)return;finished=true;clearTimeout(timer);monitor.stop();resolve(value)}
  const monitor=createGlobalInput({executable,onPulse(){},onStatus(value){if(['ready','permission-required','unavailable'].includes(value))finish(value)}})
  timer=setTimeout(()=>finish('timeout'),8000)
  monitor.start(false)
 })
 report.overall=report.nativeInput==='ready'?'passed':report.nativeInput==='permission-required'?'blocked':'failed'
}catch(error){report.error=String(error.message||error)}
await mkdir(join(root,'.cache'),{recursive:true})
const destination=join(root,'.cache','platform-report-'+process.platform+'.json')
await writeFile(destination,JSON.stringify(report,null,2)+'\n')
console.log(JSON.stringify(report,null,2));console.log('Platform report:',destination)
console.log('Native window, real DSH routing, and physical multi-monitor behavior still require interactive verification.')
process.exitCode=report.overall==='passed'?0:report.overall==='blocked'?2:1
