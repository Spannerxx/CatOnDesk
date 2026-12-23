import {spawn} from 'node:child_process'
/** Restricted newline protocol: no arbitrary input payload is forwarded to the renderer. */
export function createGlobalInput({executable,onPulse,onStatus,spawnProcess=spawn,now=Date.now}) {
  let child=null,buffer='',last=-Infinity,generation=0
  const status=value=>onStatus(value)
  function stop(){generation++;const previous=child;child=null;buffer='';previous?.kill();status('off')}
  function start(request=false){
    stop();const current=++generation
    try{child=spawnProcess(executable,request?['--request']:[],{stdio:['pipe','pipe','ignore'],windowsHide:true})}
    catch{status('unavailable');return}
    status('starting')
    child.stdout.on('data',chunk=>{
      if(current!==generation)return
      buffer+=chunk.toString()
      let split
      while((split=buffer.indexOf('\n'))>=0){
        if(split>1024){stop();status('unavailable');return}
        const line=buffer.slice(0,split).replace(/\r$/,'');buffer=buffer.slice(split+1)
        if(line==='pulse'){const time=now();if(time-last>=75){last=time;onPulse()}}
        else if(['ready','permission-required','unavailable'].includes(line))status(line)
      }
      if(buffer.length>1024){stop();status('unavailable')}
    })
    child.once('error',()=>{if(current===generation){child=null;status('unavailable')}})
    child.once('exit',code=>{if(current===generation){child=null;status(code===2?'permission-required':'unavailable')}})
  }
  return {start,stop}
}
