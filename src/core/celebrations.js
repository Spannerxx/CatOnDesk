import {earnedXP,earnedPoints,METRICS} from './progression.js'
/** Observe live transitions only. No extra rewards, historical replay, or dependency on unread flags. */
export function createCompletionTracker(){
 const entries=new Map();let connected=false
 const metrics=m=>Object.fromEntries(METRICS.map(k=>[k,Math.max(0,Number(m?.[k])||0)]))
 return {observe(summary,now=Date.now()){
  if(['offline','loading'].includes(summary.mood)){connected=false;entries.clear();return []}
  const views=new Map(summary.snapshots||[]),events=[]
  for(const task of summary.tasks||[]){
   const current=metrics(views.get(task.id)),old=entries.get(task.id)
   const active=['coding','thinking','waiting'].includes(task.mood)
   const base=active&&!old?.active?(old?.metrics||current):(old?.base||current)
   const completed=active?(old?.completed??current.turns):Math.max(old?.completed||0,current.turns)
   // Status and projection travel independently: allow the final counters to arrive later.
   let pendingUntil=active?0:old?.active?now+15000:old?.pendingUntil||0
   if(task.completionFailed||task.mood==='error')pendingUntil=0
   if(connected&&!active&&pendingUntil>=now&&current.turns>(old?.completed??current.turns)&&!task.completionFailed&&!['error','offline'].includes(task.mood)){
    events.push({id:task.id+':'+current.turns,title:task.title,xp:Math.max(0,earnedXP(current)-earnedXP(base)),points:Math.max(0,earnedPoints(current)-earnedPoints(base)),until:now+5000})
    pendingUntil=0
   }
   entries.set(task.id,{metrics:current,base,completed,active,pendingUntil})
  }
  const ids=new Set((summary.tasks||[]).map(t=>t.id));for(const id of entries.keys())if(!ids.has(id))entries.delete(id)
  connected=true
  return events
 },reset(){entries.clear();connected=false}}
}
