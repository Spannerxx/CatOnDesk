import {test} from 'node:test'
import assert from 'node:assert/strict'
import {dragBounds,fitBounds,docking} from '../desktop/displays.js'
const display=(id,x,y,width=1920,height=1080,scaleFactor=1)=>({id,bounds:{x,y,width,height},workArea:{x,y,width,height},scaleFactor})
const primary=display(1,0,0),left=display(2,-1920,0),above=display(3,0,-1080),right=display(4,1920,0,2560,1440,2)
const box=(x,y)=>({x,y,width:220,height:290})
test('cross-screen drag preserves negative DIP origins and mixed scaling',()=>{
 const origin={bounds:box(100,100),cursor:{x:150,y:150}}
 assert.equal(dragBounds(origin,{x:-500,y:200}).x,-550)
 assert.equal(dragBounds(origin,{x:200,y:-400}).y,-450)
 assert.equal(dragBounds(origin,{x:2500,y:200}).x,2450)
})
test('internal horizontal and vertical monitor seams never dock',()=>{
 const all=[primary,left,above,right]
 for(const [b,d]of [[box(0,300),primary],[box(1700,300),primary],[box(300,0),primary],[box(300,-290),above],[box(1920,300),right]])assert.equal(docking(b,d,all),null)
})
test('external-edge peek and restore stay on the actual negative-origin monitor',()=>{
 const result=docking(box(-1920,300),left,[primary,left])
 assert.equal(result.edge,'left');assert.equal(result.hidden.x,-1920);assert.equal(result.expanded.x,-1920)
 assert.equal(docking(box(4260,300),right,[primary,right]).edge,'right')
})
test('disconnected display bounds recover to a visible remaining work area',()=>{
 assert.deepEqual(fitBounds(box(-1700,-1000),primary.workArea),box(0,0))
 const small=display(5,-1280,100,1280,720)
 assert.deepEqual(fitBounds(box(-2000,900),small.workArea),box(-1280,530))
})
test('staggered monitors dock only on exposed edges',()=>{
 const neighbor=display(7,1920,600)
 assert.equal(docking(box(1700,100),primary,[primary,neighbor]).edge,'right')
 assert.equal(docking(box(1700,700),primary,[primary,neighbor]),null)
})
