import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {runInNewContext} from 'node:vm'
import {newProfile} from '../src/core/progression.js'

// Exercise the actual generated module, including the flat namespace produced by the builder.
test('bundled plugin mounts via DSH slots and renders the tab components with a migrated account',async()=>{
  let bundle,tab='life'
  const slots={},profile=newProfile(),disposers=[]
  profile.prefs.autoDesktop=false
  const window={__ModuleLoader__:{load:value=>{bundle=value}},localStorage:{getItem:()=>null},addEventListener(){},removeEventListener(){}}
  runInNewContext(await readFile(new URL('../client.js',import.meta.url),'utf8'),{window,console,clearInterval,crypto:globalThis.crypto})
  const React={
    createElement:(type,props,...children)=>({type,props:props||{},children}),
    useSyncExternalStore:(_,read)=>read(),useRef:current=>({current}),useCallback:fn=>fn,useEffect(){},
    useState:value=>[value==='life'?tab:value,()=>{}]
  }
  const client=bundle.factory(()=>React)
  await client.apply({
    effect:fn=>disposers.push(fn()),remote:{$mount:async()=>()=>{}},
    get:()=>({call:async()=>({ok:true,value:{profile}})}),
    locale:{register:()=>()=>{},bind:()=>key=>key},
    slots:{inject:(_,fn)=>fn(),register:({name},fn)=>{slots[name]=fn}}
  })
  const first=slots.main()
  const tabs=first.children.find(node=>node?.props?.role==='tablist').children
  assert.equal(tabs.length,10)
  for(const item of tabs){
    tab=item.props.id.slice('ep-tab-'.length)
    const content=slots.main().children.find(node=>node?.props?.role==='tabpanel').children.filter(Boolean)
    assert.equal(content.length,1,tab)
    const [node]=content
    if(typeof node.type==='function')assert.ok(node.type(node.props),tab)
  }
  for(const dispose of disposers.reverse())dispose()
})
