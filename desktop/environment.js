import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {cpus,freemem,totalmem} from 'node:os'
import {fitBounds} from './displays.js'

export function decodeWindow(line,screen,platform){
  if(!/^-?\d+(?:\.\d+)? -?\d+(?:\.\d+)? \d+(?:\.\d+)? \d+(?:\.\d+)?$/.test(line))return null
  const [x,y,width,height]=line.split(' ').map(n=>Math.round(Number(n)))
  if(![x,y,width,height].every(v=>Number.isSafeInteger(v)&&Math.abs(v)<100000)||width<120||height<80)return null
  const rect={x,y,width,height}
  return platform==='win32'?screen.screenToDipRect(null,rect):rect
}
export function coversDisplay(r,b){
  return Boolean(r&&r.x<=b.x+2&&r.y<=b.y+2&&r.x+r.width>=b.x+b.width-2&&r.y+r.height>=b.y+b.height-2)
}
export function perchBounds(r,b,area){
  // The paws sit about 200 DIP below the transparent window's top edge.
  if(!r||r.y-area.y<203||r.width<b.width)return null
  return fitBounds({...b,x:r.x+r.width-b.width-30,y:r.y-200},area)
}
export function awayFromPointer(point,previous,b,area){
  if(!previous||Math.hypot(point.x-previous.x,point.y-previous.y)<24)return null
  const near=p=>p.x>=b.x-20&&p.x<b.x+b.width+20&&p.y>=b.y-20&&p.y<b.y+b.height+20
  if(near(previous)||!near(point))return null
  const sign=b.x-area.x<(area.width-b.width)/2?1:-1
  const target=fitBounds({...b,x:b.x+sign*(b.width+70)},area)
  return Math.abs(target.x-b.x)>=b.width+30?target:null
}
export function jumpFrame(from,to,t,area){
  const p=Math.min(1,Math.max(0,t)),k=p*p*(3-2*p)
  return fitBounds({...from,x:Math.round(from.x+(to.x-from.x)*k),
    y:Math.round(from.y+(to.y-from.y)*k-42*Math.sin(Math.PI*p))},area)
}
export function createEnvironment(win,screen,net,monitor,move,clock=Date.now,launch=spawn){
  let jump=null,revealUntil=0
  function reset(){track=false;jump=null;prior=null}
  let child=null,rect=null,autoHidden=false,track=false,pausedUntil=0,prior=null,previousCpu=null,wasBusy=false
  let nextRetry=0,lastSystem=0,lastMessage=''
  function stop(){
    const old=child
    child=null;rect=null;reset();old?.stdin.end()
  }
  function start(){
    if(child||clock()<nextRetry)return
    const path=fileURLToPath(new URL('./native/bin/window-monitor'+(process.platform==='win32'?'.exe':''),import.meta.url))
    const proc=launch(path,[String(process.pid)],{windowsHide:true,stdio:['pipe','pipe','ignore']})
    let buffer=''
    child=proc
    const done=()=>{if(child===proc){nextRetry=clock()+30000;stop()}}
    proc.once('error',done);proc.once('exit',done);proc.stdin.on('error',()=>{})
    proc.stdout.setEncoding('utf8')
    proc.stdout.on('data',s=>{
      if(proc!==child)return
      buffer+=s
      if(buffer.length>2048){done();return}
      const lines=buffer.split('\n')
      buffer=lines.pop()
      for(const line of lines)rect=decodeWindow(line.trim(),screen,process.platform)
    })
  }
  function system(now,enabled){
    if(!enabled&&!lastMessage)return
    if(enabled&&now-lastSystem<5000)return
    lastSystem=now
    let message=''
    if(enabled){
      const current=cpus().reduce((a,c)=>({total:a.total+Object.values(c.times).reduce((n,v)=>n+v,0),idle:a.idle+c.times.idle}),{total:0,idle:0})
      const busy=previousCpu&&current.total>previousCpu.total&&1-(current.idle-previousCpu.idle)/(current.total-previousCpu.total)>.9
      if(!net.isOnline())message='网络已断开'
      else if(busy&&wasBusy)message='CPU 忙碌中'
      else if(totalmem()&&freemem()/totalmem()<.035)message='空闲内存较少'
      else if(monitor.isOnBatteryPower())message='正在使用电池'
      previousCpu=current;wasBusy=busy
    }else{previousCpu=null;wasBusy=false}
    if(message!==lastMessage){win.webContents.send('pet:system',message);lastMessage=message}
  }
  function tick(prefs,cursor,blocked,docked=false){
    const now=clock()
    system(now,prefs.systemHints)
    if(prefs.followWindow||prefs.hideFullscreen)start()
    else if(child)stop()
    const b=win.getBounds(),display=screen.getDisplayMatching(b)
    const full=prefs.hideFullscreen&&coversDisplay(rect,display.bounds)
    if(!full)revealUntil=0
    if(!blocked&&full&&now>=revealUntil&&win.isVisible()){autoHidden=true;win.hide()}
    if(!blocked&&!full&&autoHidden){autoHidden=false;win.showInactive()}
    track=false
    const last=prior;prior=cursor
    if(blocked||docked||!win.isVisible()||prefs.reduced){jump=null;return}
    const target=prefs.followWindow&&rect&&!win.isFocused()&&screen.getDisplayMatching(rect).id===display.id
      ?perchBounds(rect,b,display.workArea):null
    if(jump){
      if(jump.kind==='followWindow'){
        if(!target){jump=null;return}
        jump.to=target
      }
      if(!prefs[jump.kind]){jump=null;return}
      const t=(now-jump.at)/jump.ms
      track=true
      move(jumpFrame(jump.from,jump.to,t,display.workArea),false)
      if(t>=1)jump=null
      return
    }
    if(now<pausedUntil)return
    function begin(to,kind,ms){
      track=true
      jump={from:b,to,at:now,kind,ms}
      move(b,true)
    }
    const away=prefs.avoid&&awayFromPointer(cursor,last,b,display.workArea)
    if(away){pausedUntil=now+8000;begin(away,'avoid',280);return}
    if(!target)return
    track=true
    if(Math.hypot(b.x-target.x,b.y-target.y)>90)begin(target,'followWindow',400)
    else if(b.x!==target.x||b.y!==target.y)move(target,false)
  }
  return {tick,stop,reset,tracking:()=>track,manual(reveal=false){
    pausedUntil=clock()+15000
    revealUntil=reveal?pausedUntil:0
    reset()
    autoHidden=false
  }}
}
