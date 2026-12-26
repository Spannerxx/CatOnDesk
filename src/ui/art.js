/** Original seated-cat vector art, inspired by Clack-Clack's desktop composition.
 * No upstream artwork, binaries, or source are included. Shared by all renderers.
 */
export function createArt(h) {
  return function PetArt({ skin, mood = 'idle', size = 200, dock = null, appearance }) {
    const palette=appearance?.baseSkin===skin.id&&appearance.colors
    if(palette)skin={...skin,color:palette.fur||skin.color,eye:palette.eye||skin.eye,eye2:palette.eye2}
    const p = 'ep-cat-' + skin.id, coat = `url(#${p}-fur)`, dark = skin.accent
    const path = (d, props = {}) => h('path', { d, ...props })
    const ellipse = (cx,cy,rx,ry,fill,props={}) => h('ellipse',{cx,cy,rx,ry,fill,...props})
    const g = (name,...children) => h('g',{className:'ep-'+name},...children)
    const marking = skin.pattern
    const point = marking === 'point', tux = marking === 'tuxedo', tabby = ['tabby','silver','gold'].includes(marking)
    const pale = skin.bib || '#f4eee2', eye = skin.eye || '#86b8ad'
    const happy = ['happy','loved','dancing','eating'].includes(mood), sleepy = mood === 'sleeping'
    const spots = []
    if(point) spots.push(ellipse(150,92,43,30,`url(#${p}-mask)`))
    if(tux) spots.push(path('M147 62Q130 87 135 107L150 115L162 105Q173 87 154 62Z',{fill:pale}))
    if(marking === 'calico') spots.push(path('M101 69Q112 49 136 58L139 96L118 109Q100 101 101 69',{fill:'#bb8050'}),path('M163 60Q193 58 199 82L183 108L166 96Z',{fill:'#444442'}))
    if(tabby) for(const d of ['M138 56l5 19','M150 53v19','M162 56l-5 19','M102 87l17 5','M100 97l16 3','M198 87l-17 5','M200 97l-16 3']) spots.push(path(d,{stroke:dark,strokeWidth:3,strokeLinecap:'round',opacity:.45}))
    const eyes = [128,172].map((x,i) => {
      if(sleepy || happy) return path(`M${x-10} 91Q${x} ${happy?78:100} ${x+10} 91`,{key:x,stroke:dark,strokeWidth:2.5,strokeLinecap:'round',fill:'none'})
      return h('g',{key:x,className:'ep-eye'},ellipse(x,88,12,15,i===1?(skin.eye2||(marking==='odd'?'#d4ae64':eye)):eye),ellipse(x+(mood==='thinking'?3:0),88,4.2,12,'#252a2b'),ellipse(x-3,82,2.7,3.2,'#fff',{opacity:.8}))
    })
    const defs = h('defs',null,
        h('linearGradient',{id:p+'-fur',x1:'0%',y1:'0%',x2:'90%',y2:'100%'},h('stop',{offset:'0%',stopColor:skin.highlight||skin.color}),h('stop',{offset:'55%',stopColor:skin.color}),h('stop',{offset:'100%',stopColor:skin.shade||skin.accent})),
        h('linearGradient',{id:p+'-leg',x1:'0%',y1:'0%',x2:'0%',y2:'100%'},h('stop',{offset:'0%',stopColor:skin.color}),h('stop',{offset:'100%',stopColor:point?dark:skin.shade||skin.color})),
        h('radialGradient',{id:p+'-mask'},h('stop',{offset:'50%',stopColor:dark,stopOpacity:'.95'}),h('stop',{offset:'100%',stopColor:dark,stopOpacity:'0'})),
        h('clipPath',{id:p+'-face'},ellipse(150,89,53,43,'#fff')))
    const face = g('head',
          g('ears',path('M105 72Q100 47 108 25Q120 27 138 54Z',{fill:point?dark:coat,stroke:dark,strokeWidth:.8}),path('M162 54Q180 27 192 25Q200 47 195 72Z',{fill:point?dark:coat,stroke:dark,strokeWidth:.8}),path('M109 57l4-22l17 22M170 57l17-22l4 22',{fill:'#bf9690',opacity:.55})),
          ellipse(150,89,53,43,coat,{stroke:dark,strokeWidth:.8,strokeOpacity:.5}),
          h('g',{clipPath:`url(#${p}-face)`},...spots),
          path('M141 47l5-5l4 5l5-3l6 5',{fill:'none',stroke:skin.highlight||skin.color,strokeWidth:2,strokeLinecap:'round'}),
          ...eyes,
          ellipse(141,107,10,6,pale,{opacity:.85}),ellipse(159,107,10,6,pale,{opacity:.85}),
          path('M146 102Q150 100 154 102L150 106Z',{fill:skin.nose||'#aa8581'}),
          path(mood==='error'?'M143 115q7-6 14 0':'M150 106v4m0 0q-5 5-9 0m9 0q5 5 9 0',{stroke:dark,strokeWidth:1,fill:'none',strokeLinecap:'round'}),
          path('M128 109l-24-4m24 8l-25 2m69-6l24-4m-24 8l25 2',{stroke:dark,strokeWidth:.8,opacity:.65,fill:'none',strokeLinecap:'round'}),
          mood==='error'&&path('M115 70l20 5m30 0l20-5',{stroke:dark,strokeWidth:2,fill:'none'}))
    if (dock) {
      const side = dock === 'left' ? 1 : dock === 'right' ? -1 : 0
      const viewBox = side ? '0 0 86 118' : dock === 'top' ? '0 0 100 108' : '0 0 132 64'
      return h('svg',{viewBox,width:'100%',height:'100%',className:'ep-dock-art','aria-hidden':true},defs,
        dock === 'top' ? path('M50 -9C50 18 40 45 52 71Q63 93 77 79',{
          className:'ep-hanging-tail',fill:'none',stroke:point?dark:skin.color,strokeLinecap:'round',strokeWidth:16
        }) : h('g',{transform:side ? `translate(${side===1?20:66} 59) rotate(${side*64}) scale(.81) translate(-150 -89)` : 'translate(66 53) scale(.74) translate(-150 -89)'},face),
        side ? [26,92].map(y=>ellipse(side===1?2:84,y,13,10,point?dark:coat,{key:y,stroke:dark,strokeWidth:1})) : null)
    }
    const keys=[]
    for(let row=0;row<4;row++) for(let col=0;col<13;col++) keys.push(h('rect',{key:`${row}:${col}`,x:69+col*12.5,y:249+row*8,width:10.5,height:6,rx:1.2,fill:col===12||row===0&&col===0?'#d9bc80':row===3&&col>3&&col<9?'#e6dbca':'#f2efe6',className:mood==='coding'&&((row===1&&col===4)||(row===2&&col===9))?'ep-key-lit':undefined}))
    const symbol = {thinking:'···',waiting:'?',error:'!',happy:'✧',loved:'♡',sleeping:'z z',loading:'···',offline:'…',eating:'♡',dancing:'♪'}[mood]
    return h('svg',{viewBox:'0 0 300 300',width:size,height:size,className:`ep-art ep-cat ep-mood-${mood} ep-pattern-${marking}`,'aria-hidden':true},
      defs,
      ellipse(151,239,68,6,'#292923',{opacity:.09}),
      g('body',
        g('tail',path('M192 218Q233 231 239 197Q243 177 263 180',{fill:'none',stroke:point?dark:skin.color,strokeWidth:13,strokeLinecap:'round'})),
        path('M122 119C119 150 93 193 104 222Q110 238 150 238Q191 238 197 222C208 193 181 150 178 119Z',{fill:coat,stroke:dark,strokeWidth:.8,strokeOpacity:.45}),
        (tux||marking==='bicolor'||marking==='calico')&&path('M135 122Q150 140 167 121L178 201Q169 227 150 229Q130 226 122 204Z',{fill:pale}),
        tabby&&path('M109 174l14 5m-17 5l16 5m70-15l-15 5m18 5l-16 5',{stroke:dark,strokeWidth:3,opacity:.25,strokeLinecap:'round'}),
        ellipse(117,231,13,7,point?dark:skin.color),ellipse(183,231,13,7,point?dark:skin.color),
        face,
        g('paw-left',path('M129 164Q120 159 120 174L124 229Q131 241 139 230L139 176Q139 166 129 164Z',{fill:`url(#${p}-leg)`}),path('M126 232v-4m5 5v-4m5 3v-4',{stroke:dark,strokeWidth:.6,opacity:.35})),
        g('paw-right',path('M171 164Q180 159 180 174L176 229Q169 241 161 230L161 176Q161 166 171 164Z',{fill:`url(#${p}-leg)`}),path('M164 232v-4m5 5v-4m5 3v-4',{stroke:dark,strokeWidth:.6,opacity:.35}))),
      g('keyboard',path('M67 243H233L246 283H54Z',{fill:'#393b3b'}),path('M70 245H230L239 277H61Z',{fill:'#b7b5ab'}),...keys,path('M62 280H239',{stroke:'#181e20',strokeWidth:2,opacity:.6})),
      g('mouse',ellipse(37,262,10,15,'#dddcd3',{transform:'rotate(15 37 262)',stroke:'#8c8f88',strokeWidth:.8}),path('M37 249v10m-9 0h17',{stroke:'#9c9e96',strokeWidth:.7,fill:'none'})),
      mood==='eating'&&g('bowl',path('M124 238h52l-7 17h-38Z',{fill:'#9bb7ad'}),ellipse(150,238,26,5,'#e7cf9b')),
      mood==='playing'&&ellipse(225,241,9,9,'#c6a683',{className:'ep-ball'}),
      symbol&&h('text',{x:219,y:65,fontSize:20,fontWeight:500,textAnchor:'middle',fill:dark,className:'ep-symbol'},symbol))
  }
}
