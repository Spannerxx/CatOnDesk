import {normalizeHabits,normalizeHomeItems,normalizeAppearance,normalizeGiftNotice} from '../core/life.js'
import { create3DRenderer } from './renderer-runtime.js'
import {normalizeCompanion,stageFor,behaviorProfile} from '../core/companion.js'
export const COAT_MAP = { mint:'siamese',fox:'orange',bunny:'white',panda:'tuxedo',robot:'blue',dragon:'cream',penguin:'silver',jelly:'calico',slime:'gray-white',phoenix:'black' }
/** Page-local input only: no text capture, persistence, IPC or global OS hooks. */
export function bindPageKeyboard(onKeys, target = window, page = document) {
  const keys = new Set()
  const publish = () => onKeys(new Set(keys))
  const down = event => {
    if (event.isComposing || typeof event.code !== 'string' || !event.code || keys.has(event.code)) return
    keys.add(event.code); publish()
  }
  const up = event => { if (keys.delete(event.code)) publish() }
  const clear = () => { keys.clear(); publish() }
  const visibility = () => { if (page.hidden) clear() }
  target.addEventListener('keydown',down)
  target.addEventListener('keyup',up)
  target.addEventListener('blur',clear)
  page.addEventListener('visibilitychange',visibility)
  return () => { target.removeEventListener('keydown',down); target.removeEventListener('keyup',up); target.removeEventListener('blur',clear); page.removeEventListener('visibilitychange',visibility); clear() }
}
/** Thin lifecycle adapter: renderer knows nothing about accounts or DSH sessions. */
export function mount3DPet(host, initial, onError, factory = create3DRenderer) {
  const api = factory(host,{ coat:COAT_MAP[initial.skin] || 'siamese', idleActions:true, pixelRatio:Math.min(devicePixelRatio || 1,1.5),onError })
  if (!api) throw new Error('WebGL unavailable')
  let dock = null, mood = 'idle', side = false, disposed = false, prefs = {}, currentSkin = initial.skin, optionsKey = '',companionKey='',appearanceKey='',cueKey=''
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let heldKeys = new Set(),lastLocalInput=-Infinity
  api.setOptions({followKeys:true,showKeyLabels:false})
  const unbind = typeof window !== 'undefined' ? bindPageKeyboard(keys=>{heldKeys=keys;if(keys.size)lastLocalInput=performance.now();api.setInput(keys,new Set())}) : ()=>{}
  function typingPulse(){if(disposed||reduced.matches||prefs.keyboard===false||heldKeys.size||performance.now()-lastLocalInput<120)return;side=!side;api.tap(side?'Left':'Right')}
  function pointerInput(value){if(disposed||reduced.matches||!Number.isFinite(value?.x)||!Number.isFinite(value?.y))return;api.setPointerNdc?.(value.x,value.y);api.mouseMoved()}
  const unsubscribe=initial.inputSource?.subscribe(event=>{if(event.type==='typing')typingPulse();else if(event.type==='pointer')pointerInput(event)})||(()=>{})
  const timer = setInterval(() => {
    if(disposed || reduced.matches || heldKeys.size) return
    if(mood === 'coding' || mood === 'dancing') { side = !side; api.tap(side ? 'Left' : 'Right') }
    else if(mood === 'playing') api.mouseMoved()
  },380)
  function update(value) {
    if (dock !== (value.dock || null)) {
      dock = value.dock || null
      api.setDock(dock)
    }
    mood = value.mood || 'idle'; prefs = value.prefs || {}
    const companion={...normalizeCompanion(value.companion),habits:normalizeHabits(value.companion?.habits),homeItems:normalizeHomeItems(value.companion?.homeItems),giftNotice:normalizeGiftNotice(value.companion?.giftNotice)}
    const stage=stageFor(value.level||1)
    const nextCompanionKey=JSON.stringify([companion,stage.id])
    if(nextCompanionKey!==companionKey){companionKey=nextCompanionKey;api.setCompanion?.({...companion,scale:stage.scale,head:stage.head,behavior:behaviorProfile({...companion,stage:stage.id})})}
    if(value.skin !== currentSkin) { currentSkin=value.skin; api.switchCoat(COAT_MAP[value.skin] || 'siamese') }
    const appearance=normalizeAppearance(value.companion?.appearance)
    const key=JSON.stringify([currentSkin,appearance])
    if(key!==appearanceKey){
      appearanceKey=key
      api.setAppearance?.({base:COAT_MAP[currentSkin]||'siamese',colors:appearance?.baseSkin===currentSkin?appearance.colors:{}})
    }
    api.setTaskMood(mood)
    if(value.cue?.id!==cueKey){
      cueKey=value.cue?.id||''
      if(value.cue?.until>Date.now()&&!reduced.matches&&prefs.idle!==false)api.performIdle?.(value.cue.action)
    }
    const operational=['coding','thinking','waiting','error','loading'].includes(mood)
    const nextKey=JSON.stringify([prefs,operational])
    if(nextKey === optionsKey) return
    optionsKey=nextKey
    api.setLayout(prefs.layout || '65')
    api.setOptions({showKeyboard:prefs.keyboard !== false,showMouse:prefs.mouse !== false,followKeys:true,showKeyLabels:false,sleepMinutes:operational?0:5,idleActions:!operational && prefs.idle !== false})
    host.style.opacity = String(prefs.opacity ?? 1)
  }
  update(initial)
  return { update, typingPulse,pointerInput, motion:value=>api.motion?.(value),partAt:(x,y)=>api.partAt?.(x,y),headAt:(x,y)=>api.headSideAt(x,y), releasePet:()=>api.releasePet(), dispose() { disposed=true;clearInterval(timer);unbind();unsubscribe();api.destroy() } }
}
export function createThreeArt(React,h,Fallback) {
  return function ThreeArt({skin,mood='idle',size=200,prefs,onPet,companion,level=1,inputSource,cue,dock=null,motionRef}) {
    const host=React.useRef(null),control=React.useRef(null),headPress=React.useRef(false),[failed,setFailed]=React.useState(false)
    const latest=React.useRef({skin:skin.id,mood,prefs,companion,level,inputSource,cue,dock});latest.current={skin:skin.id,mood,prefs,companion,level,inputSource,cue,dock}
    React.useEffect(()=>{
      try { control.current=mount3DPet(host.current,latest.current,()=>setFailed(true)) } catch {setFailed(true)}
      return ()=>{control.current?.dispose();control.current=null}
    },[])
    React.useLayoutEffect(()=>{control.current?.update(latest.current)},[skin.id,mood,prefs,companion,level,cue,dock])
    React.useEffect(()=>{
      if(!motionRef)return
      motionRef.current=value=>control.current?.motion(value)
      return ()=>{motionRef.current=null}
    },[motionRef])
    // Keep fallback functional if the GPU cannot create/recover a WebGL context.
    React.useEffect(()=>{if(failed){control.current?.dispose();control.current=null}},[failed])
    if(failed)return h(Fallback,{skin,mood,size,dock,appearance:normalizeAppearance(companion?.appearance)})
    return h('div',{className:'ep-three',ref:host,style:dock?{width:'100%',height:'100%'}:{width:size,height:size},'data-pet3d':true,'aria-label':skin.name,
      onPointerDown:e=>{const part=control.current?.partAt(e.clientX,e.clientY);if(part)control.current.motion({kind:part});headPress.current=Boolean(control.current?.headAt(e.clientX,e.clientY));if(headPress.current){e.stopPropagation();host.current.setPointerCapture(e.pointerId)}},
      onPointerUp:e=>{const head=headPress.current;headPress.current=false;control.current?.releasePet();if(head){e.stopPropagation();onPet?.()}},onPointerCancel:()=>{headPress.current=false;control.current?.releasePet()},
    })
  }
}
