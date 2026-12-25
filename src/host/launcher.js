import {createRequire} from 'node:module'
import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {mkdir,readFile,access} from 'node:fs/promises'
import {packagedDesktop,desktopCommand,desktopEnvironment} from './desktop-platform.js'
const require=createRequire(import.meta.url)
const expectedVersion=require('../../package.json').version
/** Launcher metadata is shared through a private host-owned file, never a public endpoint. */
export function createLauncher(directory,adapters={}){
 const spawnProcess=adapters.spawn||spawn,fetchHealth=adapters.fetch||fetch,pause=adapters.wait||(()=>new Promise(resolve=>setTimeout(resolve,100)))
 const platform=adapters.platform||process.platform,accessFile=adapters.access||access
 let child=null,launching=null
 const root=fileURLToPath(new URL('../../desktop/',import.meta.url)),metadata=join(directory,'companion.json')
 async function read(){
  try{
   const value=JSON.parse(await readFile(metadata,'utf8'))
   if(typeof value.token!=='string'||value.token.length!==48||!Number.isSafeInteger(value.pid))return null
   const response=await fetchHealth('http://127.0.0.1:19437/health',{headers:{Authorization:'Bearer '+value.token},signal:AbortSignal.timeout(800)})
   if(!response.ok)return null
   const health=await response.json()
   if(health.pid===value.pid)return {token:value.token,port:19437,version:health.version,present:health.present===true}
  }catch{}
  return null
 }
 function compatible(companion){
  if(companion.version!==expectedVersion)throw Error('桌宠与插件版本不一致。请从托盘退出正在运行的桌宠，使用 '+expectedVersion+' 完整包并从 DSH 重新启动。')
  return companion
 }
 return {async present(){
  const peer=await read()
  return peer?.version===expectedVersion&&peer.present
 },async launch(){
  const existing=await read();if(existing){
   compatible(existing)
   const response=await fetchHealth('http://127.0.0.1:19437/show',{method:'POST',headers:{Authorization:'Bearer '+existing.token},signal:AbortSignal.timeout(1500)})
   if(!response.ok)throw Error('请退出旧版桌宠，再点击启动全局桌宠以加载新版本')
   return existing
  }
  if(launching)return launching
  launching=(async()=>{
   let executable,packaged=false
   let layout=packagedDesktop(root,platform)
   for(const candidate of [layout,packagedDesktop(root,platform,true)])try{await accessFile(candidate.executable);layout=candidate;packaged=true;break}catch{}
   if(!packaged){
    try{executable=adapters.executable?adapters.executable():require(require.resolve('electron',{paths:[root]}))}catch{throw Error(platform==='win32'?'缺少 Windows 全局桌宠程序。请解压 Windows 完整包，保持 CatOnDesk 与 CatOnDesk-win 同级，再加载 CatOnDesk；源码模式请在 desktop 安装依赖后重新构建。':'桌面依赖尚未安装，请在 CatOnDesk/desktop 执行 npm install 后重试')}
   }
   await mkdir(directory,{recursive:true,mode:0o700})
   const env=desktopEnvironment(process.env,metadata,platform)
   const {program,args}=desktopCommand({root,platform,packaged,executable,metadata,directory,layout})
   child=spawnProcess(program,args,{env,stdio:['ignore','ignore','pipe'],detached:true,windowsHide:true});child.unref()
   let spawnError,details='';child.once('error',e=>{spawnError=e});child.stderr.on('data',chunk=>{details=(details+chunk.toString()).slice(-1500)})
   for(let i=0;i<300;i++){if(spawnError)throw spawnError;await pause();const result=await read();if(result)return compatible(result);if(child.exitCode!==null&&child.exitCode!==0)break}
   throw Error('桌面伴侣启动失败；请退出旧桌宠后重试，并检查端口 19437'+(details?'：'+details.trim():''))
  })().finally(()=>{launching=null})
  return launching
 }}
}
