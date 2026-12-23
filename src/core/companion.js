import {lifeView,normalizeHabits} from './life.js'
/** Companion rules are independent of rendering, persistence and operating systems. */
export const STAGES=[
 {id:'kitten',name:'幼年',level:1,scale:.86,head:1.12},
 {id:'junior',name:'少年',level:10,scale:.94,head:1.05},
 {id:'adult',name:'成年',level:25,scale:1,head:1},
]
export const PERSONALITIES=[
 {id:'gentle',name:'温柔慢热',description:'安静陪伴，喜欢洗脸、趴睡和慢慢伸懒腰。'},
 {id:'playful',name:'活泼黏人',description:'更常探头、甩尾和扑玩，熟悉以后更加主动。'},
 {id:'curious',name:'好奇机灵',description:'喜欢歪头观察、左右张望，也会认真整理毛发。'},
]
export const DECORATIONS=[
 {id:'collar-sage',slot:'neck',name:'鼠尾草铃铛',color:'#9db6a5',level:1,affection:0,price:0},
 {id:'bow-rose',slot:'neck',name:'雾玫瑰蝴蝶结',color:'#d4a8ae',level:3,affection:15,price:30},
 {id:'scarf-cream',slot:'neck',name:'奶油小围巾',color:'#e4c79e',level:6,affection:40,price:65},
 {id:'beret-lavender',slot:'head',name:'薰衣草贝雷帽',color:'#b6accb',level:8,affection:70,price:100},
 {id:'crown-moon',slot:'head',name:'月光小王冠',color:'#dbc784',level:16,affection:180,price:220},
 {id:'bed-cloud',slot:'home',name:'云朵软垫',color:'#cbd9d5',level:1,affection:0,price:0},
 {id:'bed-peach',slot:'home',name:'蜜桃绒绒窝',color:'#dfbab1',level:5,affection:30,price:55},
 {id:'bed-moss',slot:'home',name:'森林午睡窝',color:'#9fb29b',level:12,affection:100,price:140},
]
export const DECOR_SLOTS=['neck','head','home']
export function stageFor(level){return STAGES.filter(s=>level>=s.level).at(-1)||STAGES[0]}
export function normalizeCompanion(value,interactions=0){
 const v=value&&typeof value==='object'?value:{}
 const affection=typeof v.affection==='number'&&Number.isFinite(v.affection)?Math.floor(v.affection):Math.floor(interactions*3)
 const owned=DECORATIONS.filter(d=>d.price===0||Array.isArray(v.owned)&&v.owned.includes(d.id)).map(d=>d.id)
 const defaults={neck:'collar-sage',head:null,home:'bed-cloud'},equipped={}
 for(const slot of DECOR_SLOTS){const id=v.equipped?.[slot];equipped[slot]=id===null?null:DECORATIONS.some(d=>d.id===id&&d.slot===slot&&owned.includes(id))?id:defaults[slot]}
 return {affection:Math.max(0,Math.min(1000,affection)),personality:PERSONALITIES.some(p=>p.id===v.personality)?v.personality:'gentle',owned,equipped}
}
export function companionView(profile,level){
 const care=normalizeCompanion(profile.companion,profile.interactions)
 const bond=care.affection>=500?'心有灵犀':care.affection>=180?'亲密伙伴':care.affection>=60?'渐渐熟悉':'初次相伴'
 return {...care,stage:stageFor(level).id,bond,...lifeView(profile)}
}
export function behaviorProfile(companion){
 const stage=STAGES.find(s=>s.id===companion?.stage)||STAGES[0]
 const allowed=['lookL','lookR','tilt','ear','lick','stretch','yawn','tail',...(stage.level>=10?['groom','loaf','pounce']:[]),...(stage.level>=25?['curl']:[])]
 const personality=companion?.personality
 const preferred=personality==='playful'?['tail','tilt','pounce','ear']:personality==='curious'?['lookL','lookR','tilt','groom']:['lick','stretch','loaf','curl','yawn']
 const pool=[...allowed,...preferred.filter(id=>allowed.includes(id))]
 const habits=normalizeHabits(companion?.habits)
 if(habits.pet>=5)pool.push('tilt','tail')
 if(habits.feed>=3)pool.push('lick')
 if(habits.play>=3&&allowed.includes('pounce'))pool.push('pounce','pounce')
 const closeness=Math.max(0,Math.min(1000,Number(companion?.affection)||0))/1000
 const interval=personality==='playful'?[6500,12000]:personality==='curious'?[8500,16500]:[12000,23000]
 return {pool,min:Math.round(interval[0]*(1-.15*closeness)),max:Math.round(interval[1]*(1-.15*closeness))}
}
