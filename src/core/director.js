/** Local clock and successful interactions only. No task text or keyboard data. */
export function catRhythm(life={},now=Date.now()){
  const hour=new Date(now).getHours(),hours=life.hours||[]
  const peak=Math.max(0,...hours),favorite=peak>=3?hours.indexOf(peak):null
  const period=hour<6||hour>=22?'夜间':hour<11?'早晨':hour<14?'午间':hour<18?'下午':'晚间'
  const elapsed=life.lastTouch&&life.lastTouch<=now?now-life.lastTouch:null
  const feeling=elapsed!==null&&elapsed<600000?'满足':period==='夜间'?'困倦':
    elapsed!==null&&elapsed>=86400000?'想念':hour===favorite?'期待':period==='午间'?'慵懒':'好奇'
  return {period,feeling,favorite}
}
const quietEvents=[
  ['loaf','把爪子收好，陪你安静坐一会儿。'],
  ['tilt','刚刚那颗小星星，是不是眨眼了？'],
  ['stretch','伸个懒腰，准备打盹啦。']
]
const dayEvents=[
  ['lookL','窗边有一只蝴蝶，刚才飞过去了。'],
  ['pounce','看，我抓到了一小块阳光！'],
  ['tilt','刚刚好像听见了零食袋的声音。'],
  ['stretch','陪你伸个懒腰。']
]
export function idleMoment(life,now,random,pack){
  const {period,feeling}=catRhythm(life,now)
  const special={
    '满足':['loaf','刚才玩得好开心，陪你坐一会儿。'],
    '想念':['tilt','好久没一起玩了，今天也陪着你。'],
    '期待':['lookL','到了我们常一起玩的时间啦。'],
    '慵懒':['stretch','午后适合伸个懒腰。']
  }[feeling]
  const choices=period==='夜间'?[...quietEvents]:[...dayEvents]
  if(period!=='夜间'){
    for(const moment of pack?.moments||[])choices.push([moment.action,moment.caption])
    if(period==='早晨')choices.push(['stretch','早呀，先活动一下爪子。'])
    if(life.habits?.play>=3)choices.push(['pounce','要不要陪我玩一小会儿球？'])
    if(life.habits?.pet>=5)choices.push(['tilt','我记得你喜欢这样摸摸。'])
  }
  if(special&&random()<.5)return special
  return choices[Math.floor(random()*choices.length)]
}
export function createIdleDirector(random=Math.random) {
  let next=null,current=null,last=''
  return {
    observe({mood,enabled,habits={},life={habits},pack,reduced=false},now=Date.now()) {
      if(!enabled||reduced||mood!=='idle'){current=null;next=now+60000;return null}
      if(next===null){next=now+60000;return null}
      if(current?.until>now)return current
      if(now<next)return null
      let [action,caption]=idleMoment(life,now,random,pack)
      if(caption===last)[action,caption]=idleMoment(life,now,random,pack)
      last=caption
      current={action,caption,id:'idle:'+now,until:now+5000}
      next=now+120000+Math.floor(random()*120000)
      return current
    },
    reset(){next=null;current=null;last=''},
  }
}
