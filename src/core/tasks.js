export function selectTask(tasks){
 const rank={waiting:0,error:1,happy:2,coding:3,thinking:4,idle:5}
 return tasks.filter(t=>t.mood!=='idle').slice().sort((a,b)=>(rank[a.mood]??9)-(rank[b.mood]??9))[0]||null
}
