import {cp,mkdir,readFile,readdir,lstat,writeFile} from 'node:fs/promises'
import {join,resolve,sep} from 'node:path'
export async function stageRelease({root,destination,platform}){
 root=resolve(root);destination=resolve(destination)
 if(destination===root||destination.startsWith(root+sep))throw Error('Release must be outside the plugin source directory')
 if(!['darwin','win32'].includes(platform))throw Error('Release supports macOS and Windows')
 const native=platform==='darwin'?'EmotionPet.app':'EmotionPet-win'
 await lstat(join(root,'desktop','dist',native))
 await mkdir(destination,{recursive:false})
 const plugin=join(destination,'emotion-pet'),excluded=new Set(['node_modules','dist','.git','.cache','module-cache'])
 await mkdir(plugin)
 const entries=['package.json','index.js','client.js','cordis.patch.yml','icon.svg','README.md','THIRD_PARTY.md','locale','src','desktop','docs','scripts','vendor','test']
 for(const name of entries){
  try{await lstat(join(root,name))}catch{continue}
  await cp(join(root,name),join(plugin,name),{recursive:true,verbatimSymlinks:true,filter:path=>{
   const relative=path.slice(root.length+1)
   return relative!==['desktop','native','bin'].join(sep)&&!relative.split(sep).some(part=>excluded.has(part))
  }})
 }
 let bytes=0,files=0
 async function scan(directory){for(const entry of await readdir(directory,{withFileTypes:true})){const path=join(directory,entry.name),info=await lstat(path);if(info.isSymbolicLink())throw Error('Plugin release must not contain symlinks: '+path);if(entry.isDirectory())await scan(path);else{bytes+=info.size;files++}}}
 await scan(plugin)
 if(bytes>200*1024*1024||files>5000)throw Error('Plugin payload is too large for content verification')
 await cp(join(root,'desktop','dist',native),join(destination,native),{recursive:true,verbatimSymlinks:true})
 const manifest=JSON.parse(await readFile(join(plugin,'package.json'),'utf8'))
 const receipt={version:manifest.version,platform,plugin:'emotion-pet',companion:native,pluginBytes:bytes,pluginFiles:files}
 await writeFile(join(destination,'release-info.json'),JSON.stringify(receipt,null,2)+'\n')
 await writeFile(join(destination,'INSTALL.txt'),platform==='win32'?`Windows global desktop pet ${manifest.version}\n\nKeep emotion-pet and EmotionPet-win in this folder.\nLoad emotion-pet in DSH, approve the update and restart DSH.\nClick the global desktop pet button on the pet home page.\nThe pet runs as EmotionPet-win/EmotionPet.exe outside the DSH window.\nUse the tray menu to move the pet to any attached display.\nNo Node.js installation is needed to run this packaged application.\n`:`Mac global desktop pet ${manifest.version}\nKeep emotion-pet and EmotionPet.app in the same folder.\nLoad emotion-pet in DSH, approve the update and restart DSH.\n`)
 return {...receipt,destination}
}
