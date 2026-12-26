import {GIFTS} from '../src/core/life.js'
import { mount3DPet } from '../src/ui/three-pet.js'
import { createArt } from '../src/ui/art.js'
import { SKINS } from '../src/core/catalog.js'
import { MOODS } from '../src/core/status.js'
import {stageFor} from '../src/core/companion.js'
import {INPUT_LABELS} from '../src/ui/input-channel.js'
// Tiny trusted SVG DOM adapter: shared vector rigs without a browser framework dependency.
function svgElement(tag, props, ...children) {
  const node = document.createElementNS('http://www.w3.org/2000/svg',tag)
  for (const [key,value] of Object.entries(props || {})) {
    if (key === 'key') continue
    if (key === 'style') Object.assign(node.style,value)
    else node.setAttribute(({ className: 'class', strokeWidth: 'stroke-width', strokeLinecap: 'stroke-linecap', textAnchor: 'text-anchor', fontSize: 'font-size', fontWeight: 'font-weight', stopColor: 'stop-color', stopOpacity: 'stop-opacity', strokeOpacity: 'stroke-opacity', clipPath: 'clip-path' })[key] || key,String(value))
  }
  for (const child of children.flat(Infinity)) if (child !== null && child !== undefined && child !== false) node.append(child instanceof Node ? child : document.createTextNode(String(child)))
  return node
}
const Art = createArt(svgElement), api = window.petDesktop
let control=null, rendererFailed=false, dock=null, latest=null
function drawCat() {
  if (!latest) return
  const {skin,mood}=latest, host=document.getElementById('pet')
  host.classList.add('ep-three')
  if (!rendererFailed) {
    const state={...latest,skin:skin.id,dock}
    try {
      if (control) control.update(state)
      else control=mount3DPet(host,state,()=>{rendererFailed=true;control?.dispose();control=null;drawCat()})
      return
    } catch {
      rendererFailed=true
      control?.dispose()
      control=null
    }
  }
  const appearance=JSON.stringify([skin.id,mood,dock,latest.companion?.appearance])
  if (appearance!==previousAppearance) {
    host.replaceChildren(Art({skin,mood,size:202,dock,appearance:latest.companion?.appearance}))
    previousAppearance=appearance
  }
}
let previousAppearance = ''
let celebrationTimer=null,celebrationId=null,invitationTimer=null
function draw(value) {
  const skin = SKINS.find(s => s.id === value?.skin) || SKINS[0], mood = Object.hasOwn(MOODS,value?.mood) ? value.mood : 'offline'
  latest={skin,mood,prefs:value?.prefs,companion:value?.companion,level:value?.level,cue:value?.cue}
  drawCat()
  document.getElementById('status').textContent = MOODS[mood][0] + ' · '+stageFor(value?.level||1).name+' · Lv.' + (value?.level || 1)
  const celebration=value?.prefs?.celebrations!==false&&value?.celebration?.until>Date.now()?value.celebration:null
  const banner=document.getElementById('celebration')
  if(!celebration){clearTimeout(celebrationTimer);banner.hidden=true;celebrationId=null}
  else if(celebration.id!==celebrationId){clearTimeout(celebrationTimer);celebrationId=celebration.id;banner.textContent='✦ 完成啦！ '+celebration.title+' · +'+celebration.xp+' XP / +'+celebration.points+'✦';banner.hidden=false;celebrationTimer=setTimeout(()=>{banner.hidden=true},celebration.until-Date.now())}
  const invitation=document.getElementById('invitation')
  const gift=value?.companion?.giftNotice,cue=value?.cue
  const quiet=['idle','happy','sleeping'].includes(mood)
  const giftName=GIFTS.find(item=>item.id===gift?.type)?.name
  const expiry=quiet&&giftName&&gift.at+12000>Date.now()?gift.at+12000:quiet&&cue?.until>Date.now()?cue.until:0
  invitation.textContent=expiry?(expiry===gift?.at+12000?'收到'+giftName:cue.caption):''
  invitation.hidden=!expiry
  clearTimeout(invitationTimer)
  if(expiry)invitationTimer=setTimeout(()=>{invitation.hidden=true},expiry-Date.now())
  const bubble=document.getElementById('task-bubble');bubble.hidden=!value?.task;bubble.textContent=value?.task?MOODS[value.task.mood][0]+' · '+value.task.title:''
  document.body.dataset.paired = value?.at ? 'true' : 'false'
}
const initial = await api.init()
document.getElementById('code').textContent = initial.token
draw(initial.snapshot)
api.onSnapshot(draw)
api.onTyping(()=>control?.typingPulse())
api.onPointer(value=>control?.pointerInput(value))
api.onSystem(message=>{document.getElementById('status').dataset.system=message})
api.onMotion(value=>control?.motion(value))
function showInputStatus(value){document.getElementById('input-status').textContent='键盘联动：'+(INPUT_LABELS[value?.status]||'未连接')+' · 点击连接'}
showInputStatus(initial.input)
api.onInputStatus(showInputStatus)
document.getElementById('input-status').addEventListener('click',()=>{void api.configureInput(true).then(showInputStatus)})
api.onDock(edge => {
  dock=edge
  if(edge)document.body.dataset.dock=edge
  else delete document.body.dataset.dock
  drawCat()
})
document.body.addEventListener('mouseenter', () => { if(dock)api.expand() })
for (const button of document.querySelectorAll('[data-action]')) button.addEventListener('click', () => api.action(button.dataset.action))
document.getElementById('pair').addEventListener('click', () => api.copy())
document.getElementById('close').addEventListener('click', () => api.close())
// Head raycast pets; body pointer movement drags the native window.
let pointer = null
const pet=document.getElementById('pet')
pet.addEventListener('pointerdown',e=>{
  if(e.button!==0||pointer)return
  const head=Boolean(control?control.headAt(e.clientX,e.clientY):e.target.closest?.('.ep-head'))
  const part=control?.partAt(e.clientX,e.clientY)
  pointer={head,part,x:e.screenX,y:e.screenY,last:e.screenX,id:e.pointerId,moved:false}
  pet.setPointerCapture(e.pointerId)
  if(head)control?.motion({kind:part||'head'})
  else api.drag('begin')
})
pet.addEventListener('pointermove',e=>{
  if(!pointer||pointer.head||pointer.id!==e.pointerId)return
  if(Math.hypot(e.screenX-pointer.x,e.screenY-pointer.y)>4)pointer.moved=true
  if(pointer.moved){control?.motion({kind:'hold',dx:e.screenX-pointer.last});pointer.last=e.screenX}
  api.drag('move')
})
function release(e,canceled=false){
  if(!pointer||e?.pointerId!=null&&e.pointerId!==pointer.id)return
  const {head,part,moved}=pointer
  pointer=null
  control?.releasePet()
  control?.motion({kind:'release'})
  if(!head)api.drag('end')
  if(canceled||moved)return
  if(!head&&part)control?.motion({kind:part})
  if(head||part==='belly'||part==='tail')api.action('pet')
}
pet.addEventListener('pointerup',e=>release(e))
for(const name of ['pointercancel','lostpointercapture'])pet.addEventListener(name,e=>release(e,true))
window.addEventListener('blur',()=>release(null,true))
window.addEventListener('beforeunload',()=>{clearTimeout(celebrationTimer);clearTimeout(invitationTimer);control?.dispose()})

document.getElementById('task-bubble').addEventListener('click',()=>api.openTask())

// A drop alone does not read file contents. Transfer only after a local click.
const draftPanel=document.getElementById('draft'),previewButton=document.getElementById('preview')
let dropped=null,draftTimer
function draftNotice(message,file=null){
  clearTimeout(draftTimer)
  dropped=file
  draftPanel.querySelector('p').textContent=message
  previewButton.hidden=!file
  draftPanel.hidden=false
  draftTimer=setTimeout(discardDrop,file?60000:5000)
}
function discardDrop(){clearTimeout(draftTimer);dropped=null;draftPanel.hidden=true}
window.addEventListener('dragover',e=>e.preventDefault())
window.addEventListener('drop',e=>{
  e.preventDefault()
  api.expand()
  const files=e.dataTransfer.files
  if(files.length!==1||!files[0].size||files[0].size>20*1024*1024)return draftNotice('请拖入一个不超过 20 MB 的非空文件')
  draftNotice(files[0].name,files[0])
})
async function transferDraft(file){
  previewButton.disabled=true
  try{
    const item=file?{name:file.name,type:file.type,data:new Uint8Array(await file.arrayBuffer())}:null
    if(file&&dropped!==file)return
    const queued=await api.offer(item)
    draftNotice(queued?'请切回 DSH 查看草稿，确认后再发送。':'请检查 DSH 连接，或先处理上一份草稿。')
  }catch{draftNotice('草稿传递失败，请重试。')}
  finally{previewButton.disabled=false}
}
previewButton.onclick=()=>transferDraft(dropped)
document.getElementById('cancel').onclick=discardDrop
document.getElementById('ask').onclick=()=>transferDraft(null)
