import {readdir} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
const root=fileURLToPath(new URL('../',import.meta.url))
const files=(await readdir(new URL('../test/',import.meta.url))).filter(file=>file.endsWith('.test.js')).sort().map(file=>'test/'+file)
const result=spawnSync(process.execPath,['--test',...files],{cwd:root,stdio:'inherit'})
if(result.error)console.error(result.error.message)
process.exitCode=result.status??1
