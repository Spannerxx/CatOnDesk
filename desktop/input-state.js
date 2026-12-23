import {randomUUID} from 'node:crypto'
/** Ephemeral motion and typing rhythm only; never key codes, text or application names. */
export function createInputState(instanceId=randomUUID()){
 let pointer=null,position=null,keys=0,enabled=false,status='off',sequence=0
 const clamp=v=>Math.max(-1,Math.min(1,v))
 return {pointer(cursor,bounds){
  if(position&&position.x===cursor.x&&position.y===cursor.y&&position.bx===bounds.x&&position.by===bounds.y&&position.bw===bounds.width&&position.bh===bounds.height)return false
  position={x:cursor.x,y:cursor.y,bx:bounds.x,by:bounds.y,bw:bounds.width,bh:bounds.height}
  pointer={x:clamp((cursor.x-bounds.x-bounds.width/2)/(bounds.width*1.8)),y:clamp((cursor.y-bounds.y-bounds.height*.45)/(bounds.height*1.8)),seq:++sequence}
  return true
 },pulse(){keys++},keyboard(value,state){enabled=value===true;status=['off','starting','ready','permission-required','unavailable'].includes(state)?state:'unavailable'},snapshot(){return {instanceId,pointer:pointer?{...pointer}:null,keys,enabled,status}}}
}
