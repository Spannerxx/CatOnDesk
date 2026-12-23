import {Remote,TypertRemoteService} from '@deepseek-ai/dsh-typert-protocol'
import {createClientActions} from './client-actions.js'
export function remoteService(ledger,desktop,refresh){
 const callClient=createClientActions(ledger,desktop,refresh)
 class EmotionPetHost extends TypertRemoteService{
  constructor(ctx){super(ctx,'emotionPetHost');for(const init of initializers)init.call(this)}
  async call(action,payload){
   if(this.ctx.invocation?.peer?.principal?.kind!=='owner')throw Error('Pet management is restricted to the host owner')
   return callClient(action,payload||{})
  }
 }
 const initializers=[]
 Remote(EmotionPetHost.prototype.call,{kind:'method',name:'call',static:false,private:false,metadata:{},addInitializer:fn=>initializers.push(fn)})
 return EmotionPetHost
}
