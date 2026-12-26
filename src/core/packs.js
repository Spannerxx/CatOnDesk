import {SKINS} from './catalog.js'

// Declarative extension API. No paths, executable hooks or network dependencies.
export const PACK_SCHEMA='catondesk.pack/1'
export const PACK_ACTIONS=['loaf','stretch','lookL','tilt','pounce']
export const PACK_LIMIT=12
function packObject(value,keys){
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!keys.includes(k)))throw Error('存在无效或不支持的字段')
}
function packText(s,max){
  if(typeof s!=='string'||!s.trim()||s.length>max||/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(s))throw Error('文字为空、过长或含控制字符')
  return s.trim()
}
export function definePack(input){
  packObject(input,['schema','id','name','author','version','colors','moments'])
  if(input.schema!==PACK_SCHEMA||typeof input.id!=='string'||!/^[a-z][a-z0-9-]{1,47}$/.test(input.id))throw Error('资源包格式或标识无效')
  if(!Number.isSafeInteger(input.version)||input.version<1)throw Error('版本必须是正整数')
  packObject(input.colors,['fur','eye','eye2'])
  const colors={}
  for(const key of ['fur','eye','eye2']){
    const color=input.colors[key]
    if(key!=='fur'&&color===undefined)continue
    if(typeof color!=='string'||!/^#[\da-f]{6}$/i.test(color))throw Error('颜色需为六位十六进制色值')
    colors[key]=color.toLowerCase()
  }
  if(!Array.isArray(input.moments)||input.moments.length>8)throw Error('最多支持 8 个动作')
  const moments=input.moments.map(item=>{
    packObject(item,['action','caption'])
    if(!PACK_ACTIONS.includes(item.action))throw Error('暂不支持该动作')
    return {action:item.action,caption:packText(item.caption,56)}
  })
  return {schema:PACK_SCHEMA,id:input.id,name:packText(input.name,28),author:packText(input.author,32),version:input.version,colors,moments}
}
export const RESOURCE_CATALOG=[
  ['tea','春日抹茶','#c1d1ac','#526852','lookL','有片小叶子落在你的窗台上了。'],
  ['night','星河蓝','#778eae','#ffd992','tilt','我数到了第七颗星，你呢？'],
  ['peach','蜜桃奶糖','#f2b79f','#975c46','pounce','抓到一颗滚走的糖！'],
  ['snow','雪落松间','#e2ebee','#528c92','loaf','把爪子藏进毛毛里，暖和些。']
].map(([id,name,fur,eye,action,caption])=>definePack({schema:PACK_SCHEMA,id:'desk-'+id,name,author:'CatOnDesk',version:1,colors:{fur,eye},moments:[{action,caption}]}))
export function packShelf(value,strict=false){
  const rows=value?.items,items=[]
  if(strict){
    packObject(value,['items','active'])
    if(!Array.isArray(rows)||rows.length>PACK_LIMIT)throw Error('资源包数量无效')
  }
  for(const row of Array.isArray(rows)?rows.slice(0,PACK_LIMIT):[]){
    try{
      const entry=definePack(row)
      if(items.some(p=>p.id===entry.id))throw Error('资源包标识重复')
      items.push(entry)
    }catch(e){if(strict)throw e}
  }
  const active=items.find(p=>p.id===value?.active)?.id??null
  if(strict&&active!==value.active)throw Error('当前资源未安装')
  return {items,active}
}
export function currentPack(profile){
  return profile.packs?.items.find(p=>p.id===profile.packs.active)
}
export function editShelf(value,{op,id,pack}){
  const shelf=packShelf(value)
  if(op==='install'){
    const next=definePack(pack)
    const old=shelf.items.find(p=>p.id===next.id)
    if(old&&old.version>=next.version)throw Error('已安装相同或更新版本')
    if(!old&&shelf.items.length>=PACK_LIMIT)throw Error('已达到资源数量上限')
    shelf.items=shelf.items.filter(p=>p.id!==next.id).concat(next)
  }else if(op==='activate'&&(id===null||shelf.items.some(p=>p.id===id)))shelf.active=id
  else if(op==='remove'&&shelf.items.some(p=>p.id===id)){
    shelf.items=shelf.items.filter(p=>p.id!==id)
    if(shelf.active===id)shelf.active=null
  }else throw Error('无效的资源操作')
  return shelf
}

export const SYNC_SCHEMA='catondesk.settings/1'
const syncedFlags=['keyboard','mouse','idle','celebrations']
export function portableSettings(p){
  const source=p.prefs
  const prefs={layout:source.layout,opacity:source.opacity,focusMinutes:source.focusMinutes,breakMinutes:source.breakMinutes}
  for(const flag of syncedFlags)prefs[flag]=source[flag]
  return {schema:SYNC_SCHEMA,prefs,favorites:p.favorites,names:p.names,packs:packShelf(p.packs)}
}
export function checkSettings(data){
  packObject(data,['schema','prefs','names','favorites','packs'])
  if(data.schema!==SYNC_SCHEMA)throw Error('需要 CatOnDesk 同步设置文件')
  const v=data.prefs
  packObject(v,[...syncedFlags,'layout','opacity','focusMinutes','breakMinutes'])
  if(syncedFlags.some(k=>typeof v[k]!=='boolean')||!['65','98','104'].includes(v.layout)||
    !Number.isFinite(v.opacity)||v.opacity<.25||v.opacity>1||
    !Number.isInteger(v.focusMinutes)||v.focusMinutes<1||v.focusMinutes>120||
    !Number.isInteger(v.breakMinutes)||v.breakMinutes<0||v.breakMinutes>60)throw Error('同步偏好有误')
  const ids=SKINS.map(s=>s.id)
  packObject(data.names,ids)
  if(Object.values(data.names).some(n=>typeof n!=='string'||n.length>24)||
    !Array.isArray(data.favorites)||data.favorites.length>ids.length||data.favorites.some(n=>!ids.includes(n)))throw Error('昵称或收藏有误')
  return portableSettings({...data,packs:packShelf(data.packs,true),
    names:Object.fromEntries(ids.filter(id=>Object.hasOwn(data.names,id)).map(id=>[id,data.names[id]])),
    favorites:ids.filter(id=>data.favorites.includes(id))})
}
export function applySettings(p,data,base){
  if(base!==JSON.stringify(portableSettings(p)))throw Error('本机设置已变化，请重新比较后同步')
  const {prefs,names,favorites,packs}=checkSettings(data)
  return {...p,names,favorites,packs,prefs:{...p.prefs,...prefs}}
}
