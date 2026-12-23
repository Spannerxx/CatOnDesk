import {fileURLToPath} from 'node:url'
import {readFileSync} from 'node:fs'
/** macOS uses an alpha template; Windows adapts the sitting silhouette to the taskbar theme. */
export function createTrayImage(nativeImage,platform,darkSystemTheme=false){
 const file=platform==='darwin'?'tray-iconTemplate.png':'tray-icon.png'
 // Explicitly include every density on Windows as well as macOS.
 const image=nativeImage.createFromPath(fileURLToPath(new URL(file,import.meta.url)))
 if(image.isEmpty())throw Error('Missing tray icon: '+file)
 for(const scaleFactor of [2,3])if(!image.getScaleFactors().includes(scaleFactor))image.addRepresentation({scaleFactor,buffer:readFileSync(new URL(file.replace('.png','@'+scaleFactor+'x.png'),import.meta.url))})
 if(platform==='darwin')image.setTemplateImage(true)
 if(platform==='win32'&&darkSystemTheme){
  const light=nativeImage.createEmpty()
  for(const scaleFactor of image.getScaleFactors()){
   const bitmap=image.toBitmap({scaleFactor}),edge=Math.sqrt(bitmap.length/4)
   if(!Number.isInteger(edge))throw Error('Tray artwork must be square RGBA')
   // Windows NativeImage bitmaps are BGRA; preserve alpha and tint the glyph white.
   for(let offset=0;offset<bitmap.length;offset+=4)bitmap[offset]=bitmap[offset+1]=bitmap[offset+2]=bitmap[offset+3]
   const frame=nativeImage.createFromBitmap(bitmap,{width:edge,height:edge})
   light.addRepresentation({scaleFactor,buffer:frame.toPNG()})
  }
  return light
 }
 return image
}
