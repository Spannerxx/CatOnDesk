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
function environmentFixture(){
  let now=100000,visible=true,position={...b},focused=false
  const moves=[],messages=[]
  const win={getBounds:()=>position,isVisible:()=>visible,hide(){visible=false},showInactive(){visible=true},
    isFocused:()=>focused,webContents:{send:(channel,value)=>messages.push([channel,value])}}
  const child=Object.assign(new EventEmitter(),{stdout:new PassThrough(),stdin:new PassThrough()})
  const screen={getDisplayMatching:r=>({id:r.x<0?1:2,bounds,workArea:area}),screenToDipRect:(_,r)=>r}
  const env=createEnvironment(win,screen,{isOnline:()=>false},{isOnBatteryPower:()=>false},
    (r,start)=>{position=r;moves.push({r,start})},()=>now,()=>child)
  const tick=(ms=0,extra={},pt=b)=>{now+=ms;env.tick({followWindow:true,hideFullscreen:true,...extra},pt,false)}
  tick()
  return {env,tick,moves,messages,visible:()=>visible,show:()=>{visible=true},focus:()=>{focused=true},rect:r=>child.stdout.write(r+'\n')}
}
test('a disappearing, refocused or cross-monitor window cancels a pending jump',()=>{
  for(const change of [f=>f.rect('-'),f=>f.focus(),f=>f.rect('100 300 510 360')]){
    const f=environmentFixture()
    f.rect('-1300 300 510 360');f.tick()
    assert.equal(f.moves.length,1)
    assert.equal(f.env.tracking(),true)
    change(f);f.tick(400)
    assert.equal(f.moves.length,1)
    assert.equal(f.env.tracking(),false)
    f.env.stop()
  }
})
test('perching follows new coordinates during a jump and reduced motion cancels it',()=>{
  const f=environmentFixture()
  f.rect('-1300 300 510 360');f.tick()
  f.rect('-1280 320 510 360');f.tick(400)
  assert.equal(f.moves.at(-1).r.y,120)
  f.rect('-850 560 510 360');f.tick()
  f.tick(150,{reduced:true})
  assert.equal(f.env.tracking(),false)
  f.env.stop()
})
test('drag cooldown does not disable fullscreen hiding, explicit reveal still wins',()=>{
  const f=environmentFixture()
  f.env.manual()
  f.rect('-1440 0 1440 900');f.tick(30)
  assert.equal(f.visible(),false)
  f.env.manual(true);f.show();f.tick(100)
  assert.equal(f.visible(),true)
  f.tick(15000)
  assert.equal(f.visible(),false)
  f.rect('-');f.tick(50)
  assert.equal(f.visible(),true)
  f.env.stop()
})
test('system hints are deduplicated and clear when switched off',()=>{
  const f=environmentFixture()
  f.tick(0,{systemHints:true});f.tick(5100,{systemHints:true});f.tick(10)
  assert.deepEqual(f.messages,[['pet:system','网络已断开'],['pet:system','']])
  f.env.stop()
})
