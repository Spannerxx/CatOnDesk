import {readFile,mkdir} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {join,dirname,resolve} from 'node:path'
import {stageRelease} from './release-layout.mjs'
const root=fileURLToPath(new URL('../',import.meta.url)),manifest=JSON.parse(await readFile(join(root,'package.json'),'utf8'))
const destination=process.argv[2]?resolve(process.argv[2]):join(dirname(root),'releases','emotion-pet-'+manifest.version)
await mkdir(dirname(destination),{recursive:true})
console.log(await stageRelease({root,destination,platform:process.platform}))
console.log('Load the emotion-pet subdirectory in DSH; keep the companion beside it. Existing releases are never overwritten.')
