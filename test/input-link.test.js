import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createInputState} from '../desktop/input-state.js'
import {createInputChannel} from '../src/ui/input-channel.js'
import {createBridge} from '../desktop/bridge.js'
test('global pointer covers outside-window motion, negative screen origins and resized dock bounds',()=>{
 const input=createInputState('test'),bounds={x:-500,y:-200,width:220,height:330}
 assert.equal(input.pointer({x:-900,y:-400},bounds),true)
 const first=input.snapshot();assert.ok(first.pointer.x<0);assert.ok(first.pointer.y<0)
 assert.equal(input.pointer({x:-900,y:-400},bounds),false)
 input.pointer({x:3000,y:3000},bounds);assert.equal(input.snapshot().pointer.x,1);assert.equal(input.snapshot().pointer.y,1)
 assert.equal(input.pointer({x:3000,y:3000},{...bounds,width:80}),true)
 assert.equal('position' in input.snapshot(),false)
 input.keyboard(true,'ready');input.pulse();assert.equal(input.snapshot().keys,1)
})
test('input stream suppresses historical keys, deduplicates repeated samples and survives native restarts',()=>{
 const channel=createInputChannel(),events=[],unsubscribe=channel.subscribe(e=>events.push(e))
 channel.accept({instanceId:'a',keys:20,pointer:{x:.2,y:.3,seq:1}})
 assert.deepEqual(events,[{type:'pointer',x:.2,y:.3}])
 channel.accept({instanceId:'a',keys:21,pointer:{x:.2,y:.3,seq:1}});assert.equal(events.at(-1).type,'typing')
 channel.accept({instanceId:'a',keys:21,pointer:{x:.2,y:.3,seq:1}});assert.equal(events.length,2)
 channel.accept({instanceId:'b',keys:100,pointer:null});assert.equal(events.length,2)
 channel.accept({instanceId:'b',keys:101,pointer:null});assert.equal(events.length,3)
 unsubscribe();channel.accept({instanceId:'b',keys:102});assert.equal(events.length,3);channel.dispose()
})
test('global input endpoints authenticate and restrict keyboard control to booleans',async()=>{
 const input=createInputState('test');let settings=null
 const bridge=createBridge(()=>{},0,{input:()=>input.snapshot(),configureInput:(enabled,request)=>{settings={enabled,request}}})
 const port=await bridge.listen(),url='http://127.0.0.1:'+port,headers={Authorization:'Bearer '+bridge.token,'Content-Type':'application/json'}
 try{
  assert.equal((await fetch(url+'/input')).status,401)
  input.pointer({x:0,y:0},{x:200,y:100,width:220,height:330});input.keyboard(true,'permission-required')
  const value=await(await fetch(url+'/input',{headers})).json();assert.equal(value.status,'permission-required');assert.ok(value.pointer.x<0)
  assert.equal((await fetch(url+'/input-control',{method:'POST',headers,body:JSON.stringify({enabled:'yes'})})).status,400)
  assert.equal(settings,null)
  assert.equal((await fetch(url+'/input-control',{method:'POST',headers,body:JSON.stringify({enabled:true,request:true})})).status,200)
  assert.deepEqual(settings,{enabled:true,request:true})
 }finally{await bridge.close()}
})
test('resetting an input connection retains subscribers while discarding historical key counts',()=>{
 const channel=createInputChannel(),events=[];channel.subscribe(e=>events.push(e))
 channel.accept({instanceId:'same',keys:3});channel.reset();channel.accept({instanceId:'same',keys:20})
 assert.equal(events.length,0)
 channel.accept({instanceId:'same',keys:21});assert.equal(events.length,1);channel.dispose()
})
