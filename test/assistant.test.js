import {test} from 'node:test'
import assert from 'node:assert/strict'
import {submitAssistant,captureAssistantFrame,assistantFile,awaitUpload} from '../src/ui/assistant.js'
const file=new File(['a'],'data.csv')
function fake(){
  const events=[],list=[{id:'a',mood:'idle'}]
  const services={
    sessions:{using:(id,opts,fn)=>fn({binding:{session:{sessionId:id}}})},
    conversation:{
      createDrafts:id=>{events.push('attach:'+id);return [{id:'f'}]},
      releaseDraftAttachments:()=>events.push('release'),
      fileUploads:{getSnapshot:()=>({f:{status:'ready'}}),subscribe:()=>()=>events.push('off')},
      sendSession:async (session,text,ids,mode)=>{events.push([session.sessionId,text,ids,mode]);return {kind:'success'}}
    }
  }
  const send=(id='a',item=file)=>submitAssistant({get:k=>services[k]},()=>list,id,'  帮我检查  ',item,new AbortController().signal)
  return {send,events,services,list}
}
test('explicit DSH target receives the uploaded draft once through native queue',async()=>{
  const {send,events}=fake()
  await send()
  assert.deepEqual(events,['attach:a','off',['a','帮我检查',['f'],'queue']])
  await send('a',null)
  assert.deepEqual(events.at(-1),['a','帮我检查',[],'queue'])
})
test('missing and approval targets or oversized attachments cannot start uploads',async()=>{
  const {send,events,list}=fake()
  await assert.rejects(send('b'))
  list[0].mood='waiting'
  await assert.rejects(send())
  assert.throws(()=>assistantFile([{size:21000000}]))
  assert.throws(()=>assistantFile([file,file]))
  assert.deepEqual(events,[])
})
test('upload failures release drafts, cancellation detaches listeners, no retry',async()=>{
  const {send,events,services}=fake()
  const store=services.conversation.fileUploads
  store.getSnapshot=()=>({f:{status:'error'}})
  await assert.rejects(send())
  assert.deepEqual(events,['attach:a','off','release'])
  store.getSnapshot=()=>({f:{status:'uploading'}})
  const c=new AbortController(),waiting=awaitUpload(store,'f',c.signal)
  c.abort();await assert.rejects(waiting);assert.equal(events.at(-1),'off')
})
test('screen capture releases the selected source even if video cannot play',async()=>{
  let stopped=false
  const media={getDisplayMedia:async options=>{assert.equal(options.audio,false);return {getTracks:()=>[{stop:()=>{stopped=true}}]}}}
  await assert.rejects(captureAssistantFrame(media,{createElement:()=>({play(){throw Error('blocked')}})}))
  assert.equal(stopped,true)
})
test('a task entering approval or disappearing during upload never receives a queued message',async()=>{
 for(const remove of [false,true]){
  const {send,events,services,list}=fake()
  let notify,ready=false
  const store=services.conversation.fileUploads
  store.getSnapshot=()=>({f:{status:ready?'ready':'uploading'}})
  store.subscribe=fn=>{notify=fn;return ()=>events.push('off')}
  const result=send()
  if(remove)list.pop()
  else list[0].mood='waiting'
  ready=true;notify()
  await assert.rejects(result,remove?/目标会话/:/待确认/)
  assert.deepEqual(events,['attach:a','off','release'])
 }
})
test('capture returns exactly one still, never requests audio, stops all video tracks',async()=>{
 const events=[],media={getDisplayMedia:async input=>{
  assert.deepEqual(input,{video:true,audio:false})
  return {getTracks:()=>[1,2].map(id=>({stop:()=>events.push('stop'+id)}))}
 }}
 const doc={createElement:tag=>tag==='video'?{videoWidth:200,videoHeight:100,play:async()=>events.push('play')}:
  {getContext:()=>({drawImage:()=>events.push('draw')}),toBlob:fn=>fn(new Blob(['fixture']))}}
 const image=await captureAssistantFrame(media,doc)
 assert.equal(image.type,'image/png')
 assert.deepEqual(events,['play','draw','stop1','stop2'])
})
