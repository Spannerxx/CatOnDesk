import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import {placeOnDisplay} from './displays.js'
/** Packaged-app diagnostic; runs only with --self-test and never records input or pairing keys. */
export async function runNativeSelfTest({win,screen,port,version,token,reportPath,trayImages=[]}){
 const report={platform:process.platform,architecture:process.arch,version,checks:[],displays:screen.getAllDisplays().length,passed:false}
 const check=(name,condition)=>{report.checks.push({name,passed:Boolean(condition)});assert.ok(condition,name)}
 try{
  check('independent-system-window',win.getParentWindow()===null)
  check('native-window-visible',win.isVisible())
  check('renderer-loaded',!win.webContents.isLoading())
  for(const {name,image} of trayImages){
   check(name+'-loaded',!image.isEmpty())
   check(name+'-high-dpi',image.getScaleFactors().includes(2))
   const bitmap=image.toBitmap(),alpha=[]
   for(let offset=3;offset<bitmap.length;offset+=4)alpha.push(bitmap[offset])
   check(name+'-transparent-silhouette',alpha.some(a=>a===0)&&alpha.some(a=>a>0))
  }
  const headers={Authorization:'Bearer '+token}
  const origin='http://127.0.0.1:'+port
  const health=await fetch(origin+'/health',{headers,signal:AbortSignal.timeout(3000)})
  check('authenticated-health-reports-build-version',health.ok&&(await health.json()).version===version)
  win.hide()
  const response=await fetch(origin+'/show',{method:'POST',headers,signal:AbortSignal.timeout(3000)})
  check('authenticated-show-restores-window',response.ok&&win.isVisible())
  const original=win.getBounds()
  for(const display of screen.getAllDisplays()){
   const destination=placeOnDisplay(display)
   win.setBounds(destination,false)
   for(let i=0;i<40;i++){const b=win.getBounds();if(b.x===destination.x&&b.y===destination.y)break;await new Promise(resolve=>setTimeout(resolve,50))}
   const actual=win.getBounds()
   check('move-to-display-'+display.id,actual.x===destination.x&&actual.y===destination.y)
  }
  win.setBounds(original,false)
  report.passed=true
 }finally{if(reportPath)await writeFile(reportPath,JSON.stringify(report,null,2)+'\n')}
 return report
}
