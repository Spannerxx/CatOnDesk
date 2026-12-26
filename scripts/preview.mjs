import { readFile, writeFile } from 'node:fs/promises'
import {moduleSource} from './module-source.mjs'
const root = new URL('../',import.meta.url)
const css = await readFile(new URL('src/ui/style.css',root),'utf8')
let js = ''
for(const file of ['src/core/catalog.js','src/core/packs.js','src/core/life.js','src/core/companion.js','src/core/status.js','src/ui/renderer-runtime.js','src/ui/three-pet.js','src/ui/geometry.js']) js+='\n'+moduleSource(await readFile(new URL(file,root),'utf8'))
js+=`
const host=document.getElementById('cat'),select=document.getElementById('coat'),mood=document.getElementById('mood');
for(const s of SKINS){const option=document.createElement('option');option.value=s.id;option.textContent=s.name;select.append(option)}
for(const [id,labels] of Object.entries(MOODS)){const option=document.createElement('option');option.value=id;option.textContent=labels[0];mood.append(option)}
let control;const prefs={layout:'65',idle:true,keyboard:true,mouse:true,opacity:1};
const previewCompanion={...normalizeCompanion(),owned:DECORATIONS.map(item=>item.id)};
for(const stage of STAGES){const option=document.createElement('option');option.value=stage.level;option.textContent=stage.name+' · Lv.'+stage.level;document.getElementById('stage').append(option)}
for(const personality of PERSONALITIES){const option=document.createElement('option');option.value=personality.id;option.textContent=personality.name;document.getElementById('personality').append(option)}
for(const slot of DECOR_SLOTS){const target=document.getElementById('decor-'+slot);for(const item of DECORATIONS.filter(d=>d.slot===slot)){const option=document.createElement('option');option.value=item.id;option.textContent=item.name;target.append(option)}target.value=previewCompanion.equipped[slot]||'';target.addEventListener('change',()=>{previewCompanion.equipped[slot]=target.value||null;update()})}
document.getElementById('stage').addEventListener('change',update);
document.getElementById('personality').addEventListener('change',e=>{previewCompanion.personality=e.target.value;update()});
const edge=document.getElementById('edge'),stage=host.parentElement
function positionPreview(){
  const dock=edge.value
  if(!dock){for(const key of ['position','left','top','width','height'])host.style[key]='';delete stage.dataset.dock;return}
  stage.dataset.dock=dock
  const area={x:0,y:0,width:stage.clientWidth,height:stage.clientHeight}
  const view=dockViewport(dock,area,area)
  Object.assign(host.style,{position:'absolute',left:view.x+'px',top:view.y+'px',width:view.width+'px',height:view.height+'px'})
}
edge.addEventListener('change',update)
new ResizeObserver(positionPreview).observe(stage)
const trial=document.getElementById('resource-pack')
for(const pack of RESOURCE_CATALOG){const option=document.createElement('option');option.value=pack.id;option.textContent=pack.name;trial.append(option)}
trial.addEventListener('change',update)
function update(){positionPreview()
const pack=RESOURCE_CATALOG.find(entry=>entry.id===trial.value)
previewCompanion.appearance=pack?{baseSkin:select.value,colors:pack.colors}:null
const state={dock:edge.value,skin:select.value,mood:mood.value,prefs:{...prefs},level:Number(document.getElementById('stage').value)||1,companion:previewCompanion};try{if(!control)control=mount3DPet(host,state,()=>{document.getElementById('message').textContent='WebGL 上下文丢失，请重新打开预览'});else control.update(state)}catch(e){document.getElementById('message').textContent='无法启动 WebGL：'+e.message}}
select.addEventListener('change',update);mood.addEventListener('change',update);
for(const id of ['keyboard','mouse','idle'])document.getElementById(id).addEventListener('change',e=>{prefs[id]=e.target.checked;update()});
document.getElementById('layout').addEventListener('change',e=>{prefs.layout=e.target.value;update()});
document.getElementById('opacity').addEventListener('input',e=>{prefs.opacity=Number(e.target.value)/100;update()});
document.getElementById('pet-button').addEventListener('click',()=>{mood.value='loved';update()});
for(const button of document.querySelectorAll('[data-motion]'))button.addEventListener('click',()=>{
  if(edge.value){edge.value='';update()}
  const kind=button.dataset.motion
  control?.motion({kind,duration:3200,direction:1,dx:21})
  if(kind==='hold')setTimeout(()=>control?.motion({kind:'release'}),1300)
})
window.addEventListener('beforeunload',()=>control?.dispose());update();
`
await writeFile(new URL('docs/preview-app.js',root),js)
let html = `<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>CatOnDesk · 7paws 3D 预览</title><link rel="stylesheet" href="../src/ui/style.css"><style>body{margin:0;background:#f4f6f2;color:#39473f;font:14px/1.7 system-ui}.layout{max-width:1000px;margin:40px auto;display:grid;grid-template-columns:1fr 300px;gap:28px;padding:24px}.stage[data-dock] .zzz{display:none!important}.stage{position:relative;overflow:hidden;background:#e7ebe3;border:1px solid #dce2d7;border-radius:28px;min-height:490px;display:flex;align-items:center;justify-content:center}#cat{width:440px;height:440px;max-width:100%}aside{background:#ffffffb0;border-radius:24px;padding:24px}select{width:100%;padding:9px;border:1px solid #d6ded2;border-radius:9px;background:white;color:inherit;font:inherit}label{display:block;margin:15px 0}button{padding:10px 18px;border:0;background:#6d927d;color:white;border-radius:12px;font:inherit;cursor:pointer}h1{font-size:23px;margin:0}.note{font-size:12px;color:#7d897c}input{accent-color:#6d927d}@media(max-width:750px){.layout{grid-template-columns:1fr;margin:0}.stage{min-height:340px}#cat{height:340px}}@media(prefers-reduced-motion:reduce){*{animation:none!important}}</style><body><div class="layout"><main><h1>CatOnDesk · 3D Pet Studio</h1><p class="note">7paws 3D 渲染 · 十款毛色 · 头部射线摸猫 · DSH 状态预览</p><div class="stage"><div class="ep-three" id="cat"></div></div><p id="message" class="note">点击页面后敲键盘，猫咪会按对应键位伸爪；按住猫头抚摸。仅响应当前页面内的按键，不影响成长积分。</p><p class="note">Renderer: 7wdn/7paws (MIT) · Three.js (MIT)。完整声明见 THIRD_PARTY.md。</p></main><aside><h2>猫咪图鉴</h2><label>贴边预览<select id="edge"><option value="">完整显示</option><option value="top">顶部 · 垂尾</option><option value="left">左侧 · 探头</option><option value="right">右侧 · 探头</option><option value="bottom">底部 · 露出半个脑袋</option></select></label><label>选择猫咪<select id="coat"></select></label><label>资源包试色<select id="resource-pack"><option value="">原始配色</option></select></label><label>任务/互动状态<select id="mood"></select></label><button id="pet-button">摸摸头 ♡</button><h2>外观与互动</h2><label>键盘布局<select id="layout"><option>65</option><option>98</option><option>104</option></select></label><label><input type="checkbox" id="keyboard" checked> 显示键盘</label><label><input type="checkbox" id="mouse" checked> 显示鼠标</label><label><input type="checkbox" id="idle" checked> 自然闲置动作</label><label>透明度 <input id="opacity" type="range" min="25" max="100" value="100"></label></aside></div><script src="preview-app.js"></script></body></html>`
html=html.replace('<h2>外观与互动</h2>','<h2>成长与搭配预览</h2><p class="note">预览全部配饰，不涉及真实积分和解锁。</p><label>成长阶段<select id="stage"></select></label><label>陪伴性格<select id="personality"></select></label><label>头饰<select id="decor-head"><option value="">不佩戴</option></select></label><label>颈饰<select id="decor-neck"><option value="">不佩戴</option></select></label><label>小窝<select id="decor-home"><option value="">不使用</option></select></label><h2>外观与互动</h2>')
html=html.replace('<h2>猫咪图鉴</h2>','<h2>动作预览</h2><button data-motion="wander">散步</button> <button data-motion="chase">奔跑</button> <button data-motion="hold">拎起</button> <button data-motion="chin">挠下巴</button> <button data-motion="tail">碰尾巴</button><h2>猫咪图鉴</h2>')
const safeScript = js.replace(/<\/script/gi, "<\\/script")
await writeFile(new URL('docs/preview.html',root),html.replace('<link rel="stylesheet" href="../src/ui/style.css">','<style>'+css+'</style>').replace('<script src="preview-app.js"></script>','<noscript>请在浏览器中打开此文件并启用 JavaScript，才能显示 3D 宠物。</noscript><script>'+safeScript+'</script>'))
