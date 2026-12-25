import {usageDates,usageDuration,sumUsage,usageFields} from '../core/usage.js'

const usageLabels=['客户端活跃','宠物陪伴','AI 运行','专注','完成专注','Token','手工输入','工具调用','结束回合','成功回合','错误回合','宠物互动']
const usageValue=(row,key)=>key.endsWith('Ms')?usageDuration(row[key]):(row[key]||0).toLocaleString()
export function usageCsv(days,dates){
  const header=['日期',...usageFields.map((k,i)=>usageLabels[i]+(k.endsWith('Ms')?'（秒）':''))]
  const rows=dates.map(date=>[date,...usageFields.map(k=>(days[date]?.[k]||0)/(k.endsWith('Ms')?1000:1))])
  return '\uFEFF'+[header,...rows].map(values=>values.join(',')).join('\r\n')
}
function downloadUsage(days,dates){
  const url=URL.createObjectURL(new Blob([usageCsv(days,dates)],{type:'text/csv;charset=utf-8'}))
  const link=document.createElement('a')
  link.download='CatOnDesk-'+dates[0]+'_'+dates.at(-1)+'.csv'
  link.href=url;link.click()
  setTimeout(()=>URL.revokeObjectURL(url),2000)
}
export function createUsagePanel(React,h){
  function Calendar({days,today,metric,select,selected}){
    const year=Number(selected.slice(0,4)),first=year+'-01-01',last=year+'-12-31'
    const dates=usageDates(last,new Date(year,1,29).getMonth()===1?366:365)
    const offset=(new Date(first+'T12:00:00').getDay()+6)%7
    const colors=['#89999528','#b8dfd0','#75c7ac','#339d84','#156b60']
    const columns=Math.ceil((dates.length+offset)/7)
    return h('div',{className:'ep-calendar',style:{gridTemplateColumns:'repeat('+columns+', minmax(10px,1fr))'}},
      ...dates.map((date,i)=>{
        const value=days[date]?.[metric]||0
        const level=value===0?0:value<1800000?1:value<3600000?2:value<10800000?3:4
        const label=date+' · '+usageDuration(value)
        const pos=i+offset
        return h('button',{type:'button',key:date,title:label,'aria-label':label,disabled:date>today,'aria-pressed':date===selected,
          style:{gridColumn:Math.floor(pos/7)+1,gridRow:pos%7+1,background:date>today?'transparent':colors[level]},
          onClick:()=>select(date)})
      }))
  }
  const Heatmap=React.memo?React.memo(Calendar):Calendar
  return function UsagePanel({profile,transport,setPref,focus}){
    const [report,setReport]=React.useState(null),[problem,setProblem]=React.useState('')
    const [selected,setSelected]=React.useState(''),[period,setPeriod]=React.useState('day'),[metric,setMetric]=React.useState('clientMs')
    const [minutes,setMinutes]=React.useState(String(profile.prefs.focusMinutes)),[rest,setRest]=React.useState(String(profile.prefs.breakMinutes))
    React.useEffect(()=>{
      let stopped=false,pending=false
      async function load(){
        if(pending)return
        pending=true
        try{const data=await transport('usage-report',{});if(!stopped){setReport(data);setProblem('')}}
        catch{if(!stopped)setProblem('暂时无法读取统计，正在重试。')}
        finally{pending=false}
      }
      void load()
      const timer=setInterval(load,5000)
      return ()=>{stopped=true;clearInterval(timer)}
    },[])
    const selectDay=React.useCallback(date=>{setSelected(date);setPeriod('day')},[])
    if(!report)return h('p',{role:'status'},problem||'正在读取统计…')
    const {days,today}=report,end=selected||today
    const periodStart=period==='year'?end.slice(0,4)+'-01-01':period==='month'?end.slice(0,7)+'-01':null
    const dates=periodStart?usageDates(end,366).filter(date=>date>=periodStart):usageDates(end,period==='week'?7:1)
    const row=sumUsage(dates.map(d=>days[d]))
    const recent=usageDates(end,7),peak=Math.max(60000,...recent.map(d=>days[d]?.[metric]||0))
    const rate=row.turns?Math.round(100*row.completed/row.turns)+'%':'—'
    const click=(text,fn,props={})=>h('button',{type:'button',onClick:fn,...props},text)
    const timeInput=(label,value,set,min,max)=>h('label',null,label,' ',h('input',{type:'number',min,max,value,onChange:e=>set(e.target.value)}),' 分钟')
    const valid=(n,min,max)=>n!==''&&Number.isInteger(Number(n))&&Number(n)>=min&&Number(n)<=max
    const ready=valid(minutes,1,120)&&valid(rest,0,60)
    return h('div',{className:'ep-usage'},
      h('div',{className:'ep-row'},h('h2',null,'使用统计'),...Object.entries({day:'单日',week:'近七天',month:'月累计',year:'年累计'}).map(([id,label])=>click(label,()=>setPeriod(id),{key:id,'aria-pressed':period===id})),
        h('input',{type:'date','aria-label':'报告截止日期',value:end,max:today,onChange:e=>{const date=e.target.value;if(date&&date<=today&&date>='1970-01-01')setSelected(date)}}),
        click('今天',()=>{setSelected('');setPeriod('day')}),click('导出 CSV',()=>downloadUsage(days,dates))),
      h('p',{className:'ep-muted',role:'status'},problem||[dates[0],...(dates.length>1?[end]:[])].join(' 至 ')+' · '+(profile.prefs.trackUsage?'每 5 秒刷新':'已暂停记录')),
      h('div',{className:'ep-stats'},...usageFields.slice(0,4).map((key,i)=>{
        return h('button',{key,type:'button','aria-pressed':metric===key,onClick:()=>setMetric(key)},usageLabels[i],h('strong',null,usageValue(row,key)))
      })),
      h('h3',null,'工作报告'),
      h('p',null,'共结束 '+row.turns+' 个回合，成功 '+row.completed+' 个，出错 '+row.errors+' 个，成功率 '+rate+'。累计完成 '+row.focusCount+' 次专注，与猫咪互动 '+row.interactions+' 次。'),
      h('div',{className:'ep-row'},...['tokens','inputs','calls'].map(key=>h('span',{key,className:'ep-chip'},usageLabels[usageFields.indexOf(key)]+' '+usageValue(row,key)))),
      h('h3',null,usageLabels[usageFields.indexOf(metric)]+' · 近七天'),
      ...recent.map(date=>h('div',{key:date,className:'ep-trend'},h('span',null,date.slice(5)),h('div',{className:'ep-bar'},h('i',{style:{width:(days[date]?.[metric]||0)/peak*100+'%'}})),h('span',null,usageValue(days[date]||{},metric)))),
      h('h3',null,end.slice(0,4)+' 年 · '+usageLabels[usageFields.indexOf(metric)]),
      h('div',{className:'ep-calendar-scroll'},h(Heatmap,{days,metric,today,selected:end,select:selectDay})),
      h('p',{className:'ep-muted'},'从周一到周日纵向排列。颜色越深，时长越长。点击方格查看当日数据。'),
      h('h3',null,'专注与休息'),
      h('div',{className:'ep-row'},timeInput('专注',minutes,setMinutes,1,120),timeInput('休息',rest,setRest,0,60),
        click('保存时长',()=>setPref('focusMinutes',Number(minutes),{breakMinutes:Number(rest)}),{disabled:!ready}),focus),
      h('p',{className:'ep-muted'},ready?'设置在下一次专注时生效，休息设为 0 可关闭提醒。':'专注可设 1–120 分钟，休息可设 0–60 分钟，请使用整数。'),
      h('label',null,h('input',{type:'checkbox',checked:profile.prefs.trackUsage,onChange:e=>setPref('trackUsage',e.target.checked)}),' 记录每日使用统计'),
      h('p',{className:'ep-muted'},'按宿主本地日期统计，从启用当天开始。客户端仅计算前台活跃时间，桌宠显示时计入陪伴，贴边也算。闲置 5 分钟暂停。并行任务只计算一份 AI 运行时间，等待确认除外。专注仅累计活跃或有桌宠陪伴的时段。空白日期表示未记录到活动。'))
  }
}

// Report state only. No keystrokes, text, pointer positions or client clock
// values are sent to the ledger. Focus/visibility transitions close intervals.
export function watchPresence(read,send,win=window,doc=document,clock=Date.now){
  const id=globalThis.crypto.randomUUID()
  let lastInput=clock(),wasIdle=false,away=false,disposed=false
  const listeners=[]
  function on(target,event,fn){
    target.addEventListener(event,fn,{passive:true,capture:true})
    listeners.push(()=>target.removeEventListener(event,fn,true))
  }
  function pulse(){
    const state=read(),now=clock()
    wasIdle=now-lastInput>=300000||now<lastInput
    const visible=!away&&!doc.hidden&&!wasIdle
    send({id,client:visible&&doc.hasFocus(),pet:!away&&(state.native?state.present:visible&&state.visible),agent:!away&&state.running})
  }
  function activity(){
    lastInput=clock()
    if(wasIdle)pulse()
  }
  for(const name of ['pointerdown','pointermove','keydown','wheel','touchstart'])on(win,name,activity)
  on(win,'focus',event=>{if(event.target===win){lastInput=clock();pulse()}})
  on(win,'blur',event=>{if(event.target===win)pulse()})
  on(doc,'visibilitychange',()=>{if(!doc.hidden)lastInput=clock();pulse()})
  on(win,'pagehide',()=>{away=true;pulse()})
  on(win,'pageshow',()=>{away=false;lastInput=clock();pulse()})
  pulse()
  const timer=win.setInterval(pulse,5000)
  return ()=>{if(disposed)return;disposed=true;away=true;pulse();win.clearInterval(timer);listeners.forEach(off=>off())}
}
