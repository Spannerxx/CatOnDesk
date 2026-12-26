import {normalizeAppearance,normalizeHomeItems,normalizeHabits,normalizeGiftNotice} from '../src/core/life.js'
import { StringDecoder } from 'node:string_decoder'
import { createServer } from 'node:http'
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { SKINS } from '../src/core/catalog.js'
import { MOODS } from '../src/core/status.js'
import {companionView} from '../src/core/companion.js'
/** Loopback-only, ephemeral pairing key, bounded JSON and one manually offered in-memory draft. */
export function createBridge(onSnapshot, port = 19437,options={}) {
  const token = randomBytes(24).toString('hex'), pending = new Map()
  const instanceId=randomUUID()
  let next = 0, currentTask=null
  let draft=null,expiry
  function clearDraft(){clearTimeout(expiry);draft=null}
  function offer(file){
    if(draft)return false
    if(file!==null&&(!(file?.data instanceof Uint8Array)||!file.data.length||file.data.length>20*1024*1024||
      typeof file.name!=='string'||!file.name||file.name.length>255||/[\\/\x00-\x1f]/.test(file.name)))return false
    const meta={id:randomUUID(),name:file?.name||'',type:typeof file?.type==='string'?file.type.slice(0,100):''}
    draft={meta,data:file?.data}
    expiry=setTimeout(clearDraft,60000)
    return true
  }
  const server = createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
    res.setHeader('Cache-Control', 'no-store')
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return }
    const auth = Buffer.from(req.headers.authorization || ''), expected = Buffer.from('Bearer ' + token)
    if (auth.length !== expected.length || !timingSafeEqual(auth, expected)) { res.writeHead(401); res.end(); return }
    if(req.method==='POST'&&draft&&req.url==='/draft/'+draft.meta.id){
      res.setHeader('Content-Type','application/octet-stream')
      res.setHeader('X-Content-Type-Options','nosniff')
      res.end(draft.data)
      clearDraft()
      return
    }
    if(req.method==='GET'&&req.url==='/health'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ok:true,pid:process.pid,version:options.version,present:options.present?.()===true}));return}
    if(req.method==='POST'&&req.url==='/show'){
      if(!options.show){res.writeHead(503);res.end();return}
      try{options.show();res.writeHead(204);res.end()}catch{res.writeHead(503);res.end()}
      return
    }
    if(req.method==='GET'&&req.url==='/input'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(options.input?.()||{instanceId:'none',keys:0,status:'unavailable',enabled:false,pointer:null}));return}
    if (req.method !== 'POST' || !['/sync','/input-control'].includes(req.url)) { res.writeHead(404); res.end(); return }
    let body = '', bytes = 0
    const decoder=new StringDecoder('utf8')
    let oversized=false
    req.on('data', chunk => {if(oversized)return;bytes+=chunk.length;if(bytes>16384){oversized=true;res.writeHead(413);res.end();req.resume()}else body+=decoder.write(chunk)})
    req.on('error',()=>{if(!res.writableEnded){res.writeHead(400);res.end()}})
    req.on('end', () => {
      if (oversized) return
      body+=decoder.end()
      try {
        const v = JSON.parse(body)
        if(req.url==='/input-control'){
          if(typeof v?.enabled!=='boolean'||v.request!==undefined&&typeof v.request!=='boolean')throw Error('Invalid input control')
          if(!options.configureInput){res.writeHead(503);res.end();return}
          options.configureInput(v.enabled,v.request===true)
          res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ok:true}));return
        }
        if (!SKINS.some(s => s.id === v.skin) || !Object.hasOwn(MOODS,v.mood) || !Number.isSafeInteger(v.level) || v.level < 1 || v.level > 100) throw Error('invalid snapshot')
        for (const id of Array.isArray(v.ack) ? v.ack.slice(-100) : []) pending.delete(id)
        const task=v.task && typeof v.task.id==='string' && v.task.id.length<=256 && typeof v.task.title==='string' && Object.hasOwn(MOODS,v.task.mood) ? {id:v.task.id,title:v.task.title.slice(0,80),mood:v.task.mood}:null
        currentTask=task
        const celebration=v.prefs?.celebrations!==false&&typeof v.celebration?.id==='string'&&typeof v.celebration.title==='string'&&Number.isFinite(v.celebration.until)&&v.celebration.until>Date.now()?{id:v.celebration.id.slice(0,300),title:v.celebration.title.slice(0,80),xp:Number.isSafeInteger(v.celebration.xp)?Math.max(0,Math.min(10000000,v.celebration.xp)):0,points:Number.isSafeInteger(v.celebration.points)?Math.max(0,Math.min(10000000,v.celebration.points)):0,until:Math.min(Date.now()+5000,v.celebration.until)}:null
        const cue=v.mood==='idle'&&v.prefs?.idle!==false&&v.companion?.autonomy!==false&&typeof v.cue?.id==='string'&&['stretch','loaf','lookL','tilt','pounce'].includes(v.cue.action)&&Number.isFinite(v.cue.until)&&v.cue.until>Date.now()
          ?{id:v.cue.id.slice(0,100),action:v.cue.action,caption:typeof v.cue.caption==='string'?v.cue.caption.slice(0,100):'',until:Math.min(Date.now()+5000,v.cue.until)}:null
        const source=v.companion
        const companion={...companionView({companion:source},v.level),habits:normalizeHabits(source?.habits),homeItems:normalizeHomeItems(source?.homeItems),appearance:normalizeAppearance(source?.appearance),giftNotice:normalizeGiftNotice(source?.giftNotice),autonomy:source?.autonomy!==false}
        onSnapshot({ task,celebration,cue,companion, skin: v.skin, mood: v.mood, level: v.level, prefs:{followWindow:v.prefs?.followWindow===true,avoid:v.prefs?.avoid===true,hideFullscreen:v.prefs?.hideFullscreen===true,systemHints:v.prefs?.systemHints===true,reduced:v.prefs?.reduced===true,wander:v.prefs?.wander===true,chase:v.prefs?.chase===true,layout:['65','98','104'].includes(v.prefs?.layout)?v.prefs.layout:'65',keyboard:v.prefs?.keyboard!==false,mouse:v.prefs?.mouse!==false,idle:v.prefs?.idle!==false,celebrations:v.prefs?.celebrations!==false,top:v.prefs?.top!==false,passThrough:v.prefs?.passThrough===true,opacity:typeof v.prefs?.opacity==='number'&&Number.isFinite(v.prefs.opacity)?Math.max(.25,Math.min(1,v.prefs.opacity)):1}, at: Date.now() })
        res.setHeader('Content-Type','application/json'); res.end(JSON.stringify({ version:options.version,present:options.present?.()===true,draft:draft?.meta,actions: [...pending.values()] }))
      } catch { res.writeHead(400); res.end() }
    })
  })
  server.requestTimeout = 5000
  return { token, server, offer, listen: () => new Promise((resolve,reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', () => resolve(server.address().port)) }), queue(action) { if ((!['pet','feed','play','dance'].includes(action)&&!(action==='open-task'&&currentTask)) || pending.size >= 20) return; const id = instanceId+':'+String(++next); pending.set(id, { id, action,...(action==='open-task'?{sessionId:currentTask.id}:{}) }) }, close: () => new Promise(resolve => { clearDraft();server.closeAllConnections(); server.close(resolve) }) }
}
