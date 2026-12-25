import {spawnSync} from 'node:child_process'
import {mkdir,access} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {nativeBuildPlan} from './native-build-plan.mjs'
const root=fileURLToPath(new URL('../desktop/native/',import.meta.url)),plan=nativeBuildPlan(process.platform,root)
await mkdir(plan.bin,{recursive:true})
let command
for(const candidate of plan.commands)try{await access(candidate.program);command=candidate;break}catch{}
if(!command)throw Error(process.platform==='darwin'?'缺少 Swift 编译器，请先安装 Xcode Command Line Tools':'缺少 .NET Framework 4 C# 编译器，请安装 Windows .NET Framework 开发工具')
const result=spawnSync(command.program,command.args,{stdio:'inherit',windowsHide:true})
if(result.error)console.error(result.error.message)
if(result.status!==0)process.exit(result.status??1)
await access(plan.output)
console.log('Built native input helper for',process.platform)

const windowArgs=command.args.map(arg=>arg.replace(/keyboard-monitor(?=(?:[.]exe)?$)/,'window-monitor').replace(/keyboard[.](swift|cs)$/,'window.$1'))
const windowBuild=spawnSync(command.program,windowArgs,{stdio:'inherit',windowsHide:true})
if(windowBuild.status!==0)process.exit(windowBuild.status??1)
await access(plan.output.replace('keyboard-monitor','window-monitor'))
console.log('Built window geometry helper for',process.platform)
