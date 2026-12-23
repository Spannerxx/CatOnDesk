/** Procedural accessories share the pet skeleton; no image overlays or external assets. */
export function createCompanionRig(THREE,{actorRoot,head,torso,scene}){
 const groups=new Map(),soft=color=>new THREE.MeshBasicMaterial({color})
 function group(id,parent){const g=new THREE.Group();g.visible=false;parent.add(g);groups.set(id,g);return g}
 function oval(parent,color,x,y,z,sx,sy,sz){const m=new THREE.Mesh(new THREE.SphereGeometry(1,24,16),soft(color));m.position.set(x,y,z);m.scale.set(sx,sy,sz);parent.add(m);return m}
 function ring(parent,color,y,radius,tube,sx=1,sz=1){const m=new THREE.Mesh(new THREE.TorusGeometry(radius,tube,12,48),soft(color));m.rotation.x=Math.PI/2;m.position.y=y;m.scale.set(sx,sz,1);parent.add(m);return m}
 const collar=group('collar-sage',torso)
 ring(collar,'#91aa9a',1.94,.29,.047,1.15,.82)
 oval(collar,'#cbb481',0,1.84,.36,.075,.085,.055)
 oval(collar,'#f1dfb9',-.02,1.87,.402,.025,.03,.012)
 const bow=group('bow-rose',torso)
 for(const side of [-1,1]){const m=oval(bow,'#c8959f',side*.13,1.93,.36,.15,.115,.06);m.rotation.z=side*.23}
 oval(bow,'#e8c4c7',0,1.93,.42,.062,.065,.045)
 const scarf=group('scarf-cream',torso)
 ring(scarf,'#dcc098',1.93,.30,.075,1.14,.86)
 const ribbon=oval(scarf,'#e8d2ae',.16,1.69,.43,.1,.27,.06);ribbon.rotation.z=.22
 oval(scarf,'#f4e5cb',.19,1.48,.456,.092,.045,.016)
 const hat=group('beret-lavender',head)
 oval(hat,'#a398b9',-.06,.52,-.015,.49,.14,.38)
 oval(hat,'#c1b7d2',-.09,.58,-.04,.43,.12,.33)
 oval(hat,'#978ba9',-.1,.70,-.04,.045,.07,.04)
 const crown=group('crown-moon',head)
 ring(crown,'#cdb674',.49,.30,.045)
 for(let i=0;i<5;i++){
  const angle=i*Math.PI*2/5,x=Math.cos(angle)*.29,z=Math.sin(angle)*.29
  const mesh=new THREE.Mesh(new THREE.ConeGeometry(.075,.20,16),soft('#ddca8f'));mesh.position.set(x,.59,z);crown.add(mesh)
  oval(crown,'#f7ecd1',x,.70,z,.037,.037,.037)
 }
 for(const [id,color,dark]of [['bed-cloud','#d9e4df','#b4c7bf'],['bed-peach','#ecd0c7','#cfaaa1'],['bed-moss','#c3d1b8','#8fa58b']]){
  const bed=group(id,scene)
  oval(bed,dark,0,-.06,.2,1.18,.14,.78)
  oval(bed,color,0,.015,.2,1.08,.085,.69)
  if(id!=='bed-cloud'){const rim=ring(bed,dark,.04,.85,.105,1.32,.83);rim.position.z=.15}
 }
 const props = new Map()
 const giftColors={leaf:'#9fb995',yarn:'#d7a375',feather:'#c4b5d7',shell:'#e2c7ba',star:'#d6bc7c',bell:'#b9c9cc'}
 function giftMesh(type,parent){
  const color=giftColors[type]
  if(type==='yarn'){
   oval(parent,color,0,.13,0,.16,.16,.16)
   for(let i=0;i<3;i++){
    const loop=new THREE.Mesh(new THREE.TorusGeometry(.16,.01,6,24),soft('#f3ddc6'))
    loop.rotation.set(i*.8,.5+i,0);loop.position.y=.13;parent.add(loop)
   }
  }else if(type==='leaf'){
   const leaf=oval(parent,color,0,.1,0,.22,.04,.10);leaf.rotation.z=.45
   oval(parent,'#748c6a',-.08,.05,0,.13,.014,.015)
  }else if(type==='feather'){
   const feather=oval(parent,color,0,.16,0,.09,.23,.035);feather.rotation.z=-.45
  }else if(type==='shell'){
   for(let i=0;i<5;i++)oval(parent,i%2?color:'#f3e1d7',(i-2)*.055,.10-Math.abs(i-2)*.01,0,.045,.15,.08)
  }else if(type==='bell'){
   oval(parent,color,0,.12,0,.15,.15,.12);oval(parent,'#85999d',0,.025,.02,.17,.035,.13)
  }else{
   const shape=new THREE.Shape()
   for(let i=0;i<10;i++){
    const angle=i*Math.PI/5+Math.PI/2,radius=i%2?.095:.20
    shape[i===0?'moveTo':'lineTo'](Math.cos(angle)*radius,Math.sin(angle)*radius)
   }
   shape.closePath()
   const star=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:.045,bevelEnabled:false}),soft(color))
   star.position.y=.18;parent.add(star)
  }
 }
 for(const [slot,x,y,z] of [['left',-1.08,.10,.85],['right',1.08,.10,.85],['shelf',-.95,.65,-.15],['delivery',-.5,.12,.90]]){
  const parent=group('gift:'+slot,scene);parent.position.set(x,y,z)
  const meshes=new Map()
  props.set(slot,{parent,meshes})
 }
 let giftUntil=0,homeHasYarn=false
  let target={scale:1,head:1},headFactor=1,initialized=false
 const behavior={pool:['lookL','lookR','tilt','lick','stretch'],min:12000,max:23000}
 return {behavior,update(config={}){
  target={scale:config.scale||1,head:config.head||1}
  for(const [id,node]of groups)if(!id.startsWith('gift:'))node.visible=Object.values(config.equipped||{}).includes(id)
  giftUntil=config.giftNotice?config.giftNotice.at+12000:0
  homeHasYarn=false
  for(const [slot,{parent,meshes}] of props){
   const type=slot==='delivery'?config.giftNotice?.type:config.homeItems?.find(item=>item.slot===slot)?.type
   if(type&&giftColors[type]&&!meshes.has(type)){
    const mesh=new THREE.Group();giftMesh(type,mesh);parent.add(mesh);meshes.set(type,mesh)
   }
   parent.visible=meshes.has(type)
   for(const [id,mesh] of meshes)mesh.visible=id===type
   if(type==='yarn'&&slot!=='delivery')homeHasYarn=true
  }
  if(config.behavior)Object.assign(behavior,config.behavior)
  if(!initialized){actorRoot.scale.setScalar(target.scale);headFactor=target.head;initialized=true}
 },frame(dt,t,reduced,shape){
  const easing=reduced?1:1-Math.exp(-dt*5)
  const size=actorRoot.scale.x+(target.scale-actorRoot.scale.x)*easing
  actorRoot.scale.setScalar(size)
  headFactor+=(target.head-headFactor)*easing
  head.scale.set(shape.headSize*shape.headW*headFactor,shape.headSize*shape.headH*headFactor,shape.headSize*headFactor)
  if(giftUntil&&Date.now()>=giftUntil){props.get('delivery').parent.visible=false;giftUntil=0}
  if(homeHasYarn&&!reduced){
   for(const [slot,{meshes}] of props)if(slot!=='delivery'&&meshes.get('yarn')?.visible)meshes.get('yarn').rotation.y=.25*Math.sin(t/900)
  }
  ribbon.rotation.z=.22+(reduced?0:Math.sin(t/1300)*.025)
 },transitioning(){return Boolean(giftUntil)||Math.abs(actorRoot.scale.x-target.scale)>.001||Math.abs(headFactor-target.head)>.001}}
}
