// Plan one short excursion on this display. Keep a margin around the cursor
// and the bezel so automatic motion cannot trigger a drag or an edge collapse.
export function planWalk(bounds,area,pointer,kind,random=Math.random){
  const min=area.x+30,max=area.x+area.width-bounds.width-30
  const floor=area.y+area.height-bounds.height-28
  if(max-min<100||floor<area.y+30)return null
  const center=bounds.x+bounds.width/2
  const chasing=kind==='chase'
  const sign=chasing?Math.sign(pointer.x-center):bounds.x<(min+max)/2?1:-1
  const distance=chasing?Math.min(350,Math.abs(pointer.x-center)-bounds.width/2-36):120+random()*180
  if(distance<55)return null
  const x=Math.round(Math.min(max,Math.max(min,bounds.x+sign*distance)))
  if(Math.abs(x-bounds.x)<45)return null
  const y=Math.round(Math.min(floor,Math.max(area.y+30,bounds.y)))
  return {x,y,kind,from:bounds,duration:Math.max(850,Math.abs(x-bounds.x)/(chasing?0.19:0.085)),direction:Math.sign(x-bounds.x)}
}
export function walkFrame(plan,elapsed){
  const t=Math.max(0,Math.min(1,elapsed/plan.duration))
  const progress=t*t*(3-2*t)
  const bounds={...plan.from}
  for(const key of ['x','y'])bounds[key]=Math.round(bounds[key]+(plan[key]-bounds[key])*progress)
  return {bounds,done:t===1}
}
export function createRoaming(win,screen,allowed,emit,clock=Date.now){
  let next=clock()+30000,previous=null,plan=null,last=null
  const inside=(p,b)=>p.x>=b.x-12&&p.x<=b.x+b.width+12&&p.y>=b.y-12&&p.y<=b.y+b.height+12
  function stop(pounce=false){
    if(plan)emit({kind:pounce?'pounce':'stop'})
    plan=null;last=null;previous=null;next=clock()+45000+Math.random()*60000
  }
  function tick(point,prefs){
    const now=clock(),b=win.getBounds()
    if(!allowed()||inside(point,b)||!(prefs?.wander||prefs?.chase)){
      if(plan)stop()
      previous=null
      return
    }
    if(plan){
      if(!prefs[plan.kind]||last&&(last.x!==b.x||last.y!==b.y)){stop();return}
      const {bounds,done}=walkFrame(plan,now-plan.at)
      if(inside(point,bounds)){stop();return}
      if(bounds.x!==b.x||bounds.y!==b.y)win.setBounds(bounds,false)
      last=win.getBounds()
      if(done)stop(plan.kind==='chase')
      return
    }
    const fast=previous&&Math.hypot(point.x-previous.x,point.y-previous.y)>55
    previous=point
    const area=screen.getDisplayMatching(b).workArea
    const nearby=Math.abs(point.y-b.y-b.height/2)<230&&point.x>=area.x&&point.x<area.x+area.width
    const kind=prefs.chase&&nearby&&fast&&now>=nextChase?'chase':prefs.wander&&now>=next?'wander':null
    if(!kind)return
    next=now+45000;nextChase=now+15000
    plan=planWalk(b,area,point,kind)
    if(plan){plan.at=now;emit({kind,direction:plan.direction,duration:plan.duration})}
  }
  let nextChase=clock()+2000
  return {tick,stop,moving:()=>Boolean(plan)}
}
