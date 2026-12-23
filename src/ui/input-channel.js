export const INPUT_LABELS={off:'已关闭',starting:'正在连接',ready:'已开启', 'permission-required':'需要输入监控权限',unavailable:'不可用，请重新连接'}
/** Feed both pets without re-rendering React on every cursor sample. */
export function createInputChannel(){
 const listeners=new Set();let previous=null
 return {subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn)},accept(next){
  if(!next||typeof next.instanceId!=='string'||!Number.isSafeInteger(next.keys))return
  const same=previous?.instanceId===next.instanceId
  if(same&&next.keys>previous.keys)for(const fn of listeners)fn({type:'typing'})
  const p=next.pointer
  if(p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&(!same||p.seq!==previous.pointer?.seq))for(const fn of listeners)fn({type:'pointer',x:Math.max(-1,Math.min(1,p.x)),y:Math.max(-1,Math.min(1,p.y))})
  previous={...next,pointer:p?{...p}:null}
 },reset(){previous=null},dispose(){listeners.clear();previous=null}}
}
