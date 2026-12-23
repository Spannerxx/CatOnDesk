import {Remote,TypertRemoteService} from '@deepseek-ai/dsh-typert-protocol'
export function remoteService(ledger,desktop){
 class EmotionPetHost extends TypertRemoteService{
  constructor(ctx){super(ctx,'emotionPetHost');for(const init of initializers)init.call(this)}
  async call(action,payload){
   if(this.ctx.invocation?.peer?.principal?.kind!=='owner')throw Error('Pet management is restricted to the host owner')
   if(action==='desktop')return desktop.launch()
   return ledger.call(action,payload||{})
  }
 }
 const initializers=[]
 Remote(EmotionPetHost.prototype.call,{kind:'method',name:'call',static:false,private:false,metadata:{},addInitializer:fn=>initializers.push(fn)})
 return EmotionPetHost
}
