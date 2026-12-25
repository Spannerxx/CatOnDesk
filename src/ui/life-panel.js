import {catRhythm} from '../core/director.js'
import {GIFTS,HOME_SLOTS} from '../core/life.js'
import {SKINS} from '../core/catalog.js'
import {totals} from '../core/progression.js'

export function createLifePanel(React,h) {
  const tabs=[['diary','陪伴日记'],['home','礼物与小窝'],['game','逗猫球'],['coats','我的猫咪'],['projects','共同项目']]
  const slots={left:'左边',right:'右边',shelf:'展示位'}
  const errors={invalid:'操作无效',locked:'尚未解锁',capacity:'数量已达到上限',exists:'已经存在',cooldown:'玩耍或逗猫球正在冷却，请稍后再开始',expired:'这局已结束',stale:'小球已换位置',miss:'差一点，找找小球', 'too-fast':'等小球停稳再点','empty-project':'先绑定会话并共同完成一轮任务'}
  const button=(label,fn,props={})=>h('button',{type:'button',onClick:fn,...props},label)
  const row=(...children)=>h('div',{className:'ep-row'},...children)
  function card(key,title,detail,...actions) {
    return h('article',{key,className:'ep-memory'},h('div',null,h('strong',null,title),h('small',null,detail)),row(...actions))
  }
  return function LifePanel({profile,command,tasks}) {
    const state=profile.life
    const [page,setPage]=React.useState('diary'),[pinnedOnly,setPinnedOnly]=React.useState(false)
    const [notice,setNotice]=React.useState(''),[game,setGame]=React.useState(null),[now,setNow]=React.useState(Date.now()),[pending,setPending]=React.useState(false)
    const busy=React.useRef(false),[gameReady,setGameReady]=React.useState(false)
    const [name,setName]=React.useState('我的猫'),[baseSkin,setBase]=React.useState(profile.skin)
    const [colors,setColors]=React.useState({fur:'#e5be8e',eye:'#719caa',eye2:'#bfa169'})
    const [projectName,setProjectName]=React.useState(''),[sessionId,setSessionId]=React.useState('')
    async function send(action,payload={}) {
      if(busy.current)return null
      busy.current=true
      setPending(true)
      try{
        const response=await command(action,payload)
        if(response.game!==undefined){setGame(response.game);setNow(Date.now())}
        setNotice(response.error?errors[response.error]||'这次操作未完成':'已保存')
        return response
      }catch(error){
        setNotice(error.message)
        return null
      }finally{
        busy.current=false
        setPending(false)
      }
    }
    React.useEffect(()=>{
      if(page!=='game')return
      let cancelled=false
      void command('game-state',{}).then(result=>{if(!cancelled)setGame(result.game)}).catch(error=>{if(!cancelled)setNotice(error.message)}).finally(()=>{if(!cancelled)setGameReady(true)})
      const timer=setInterval(()=>setNow(Date.now()),250)
      return ()=>{cancelled=true;clearInterval(timer)}
    },[page])
    const remaining=game?Math.max(0,Math.ceil((game.deadline-now)/1000)):0
    const playable=game&&!game.finished&&remaining>0
    let content
    if(page==='diary'){
      const rhythm=catRhythm(state)
      const entries=state.journal.filter(entry=>!pinnedOnly||entry.pinned).slice().reverse()
      content=h('div',null,
        card('rhythm',rhythm.period+' · '+rhythm.feeling,
          (rhythm.favorite===null?'互动几次后会记住常见时段':'最常一起玩在 '+rhythm.favorite+' 点左右')+
          (profile.prefs.trackUsage?'':' · 已暂停记录互动时间')),
        button(pinnedOnly?'查看全部':'只看收藏',()=>setPinnedOnly(!pinnedOnly)),
        !entries.length&&h('p',null,pinnedOnly?'还没有收藏的回忆。':'从一次互动或完成一轮任务开始。'),
        ...entries.map(entry=>card(entry.id,entry.title,new Date(entry.at).toLocaleString('zh-CN'),
          button(entry.pinned?'★ 已收藏':'☆ 收藏',()=>send('journal-pin',{id:entry.id,pinned:!entry.pinned}),{disabled:pending}))))
    }else if(page==='home'){
      content=h('div',null,h('p',null,'新完成任务每天最多带来三件礼物。收到后可以摆在猫咪身边。'),
        row(...HOME_SLOTS.map(slot=>h('div',{key:slot},
          h('strong',null,slots[slot]+' · '+(GIFTS.find(g=>g.id===state.home[slot])?.name||'空着')),
          button('收起来',()=>send('home-place',{slot,type:null}),{disabled:pending||!state.home[slot]})))),
        h('div',{className:'ep-skins'},...GIFTS.map(gift=>h('article',{className:'ep-skin',key:gift.id},
          h('span',{className:'ep-life-swatch',style:{background:gift.color}},'✦'),
          h('strong',null,gift.name),h('p',null,state.ownedGifts.includes(gift.id)?'已收藏':'等待相遇'),
          ...HOME_SLOTS.map(slot=>button('放到'+slots[slot],()=>send('home-place',{slot,type:gift.id}),
            {key:slot,disabled:pending||!state.ownedGifts.includes(gift.id)||state.home[slot]===gift.id}))))),
        h('label',null,h('input',{type:'checkbox',checked:state.autonomy,onChange:e=>send('life-settings',{autonomy:e.target.checked})}),' 空闲时主动邀请'))
    }else if(page==='game'){
      content=h('div',null,h('p',null,'30 秒内接住 5 次小球。完成后按玩耍冷却结算。'),
        button('开始逗猫球',()=>send('game-start'),{disabled:!gameReady||pending||playable||totals(profile).level<4}),
        totals(profile).level<4&&h('p',null,'Lv.4 解锁'),
        game&&h('p',{role:'status'},game.finished?(game.rewarded?'完成啦，玩耍成长已保存。':'这局已结束。'):remaining?'已接住 '+game.round+' / 5 · '+remaining+' 秒':'时间到了。'),
        h('div',{className:'ep-toy-board'},...Array.from({length:9},(_,target)=>button(playable&&game.target===target?'●':'',
          ()=>send('game-hit',{id:game.id,round:game.round,target}),
          {key:target,'aria-label':'小球位置 '+(target+1),'data-ball':playable&&game.target===target,disabled:!gameReady||pending||!playable}))))
    }else if(page==='coats'){
      content=h('div',null,
        row(h('label',null,'名字 ',h('input',{value:name,maxLength:24,onChange:e=>setName(e.target.value)})),
          h('label',null,'基础毛色 ',h('select',{value:baseSkin,onChange:e=>setBase(e.target.value)},...SKINS.filter(s=>profile.owned.includes(s.id)).map(s=>h('option',{key:s.id,value:s.id},s.name))))),
        row(...[['fur','毛色'],['eye','左眼'],['eye2','右眼']].map(([key,label])=>h('label',{key},label+' ',h('input',{type:'color',value:colors[key],onChange:e=>setColors({...colors,[key]:e.target.value})})))),
        row(button('保存并使用',()=>send('coat-save',{id:'coat:'+globalThis.crypto.randomUUID(),name,baseSkin,colors}),{disabled:pending||!name.trim()||state.coats.length>=12}),
          button('恢复基础毛色',()=>send('coat-select',{id:null}),{disabled:pending||!state.selectedCoat})),
        ...state.coats.map(coat=>card(coat.id,coat.name,SKINS.find(s=>s.id===coat.baseSkin)?.name,
          button(state.selectedCoat===coat.id?'正在陪伴':'选择',()=>send('coat-select',{id:coat.id}),{disabled:pending||state.selectedCoat===coat.id}),
          button('移除',()=>send('coat-delete',{id:coat.id}),{disabled:pending}))))
    }else{
      content=h('div',null,
        row(h('input',{'aria-label':'项目名称',placeholder:'项目名称',value:projectName,maxLength:60,onChange:e=>setProjectName(e.target.value)}),
          button('创建共同项目',async()=>{const result=await send('project-create',{id:'project:'+globalThis.crypto.randomUUID(),title:projectName});if(result&&!result.error)setProjectName('')},{disabled:pending||!projectName.trim()||state.projects.length>=20})),
        h('label',null,'DSH 会话 ',h('select',{value:sessionId,onChange:e=>setSessionId(e.target.value)},h('option',{value:''},'选择会话'),
          ...tasks.map(task=>h('option',{key:task.id,value:task.id},task.title)))),
        ...state.projects.map(project=>card(project.id,project.title,project.completed+' 轮共同完成 · '+(project.finishedAt?'已留下纪念':'进行中'),
          button(state.bindings[sessionId]===project.id?'解除绑定':'绑定所选会话',()=>send('project-bind',{sessionId,projectId:state.bindings[sessionId]===project.id?null:project.id}),{disabled:pending||!sessionId||Boolean(project.finishedAt)}),
          button('结项并留下纪念',()=>send('project-finish',{id:project.id}),{disabled:pending||!project.completed||Boolean(project.finishedAt)}))))
    }
    return h('div',{className:'ep-life'},h('h2',null,'陪伴生活'),
      h('div',{className:'ep-life-counts'},...[['pet','摸摸'],['feed','开饭'],['play','玩耍'],['dance','庆祝']].map(([key,title])=>h('div',{key},h('strong',null,state.habits[key]),h('span',null,title)))),
      row(...tabs.map(([id,title])=>button(title,()=>{if(page!==id)setGameReady(false);setPage(id);setNotice('')},{key:id,'aria-pressed':page===id}))),
      h('p',{className:'ep-muted',role:'status'},notice),content)
  }
}
