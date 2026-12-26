import {currentPack} from './packs.js'
import {SKINS} from './catalog.js'

export const GIFTS = [
  {id:'leaf',name:'窗边小叶子',color:'#9fb995'},
  {id:'yarn',name:'暖橘毛线球',color:'#d7a375'},
  {id:'feather',name:'薰衣草羽毛',color:'#c4b5d7'},
  {id:'shell',name:'奶油小贝壳',color:'#e2c7ba'},
  {id:'star',name:'小星星纪念牌',color:'#d6bc7c'},
  {id:'bell',name:'银色小铃铛',color:'#b9c9cc'},
]
export const HOME_SLOTS=['left','right','shelf']
export const LIFE_ACTIONS=['journal-pin','home-place','life-settings','coat-save','coat-select','coat-delete','project-create','project-bind','project-finish']
const HABITS=['pet','feed','play','dance']
const count=value=>Number.isSafeInteger(value)?Math.max(0,value):0
const stamp=value=>Math.min(count(value),8640000000000000)
const clean=(value,max=120)=>typeof value==='string'?value.replace(/[\u0000-\u001f]/g,'').trim().slice(0,max):''
const list=value=>Array.isArray(value)?value:[]
const entries=value=>value&&typeof value==='object'&&!Array.isArray(value)?Object.entries(value):[]
const giftType=id=>GIFTS.some(g=>g.id===id)
const idOf=id=>typeof id==='string'&&/^[a-zA-Z0-9_.:-]{1,250}$/.test(id)&&!['constructor','prototype','__proto__'].includes(id)
const dedup=rows=>[...new Map(rows.map(row=>[row.id,row])).values()]
function trimJournal(rows) {
  const sorted=dedup(rows).sort((a,b)=>a.at-b.at)
  const pinned=sorted.filter(e=>e.pinned).slice(-50)
  return [...pinned,...sorted.filter(e=>!e.pinned).slice(-(200-pinned.length))].sort((a,b)=>a.at-b.at)
}

export const normalizeHabits=value=>Object.fromEntries(HABITS.map(id=>[id,Math.min(10000,count(value?.[id]))]))
export function normalizeAppearance(value) {
  if(!SKINS.some(s=>s.id===value?.baseSkin))return null
  const colors=Object.fromEntries(['fur','eye','eye2'].filter(key=>typeof value.colors?.[key]==='string'&&/^#[\da-f]{6}$/i.test(value.colors[key])).map(key=>[key,value.colors[key].toLowerCase()]))
  return Object.keys(colors).length?{baseSkin:value.baseSkin,colors}:null
}
export function normalizeHomeItems(value) {
  const seenSlots=new Set(),seenTypes=new Set()
  return list(value).slice(0,12).filter(row=>{
    if(!HOME_SLOTS.includes(row?.slot)||!giftType(row.type)||seenSlots.has(row.slot)||seenTypes.has(row.type))return false
    seenSlots.add(row.slot)
    seenTypes.add(row.type)
    return true
  }).map(({slot,type})=>({slot,type}))
}
export function normalizeGiftNotice(value,now=Date.now()) {
  const at=stamp(value?.at)
  return giftType(value?.type)&&idOf(value.id)&&at>0&&at<=now&&now-at<12000?{id:value.id,type:value.type,at}:null
}
export function newLife() {
  return {hours:Array(24).fill(0),lastTouch:0,startedAt:0,habits:normalizeHabits(),journal:[],seen:{},levelMilestone:0,completed:0,gifts:[],ownedGifts:[],giftDay:'',giftToday:0,home:{left:null,right:null,shelf:null},autonomy:true,coats:[],selectedCoat:null,projects:[],bindings:{}}
}
export function normalizeLife(value) {
  const s=newLife(),v=value||{}
  s.hours=s.hours.map((_,i)=>Math.min(10000,count(v.hours?.[i])))
  s.lastTouch=stamp(v.lastTouch)
  s.startedAt=stamp(v.startedAt)
  for(const key of ['completed','levelMilestone'])s[key]=count(v[key])
  s.giftDay=typeof v.giftDay==='string'&&/^\d{4}-\d\d-\d\d$/.test(v.giftDay)?v.giftDay:''
  s.giftToday=Math.min(3,count(v.giftToday))
  s.habits=normalizeHabits(v.habits)
  s.autonomy=v.autonomy!==false
  s.seen=Object.fromEntries(entries(v.seen).filter(([id])=>idOf(id)).slice(-2000).map(([id,row])=>[id,{completed:count(row?.completed),errors:count(row?.errors),needsRecovery:row?.needsRecovery===true,seq:count(row?.seq)}]))
  s.journal=trimJournal(list(v.journal).filter(x=>idOf(x?.id)).map(x=>({id:x.id,kind:clean(x.kind,24),title:clean(x.title),at:stamp(x.at),pinned:x.pinned===true})))
  s.gifts=dedup(list(v.gifts).filter(x=>idOf(x?.id)&&giftType(x.type)).map(x=>({id:x.id,type:x.type,at:stamp(x.at)}))).sort((a,b)=>a.at-b.at).slice(-240)
  s.ownedGifts=GIFTS.filter(g=>s.gifts.some(x=>x.type===g.id)||list(v.ownedGifts).includes(g.id)).map(g=>g.id)
  for(const {slot,type} of normalizeHomeItems(HOME_SLOTS.map(slot=>({slot,type:v.home?.[slot]}))))if(s.ownedGifts.includes(type))s.home[slot]=type
  s.coats=dedup(list(v.coats).flatMap(row=>{
    const appearance=normalizeAppearance(row)
    return appearance&&idOf(row.id)?[{id:row.id,name:clean(row.name,24)||'我的猫',...appearance}]:[]
  })).slice(-12)
  s.selectedCoat=s.coats.some(coat=>coat.id===v.selectedCoat)?v.selectedCoat:null
  s.projects=dedup(list(v.projects).filter(row=>idOf(row?.id)).map(row=>({id:row.id,title:clean(row.title,60)||'共同项目',completed:count(row.completed),finishedAt:stamp(row.finishedAt)}))).slice(-20)
  s.bindings=Object.fromEntries(entries(v.bindings).filter(([id,pid])=>idOf(id)&&s.projects.some(p=>p.id===pid&&!p.finishedAt)).slice(-2000))
  return s
}
function remember(state,id,kind,title,now) {
  if(!state.journal.some(row=>row.id===id))state.journal=trimJournal([...state.journal,{id,kind,title,at:now,pinned:false}])
}
function begin(state,now) {
  if(state.startedAt)return
  state.startedAt=now
  remember(state,'welcome','milestone','从今天开始，留下我们的共同回忆',now)
}
function give(state,id,type,now) {
  if(state.gifts.some(row=>row.id===id))return
  state.gifts=[...state.gifts,{id,type,at:now}].slice(-240)
  if(!state.ownedGifts.includes(type))state.ownedGifts.push(type)
  remember(state,'gift:'+id,'gift','收到'+GIFTS.find(g=>g.id===type).name,now)
}
function giftFor(id) {
  let index=0
  for(const char of id)index=(index*31+char.charCodeAt(0))%65521
  return GIFTS[index%GIFTS.length].id
}
export function observeLife(profile,snapshots,now,level,liveTurn=null,priorSessions=null) {
  const state=normalizeLife(profile.life)
  let changed=!state.startedAt
  begin(state,now)
  for(const [id,view] of snapshots) {
    if(!idOf(id)||!Number.isSafeInteger(view?.completed)||!Number.isSafeInteger(view?.errors))continue
    const completed=count(view.completed),errors=count(view.errors),seq=count(view.eventSeq)
    const stored=Object.hasOwn(state.seen,id)?state.seen[id]:null
    if(stored&&stored.completed>=completed&&stored.errors>=errors)continue
    const priorTurns=priorSessions&&Object.hasOwn(priorSessions,id)?priorSessions[id].turns:undefined
    const isNewLiveTurn=Number.isSafeInteger(view.turns)&&(view.turns>(priorTurns||0))
    const old=stored??{completed:Math.max(0,completed-(isNewLiveTurn&&liveTurn==='completed'?1:0)),errors:Math.max(0,errors-(isNewLiveTurn&&liveTurn==='error'?1:0))}
    const successes=Math.max(0,completed-old.completed),failures=Math.max(0,errors-old.errors)
    state.seen[id]={completed:Math.max(completed,old.completed),errors:Math.max(errors,old.errors),needsRecovery:!successes&&Boolean(failures||old.needsRecovery),seq:Math.max(seq,old.seq||0)}
    changed=true
    if(!successes)continue
    state.completed+=successes
    if(state.completed===successes)remember(state,'first-task','milestone','第一次共同完成任务',now)
    const project=state.projects.find(row=>row.id===state.bindings[id]&&!row.finishedAt)
    if(project)project.completed+=successes
    const event='task:'+id+':'+completed
    remember(state,event,'task',successes>1?'一起完成了 '+successes+' 轮任务':'又一起完成了一轮任务',now)
    if(old.needsRecovery||failures)remember(state,'recover:'+id+':'+completed,'recovery','遇到问题后，我们又向前走了一步',now)
    const day=new Date(now).toISOString().slice(0,10)
    if(day>state.giftDay){state.giftDay=day;state.giftToday=0}
    if(day===state.giftDay&&state.giftToday<3){
      give(state,event,giftFor(event),now)
      state.giftToday++
    }
  }
  const milestone=Math.floor(level/10)*10
  if(milestone>state.levelMilestone){
    state.levelMilestone=milestone
    remember(state,'level:'+milestone,'milestone','一起长到 Lv.'+milestone,now)
    changed=true
  }
  return changed?{...profile,life:normalizeLife(state)}:profile
}
export function trainLife(profile,id,now) {
  const state=normalizeLife(profile.life)
  if(!HABITS.includes(id))return profile
  begin(state,now)
  if(profile.prefs?.trackUsage!==false){
    state.hours[new Date(now).getHours()]++
    state.lastTouch=now
  }
  const n=++state.habits[id]
  if([1,5,20,50].includes(n))remember(state,'habit:'+id+':'+n,'habit',({pet:'一起摸摸',feed:'一起开饭',play:'一起玩耍',dance:'一起庆祝'})[id]+' · 第 '+n+' 次',now)
  return {...profile,life:normalizeLife(state)}
}
export function manageLife(profile,action,payload,now) {
  const state=normalizeLife(profile.life),fail=error=>({profile,error})
  begin(state,now)
  switch(action) {
    case 'journal-pin': {
      const entry=state.journal.find(row=>row.id===payload.id)
      if(!entry||typeof payload.pinned!=='boolean')return fail('invalid')
      if(payload.pinned&&!entry.pinned&&state.journal.filter(row=>row.pinned).length>=50)return fail('capacity')
      entry.pinned=payload.pinned
      break
    }
    case 'home-place': {
      const {slot,type}=payload
      if(!HOME_SLOTS.includes(slot))return fail('invalid')
      if(type!==null&&!state.ownedGifts.includes(type))return fail('locked')
      for(const old of HOME_SLOTS)if(state.home[old]===type)state.home[old]=null
      state.home[slot]=type
      break
    }
    case 'life-settings':
      if(typeof payload.autonomy!=='boolean')return fail('invalid')
      state.autonomy=payload.autonomy
      break
    case 'coat-save': {
      const appearance=normalizeAppearance(payload),name=clean(payload.name,24)
      if(!appearance||!name||!idOf(payload.id))return fail('invalid')
      if(!profile.owned.includes(appearance.baseSkin))return fail('locked')
      if(state.coats.length>=12&&!state.coats.some(row=>row.id===payload.id))return fail('capacity')
      state.coats=[...state.coats.filter(row=>row.id!==payload.id),{id:payload.id,name,...appearance}]
      state.selectedCoat=payload.id
      profile={...profile,skin:appearance.baseSkin}
      break
    }
    case 'coat-select': {
      if(payload.id===null){state.selectedCoat=null;break}
      const coat=state.coats.find(row=>row.id===payload.id)
      if(!coat||!profile.owned.includes(coat.baseSkin))return fail('locked')
      state.selectedCoat=coat.id
      profile={...profile,skin:coat.baseSkin}
      break
    }
    case 'coat-delete':
      state.coats=state.coats.filter(row=>row.id!==payload.id)
      if(state.selectedCoat===payload.id)state.selectedCoat=null
      break
    case 'project-create': {
      const title=clean(payload.title,60)
      if(!idOf(payload.id)||!title)return fail('invalid')
      if(state.projects.some(row=>row.id===payload.id))return fail('exists')
      if(state.projects.length>=20)return fail('capacity')
      state.projects.push({id:payload.id,title,completed:0,finishedAt:0})
      break
    }
    case 'project-bind':
      if(!idOf(payload.sessionId))return fail('invalid')
      if(payload.projectId===null){delete state.bindings[payload.sessionId];break}
      if(!state.projects.some(row=>row.id===payload.projectId&&!row.finishedAt))return fail('invalid')
      state.bindings[payload.sessionId]=payload.projectId
      break
    case 'project-finish': {
      const project=state.projects.find(row=>row.id===payload.id)
      if(!project)return fail('invalid')
      if(!project.completed)return fail('empty-project')
      if(!project.finishedAt){
        project.finishedAt=now
        remember(state,'project:'+project.id,'project','共同完成项目 · '+project.title,now)
        give(state,'project:'+project.id,'star',now)
      }
      break
    }
    default:return fail('invalid')
  }
  return {profile:{...profile,life:normalizeLife(state)}}
}
export function mergeLife(current,backup) {
  const a=normalizeLife(current),b=normalizeLife(backup)
  const seen={...b.seen}
  for(const [id,row] of Object.entries(a.seen)){
    const old=seen[id]
    seen[id]={...(!old||row.seq>=old.seq?row:old),completed:Math.max(row.completed,old?.completed||0),errors:Math.max(row.errors,old?.errors||0)}
  }
  const projects=new Map(b.projects.map(p=>[p.id,p]))
  for(const project of a.projects){
    const old=projects.get(project.id)
    projects.set(project.id,old?{...project,completed:Math.max(project.completed,old.completed),finishedAt:Math.max(project.finishedAt,old.finishedAt)}:project)
  }
  const giftDay=a.giftDay>b.giftDay?a.giftDay:b.giftDay
  return normalizeLife({
    ...(a.startedAt?a:b),seen,giftDay,
    giftToday:Math.max(a.giftDay===giftDay?a.giftToday:0,b.giftDay===giftDay?b.giftToday:0),
    completed:Math.max(a.completed,b.completed),levelMilestone:Math.max(a.levelMilestone,b.levelMilestone),
    hours:a.hours.map((n,i)=>Math.max(n,b.hours[i])),lastTouch:Math.max(a.lastTouch,b.lastTouch),
    habits:Object.fromEntries(HABITS.map(key=>[key,Math.max(a.habits[key],b.habits[key])])),
    journal:dedup([...b.journal,...a.journal]),gifts:dedup([...b.gifts,...a.gifts]),
    ownedGifts:[...new Set([...a.ownedGifts,...b.ownedGifts])],
    coats:dedup([...b.coats,...a.coats]),projects:[...projects.values()],bindings:{...b.bindings,...a.bindings},
  })
}
export function lifeView(profile,now=Date.now()) {
  const state=profile.life||newLife()
  const pack=currentPack(profile)
  const coat=state.coats.find(row=>row.id===state.selectedCoat&&row.baseSkin===profile.skin)
  return {
    habits:normalizeHabits(state.habits),autonomy:state.autonomy,
    homeItems:HOME_SLOTS.filter(slot=>state.home[slot]).map(slot=>({slot,type:state.home[slot]})),
    appearance:pack?{baseSkin:profile.skin,colors:pack.colors}:coat?normalizeAppearance(coat):null,giftNotice:normalizeGiftNotice(state.gifts.at(-1),now),
  }
}
