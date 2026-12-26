import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createBridge } from '../desktop/bridge.js'
test('authenticated show restores the native window and unauthenticated callers cannot reveal it',async()=>{
 let shown=0
 const bridge=createBridge(()=>{},0,{show:()=>shown++}),port=await bridge.listen(),url=`http://127.0.0.1:${port}/show`
 try{
  assert.equal((await fetch(url,{method:'POST'})).status,401);assert.equal(shown,0)
  assert.equal((await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+bridge.token}})).status,204);assert.equal(shown,1)
 }finally{await bridge.close()}
})
test('native bridge authenticates, validates and acknowledges queued actions', async () => {
  let snapshot
  const bridge = createBridge(v => {snapshot=v},0)
  const port = await bridge.listen(), url = `http://127.0.0.1:${port}/sync`
  const headers = { Authorization:'Bearer '+bridge.token, 'Content-Type':'application/json' }
  const body = {skin:'mint',mood:'coding',level:2,ack:[]}
  try {
    assert.equal((await fetch(url,{method:'POST',body:JSON.stringify(body)})).status,401)
    assert.equal((await fetch(url,{method:'POST',headers,body:'{"skin":"bad"}'})).status,400)
    bridge.queue('pet'); bridge.queue('exec')
    let response = await fetch(url,{method:'POST',headers,body:JSON.stringify(body)})
    const data = await response.json()
    assert.equal(snapshot.mood,'coding'); assert.equal(data.actions.length,1)
    response = await fetch(url,{method:'POST',headers,body:JSON.stringify({...body,ack:[data.actions[0].id]})})
    assert.deepEqual((await response.json()).actions,[])
    assert.equal((await fetch(url,{method:'GET',headers})).status,404)
  } finally { await bridge.close() }
})

test('HTTP bridge rejects malformed/oversized bodies and bounds display preferences',async()=>{
 const bridge=createBridge(()=>{},0),port=await bridge.listen()
 const headers={Authorization:'Bearer '+bridge.token,'Content-Type':'application/json'},url=`http://127.0.0.1:${port}/sync`
 try{
  for(const body of ['null','{bad JSON',JSON.stringify({skin:'mint',mood:'unknown',level:1})])assert.equal((await fetch(url,{method:'POST',headers,body})).status,400)
  assert.equal((await fetch(url,{method:'POST',headers,body:'x'.repeat(18000)})).status,413)
  assert.equal((await fetch(url,{method:'OPTIONS'})).status,204)
 }finally{await bridge.close()}
})

test('native task bubble round-trip queues the exact task identity and supports authenticated health checks',async()=>{
 let snapshot
 const bridge=createBridge(v=>{snapshot=v},0),port=await bridge.listen(),url=`http://127.0.0.1:${port}`
 const headers={Authorization:'Bearer '+bridge.token,'Content-Type':'application/json'}
 try{
  assert.equal((await fetch(url+'/health')).status,401)
  const health=await fetch(url+'/health',{headers});assert.equal((await health.json()).pid,process.pid)
  const task={id:'session-1',title:'检查电机模型',mood:'waiting'}
  await fetch(url+'/sync',{method:'POST',headers,body:JSON.stringify({skin:'mint',mood:'waiting',level:1,task})})
  assert.equal(snapshot.task.title,task.title);bridge.queue('open-task')
  const response=await fetch(url+'/sync',{method:'POST',headers,body:JSON.stringify({skin:'mint',mood:'waiting',level:1,task})})
  const action=(await response.json()).actions[0]
  assert.equal(action.action,'open-task');assert.equal(action.sessionId,'session-1')
 }finally{await bridge.close()}
})

test('native companion receives normalized furnishing, coat, habit and cue views',async()=>{
 let snapshot
 const bridge=createBridge(value=>{snapshot=value},0)
 const port=await bridge.listen()
 try{
  const headers={Authorization:'Bearer '+bridge.token,'Content-Type':'application/json'}
  const future=Date.now()+3000
  const input={skin:'mint',mood:'idle',level:10,companion:{habits:{pet:6},homeItems:[{slot:'left',type:'leaf'},{slot:'left',type:'star'}],appearance:{baseSkin:'mint',colors:{fur:'#ABCDEF'}}},cue:{id:'cue',action:'stretch',caption:'伸懒腰',until:future}}
  const sync=body=>fetch('http://127.0.0.1:'+port+'/sync',{method:'POST',headers,body:JSON.stringify(body)})
  assert.equal((await sync(input)).status,200)
  assert.equal(snapshot.companion.habits.pet,6)
  assert.deepEqual(snapshot.companion.homeItems,[{slot:'left',type:'leaf'}])
  assert.equal(snapshot.companion.appearance.colors.fur,'#abcdef')
  assert.equal(snapshot.cue.action,'stretch')
  await sync({...input,mood:'thinking'})
  assert.equal(snapshot.cue,null)
 }finally{await bridge.close()}
})
test('paired desktop transfers a local draft once, without paths, and cannot replace pending files',async()=>{
 const bridge=createBridge(()=>{},0),port=await bridge.listen(),url='http://127.0.0.1:'+port
 const headers={Authorization:'Bearer '+bridge.token}
 try{
  const file={name:'报告.txt',data:new Uint8Array([11,10]),type:'text/plain'}
  assert.equal(bridge.offer({...file,name:'../a'}),false)
  assert.equal(bridge.offer(file),true)
  assert.equal(bridge.offer(null),false)
  const {draft}=await (await fetch(url+'/sync',{method:'POST',headers,body:JSON.stringify({skin:'mint',mood:'idle',level:1})})).json()
  assert.equal(draft.name,file.name)
  assert.equal(draft.data,undefined)
  const path=url+'/draft/'+draft.id
  assert.equal((await fetch(path,{method:'POST'})).status,401)
  const result=await fetch(path,{method:'POST',headers})
  assert.deepEqual(new Uint8Array(await result.arrayBuffer()),file.data)
  assert.equal((await fetch(path,{method:'POST',headers})).status,404)
  assert.equal(bridge.offer(null),true)
 }finally{await bridge.close()}
})

test('20 MiB maximum draft is delivered byte-for-byte to just one paired window',async()=>{
  const bridge=createBridge(()=>{},0)
  const origin='http://127.0.0.1:'+await bridge.listen()
  const headers={Authorization:'Bearer '+bridge.token}
  const size=20*1024*1024
  const bytes=new Uint8Array(size+1)
  for(let i=0;i<size;i+=4096)bytes[i]=(i/4096)%251
  bytes[size-1]=137
  const name='模拟数据.csv',type='text/csv'
  try{
    assert.equal(bridge.offer({name,type,data:bytes}),false)
    const data=bytes.subarray(0,size)
    assert.equal(bridge.offer({name,type,data}),true)
    const {draft}=await (await fetch(origin+'/sync',{method:'POST',headers,body:JSON.stringify({skin:'mint',mood:'idle',level:1})})).json()
    const responses=await Promise.all(Array.from({length:4},()=>fetch(origin+'/draft/'+draft.id,{method:'POST',headers})))
    assert.deepEqual(responses.map(r=>r.status).sort(),[200,404,404,404])
    const received=Buffer.from(await responses.find(r=>r.ok).arrayBuffer())
    assert.equal(received.length,size)
    assert.ok(received.equals(data))
  }finally{await bridge.close()}
})
