import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { dockViewport, drop } from '../src/ui/geometry.js'
import { docking } from '../desktop/displays.js'
import { poseHangingTail } from '../src/ui/dock-rig.js'
import { createArt } from '../src/ui/art.js'
import { SKINS } from '../src/core/catalog.js'

const area={x:-1440,y:28,width:1440,height:850}
const display={id:1,workArea:area,bounds:{x:-1440,y:0,width:1440,height:900}}
const edges=['left','right','top','bottom']
test('dock windows align with the work area and preserve the original bounds on expand',()=>{
  for(const edge of edges){
    const b={x:-730,y:240,width:220,height:330}
    if(edge==='left') b.x=area.x
    if(edge==='right') b.x=-b.width
    if(edge==='top') b.y=area.y
    if(edge==='bottom') b.y=area.y+area.height-b.height
    const result=docking(b,display,[display])
    assert.deepEqual(result.expanded,b)
    assert.equal(result.edge,edge)
    const m=result.hidden
    assert.deepEqual(m,dockViewport(edge,b,area))
    if(edge==='left'||edge==='right'){
      assert.equal(m.y+m.height/2,b.y+b.height/2)
      assert.equal(edge==='left'?m.x:m.x+m.width,edge==='left'?area.x:0)
    }else{
      assert.equal(m.x+m.width/2,b.x+b.width/2)
      assert.equal(edge==='top'?m.y:m.y+m.height,edge==='top'?area.y:area.y+area.height)
    }
  }
})

test('hanging tail swings under a fixed root without stretching or clipping, and respects reduced motion',()=>{
  const points=Array.from({length:13},()=>({set(x,y){this.x=x;this.y=y}}))
  const tips=[]
  for(let t=0;t<6000;t+=33){
    poseHangingTail(points,t,false)
    assert.equal(points[0].x,0)
    assert.equal(points[0].y,.22)
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i]
      assert.ok(Math.abs(Math.hypot(a.x-b.x,a.y-b.y)-.14)<1e-6)
      assert.ok(Math.abs(b.x)+.16<1.83*50/108 && b.y-.16 > -1.83)
    }
    tips.push(points.at(-1).x)
  }
  assert.ok(Math.max(...tips)-Math.min(...tips)>.6)
  poseHangingTail(points,0,true)
  const still=JSON.stringify(points)
  poseHangingTail(points,2500,true)
  assert.equal(JSON.stringify(points),still)
})

test('vector fallback uses a dedicated crop for each edge and hides keyboard and mouse',()=>{
  const art=createArt((tag,props,...children)=>({tag,props,children}))
  for(const dock of edges){
    const svg=art({dock,skin:SKINS[0]})
    const {width,height}=dockViewport(dock,area,area)
    assert.equal(svg.props.viewBox,'0 0 '+width+' '+height)
    const data=JSON.stringify(svg)
    assert.doesNotMatch(data,/ep-keyboard|ep-mouse|ep-body/)
    assert.equal(data.includes('ep-hanging-tail'),dock==='top')
    assert.equal(data.includes('ep-head'),dock!=='top')
  }
})

// Drive the bundled renderer with the real Three.js scene and cameras.
// Replace just the GPU surface and browser events in headless Node.
test('3D docking preserves aspect, reuses the face and restores the full scene',()=>{
  const source=readFileSync(new URL('../src/ui/renderer-runtime.js',import.meta.url),'utf8')
  const noop=()=>{}
  const context=new Proxy({},{get:()=>noop})
  const element=()=>({style:{},contains:()=>true,getBoundingClientRect(){return {left:0,top:0,width:this.width,height:this.height}},querySelectorAll:()=>[],classList:{add:noop,toggle:noop},append:noop,appendChild:noop,remove:noop,addEventListener:noop,removeEventListener:noop,getContext:()=>context})
  const host=element()
  let frame, scene, camera, current, center
  class Surface {
    domElement=element()
    setPixelRatio(){}
    getPixelRatio(){return 1}
    setSize(width,height){Object.assign(this.domElement,{width,height})}
    render(s,c){
      scene=s;camera=c;s.updateMatrixWorld(true);c.updateMatrixWorld(true)
      current=s.children[2]
      if(c.isOrthographicCamera && current)center=current.position.clone().setFromMatrixPosition(current.matrixWorld).project(c)
    }
    dispose(){}
  }
  const factory=runInNewContext(source.replace('export const create3DRenderer','const create3DRenderer').replace('new THREE.WebGLRenderer(', 'new Surface(')+'\ncreate3DRenderer',{
    Surface,document:{createElement:element},window:{...element(),setTimeout:noop,clearTimeout:noop},location:{search:''},URLSearchParams,
    performance,matchMedia:()=>({matches:false}),devicePixelRatio:1,setInterval:noop,clearInterval:noop,
    setTimeout:noop,clearTimeout:noop,cancelAnimationFrame:noop,requestAnimationFrame:fn=>{frame=fn}
  })
  const pet=factory(host,{idleActions:false,coat:'blue'})
  const draw=(width,height)=>{host.clientWidth=width;host.clientHeight=height;frame()}
  draw(220,202)
  const full=scene
  for(const kind of ['wander','stop','chase','pounce','hold','release','tail','belly','chin']){
    pet.motion({kind,duration:1000,direction:1,dx:12})
    draw(220,202)
    assert.equal(scene,full)
    scene.traverse(node=>assert.ok(node.matrixWorld.elements.every(Number.isFinite)))
  }
  let face
  for(const edge of [...edges,'left']){
    pet.setDock(edge)
    const {width,height}=dockViewport(edge,area,area)
    draw(width,height)
    assert.equal(camera.isOrthographicCamera,true)
    assert.ok(Math.abs((camera.right-camera.left)/width-(camera.top-camera.bottom)/height)<1e-8)
    assert.equal(scene.children[0].visible,edge==='top')
    assert.equal(scene.children[1].visible,edge==='left'||edge==='right')
    if(edge!=='top'){
      assert.ok(current)
      if(face)assert.equal(current,face)
      face=current
      if(edge==='bottom')assert.ok(Math.abs(center.y+1)<.06)
      else assert.ok(edge==='left'?center.x<0:center.x>0)
    }
    // The live head is already back in the perspective scene at this point.
    if(edge==='top')assert.equal(pet.headSideAt(50,35),0)
    else {
      const x=edge==='left'?20:66, y=edge==='bottom'?53:59
      assert.ok(pet.headSideAt(x,y))
      assert.equal(pet.headSideAt(x-12,y),1)
      assert.equal(pet.headSideAt(x+12,y),-1)
      assert.equal(pet.headSideAt(edge==='left'?84:2,2),0)
      if(edge!=='bottom')assert.equal(pet.headSideAt(edge==='left'?3:83,28),0)
    }
    pet.setDock(null)
    assert.equal(pet.headSideAt(width/2,height/2),0)
    draw(220,202)
    assert.equal(scene,full)
    assert.equal(camera.isPerspectiveCamera,true)
    if(face)assert.equal(scene.getObjectById(face.id),face)
  }
  pet.destroy()
})

test('expanded hover targets cover the peek even when dropped slightly away from an edge',()=>{
  for (const [edge,x,y] of [['left',19,280],['right',1200,280],['top',400,19],['bottom',400,550]]) {
    const area={x:0,y:0,width:1440,height:900}
    const monitor={id:1,bounds:area,workArea:area}
    const {expanded,hidden,edge:actual}=docking({x,y,width:220,height:330},monitor,[monitor])
    assert.equal(actual,edge)
    assert.ok(hidden.x>=expanded.x && hidden.y>=expanded.y)
    assert.ok(hidden.x+hidden.width<=expanded.x+expanded.width)
    assert.ok(hidden.y+hidden.height<=expanded.y+expanded.height)
  }
})


test('the plugin and desktop pick the nearest edge, using drag direction for ties',()=>{
  const area={x:0,y:0,width:1920,height:1080}, monitor={id:1,bounds:area,workArea:area}
  for(const [x,y,dx,dy,edge] of [
    [19,0,-100,-1,'top'],[5,15,-1,-100,'left'],[1685,750,100,1,'bottom'],
    [1700,8,1,-100,'right'],[0,0,-10,-60,'top'],[0,0,-60,-10,'left'],
    [1700,750,10,60,'bottom'],[1700,750,60,10,'right'],[100,100,0,0,null]
  ]){
    const motion={dx,dy}
    const native=docking({x,y,width:220,height:330},monitor,[monitor],motion)
    assert.equal(native?.edge??null,edge)
    if(native)assert.equal(docking(native.expanded,monitor,[monitor],motion).edge,edge)
    assert.equal(drop(x,y,1700+164,750+228,motion).dock,edge)
  }
})

test('bottom SVG keeps ear tips and whole eyes inside the crop and stops animation for reduced motion',()=>{
  const art=createArt((tag,props,...children)=>({tag,props,children}))
  const svg=art({dock:'bottom',skin:SKINS[0]})
  const group=svg.children.find(c=>c?.props?.transform)
  const [x,y,scale,cx,cy]=group.props.transform.match(/-?(?:[0-9]*[.])?[0-9]+/g).map(Number)
  for(const [px,py] of [[108,25],[192,25],[116,73],[184,103]]){
    assert.ok(x+scale*(px+cx)>0 && x+scale*(px+cx)<132)
    assert.ok(y+scale*(py+cy)>0 && y+scale*(py+cy)<64)
  }
  const css=readFileSync(new URL('../src/ui/style.css',import.meta.url),'utf8')
  assert.ok(css.includes('@media(prefers-reduced-motion:reduce){.ep-dock-art *{animation:none!important'))
})
