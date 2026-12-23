/** Presentation only. Never changes rewards or overrides a task state. */
export function createIdleDirector() {
  let next=null,index=0,current=null
  return {
    observe({mood,enabled,habits={},reduced=false},now=Date.now()) {
      if(!enabled||reduced||mood!=='idle'){current=null;next=now+60000;return null}
      if(next===null){next=now+60000;return null}
      if(current?.until>now)return current
      if(now<next)return null
      const choices=[['stretch','陪你伸个懒腰。'],['loaf','我在这里，慢慢来。'],['lookL','今天也想陪你做点有趣的事。']]
      if(habits.play>=3)choices.push(['pounce','要不要陪我玩一小会儿球？'])
      if(habits.pet>=5)choices.push(['tilt','我记得你喜欢这样摸摸。'])
      const [action,caption]=choices[index++%choices.length]
      current={action,caption,id:'idle:'+now,until:now+5000}
      next=now+120000
      return current
    },
    reset(){next=null;current=null},
  }
}
