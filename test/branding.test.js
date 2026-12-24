import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8')
test('CatOnDesk branding is consistent across locale, client panel, preview and desktop',async()=>{
 for(const file of ['locale/zh.json','locale/en.json'])assert.equal(JSON.parse(await read(file)).meta.title,'CatOnDesk')
 for(const file of ['src/ui/client.js','client.js','desktop/index.html','desktop/main.js','docs/preview.html']){
  const source=await read(file)
  assert.match(source,/CatOnDesk/)
  assert.doesNotMatch(source,/情绪宠物|Emotion pet/i)
 }
 assert.match(await read('src/ui/client.js'),/CatOnDesk-backup\.json/)
})
test('rebranding preserves plugin identity, storage, projection and backup compatibility',async()=>{
 assert.equal(JSON.parse(await read('package.json')).name,'@local/emotion-pet')
 assert.match(await read('cordis.patch.yml'),/@local\/emotion-pet/)
 assert.match(await read('index.js'),/emotion_pet_account/)
 assert.match(await read('src/core/store.js'),/dsh\.emotion-pet\.v2/)
 assert.match(await read('src/host/backup.js'),/emotion-pet-backup/)
 assert.match(await read('desktop/main.js'),/['"]emotion-pet['"]/)
 assert.match(await read('scripts/package-desktop.mjs'),/local\.dsh\.emotion-pet/)
})
