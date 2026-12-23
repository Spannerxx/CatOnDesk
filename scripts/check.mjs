import { readdir,readFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const root=fileURLToPath(new URL('../',import.meta.url))
function run(args){const result=spawnSync(process.execPath,args,{cwd:root,stdio:'inherit'});if(result.status!==0)process.exit(result.status||1)}
const [plugin,desktop]=await Promise.all(['package.json','desktop/package.json'].map(async path=>JSON.parse(await readFile(root+path,'utf8'))))
if(plugin.version!==desktop.version)throw Error('DSH plugin and desktop package versions must match')
for(const script of ['scripts/vendor.mjs','scripts/build.mjs','scripts/preview.mjs'])run([script])
const files=[]
async function scan(dir){for(const entry of await readdir(root+dir,{withFileTypes:true})){const path=dir+'/'+entry.name;if(entry.isDirectory()){if(!['node_modules','dist','.cache'].includes(entry.name))await scan(path)}else if(/\.(?:[cm]?js)$/.test(path))files.push(path.slice(1))}}
for(const dir of ['/src','/desktop','/scripts','/test'])await scan(dir)
for(const file of ['index.js','client.js',...files])run(['--check',file])
// Verify standalone preview embeds its runtime, rather than relying on sibling JS/CSS.
const preview=await readFile(root+'docs/preview.html','utf8')
if(/<script\s+src=|<link[^>]+stylesheet/.test(preview))throw Error('Preview must be self-contained')
run(['--test',...files.filter(file=>file.startsWith('test/')&&file.endsWith('.test.js'))])
console.log(`Checked ${files.length+2} JavaScript files, standalone preview, and all regression tests.`)
