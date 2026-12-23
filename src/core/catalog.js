/** Stable skin IDs preserve existing ownership and unlocks. Original cat artwork. */
export const SKINS = [
  { id:'mint',name:'奶油暹罗',en:'Cream Siamese',rig:'siamese',pattern:'point',color:'#dfd0b7',highlight:'#f0e6d3',shade:'#c2ad91',accent:'#5d493c',eye:'#75b9d3',level:1,price:0 },
  { id:'fox',name:'橘子虎斑',en:'Ginger tabby',rig:'ginger',pattern:'tabby',color:'#d4a16a',highlight:'#ecd3a6',shade:'#b88754',accent:'#8c643f',eye:'#99b493',level:3,price:45 },
  { id:'bunny',name:'雪团白猫',en:'Snow white',rig:'white',pattern:'odd',color:'#ecebe3',highlight:'#fcfaf1',shade:'#d0d1ca',accent:'#7c817e',eye:'#8ab9d0',level:5,price:90 },
  { id:'panda',name:'黑糖奶牛',en:'Tuxedo',rig:'tuxedo',pattern:'tuxedo',color:'#414349',highlight:'#5b5c60',shade:'#282b30',accent:'#252b2d',eye:'#b5c991',bib:'#eeeadf',level:7,price:150 },
  { id:'robot',name:'雾蓝英短',en:'British blue',rig:'blue',pattern:'solid',color:'#9aabb5',highlight:'#c5cfd1',shade:'#7d8e9a',accent:'#5c6974',eye:'#d9b577',level:10,price:240 },
  { id:'dragon',name:'暖金渐层',en:'Golden shaded',rig:'golden',pattern:'gold',color:'#d2b68a',highlight:'#eee1bd',shade:'#af946c',accent:'#8c785a',eye:'#91b8a0',level:13,price:350 },
  { id:'penguin',name:'月影银渐层',en:'Silver shaded',rig:'silver',pattern:'silver',color:'#cbd0ce',highlight:'#edeee5',shade:'#a0aaa9',accent:'#737f7f',eye:'#97bbaa',level:16,price:480 },
  { id:'jelly',name:'软糖三花',en:'Calico',rig:'calico',pattern:'calico',color:'#eee4d3',highlight:'#faf2e2',shade:'#d2c4b1',accent:'#80705d',eye:'#acb77d',level:20,price:650 },
  { id:'slime',name:'蓝白布偶',en:'Blue bicolor',rig:'ragdoll',pattern:'bicolor',color:'#9da7ae',highlight:'#c6cbd0',shade:'#808d96',accent:'#636f7b',eye:'#8cbbd8',bib:'#f3ecdf',level:25,price:850 },
  { id:'phoenix',name:'午夜黑猫',en:'Midnight black',rig:'black',pattern:'solid',color:'#34373d',highlight:'#565960',shade:'#23272b',accent:'#20272b',eye:'#c4cd8a',bib:'#6e7174',nose:'#b28f93',level:30,price:1100 },
]
export const FEATURES = [
  { id: 'pet', level: 1, name: '摸摸头', en: 'Pet' },
  { id: 'feed', level: 2, name: '喂食', en: 'Feed' },
  { id: 'play', level: 4, name: '玩耍', en: 'Play' },
  { id: 'dance', level: 8, name: '跳舞', en: 'Dance' },
  { id: 'focus', level: 12, name: '专注陪伴', en: 'Focus timer' },
]
export const ACTIONS = {
  pet: { xp: 8, points: 2, cost: 0, cooldown: 20000, mood: 'loved' },
  feed: { xp: 12, points: 0, cost: 8, cooldown: 60000, mood: 'eating' },
  play: { xp: 15, points: 3, cost: 0, cooldown: 60000, mood: 'playing' },
  dance: { xp: 8, points: 1, cost: 0, cooldown: 45000, mood: 'dancing' },
}
