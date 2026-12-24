import {dockViewport} from '../src/ui/geometry.js'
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
export function docking(bounds,display,displays){
 const a=display.workArea,p=display.bounds,cx=clamp(bounds.x+bounds.width/2,p.x,right(p)-1),cy=clamp(bounds.y+bounds.height/2,p.y,bottom(p)-1)
 const edges=[['left',bounds.x-a.x,{x:p.x-1,y:cy}],['right',right(a)-right(bounds),{x:right(p),y:cy}],['top',bounds.y-a.y,{x:cx,y:p.y-1}],['bottom',bottom(a)-bottom(bounds),{x:cx,y:bottom(p)}]]
 for(const [edge,distance,probe]of edges){
  if(distance>=22)continue
  if(displays.some(d=>d.id!==display.id&&probe.x>=d.bounds.x&&probe.x<right(d.bounds)&&probe.y>=d.bounds.y&&probe.y<bottom(d.bounds)))continue
  const expanded=fitBounds(bounds,a)
  // Keep the hover target under the pointer when the pet opens.
  if(edge==='left')expanded.x=a.x
  if(edge==='right')expanded.x=right(a)-expanded.width
  if(edge==='top')expanded.y=a.y
  if(edge==='bottom')expanded.y=bottom(a)-expanded.height
  const hidden=fitBounds(dockViewport(edge,expanded,a),a)
  return {edge,expanded,hidden}
 }
 return null
}
