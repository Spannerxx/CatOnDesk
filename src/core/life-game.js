export function normalizeGame(value) {
  if(!value||typeof value.id!=='string'||![value.createdAt,value.deadline,value.lastHit].every(Number.isSafeInteger)||value.deadline!==value.createdAt+30000||!Number.isInteger(value.target)||value.target<0||value.target>8)return null
  const round=Math.max(0,Math.min(5,Math.floor(value.round)||0))
  return {id:value.id.slice(0,100),createdAt:value.createdAt,deadline:value.deadline,lastHit:value.lastHit,round,target:value.target,finished:value.finished===true||round===5,rewarded:value.rewarded===true}
}

export function startGame(previous,now,random,id) {
  if(previous&&!previous.finished&&now<=previous.deadline)return {game:previous}
  if(previous&&now<previous.createdAt+120000)return {game:previous,error:'cooldown'}
  return {game:{id,createdAt:now,deadline:now+30000,lastHit:now,round:0,target:Math.floor(random()*9),finished:false,rewarded:false}}
}

export function hitGame(game,payload,now,random) {
  if(!game||game.id!==payload.id||game.finished)return {game,error:'invalid'}
  if(now>game.deadline)return {game:{...game,finished:true},error:'expired'}
  if(payload.round!==game.round)return {game,error:'stale'}
  if(now-game.lastHit<180)return {game,error:'too-fast'}
  if(payload.target!==game.target)return {game,error:'miss'}
  const round=game.round+1
  const target=(game.target+1+Math.floor(random()*8))%9
  return {game:{...game,round,target,lastHit:now,finished:round===5},won:round===5}
}
