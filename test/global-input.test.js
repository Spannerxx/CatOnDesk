import {test} from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {createGlobalInput} from '../desktop/global-input.js'
function fixture(){
 let time=0,pulses=0;const children=[],states=[]
 const control=createGlobalInput({executable:'/helper',onPulse:()=>pulses++,onStatus:value=>states.push(value),now:()=>time,spawnProcess:(program,args,options)=>{
  assert.equal(program,'/helper');assert.equal(options.windowsHide,true)
  assert.deepEqual(options.stdio,['pipe','pipe','ignore'])
  const child=new EventEmitter();child.stdout=new EventEmitter();child.killed=false;child.kill=()=>{child.killed=true};child.args=args;children.push(child);return child
 }})
 return {control,children,states,get pulses(){return pulses},at:value=>{time=value}}
}
test('native input accepts only activity pulses, throttles bursts, and ignores stopped helpers',()=>{
 const f=fixture();f.control.start(true);const first=f.children[0]
 assert.deepEqual(first.args,['--request'])
 first.stdout.emit('data','rea');first.stdout.emit('data','dy\npulse\nKeyA\nsecret text\n')
 assert.equal(f.states.at(-1),'ready');assert.equal(f.pulses,1)
 first.stdout.emit('data','pulse\n');assert.equal(f.pulses,1)
 f.at(90);first.stdout.emit('data','pulse\n');assert.equal(f.pulses,2)
 f.control.stop();assert.equal(first.killed,true)
 f.at(180);first.stdout.emit('data','pulse\n');assert.equal(f.pulses,2)
 f.control.start();assert.deepEqual(f.children[1].args,[])
 first.emit('exit',2);assert.equal(f.states.at(-1),'starting')
 f.children[1].emit('exit',2);assert.equal(f.states.at(-1),'permission-required')
 f.control.stop()
})
test('native helper protocol bounds buffering and reports a missing helper',()=>{
 const f=fixture();f.control.start();f.children[0].stdout.emit('data','x'.repeat(1025))
 assert.equal(f.children[0].killed,true);assert.equal(f.states.at(-1),'unavailable')
 f.control.start();f.children[1].emit('error',Error('missing'))
 assert.equal(f.states.at(-1),'unavailable');f.control.stop()
})
test('Windows CRLF messages survive splits between carriage return and newline',()=>{
 const f=fixture();f.control.start();const helper=f.children[0]
 helper.stdout.emit('data','ready\r');assert.equal(f.states.at(-1),'starting')
 helper.stdout.emit('data','\npulse\r\n');assert.equal(f.states.at(-1),'ready');assert.equal(f.pulses,1)
 f.at(100);helper.stdout.emit('data','pulse\r');helper.stdout.emit('data','\npermission-required\r\n')
 assert.equal(f.pulses,2);assert.equal(f.states.at(-1),'permission-required');f.control.stop()
})
test('large batches of short protocol messages do not count as oversized lines',()=>{
 const f=fixture();f.control.start();const helper=f.children[0]
 helper.stdout.emit('data','ready\r\n'+'pulse\r\n'.repeat(500))
 assert.equal(helper.killed,false);assert.equal(f.pulses,1);assert.equal(f.states.at(-1),'ready');f.control.stop()
})
