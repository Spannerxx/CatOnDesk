import test from 'node:test'
import assert from 'node:assert/strict'
import {PassThrough} from 'node:stream'
import {EventEmitter} from 'node:events'
import {decodeWindow,coversDisplay,perchBounds,awayFromPointer,createEnvironment,jumpFrame} from '../desktop/environment.js'
const area={x:-1440,y:20,width:1440,height:880},bounds={...area,y:0,height:900}
const b={x:-900,y:500,width:240,height:250}
test('foreground geometry validates and uses Windows DIP conversion before matching',()=>{
  const screen={screenToDipRect:(_,r)=>{assert.equal(r.x,-2880);return bounds}}
  assert.equal(decodeWindow('0 0 2 1',screen,'win32'),null)
  assert.equal(decodeWindow('0 0 256 256 name',screen,'darwin'),null)
  assert.ok(coversDisplay(decodeWindow('-2880 0 2880 1800',screen,'win32'),bounds))
  assert.ok(!coversDisplay(area,bounds))
  assert.equal(perchBounds(area,b,area),null)
  const target=perchBounds({...area,y:400},b,area)
  assert.equal(target.y,200)
  assert.deepEqual(jumpFrame(b,target,1,area),target)
  assert.ok(jumpFrame(b,target,.5,area).y<350)
})
test('avoid only quick approaches, leaving slow touches and drag available',()=>{
  assert.equal(awayFromPointer(b,{x:-921,y:500},b,area),null)
  assert.ok(awayFromPointer(b,{x:-1100,y:500},b,area))
  assert.equal(awayFromPointer(b,{x:-850,y:500},b,area),null)
})
test('fullscreen restores only automatically hidden windows, including docked pets',()=>{
  let visible=true
  const win={getBounds:()=>b,isVisible:()=>visible,hide(){visible=false},showInactive(){visible=true}}
  const child=Object.assign(new EventEmitter(),{stdout:new PassThrough(),stdin:new PassThrough()})
  const env=createEnvironment(win,{getDisplayMatching:()=>({bounds,workArea:area}),screenToDipRect:(_,r)=>r},{},{},()=>{},()=>5000,()=>child)
  const tick=()=>env.tick({hideFullscreen:true},b,false,true)
  tick();child.stdout.write('-1440 0 1440 900\n');tick();assert.equal(visible,false)
  child.stdout.write('-\n');tick();assert.equal(visible,true)
  visible=false;child.stdout.write('-1440 0 1440 900\n');tick()
  child.stdout.write('-\n');tick();assert.equal(visible,false)
  env.stop()
})
