/** Browser projection of the host ledger. All economic decisions stay on the host. */
export function createHostStore(transport,legacy){
 let state=legacy.get(),ready=false,problem='',disposed=false,tail=Promise.resolve(),init=null
 const listeners=new Set(),notify=()=>listeners.forEach(fn=>fn())
 const apply=result=>{if(!disposed){state=result.profile;ready=true;problem='';notify()}return result}
 const start=()=>{
  if(init)return init
  const pending=Promise.resolve().then(()=>transport('migrate',{profile:legacy.get()})).then(apply)
  init=pending
  pending.catch(e=>{if(init===pending)init=null;if(!disposed){problem=String(e.message||e);notify()}})
  return pending
 }
 const enqueue=fn=>{const result=tail.then(async()=>{if(disposed)throw Error('Pet store closed');await start();return fn()});tail=result.catch(e=>{problem=String(e.message||e);notify()});return result}
 const invoke=async(action,payload)=>apply(await transport(action,payload))
 return {get:()=>state,persisted:()=>ready&&!problem,ready:()=>ready,error:()=>problem,subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn)},
  start,
  command(action,payload={}){const requestId=payload.requestId||globalThis.crypto.randomUUID();return enqueue(()=>invoke(action,{...payload,requestId}))},
  sync(snapshots){return enqueue(()=>invoke('sync',{snapshots}))},
  update(fn){return enqueue(async()=>{
   await invoke('read',{});const next=fn(state)
   const patch={};for(const key of ['visible','position','dock','prefs','favorites','names','focusUntil'])if(JSON.stringify(next[key])!==JSON.stringify(state[key]))patch[key]=next[key]
   if(Object.keys(patch).length)await invoke('patch',{patch})
  })},
  dispose(){disposed=true;legacy.dispose();listeners.clear()},flush:()=>tail,
 }
}
