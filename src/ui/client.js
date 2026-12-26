import {createSettingsSync} from './folder-sync.js'
import {createResourcePanel} from './resource-panel.js'
import {currentPack} from '../core/packs.js'
import {createAssistant,assistantFile} from './assistant.js'
import {createUsagePanel,watchPresence} from './usage-panel.js'
import {usageDuration} from '../core/usage.js'
import {createIdleDirector} from '../core/director.js'
import {createLifePanel} from './life-panel.js'
import {GIFTS} from '../core/life.js'
import { SKINS, FEATURES, ACTIONS } from '../core/catalog.js'
import { totals } from '../core/progression.js'
import {STAGES,PERSONALITIES,DECORATIONS,DECOR_SLOTS,companionView,stageFor} from '../core/companion.js'
import {createCompletionTracker} from '../core/celebrations.js'
import { createStore } from '../core/store.js'
import { createHostStore } from '../core/host-store.js'
import { PET_REMOTE,unwrapPetResponse } from '../core/remote-contract.js'
import { MOODS, summarize } from '../core/status.js'
import { createArt } from './art.js'
import { createThreeArt } from './three-pet.js'
import {selectTask} from '../core/tasks.js'
import {createInputChannel,INPUT_LABELS} from './input-channel.js'
import { drop, place, dockViewport } from './geometry.js'
export function createClient(React, CSS, version, catIcon) {
  const h = React.createElement, VectorArt = createArt(h), PetArt = createThreeArt(React,h,VectorArt), LifePanel=createLifePanel(React,h)
  const Assistant=createAssistant(React,h)
  const currentTasks=()=>live.tasks
  const UsagePanel=createUsagePanel(React,h)
  let todayUsage={},nativePresent=false,breakUntil=0
  let local
  try { local = window.localStorage } catch { local = { getItem() { throw Error('storage unavailable') }, setItem() { throw Error('storage unavailable') } } }
  let hostContext=null,hostRemote=null,panelOpen=0
  const transport=async(action,payload)=>unwrapPetResponse(await hostRemote.call(action,payload))
  const store=createHostStore(transport,createStore(local,window))
  const settingsSync=createSettingsSync(store),Resources=createResourcePanel(React,h)
  const update=store.update.bind(store);store.update=fn=>update(fn).catch(error=>{tell('设置未保存：'+error.message)})
  let live = { mood: 'loading', running: 0, waiting: 0, tasks: [] }, reaction = null, celebration=null, notice = '', nativeKey = '', nativeState = '未连接 / Disconnected',nativeConnected=false
  const completionTracker=createCompletionTracker()
  const director=createIdleDirector();let idleCue=null
  const inputChannel=createInputChannel();let keyboardState='unavailable'
  const watchers = new Set()
  const publish = () => watchers.forEach(fn => fn())
  const useProfile = () => React.useSyncExternalStore(store.subscribe, store.get, store.get)
  function useLive() { return React.useSyncExternalStore(fn => { watchers.add(fn); return () => watchers.delete(fn) }, () => live, () => live) }
  const tell = text => { notice = text; live = { ...live }; publish() }
  async function action(id,requestId) {
    try{
      const result=await store.command('interact',{id,requestId})
      if(result.error)tell(({locked:'等级尚未解锁',points:'积分不足',cooldown:'正在冷却','game-active':'先完成正在进行的逗猫球游戏'})[result.error])
      else{reaction={mood:result.mood,until:Date.now()+3200};tell('互动成功，成长已保存到宿主')}
    }catch(error){tell('互动未保存：'+String(error.message||error));throw error}
  }
  function interactPet(id){void action(id).catch(()=>{})}
  async function configureCompanion(command,payload){try{const result=await store.command(command,payload);tell(result.error?({locked:'等级或好感度尚未达到解锁条件',points:'积分不足',invalid:'无效的配饰或性格'})[result.error]||'设置失败':'陪伴设置已保存');return !result.error}catch(error){tell('设置未保存：'+error.message);return false}}
  function acceptSummary(next){
    const events=completionTracker.observe(next)
    if(events.length&&store.get().prefs.celebrations!==false){const event=events.at(-1);celebration={...event,title:events.length>1?events.length+' 项任务完成':event.title,xp:events.reduce((sum,e)=>sum+e.xp,0),points:events.reduce((sum,e)=>sum+e.points,0)}}
    const profile=store.get()
    idleCue=director.observe({mood:next.mood,enabled:profile.focusUntil<=Date.now()&&profile.prefs.idle&&profile.life.autonomy&&(profile.visible||nativeConnected),life:profile.life,pack:currentPack(profile),habits:profile.life.habits,reduced:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches})
    live=next;publish()
  }
  function Celebration(){return store.get().prefs.celebrations!==false&&celebration?.until>Date.now()?h('div',{className:'ep-celebration',role:'status'},h('strong',null,'✦ 完成啦！'),h('span',null,celebration.title),h('small',null,'任务期间成长 +'+celebration.xp+' XP · +'+celebration.points+'✦')):null}
  async function launchDesktop(){
    try{nativeState='正在启动…';tell(nativeState);const result=await transport('desktop',{});nativeKey=result.token;nativeState='自动连接中…';tell(nativeState);await store.update(p=>({...p,visible:true,prefs:{...p.prefs,autoDesktop:true}}))}
    catch(error){tell('全局桌宠未启动（当前浮宠仅限 DSH 窗口）：'+String(error.message||error))}
  }
  async function configureKeyboard(){
    if(!nativeKey){tell('请先启动并连接桌宠');return}
    try{const response=await fetch('http://127.0.0.1:19437/input-control',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+nativeKey},body:JSON.stringify({enabled:true,request:true})});if(!response.ok)throw Error('无法连接桌面输入服务');tell('键盘连接已请求；若系统提示输入监控权限，请允许后再次点击连接')}
    catch(error){tell('键盘连接失败：'+error.message)}
  }
  async function saveBackup(){
    try{const backup=await transport('backup',{});const url=URL.createObjectURL(new Blob([JSON.stringify(backup,null,2)],{type:'application/json'}));const link=document.createElement('a');link.href=url;link.download='CatOnDesk-backup.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);tell('成长备份已导出')}
    catch(error){tell('备份失败：'+error.message)}
  }
  async function restoreBackup(file){
    if(!file)return
    try{if(file.size>4*1024*1024)throw Error('备份超过 4MB');const result=await store.command('restore',{backup:JSON.parse(await file.text())});tell(result.settingsOnly?'旧备份已恢复显示偏好。完整成长恢复需要原宿主签名。':'已恢复并合并成长记录')}
    catch(error){tell('恢复失败：'+error.message)}
  }
  async function openTask(id){if(!live.tasks.some(task=>task.id===id)){tell('该任务已不在当前列表中');return}try{await hostContext.uiWorkspace.openSession(id)}catch(error){tell('打开任务失败：'+String(error.message||error))}}
  function shownMood() {
    // Operational signals always remain visible; clicks cannot conceal an error/approval.
    if (['waiting','error','coding','thinking','offline','loading'].includes(live.mood)) return live.mood
    if(store.get().prefs.celebrations!==false&&celebration?.until>Date.now())return 'happy'
    return reaction?.until > Date.now() ? reaction.mood : live.mood
  }
  function Floating({quick,setQuick}) {
    const p = useProfile(); useLive()
    const [hover, setHover] = React.useState(false), [drag, setDrag] = React.useState(null), [size, setSize] = React.useState({ w: innerWidth, h: innerHeight })
    const gesture = React.useRef(null),motionRef=React.useRef(null)
    React.useEffect(() => { const resize = () => setSize({ w: innerWidth, h: innerHeight }); window.addEventListener('resize', resize); return () => window.removeEventListener('resize', resize) }, [])
    if (!quick&&(!p.visible || nativeConnected)) return null
    const pos = drag || place(p.position, size.w, size.h, p.dock), mood = shownMood(), skin = SKINS.find(s => s.id === p.skin)
    const dock = !hover && !drag ? p.dock : null
    const view = dock ? dockViewport(dock,{...pos,width:164,height:228},{x:0,y:0,width:size.w,height:size.h}) : pos
    const start = e => { if (e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); gesture.current = { x: e.clientX, y: e.clientY, pos, dock, svgHead: Boolean(e.target.closest?.('.ep-head')), moved: false }; setHover(true) }
    const move = e => { const g = gesture.current; if (!g) return; const dx = e.clientX-g.x, dy = e.clientY-g.y; if (Math.hypot(dx,dy)>5) g.moved = true; if (g.moved) {motionRef.current?.({kind:"hold",dx:dx-(g.last||0)});g.last=dx;setDrag({ x: g.pos.x+dx, y: g.pos.y+dy })} }
    const end = e => {
      const g = gesture.current
      if (!g) return
      gesture.current = null
      motionRef.current?.({kind:"release"})
      if (g.moved) {
        const dx = e.clientX-g.x, dy = e.clientY-g.y
        store.update(p => ({ ...p, ...drop(g.pos.x+dx,g.pos.y+dy,size.w,size.h,{dx,dy}) }))
      } else if (!g.dock || g.svgHead) interactPet('pet')
      setDrag(null)
      setHover(Boolean(g.dock && !g.moved))
    }
    if(quick)return h('section',{className:'ep-root ep-quick',role:'dialog','aria-label':'快捷对话'},
      h(Assistant,{ctx:hostContext,tasks:live.tasks,currentTasks,openTask,initialFile:quick.file,onClose:()=>setQuick(null)}))
    return h('aside', { onDragOver:e=>e.preventDefault(),onDrop:e=>{e.preventDefault();e.stopPropagation();try{setQuick({file:assistantFile(e.dataTransfer.files)})}catch(error){tell(error.message)}},
      className: 'ep-float', style: { left: view.x, top: view.y, width:view.width, height:view.height }, 'data-dock': p.dock, 'data-hidden': Boolean(dock), onMouseEnter: () => setHover(true), onMouseLeave: () => setHover(false), onFocus: () => setHover(true), onBlur: e => { if (!e.currentTarget.contains(e.relatedTarget)) setHover(false) }, 'aria-label': 'DSH 宠物 / DSH pet' },
      h('button', {className:'ep-label ep-task-bubble',onClick:()=>selectTask(live.tasks)?openTask(selectTask(live.tasks).id):setQuick({})},selectTask(live.tasks)?.title || '快捷对话'),
      h(Celebration),
      h('div', { role:'button',tabIndex:0,className: 'ep-handle', title: '点击摸摸，拖动到边缘隐藏 / Click to pet, drag to dock', onPointerDown: start, onPointerMove: move, onPointerUp: end, onPointerCancel: () => { motionRef.current?.({kind:"release"});gesture.current = null; setDrag(null) }, onKeyDown: e => { if (['Enter',' '].includes(e.key)) { e.preventDefault(); interactPet('pet') } } }, h(PetArt, { skin, mood, dock, motionRef, size: 164, prefs:p.prefs,inputSource:inputChannel,companion:companionView(p,totals(p).level),cue:idleCue,level:totals(p).level,onPet:()=>interactPet('pet') })),
      h('div', { className: 'ep-menu' }, h('button', { onClick: () => interactPet('feed') }, '喂食'), h('button', { onClick: () => interactPet('play') }, '玩耍'), h('button', { onClick: () => store.update(p => ({ ...p, visible: false })) }, '收起')))
  }
  const emptyList = { ids: [], phase: 'pending' }, emptyStatus = new Map()
  const fallbackList = selector => selector(emptyList), fallbackStatus = selector => selector(emptyStatus)
  function Watcher(props) {
    const [quick,setQuick]=React.useState(null)
    const openDraft=React.useRef(null)
    openDraft.current=quick
    const list = (props.useSessions || fallbackList)(s => s), statuses = (props.useSessionStatus || fallbackStatus)(s => s)
    const available = Boolean(props.useSessions && props.useSessionStatus)
    React.useEffect(()=>{
      let stopped=false
      const stop=watchPresence(()=>({
        native:nativeConnected,present:nativePresent,visible:store.get().visible,
        running:live.tasks.some(task=>task.mood==='thinking'||task.mood==='coding')
      }),sample=>{
        void transport('presence',sample).then(result=>{
          if(!stopped){todayUsage=result.row;live={...live};publish()}
        }).catch(()=>{})
      })
      return ()=>{stopped=true;stop()}
    },[])
    const latest = React.useRef({ list, statuses, available }); latest.current = { list, statuses, available }
    React.useEffect(() => {
      let deadline=0
      const update = () => {
        const { list, statuses, available } = latest.current
        const next = summarize(list, statuses, available, Date.now())
        void store.sync(next.snapshots).catch(()=>{})
        const profile=store.get(),now=Date.now()
        if(deadline&&deadline<=now&&now-deadline<15000){
          breakUntil=deadline+profile.prefs.breakMinutes*60000
          notice='本次专注已结束'+(breakUntil>now?'，休息 '+profile.prefs.breakMinutes+' 分钟。':'。')
        }
        deadline=profile.focusUntil>now?profile.focusUntil:0
        if(deadline)breakUntil=0
        if(breakUntil&&breakUntil<=now){breakUntil=0;notice='休息结束，可以开始下一次专注了。'}
        acceptSummary(next)
      }
      update(); const timer = setInterval(update, 1000)
      return () => {clearInterval(timer);completionTracker.reset();director.reset()}
    }, [])
    React.useEffect(() => { const next=summarize(list, statuses, available, Date.now());void store.sync(next.snapshots).catch(()=>{});acceptSummary(next) }, [list, statuses, available])
    React.useEffect(()=>{
      let stopped=false,pending=false,controller,sampleKey=null
      const sample=async()=>{
        if(sampleKey!==nativeKey){sampleKey=nativeKey;inputChannel.reset()}
        if(!nativeKey||pending)return
        const key=nativeKey;pending=true;controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),800)
        try{const response=await fetch('http://127.0.0.1:19437/input',{headers:{Authorization:'Bearer '+key},signal:controller.signal});if(!response.ok)throw Error('input');const value=await response.json();if(stopped||key!==nativeKey)return;inputChannel.accept(value);const status=Object.hasOwn(INPUT_LABELS,value.status)?value.status:'unavailable';if(status!==keyboardState){keyboardState=status;live={...live};publish()}}
        catch{if(!stopped&&key===nativeKey&&keyboardState!=='unavailable'){keyboardState='unavailable';live={...live};publish()}}finally{clearTimeout(timeout);pending=false}
      }
      const timer=setInterval(sample,80)
      return()=>{stopped=true;clearInterval(timer);controller?.abort()}
    },[])
    React.useEffect(() => {
      let stopped = false, pending = false, ack = [], controller, pairedKey = null
      const sync = async () => {
        if (!nativeKey || pending) return
        const requestKey=nativeKey
        if(pairedKey!==requestKey){pairedKey=requestKey;ack=[]}
        pending = true; controller = new AbortController(); const timeout = setTimeout(() => controller.abort(), 1500)
        try {
          const p = store.get(), t = totals(p)
          const response = await fetch('http://127.0.0.1:19437/sync', { method: 'POST', signal: controller.signal, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + requestKey }, body: JSON.stringify({ skin: p.skin, mood: shownMood(), level: t.level, points: t.points, running: live.running, waiting: live.waiting, prefs:{...p.prefs,reduced:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches},companion:companionView(p,t.level),cue:idleCue,celebration:p.prefs.celebrations!==false&&celebration?.until>Date.now()?celebration:null, task:selectTask(live.tasks), ack }) })
          if (!response.ok) throw Error('pair')
          const body = await response.json()
          if (stopped || requestKey!==nativeKey) return
          if(body.version!==version){nativeConnected=false;nativeKey='';keyboardState='unavailable';inputChannel.reset();nativeState='桌宠与插件版本不一致，请使用同版本完整包';return}
          nativeConnected=true;nativePresent=body.present===true;nativeState = '已连接 / Connected';if(notice==='自动连接中…'||notice==='正在启动…')notice=''
          if(body.draft&&!openDraft.current&&/^[a-f0-9-]{36}$/.test(body.draft.id)){
            const {name,type,id}=body.draft
            const draft=await fetch('http://127.0.0.1:19437/draft/'+id,{method:'POST',headers:{Authorization:'Bearer '+requestKey},signal:controller.signal})
            if(draft.ok){
              const blob=await draft.blob()
              if(!stopped&&requestKey===nativeKey&&!openDraft.current){
                const file=name?new File([blob],name,{type}):null
                setQuick({file})
              }
            }
          }
          for (const item of body.actions || []) if (!ack.includes(item.id)) { if(item.action==='open-task')await openTask(item.sessionId);else if(ACTIONS[item.action])await action(item.action,'desktop:'+item.id);ack.push(item.id) }
          ack = ack.slice(-100)
        } catch { if(!stopped && requestKey===nativeKey){nativeConnected=false;nativeState = '连接失败：检查桌面伴侣与配对码 / Check companion and pairing code'} }
        finally { clearTimeout(timeout); pending = false; if (!stopped) { live = { ...live }; publish() } }
      }
      const timer = setInterval(sync, 2000)
      return () => { stopped = true; clearInterval(timer); controller?.abort() }
    }, [])
    return h(React.Fragment, null, h('style', null, CSS), h(Floating,{quick,setQuick}))
  }
  function Panel() {
    const p = useProfile(), status = useLive(), t = totals(p), mood = shownMood()
    React.useEffect(()=>{panelOpen++;live={...live};publish();return()=>{panelOpen--;live={...live};publish()}},[])
    const nameEditing=React.useRef(false)
    const [nameDraft,setNameDraft]=React.useState(p.names?.[p.skin]||'')
    React.useEffect(()=>{if(!nameEditing.current)setNameDraft(p.names?.[p.skin]||'')},[p.skin,p.names])
    const [tab, setTab] = React.useState('life'), [pair, setPair] = React.useState(''), [preview,setPreview]=React.useState(null),[search,setSearch]=React.useState(''),[onlyFavorite,setOnlyFavorite]=React.useState(false)
    const [previewPack,tryPack]=React.useState(null)
    const [decorPreview,setDecorPreview]=React.useState(null)
    const care=companionView(p,t.level),stage=stageFor(t.level)
    const dressed={...care,appearance:previewPack?{baseSkin:p.skin,colors:previewPack.colors}:care.appearance,owned:[...care.owned,...Object.values(decorPreview||{}).filter(Boolean)],equipped:{...care.equipped,...decorPreview}}
    const skin = SKINS.find(s => s.id === (preview || p.skin)) || SKINS[0]
    const setPref=(id,value,extra={})=>store.update(p=>({...p,prefs:{...p.prefs,[id]:value,...extra}}))
    const button = (text, onClick, props = {}) => h('button', { type: 'button', onClick, ...props }, text)
    const focusButton=button(p.focusUntil?'结束专注':t.level<12?'专注 · Lv.12':('专注 '+p.prefs.focusMinutes+' 分钟'),()=>{
      void store.command('focus',{start:!p.focusUntil,until:p.focusUntil}).then(()=>tell(p.focusUntil?'已结束专注':'专注已开始')).catch(()=>tell('未能更新专注计时'))
    },{disabled:t.level<12})
    const label = m => MOODS[m]?.[0] || m
    return h('div', { className: 'ep-root' }, h('h1', null, 'CatOnDesk'), h('p', { className: 'ep-muted' }, '每一次输入、对话和共同解决问题，都会让它成长。'),
      h('section', { className: 'ep-card ep-hero' }, h('div', {className:'ep-portrait'}, h(PetArt, { skin, mood, size: 230,prefs:p.prefs,inputSource:inputChannel,companion:dressed,cue:idleCue,level:t.level,onPet:()=>interactPet('pet') }),h(Celebration),care.giftNotice&&h('p',{className:'ep-muted'},'收到'+GIFTS.find(g=>g.id===care.giftNotice.type)?.name),idleCue&&h('p',{className:'ep-muted'},idleCue.caption),previewPack&&button('退出试用 · '+previewPack.name,()=>tryPack(null)),decorPreview&&button('退出试戴',()=>setDecorPreview(null))), h('div', null,
        h('span', { className: 'ep-chip', role: 'status' }, label(mood) + ' / ' + MOODS[mood][1]), h('h2', { style: { marginTop: 12 } }, ((skin.id===p.skin&&(currentPack(p)?.name||p.life.coats.find(coat=>coat.id===p.life.selectedCoat)?.name))||p.names?.[skin.id]||skin.name) + (skin.id !== p.skin ? ' · 预览' : '') + ' · Lv.' + t.level), h('p', null, MOODS[mood][2]),
        h('div', { className: 'ep-bar', role: 'progressbar', 'aria-label': '成长经验 / XP', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(t.progress*100) }, h('i', { style: { width: `${t.progress*100}%` } })),
        h('div', { className: 'ep-row' }, h('span', null, t.xp + ' / ' + (t.next ?? 'MAX') + ' XP'), h('span', null, '✦ ' + t.points + ' 积分 / Points')),
        h('div',{className:'ep-row ep-bond'},h('span',{className:'ep-chip'},stage.name+' · '+PERSONALITIES.find(s=>s.id===care.personality).name),h('span',null,'♡ '+care.affection+' / 1000 · '+care.bond)),
        h('div', { className: 'ep-row', style: { marginTop: 14 } }, ...FEATURES.filter(f => ACTIONS[f.id]).map(f => { const a = ACTIONS[f.id], seconds = Math.max(0, Math.ceil(((p.cooldowns[f.id] || 0) + a.cooldown-Date.now())/1000)); return button(f.name + (t.level < f.level ? ' Lv.'+f.level : seconds ? ` ${seconds}s` : a.cost ? ` −${a.cost}✦` : ''), () => interactPet(f.id), { key: f.id, disabled: t.level < f.level || seconds > 0 || t.points < a.cost, title: f.en }) })),
        h('div', { className: 'ep-row', style: { marginTop: 10 } }, button(nativeConnected ? '全局桌宠已连接' : '启用全局桌宠',()=>{void launchDesktop()}), button(p.visible ? '收起浮宠 / Hide' : '显示浮宠 / Show', () => store.update(p => ({ ...p, visible: !p.visible }))), button('回到可见位置 / Reset position', () => store.update(p => ({ ...p, visible: true, dock: null, position: { x: .8, y: .65 } }))), focusButton),
        p.focusUntil > 0 && h('p', { className: 'ep-muted' }, '专注倒计时 ' + Math.max(0,Math.ceil((p.focusUntil-Date.now())/60000)) + ' 分钟'),
        breakUntil>Date.now()&&h('p',{className:'ep-muted'},'休息剩余 '+usageDuration(breakUntil-Date.now())),
        button(p.prefs.trackUsage?'今日 · 客户端 '+usageDuration(todayUsage.clientMs)+' · 陪伴 '+usageDuration(todayUsage.petMs):'每日使用统计已暂停',()=>setTab('usage'),{className:'ep-usage-today'}))),

      h('div', { className: 'ep-notice', role: 'status' }, !store.persisted() ? ('宿主成长存储尚未连接：'+store.error()) : notice || '成长规则：每 1000 Token +2 XP · 手工输入 +12 · 对话轮次 +8 · 工具调用 +2'),
      h('div', { className: 'ep-stats' }, ...[['Token',p.metrics.tokens],['手工输入 / Inputs',p.metrics.inputs],['对话轮次 / Turns',p.metrics.turns],['宠物互动 / Interactions',p.interactions]].map(([name,value]) => h('div', { key: name }, h('strong', null, (value || 0).toLocaleString()), name))),
      h('div', { className: 'ep-tabs', role: 'tablist', 'aria-label': '宠物管理' }, ...[['life','陪伴生活 / Life'],['usage','使用统计 / Usage'],['skins','猫咪图鉴 / Cats'],['care','陪伴养成 / Care'],['wardrobe','配饰与小窝 / Wardrobe'],['tasks','AI 助手与任务'],['resources','资源与同步'],['growth','成长 / Growth'],['settings','外观与互动 / Settings'],['desktop','桌面伴侣 / Desktop']].map(([id,name]) => button(name, () => {setTab(id);setDecorPreview(null);setPreview(null);tryPack(null)}, { key: id, role: 'tab', id: 'ep-tab-'+id, 'aria-controls': 'ep-content', 'aria-selected': tab === id }))),
      h('section', { className: 'ep-card', id: 'ep-content', role: 'tabpanel', 'aria-labelledby': 'ep-tab-'+tab },
        tab==='resources'&&h(Resources,{profile:p,store,sync:settingsSync,tryOn:pack=>{
          tryPack(pack)
          if(pack)document.querySelector('.ep-root:not(.ep-quick)')?.scrollTo({top:0,behavior:'smooth'})
        }}),
        tab==='usage'&&h(UsagePanel,{profile:p,transport,setPref,focus:focusButton}),
        tab==='life'&&h(LifePanel,{profile:p,tasks:status.tasks,command:async(action,payload)=>{const result=await store.command(action,payload);if(result.mood){reaction={mood:result.mood,until:Date.now()+3200};live={...live};publish()}return result}}),
        tab==='care'&&h('div',null,h('h2',null,'一起长大'),h('p',null,'等级让身体和动作成长；好感度来自日常互动，换毛色不会丢失陪伴关系。'),
          h('div',{className:'ep-stages'},...STAGES.map(s=>h('article',{key:s.id,className:'ep-stage','data-selected':s.id===stage.id},h('strong',null,s.name),h('p',null,'Lv.'+s.level),h('p',{className:'ep-muted'},s.id==='kitten'?'圆脑袋、小体型，解锁张望、舔爪和伸懒腰。':s.id==='junior'?'渐渐长大，新增整理毛发、趴窝和小扑玩。':'体型成熟，新增蜷身休息，保留所有成长动作。'),h('span',{className:'ep-chip'},s.id===stage.id?'当前阶段':t.level>=s.level?'已走过':'等待成长')))),
          h('h2',null,'♡ '+care.bond+' · '+care.affection+' / 1000'),
          h('div',{className:'ep-bar',role:'progressbar','aria-label':'好感度','aria-valuemin':0,'aria-valuemax':1000,'aria-valuenow':care.affection},h('i',{style:{width:(care.affection/10)+'%'}})),
          h('p',{className:'ep-muted'},'摸摸 +3 · 喂食 +5 · 玩耍 +6 · 跳舞 +3；与互动共用冷却，重复请求不会重复增加。离开几天也不会扣好感度。'),
          h('h2',null,'陪伴性格'),h('div',{className:'ep-stages'},...PERSONALITIES.map(personality=>h('article',{key:personality.id,className:'ep-stage','data-selected':care.personality===personality.id},h('strong',null,personality.name),h('p',{className:'ep-muted'},personality.description),button(care.personality===personality.id?'当前性格':'选择性格',()=>{void configureCompanion('personality',{id:personality.id})},{disabled:care.personality===personality.id})))),h('p',{className:'ep-muted'},'性格和亲密度影响自主动作的选择及频率；执行任务、等待审批和输入时优先保持任务动作。')),
        tab==='wardrobe'&&h('div',null,h('h2',null,'配饰与小窝'),h('p',{className:'ep-muted'},'头饰、颈饰和小窝可独立搭配。试戴不扣积分，兑换后永久拥有。'),
          h('div',{className:'ep-row'},...DECOR_SLOTS.map(slot=>button('卸下'+({head:'头饰',neck:'颈饰',home:'小窝'})[slot],async()=>{if(await configureCompanion('decorate',{id:null,slot}))setDecorPreview(null)},{key:slot,disabled:!care.equipped[slot]}))),
          h('div',{className:'ep-skins'},...DECORATIONS.map(item=>{
            const owned=care.owned.includes(item.id),equipped=care.equipped[item.slot]===item.id,locked=t.level<item.level||care.affection<item.affection
            return h('article',{key:item.id,className:'ep-skin','data-selected':equipped},h('div',{className:'ep-decor-swatch',style:{'--decor-color':item.color},'data-slot':item.slot},h('span',null,({head:'♧',neck:'⋈',home:'☁'})[item.slot])),h('strong',null,item.name),h('p',{className:'ep-muted'},'Lv.'+item.level+' · ♡ '+item.affection+' · '+({head:'头饰',neck:'颈饰',home:'小窝'})[item.slot]),
              button('三维试戴',()=>{setDecorPreview(current=>({...current,[item.slot]:item.id}));document.querySelector('.ep-root')?.scrollTo({top:0,behavior:'smooth'})}),
              button(equipped?'使用中':owned?'穿戴':`兑换并穿戴 · ${item.price}✦`,async()=>{if(await configureCompanion('decorate',{id:item.id}))setDecorPreview(null)},{disabled:equipped||!owned&&(locked||t.points<item.price)}))
          }))),
        tab === 'skins' && h('div',null,
          h('div',{className:'ep-row'},h('input',{value:search,onChange:e=>setSearch(e.target.value),placeholder:'搜索猫咪 / Search cats','aria-label':'搜索猫咪'}),button(onlyFavorite?'★ 仅收藏':'☆ 查看收藏',()=>setOnlyFavorite(!onlyFavorite))),
          h('div',{className:'ep-skins'},...SKINS.filter(s=>(!onlyFavorite||p.favorites?.includes(s.id)) && (s.name+s.en+(p.names?.[s.id]||'')).toLowerCase().includes(search.toLowerCase())).map(s=>h('article',{className:'ep-skin',key:s.id,'data-selected':p.skin===s.id},
            button('★',()=>store.update(p=>({...p,favorites:p.favorites.includes(s.id)?p.favorites.filter(id=>id!==s.id):[...p.favorites,s.id]})),{'aria-label':'收藏 '+s.name,'aria-pressed':p.favorites?.includes(s.id)}),
            h('div',{className:'ep-coat-swatch',style:{background:`radial-gradient(ellipse at 35% 25%,${s.highlight},${s.color} 60%,${s.accent})`}}),
            h('p',null,p.names?.[s.id]||s.name),h('p',{className:'ep-muted'},s.en+' · Lv.'+s.level),
            button('3D 预览',()=>{setPreview(s.id);document.querySelector('.ep-root')?.scrollTo({top:0,behavior:'smooth'})}),
            button(p.skin===s.id?'使用中':p.owned.includes(s.id)?'换猫':`兑换 · ${s.price}✦`,async()=>{try{const result=await store.command('buy',{id:s.id});if(!result.error)setPreview(null);tell(result.error?'等级或积分不足':'换猫成功')}catch(error){tell('兑换未保存：'+error.message)}},{disabled:p.skin===s.id||t.level<s.level||(!p.owned.includes(s.id)&&t.points<s.price)}))))),
        tab === 'settings' && h('div',null,h('h2',null,'外观与互动'),
          h('div',{className:'ep-row'},button('导出成长备份',()=>{void saveBackup()}),h('label',null,'恢复备份（完整进度需原宿主验证）',h('input',{type:'file',accept:'.json,application/json',onChange:e=>{const file=e.target.files?.[0];e.target.value='';void restoreBackup(file)}}))),
          h('p',{className:'ep-muted'},'3D 渲染与自然闲置动作移植自 7paws；此处设置同时应用于 DSH 浮宠和配对的桌面伴侣。'),
          h('label',null,'当前猫咪昵称 ',h('input',{value:nameDraft,maxLength:24,placeholder:'给猫咪起个名字',onFocus:()=>{nameEditing.current=true},onChange:e=>setNameDraft(e.target.value),onBlur:()=>{nameEditing.current=false;const name=nameDraft,id=p.skin;void store.update(p=>({...p,names:{...p.names,[id]:name}}))},onKeyDown:e=>{if(e.key==='Enter')e.currentTarget.blur()}})),
          h('p',null,h('label',null,h('input',{type:'checkbox',checked:p.visible,onChange:e=>{const visible=e.target.checked;void store.update(p=>({...p,visible}))}}),' 在 DSH 窗口内显示浮宠')),
          h('p',null,h('label',null,'键盘布局 ',h('select',{value:p.prefs.layout,onChange:e=>setPref('layout',e.target.value)},...['65','98','104'].map(value=>h('option',{key:value,value},value+' 键'))))),
          ...[['keyboard','显示键盘'],['mouse','显示鼠标'],['followWindow','跳上前台窗口顶边并跟随窗口'],['avoid','避让快速移近的鼠标'],['hideFullscreen','当前屏幕全屏时自动隐藏'],['systemHints','显示电源、离线和系统负载提示'],['wander','桌宠空闲时自由散步'],['chase','桌宠短距离追逐快速移动的鼠标'],['idle','自然闲置动作：舔爪、伸懒腰、打哈欠'],['celebrations','任务完成时庆祝并显示成长记录'],['autoDesktop','下次打开 DSH 时自动启动桌宠'],['top','桌面伴侣始终置顶'],['passThrough','锁定桌面鼠标穿透（取消此项恢复交互）']].map(([id,name])=>h('p',{key:id},h('label',null,h('input',{type:'checkbox',checked:p.prefs[id],onChange:e=>setPref(id,e.target.checked)}),' '+name))),
          h('label',null,'透明度 '+Math.round(p.prefs.opacity*100)+'%',h('input',{type:'range',min:25,max:100,value:Math.round(p.prefs.opacity*100),onChange:e=>setPref('opacity',Number(e.target.value)/100)})),
          h('p',{className:'ep-muted'},'按住猫头抚摸，拖动身体移动；头部与身体通过射线区分。页面内按键直接响应，原生桌宠的跨应用键盘响应可在托盘开启。')),
        tab === 'tasks' && h(Assistant,{ctx:hostContext,tasks:status.tasks,currentTasks,openTask}),
        tab === 'growth' && h('div', null, h('h2', null, '等级与积分 / Growth ledger'), h('p', null, '等级经验不会因消费减少。皮肤达到等级后，用积分永久兑换。最高 100 级。'), h('p', null, '积分：每 5000 Token +1，输入 +3，对话 +2，每 5 次工具 +1；互动另计。'), ...FEATURES.map(f => h('p', { key: f.id }, `Lv.${f.level} · ${f.name} / ${f.en} · ${t.level >= f.level ? '已解锁' : '未解锁'}`)), h('h2', null, '最近互动 / Recent transactions'), ...p.recent.slice().reverse().map((row,i) => h('div', { className: 'ep-task', key: i }, h('span', null, new Date(row.at).toLocaleTimeString()+' · '+row.label), h('span', null, `+${row.xp} XP / ${row.points >= 0 ? '+' : ''}${row.points}✦`)))),
        tab === 'desktop' && h('div', null, h('h2', null, '原生桌面伴侣 / Native desktop companion'),button('一键启动并连接桌宠',()=>{void launchDesktop()}), h('p',{role:'status'},'跨应用键盘：'+INPUT_LABELS[keyboardState]),button('开启 / 重新连接键盘联动',()=>{void configureKeyboard()}), h('p', null, '点击一键启动后自动连接。鼠标在其他应用上移动也会联动；键盘状态会显示在这里，Mac 首次需要输入监控授权。'), h('p', { className: 'ep-muted' }, '全局桌宠可以拖出 DSH，跨屏移动，在其他应用和 Mac 桌面空间显示。连接成功后自动收起窗口内浮宠；管理面板保留预览。'), h('div', { className: 'ep-row' }, h('input', { type: 'password', value: pair, onChange: e => setPair(e.target.value), placeholder: '配对码 / Pairing code', 'aria-label': '桌面伴侣配对码', autoComplete: 'off' }), button('连接 / Connect', () => { nativeKey = pair.trim(); setPair(''); tell('正在连接桌面伴侣 / Connecting companion') }), button('断开 / Disconnect', () => { nativeKey = ''; nativeConnected=false; keyboardState='unavailable';inputChannel.reset();nativeState = '未连接 / Disconnected'; tell(nativeState) })), h('p', { role: 'status' }, nativeState))),
      h('p', { className: 'ep-muted' }, '仅统计 DSH 已发布的会话投影；Token 使用模型实际报告的输入与输出总量。旧版额外经验自动迁移。成长统一保存在 DSH 宿主，清理浏览器不影响已迁移的数据。'))
  }
  function Icon({ size = 18 }) {
    const mask = 'url("' + catIcon + '")'
    return h('span', { 'aria-hidden': true, style: { display: 'inline-block', flexShrink: 0, width: size, height: size, backgroundColor: 'currentColor', maskImage: mask, WebkitMaskImage: mask, maskSize: 'contain', WebkitMaskSize: 'contain', maskRepeat: 'no-repeat', WebkitMaskRepeat: 'no-repeat', maskPosition: 'center', WebkitMaskPosition: 'center' } })
  }
  return { inject: ['slots','locale','remote','uiWorkspace'], async apply(ctx) {
    hostContext=ctx
    const unmount=await ctx.remote.$mount(PET_REMOTE)
    hostRemote=ctx.get('remote.emotionPetHost')
    ctx.effect(()=>unmount,'emotion-pet: remote contract')
    // Keep the panel and watcher mounted so a transient host failure can recover.
    await store.start().catch(()=>{})
    if(store.get().prefs.autoDesktop)void launchDesktop()
    ctx.effect(() => () => {settingsSync.stop();inputChannel.dispose();store.dispose()}, 'emotion-pet: cleanup')
    ctx.effect(() => ctx.locale.register('emotion-pet', { zh: { 'panel.title': 'CatOnDesk' }, en: { 'panel.title': 'CatOnDesk' } }), 'emotion-pet: locale')
    const t = ctx.locale.bind('emotion-pet')
    ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: 'emotion-pet', locale: 'emotion-pet' }, Panel))
    ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({ name: 'sidebar.panellist', id: 'emotion-pet', order: 30, locale: 'emotion-pet', label: () => t('panel.title') }, Icon))
    ctx.slots.inject('shell.overlay', () => ctx.slots.register({ name: 'shell.overlay', id: 'emotion-pet.companion', order: 510, locale: 'emotion-pet' }, Watcher))
  } }
}
