import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,mkdir,writeFile,readFile,access} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {stageRelease} from '../scripts/release-layout.mjs'
for(const platform of ['darwin','win32'])test(platform+' release separates native payload and excludes development caches',async()=>{
 const temp=await mkdtemp(join(tmpdir(),'pet-release-')),root=join(temp,'项目 source'),destination=join(temp,'release'),native=platform==='darwin'?'EmotionPet.app':'EmotionPet-win'
 await mkdir(join(root,'desktop','dist',native),{recursive:true});await writeFile(join(root,'desktop','dist',native,'runtime'),'native')
 await mkdir(join(root,'desktop','node_modules'),{recursive:true});await writeFile(join(root,'desktop','node_modules','unused'),'cache')
 await mkdir(join(root,'desktop','native','bin','module-cache'),{recursive:true});await writeFile(join(root,'desktop','native','bin','module-cache','unused'),'cache')
 await writeFile(join(root,'desktop','native','bin','keyboard-monitor'),'native helper')
 await writeFile(join(root,'package.json'),JSON.stringify({version:'2.1.2'}));await writeFile(join(root,'client.js'),'client')
 const result=await stageRelease({root,destination,platform})
 assert.equal(result.version,'2.1.2');assert.equal(await readFile(join(destination,native,'runtime'),'utf8'),'native')
 assert.match(await readFile(join(destination,'INSTALL.txt'),'utf8'),platform==='win32'?/EmotionPet-win/:/EmotionPet.app/)
 assert.equal(await readFile(join(destination,'emotion-pet','client.js'),'utf8'),'client')
 for(const name of ['node_modules','dist','native/bin/module-cache'])await assert.rejects(access(join(destination,'emotion-pet','desktop',name)))
 await access(join(destination,'emotion-pet','desktop/native/bin/keyboard-monitor'))
 await assert.rejects(stageRelease({root,destination,platform}),/EEXIST/)
 await assert.rejects(stageRelease({root,destination:join(root,'release'),platform}),/outside/)
})
