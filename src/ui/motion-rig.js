// Runs inside createSevenCat. The seated rig owns all meshes and materials.
// Keep the original vertices so the walk can finish before a coat handoff.
function createMotionRig(){
  let walk=null,bodyShape=null,held=false,pickup=0,velocity=0,lean=0,impulse=0
  let reaction='',until=0,settleAt=-Infinity
  const gaitTail=new THREE.CatmullRomCurve3(TAIL_UP.map(v=>v.clone()))
  const pose={bodyMesh,bodyShape:null}
  function resetWalk(){
    if(!bodyShape)return
    poseHandoffBody(pose,0,0)
    bodyShape=pose.bodyShape=null
    actorRoot.rotation.y=0
    for(const leg of Object.values(hindLegs))for(const mesh of [leg.rim,leg.core,leg.root])mesh.visible=false
    tailDown=-1
  }
  function reset(){
    resetWalk()
    walk=null;held=false;pickup=velocity=lean=impulse=until=0;settleAt=-Infinity
    actorRoot.position.y=actorRoot.rotation.z=0
  }
  function command(value){
    const t=performance.now()
    if(reduceMotion||handoff||dockEdge)return
    const {kind}=value
    if(kind==='wander'||kind==='chase'){
      if(held)return
      walk={at:t,duration:value.duration,sign:value.direction,run:kind==='chase'}
      S.act=null;wake(t)
    }else if(kind==='stop'||kind==='pounce'){
      walk=null;resetWalk()
      if(kind==='pounce'){reaction=kind;until=t+850}
    }else if(kind==='hold'){
      walk=null;resetWalk();held=true
      impulse=clamp(value.dx||0,-24,24)*.006
    }else if(kind==='release'){
      if(held)settleAt=t
      held=false
    }else if(['tail','chin','belly','head'].includes(kind)){
      reaction=kind;until=t+950
      if(kind==='tail'){S.act='ear';S.actUntil=t+500}
      else S.happyUntil=t+950
    }
    resumeFrameLoop()
  }
  function partAt(x,y){
    if(dockEdge||handoff||renderer.domElement.style.visibility==='hidden')return null
    const r=renderer.domElement.getBoundingClientRect()
    if(!r.width||!r.height)return null
    petAt.set(2*(x-r.left)/r.width-1,1-2*(y-r.top)/r.height)
    petRay.setFromCamera(petAt,camera)
    const [hit]=petRay.intersectObjects([head,bodyMesh,tail],true)
    if(!hit)return null
    if(hit.object===tail)return 'tail'
    if(hit.object===bodyMesh)return 'belly'
    return head.worldToLocal(hit.point.clone()).y<-.28?'chin':'head'
  }
  function frame(dt,t){
    if(handoff)return
    if(dockEdge||reduceMotion){reset();return}
    if(walk){
      const elapsed=t-walk.at, amount=Math.max(0,Math.min(1,elapsed/200,(walk.duration-elapsed)/220))
      if(elapsed>=walk.duration){resetWalk();walk=null;return}
      if(!bodyShape)bodyShape=pose.bodyShape=handoffBodyShape()
      const phase=elapsed*(walk.run?.018:.0105),bob=.045*Math.sin(2*phase)*amount
      poseHandoffBody(pose,amount,.92)
      actorRoot.rotation.y=walk.sign*1.26*amount
      upper.matrix.identity();headFix.matrix.identity()
      torso.position.y=bob
      head.position.y=mix(head.position.y,1.48+bob,amount)
      head.position.z=mix(head.position.z,1.12,amount)
      head.rotation.y=-walk.sign*.22*amount
      for(const side of ['L','R']){
        const s=side==='L'?-1:1
        for(const rear of [false,true]){
          const leg=rear?hindLegs[side]:paws[side]
          const angle=phase+(rear?Math.PI:0)+(s===1?Math.PI:0)
          const step=Math.sin(angle)*amount, lift=Math.max(0,Math.cos(angle))*amount
          const start=rear?hindFeet[s===1?1:0].position:REST[side]
          leg.pos.set(mix(start.x,s*.32,amount),.11+lift*.2,mix(start.z,rear?-.91:.82,amount)+step*.29)
          const joint=V(s*.32,mix(rear?.32:1.45,.96+bob,amount),mix(.18,rear?-.89:.78,amount))
          drawHandoffLimb(leg,joint,LEG_COAT,amount)
          if(rear)for(const mesh of [leg.rim,leg.core,leg.root])mesh.visible=amount>.05
        }
      }
      gaitTail.points.forEach((p,i)=>{
        const u=i/5
        p.copy(TAIL_UP[i]).lerp(V(.15+.26*Math.sin(phase*.48-2*u)*u,1+1.22*u,-1-.62*Math.sin(2*u)),amount)
      })
      shapeSausage(tail,gaitTail,u=>.16*TAIL_K*(1-.25*u),AZ)
    }
    if(held||pickup>.001||t-settleAt<600){
      pickup+=((held?1:0)-pickup)*(1-Math.exp(-dt*14))
      velocity+=dt*((impulse-lean)*115-velocity*13)
      lean+=velocity*dt;impulse*=Math.exp(-dt*9)
      actorRoot.rotation.z=lean
      actorRoot.position.y=.26*pickup+.085*Math.exp(-(t-settleAt)/185)*Math.abs(Math.sin((t-settleAt)/57))
      for(const p of Object.values(paws)){
        const sign=p.side==='L'?-1:1
        p.pos.lerp(V(sign*.32+lean,.16+.04*Math.cos(t/170+sign),.47),pickup)
        drawLimb(p,SHOULDER[p.side])
      }
      for(const foot of hindFeet)foot.position.y-=.14*pickup
    }else{actorRoot.rotation.z=actorRoot.position.y=0}
    if(t<until){
      const k=Math.sin(Math.PI*(until-t)/950)
      if(reaction==='pounce')actorRoot.position.y=.22*k
      if(reaction==='chin')head.rotation.x-=.38*k
      if(reaction==='belly')head.rotation.z+=.17*Math.sin(t/90)*k
      if(reaction==='tail')tail.rotation.z+=.46*k*Math.sin(t/60)
    }
  }
  function render(t,dt){
    frame(dt,t)
    if(!walk&&!held&&pickup<.01)return renderer.render(scene,camera)
    const hidden=scene.children.filter(item=>item!==actorRoot&&item.visible)
    try{for(const item of hidden)item.visible=false;renderer.render(scene,camera)}
    finally{for(const item of hidden)item.visible=true;torso.position.y=0}
  }
  return {command,partAt,render,reset,action:t=>t<until&&reaction==='pounce'?'pounce':null,remaining:t=>until-t,busy:t=>Boolean(walk||held||pickup>.001||t<until||t-settleAt<600)}
}
