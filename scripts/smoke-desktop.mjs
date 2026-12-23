import {spawn} from 'node:child_process'
import {mkdir,readFile,mkdtemp,copyFile,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {desktopEnvironment,packagedDesktop} from '../src/host/desktop-platform.js'
const root=fileURLToPath(new URL('../',import.meta.url)),cache=join(root,'.cache')
await mkdir(cache,{recursive:true})
const directory=await mkdtemp(join(cache,'native-self-test-'))
const reportPath=join(directory,'report.json'),latestReport=join(cache,'desktop-smoke-'+process.platform+'.json')
const expectedVersion=JSON.parse(await readFile(join(root,'package.json'),'utf8')).version
await rm(latestReport,{force:true})
const layout=packagedDesktop(join(root,'desktop'),process.platform)
const env=desktopEnvironment(process.env,join(directory,'companion.json'),process.platform)
env.EMOTION_PET_SELF_TEST_REPORT=reportPath
await new Promise((resolve,reject)=>{
 const child=spawn(layout.executable,['--self-test'],{env,stdio:'inherit',windowsHide:false})
 const timer=setTimeout(()=>{child.kill();reject(Error('Packaged desktop self-test timed out'))},45000)
 child.once('error',error=>{clearTimeout(timer);reject(error)})
 child.once('exit',(code,signal)=>{clearTimeout(timer);code===0?resolve():reject(Error('Desktop self-test exited '+(signal||code)))})
}).finally(()=>copyFile(reportPath,latestReport).catch(error=>{if(error.code!=='ENOENT')throw error}))
const report=JSON.parse(await readFile(reportPath,'utf8'))
if(!report.passed||report.version!==expectedVersion)throw Error('Desktop self-test failed')
console.log(JSON.stringify(report,null,2))
