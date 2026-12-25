import {dockCandidates,dockViewport} from '../src/ui/geometry.js'
/** Electron screen and window coordinates are DIP; negative monitor origins are valid. */
const right=r=>r.x+r.width, bottom=r=>r.y+r.height
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(Math.max(lo,hi),v))
export function dragBounds(origin,cursor){return {...origin.bounds,x:Math.round(origin.bounds.x+cursor.x-origin.cursor.x),y:Math.round(origin.bounds.y+cursor.y-origin.cursor.y)}}
export function fitBounds(bounds,area){return {...bounds,x:clamp(bounds.x,area.x,right(area)-bounds.width),y:clamp(bounds.y,area.y,bottom(area)-bounds.height)}}
export function placeOnDisplay(display,size={width:220,height:330}){
 const area=display.workArea
 return fitBounds({...size,x:area.x+area.width-size.width-10,y:area.y+area.height-size.height-20},area)
}
export function displayChoices(displays){return displays.map((display,index)=>({id:display.id,label:`显示器 ${index+1}${display.label?' · '+display.label:''} · ${display.bounds.width}×${display.bounds.height}`}))}
// Project the entire visible peek onto the physical monitor edge. Even a
// partial overlap with an adjacent monitor makes this an internal seam.
function crossesSeam(edge,peek,screen,neighbor){
 if(edge==='left'||edge==='right'){
  const x=edge==='left'?screen.x-1:right(screen)
  return x>=neighbor.x&&x<right(neighbor)&&peek.y<bottom(neighbor)&&bottom(peek)>neighbor.y
 }
 const y=edge==='top'?screen.y-1:bottom(screen)
 return y>=neighbor.y&&y<bottom(neighbor)&&peek.x<right(neighbor)&&right(peek)>neighbor.x
}
export function docking(bounds,display,displays,motion){
 const a=display.workArea,fitted=fitBounds(bounds,a)
 for(const edge of dockCandidates(fitted,a,22,motion)){
  const expanded={...fitted}
  // Keep the hover target under the pointer when the pet opens.
  if(edge==='left')expanded.x=a.x
  if(edge==='right')expanded.x=right(a)-expanded.width
  if(edge==='top')expanded.y=a.y
  if(edge==='bottom')expanded.y=bottom(a)-expanded.height
  const hidden=fitBounds(dockViewport(edge,expanded,a),a)
  if(displays.some(d=>d.id!==display.id&&crossesSeam(edge,hidden,display.bounds,d.bounds)))continue
  return {edge,expanded,hidden}
 }
 return null
}
