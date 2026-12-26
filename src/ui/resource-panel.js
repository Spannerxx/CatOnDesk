import {PACK_SCHEMA,RESOURCE_CATALOG,definePack,portableSettings,checkSettings} from '../core/packs.js'
import {readResource} from './folder-sync.js'
function saveResource(value,name){
  const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}))
  const a=document.createElement('a')
  a.href=url;a.download=name;a.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}
function describeSettings(value){
  if(!value)return '没有共享文件'
  const settings=JSON.parse(value)
  return settings.packs.items.length+' 个资源包 · '+settings.favorites.length+' 个收藏 · 键盘 '+settings.prefs.layout+' · 专注 '+settings.prefs.focusMinutes+' 分钟'
}
export function createResourcePanel(React,h){
  return function Resources({profile,store,sync,tryOn}){
    const [notice,tell]=React.useState(''),[pending,stage]=React.useState(null),[busy,wait]=React.useState(false)
    const state=React.useSyncExternalStore(sync.subscribe,sync.get,sync.get)
    const {items,active}=profile.packs
    const row=(...children)=>h('div',{className:'ep-row'},...children)
    const button=(label,onClick,props={})=>h('button',{type:'button',onClick,disabled:busy,...props},label)
    async function run(fn,message){
      if(busy)return
      wait(true)
      try{await fn();tell(message)}
      catch(e){tell(e.name==='AbortError'?'已取消':e.message)}
      finally{wait(false)}
    }
    function change(payload){
      return run(async()=>{await store.command('pack',payload);stage(null);tryOn(null)},'已更新本机资源')
    }
    function card(pack,installed){
      const used=active===pack.id&&installed
      const old=items.find(p=>p.id===pack.id)
      return h('article',{className:'ep-skin',key:pack.id,'data-selected':Boolean(used)},
        h('div',{className:'ep-pack-colors'},...['fur','eye','eye2'].map(key=>pack.colors[key]&&h('i',{key,style:{background:pack.colors[key]}}))),
        h('strong',null,pack.name+(used?' · 已启用':'')),
        h('p',{className:'ep-muted'},pack.author+' · v'+pack.version),
        h('p',null,pack.moments[0]?.caption||'纯配色'),
        row(button('试用',()=>tryOn(pack)),button('导出',()=>saveResource(pack,pack.id+'.json'))),
        installed?row(button(used?'停用':'启用',()=>change({op:'activate',id:used?null:pack.id})),
          button('移除',()=>change({op:'remove',id:pack.id}))):
          button(!old?'安装':old.version<pack.version?'升级':'已安装',()=>change({op:'install',pack}),{disabled:busy||old?.version>=pack.version}))
    }
    function choose(label,isPack){
      return h('label',null,label,' ',h('input',{type:'file',accept:'.json,application/json',disabled:busy,
        onChange:e=>{
          const file=e.target.files[0];e.target.value=''
          if(!file)return
          stage(null)
          run(async()=>{
            const raw=await readResource(file)
            if(isPack)stage({pack:definePack(raw)})
            else stage({settings:checkSettings(raw),base:JSON.stringify(portableSettings(store.get()))})
          },'请检查导入内容')
        }}))
    }
    const conflict=state.conflict
    return h('div',{className:'ep-resources'},
      h('h2',null,'资源市场 · 本地目录'),
      h('p',null,'先试用，再安装和启用。配色应用到当前猫咪，互动短句在白天的空闲时间随机出现。'),
      row(button('结束试用',()=>tryOn(null)),button('下载 SDK 示例',()=>saveResource({...RESOURCE_CATALOG[0],schema:PACK_SCHEMA,id:'my-first-cat',author:'Me'},'my-first-cat.json')),choose('导入资源包',true)),
      h('p',{role:'status'},notice),
      pending?.pack&&h('div',null,h('h3',null,'待安装 · '+pending.pack.id),card(pending.pack,false),button('取消',()=>stage(null))),
      h('div',{className:'ep-skins'},...RESOURCE_CATALOG.map(pack=>card(pack,false))),
      h('h2',null,'已安装 · '+items.length+' / 12'),
      !items.length&&h('p',null,'从上方目录安装，或导入自己的资源包。'),
      h('div',{className:'ep-skins'},...items.map(pack=>card(pack,true))),
      h('h2',null,'跨设备同步'),
      h('p',null,'在两台设备选择同一网盘的同步文件夹。连接后每 20 秒读写 CatOnDesk-settings-v1.json，直到断开或关闭窗口。首次连接空目录会写入本机设置。'),
      h('p',{className:'ep-muted'},'同步内容包含资源包、昵称、收藏、键鼠外观、透明度、空闲动作、庆祝和专注时间设置。会话、使用记录、权限、积分和等级仅保存在原宿主。'),
      row(state.connected?button('断开同步',sync.stop):typeof window.showDirectoryPicker==='function'?
        button('选择文件夹并同步',()=>run(async()=>sync.connect(await window.showDirectoryPicker({mode:'readwrite'})),'')):
        h('span',null,'当前客户端不支持目录授权，可用设置文件手动传递。'),
        state.connected&&!conflict&&button('立即同步',()=>sync.tick(),{disabled:state.busy})),
      h('p',{role:'status'},state.message),
      conflict&&h('div',null,h('p',null,'本机 · '+describeSettings(conflict.local)),h('p',null,'共享 · '+describeSettings(conflict.remote)),
        row(button('下载本机副本',()=>saveResource(JSON.parse(conflict.local),'CatOnDesk-local.json')),
          conflict.remote&&button('下载共享副本',()=>saveResource(JSON.parse(conflict.remote),'CatOnDesk-shared.json')),
          button('用本机覆盖共享设置',()=>sync.tick('push'),{disabled:state.busy}),
          conflict.remote&&button('用共享设置替换本机',()=>sync.tick('pull'),{disabled:state.busy}))),
      row(button('导出本机设置',()=>saveResource(portableSettings(profile),'CatOnDesk-settings-v1.json')),!state.connected&&choose('导入设置',false)),
      pending?.settings&&!state.connected&&h('div',null,h('p',null,'将替换本机同步项 · '+describeSettings(JSON.stringify(pending.settings))),
        row(button('确认替换',()=>run(async()=>{await store.command('sync-settings',pending);stage(null);tryOn(null)},'已导入设置')),button('取消',()=>stage(null)))))
  }
}
