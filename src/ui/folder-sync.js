import {portableSettings,checkSettings} from '../core/packs.js'
const sharedName='CatOnDesk-settings-v1.json'
export async function readResource(file){
  if(!file||file.size>128*1024)throw Error('请选择 128 KB 以内的 JSON 文件')
  try{return JSON.parse(await file.text())}catch{throw Error('无法解析 JSON，原设置已保留')}
}
async function readShared(dir){
  let handle
  try{handle=await dir.getFileHandle(sharedName)}
  catch(e){if(e.name==='NotFoundError')return null;throw e}
  return JSON.stringify(checkSettings(await readResource(await handle.getFile())))
}
async function writeShared(dir,expected,text,active){
  const handle=await dir.getFileHandle(sharedName,{create:true})
  const writer=await handle.createWritable({mode:'exclusive'})
  try{
    const file=await handle.getFile()
    const before=!file.size&&expected===null?null:JSON.stringify(checkSettings(await readResource(file)))
    if(before!==expected||!active())throw Error('共享文件已变化，请重新连接目录')
    await writer.write(text)
    if(!active())throw Error('同步已停止')
    await writer.close()
  }catch(error){try{await writer.abort()}catch{}throw error}
}
// A folder handle lives for this DSH window only. Never enumerate other files.
export function createSettingsSync(store){
  let dir=null,timer=null,base=null,generation=0
  const listeners=new Set()
  let state={connected:false,busy:false,message:'未连接共享目录'}
  function publish(next){
    state={...state,...next,connected:!!dir}
    for(const fn of listeners)fn()
  }
  function stop(){
    generation++
    clearInterval(timer)
    base=null;dir=null
    publish({message:'同步已停止',busy:false,conflict:null})
  }
  async function tick(choice){
    if(!dir||state.busy||state.conflict&&!choice)return
    const current=generation,active=()=>current===generation
    publish({busy:true})
    try{
      if(store.persisted&&!store.persisted())throw Error('请先恢复宿主连接')
      const remote=await readShared(dir)
      if(!active())return
      const local=JSON.stringify(portableSettings(store.get()))
      const changed=choice&&(remote!==state.conflict.remote||local!==state.conflict.local)
      if(changed)choice=null
      if(local!==remote){
        const first=base===null
        const collision=first?remote!==null:remote===null||local!==base&&remote!==base
        if(!choice&&(changed||collision)){
          publish({message:'两边的设置不同，自动同步已暂停。请选择要保留的版本。',conflict:{local,remote}})
          return
        }
        if(choice==='pull'||!choice&&!first&&local===base&&remote!==null){
          if(!remote)throw Error('没有可读取的共享设置')
          await store.command('sync-settings',{base:local,settings:JSON.parse(remote)})
          if(!active())return
          base=remote
        }else{
          await writeShared(dir,remote,local,active)
          if(!active())return
          base=local
        }
      }else base=local
      publish({message:dir.name+' · 已同步 '+new Date().toLocaleTimeString(),conflict:null})
    }catch(error){
      if(active()){stop();publish({message:'同步已暂停，请重新连接。'+error.message})}
    }finally{if(active())publish({busy:false})}
  }
  return {
    subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)},get:()=>state,stop,tick,
    async connect(folder){
      stop();dir=folder
      timer=setInterval(()=>void tick(),20000)
      await tick()
    }
  }
}
