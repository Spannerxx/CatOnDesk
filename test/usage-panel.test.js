import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createUsagePanel} from '../src/ui/usage-panel.js'
import {newProfile} from '../src/core/progression.js'
function render(report){
 const state=[report]
 let index=0
 const React={useState(initial){
  const i=index++
  if(!(i in state))state[i]=initial
  return [state[i],x=>{state[i]=x}]
 },useEffect(){},useCallback:f=>f}
 const h=(type,props,...children)=>typeof type==='function'?type(props):{type,...props,children}
 const Panel=createUsagePanel(React,h)
 return ()=>{
  index=0
  const result=[]
  function visit(node){
    if(!node?.children)return
    result.push(node);node.children.forEach(visit)
  }
  visit(Panel({profile:newProfile()}))
  return result
 }
}
test('usage heatmap renders a leap year, blocks future days, and updates the metric and period',()=>{
 const ui=render({today:'2024-03-01',days:{
   '2024-02-28':{clientMs:2000,petMs:60000},'2024-02-29':{clientMs:35000,petMs:90000},
   '2024-03-01':{clientMs:7000,petMs:20000}
 }})
 const button=name=>ui().find(n=>n.type==='button'&&n.children[0]===name)
 const days=()=>ui().filter(n=>n.type==='button'&&n.title?.startsWith('2024-'))
 assert.equal(days().length,366)
 assert.equal(days().filter(d=>!d.disabled).length,61)
 assert.match(days()[59].title,/2024-02-29 · 35 秒/)
 button('宠物陪伴').onClick()
 assert.match(days()[59].title,/1 分 30 秒/)
 days()[59].onClick()
 button('月累计').onClick()
 assert.equal(button('宠物陪伴').children[1].children[0],'2 分 30 秒')
 button('今天').onClick()
 assert.equal(button('宠物陪伴').children[1].children[0],'20 秒')
 button('年累计').onClick()
 assert.equal(button('客户端活跃').children[1].children[0],'44 秒')
})
test('focus editor rejects blank, decimal and out-of-range values',()=>{
 const ui=render({today:'2026-12-26',days:{}})
 const field=()=>ui().filter(n=>n.type==='number')
 const save=()=>ui().find(n=>n.type==='button'&&n.children[0]==='保存时长')
 for(const value of ['',0,121,1.1]){
  field()[0].onChange({target:{value}})
  assert.equal(save().disabled,true)
 }
 field()[0].onChange({target:{value:'120'}})
 field()[1].onChange({target:{value:'0'}})
 assert.equal(save().disabled,false)
 field()[1].onChange({target:{value:'61'}})
 assert.equal(save().disabled,true)
})
