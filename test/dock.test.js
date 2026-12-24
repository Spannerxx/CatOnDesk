import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { dockViewport } from '../src/ui/geometry.js'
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
  const element=()=>({style:{},querySelectorAll:()=>[],classList:{add:noop,toggle:noop},append:noop,appendChild:noop,remove:noop,addEventListener:noop,removeEventListener:noop,getContext:()=>context})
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
    pet.setDock(null)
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
