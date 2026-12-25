import {execFileSync} from 'node:child_process'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import {dirname,join} from 'node:path'
import {cp,mkdir,writeFile,readFile,readdir,rm,rename,access} from 'node:fs/promises'
const root=fileURLToPath(new URL('../',import.meta.url)),require=createRequire(import.meta.url)
const manifest=JSON.parse(await readFile(join(root,'package.json'),'utf8'))
const mac=process.platform==='darwin'
if(!mac&&process.platform!=='win32')throw Error('Desktop packaging supports macOS and Windows')
await access(join(root,'desktop/native/bin',mac?'keyboard-monitor':'keyboard-monitor.exe'))
await access(join(root,'desktop/native/bin',mac?'window-monitor':'window-monitor.exe'))
const executable=process.env.EMOTION_PET_ELECTRON||require(require.resolve('electron',{paths:[join(root,'desktop')]}))
const source=mac?dirname(dirname(dirname(executable))):dirname(executable),destination=join(root,mac?'desktop/dist/CatOnDesk.app':'desktop/dist/CatOnDesk-win')
await mkdir(dirname(destination),{recursive:true})
await rm(destination,{recursive:true,force:true})
await cp(source,destination,{recursive:true,verbatimSymlinks:true})
if(!mac)await rename(join(destination,'electron.exe'),join(destination,'CatOnDesk.exe'))
const app=join(destination,mac?'Contents/Resources/app':'resources/app')
// A verified previously packaged Electron runtime may be reused; discard its embedded application.
await rm(app,{recursive:true,force:true})
await mkdir(app,{recursive:true})
await mkdir(join(app,'desktop'),{recursive:true})
for(const entry of await readdir(join(root,'desktop'))){if(['node_modules','dist','.DS_Store'].includes(entry))continue;await cp(join(root,'desktop',entry),join(app,'desktop',entry),{recursive:true,verbatimSymlinks:true,filter:path=>!path.includes('module-cache')})}
await cp(join(root,'src'),join(app,'src'),{recursive:true})
await writeFile(join(app,'package.json'),JSON.stringify({name:'emotion-pet-desktop',version:manifest.version,type:'module',main:'desktop/main.js'}))
if(mac){const plist=join(destination,'Contents/Info.plist')
const xml=(await readFile(plist,'utf8')).replace(/(<key>CFBundleIdentifier<\/key>\s*<string>)[^<]+/, '$1local.dsh.emotion-pet').replace(/(<key>CFBundleName<\/key>\s*<string>)[^<]+/, '$1CatOnDesk').replace(/(<key>CFBundleDisplayName<\/key>\s*<string>)[^<]+/, '$1CatOnDesk').replace(/(<key>CFBundleShortVersionString<\/key>\s*<string>)[^<]+/,'$1'+manifest.version).replace(/(<key>CFBundleVersion<\/key>\s*<string>)[^<]+/,'$1'+manifest.version)
await writeFile(plist,xml)
execFileSync('/usr/bin/codesign',['--force','--deep','--sign','-',destination],{stdio:'inherit'})
execFileSync('/usr/bin/codesign',['--verify','--deep','--strict',destination],{stdio:'inherit'})
}
console.log('Built desktop development application:',destination)
