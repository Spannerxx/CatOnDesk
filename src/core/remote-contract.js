const petCodec=(typeSymbol,parse)=>({mode:'strict',typeSymbol,create:()=>({parse})})
const petObject=value=>{if(value===null||typeof value!=='object'||Array.isArray(value))throw Error('Expected a pet RPC object');return value}
export const PET_REMOTE={package:'@local/emotion-pet',descriptors:[{
 id:'emotionPetHost/call',service:'emotionPetHost',namespace:'emotionPetHost',method:'call',invocation:{kind:'direct'},
 parameters:[{name:'action',wire:'action',source:'json',codec:petCodec('EmotionPetAction',value=>{if(typeof value!=='string')throw Error('Expected pet action');return value})},{name:'payload',wire:'payload',source:'json',codec:petCodec('EmotionPetPayload',petObject)}],result:petCodec('EmotionPetResult',petObject),
}]}
export function unwrapPetResponse(response){
 if(!response?.ok)throw Error(response?.error?.message||'DSH 宿主连接失败')
 return response.value
}
