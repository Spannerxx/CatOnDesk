import {test} from 'node:test'
import assert from 'node:assert/strict'
import {desktopCommand,packagedDesktop,desktopEnvironment} from '../src/host/desktop-platform.js'
import {nativeBuildPlan} from '../scripts/native-build-plan.mjs'
import {win32} from 'node:path'
import {configureGlobalWindow} from '../desktop/window-policy.js'
test('Mac companion joins all desktop spaces including full-screen apps without constraining Windows',()=>{
 const calls=[],window={setVisibleOnAllWorkspaces:(...args)=>calls.push(args)}
 configureGlobalWindow(window,'darwin')
 assert.deepEqual(calls,[[true,{visibleOnFullScreen:true,skipTransformProcessType:true}]])
 configureGlobalWindow({},'win32')
})
test('packaged Mac and Windows launches use embedded app without passing the source folder',()=>{
 const base={root:'/pet folder/desktop',directory:'/private pet',metadata:'/private pet/companion.json',packaged:true}
 const mac=desktopCommand({...base,platform:'darwin'})
 assert.equal(mac.program,'/usr/bin/open');assert.ok(mac.args.includes('/pet folder/desktop/dist/EmotionPet.app'));assert.equal(mac.args.includes('--args'),false)
 const win=desktopCommand({...base,platform:'win32'})
 assert.equal(win.program,win32.join(base.root,'dist','EmotionPet-win','EmotionPet.exe'));assert.deepEqual(win.args,[])
 assert.equal(packagedDesktop(base.root,'win32').executable,win.program)
 assert.throws(()=>packagedDesktop(base.root,'unsupported'),/macOS/)
})
test('Windows native compiler arguments preserve Unicode paths, spaces, and SystemRoot casing',()=>{
 const root='D:\\用户 工程\\pet #1\\desktop\\native',plan=nativeBuildPlan('win32',root,{SYSTEMROOT:'C:\\Windows'})
 assert.equal(plan.output,win32.join(root,'bin','keyboard-monitor.exe'))
 assert.equal(plan.commands.length,2)
 assert.equal(plan.commands[0].program,'C:\\Windows\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe')
 assert.ok(plan.commands[1].program.includes('Framework64'))
 assert.ok(plan.commands[0].args.includes('/out:'+plan.output))
 assert.equal(plan.commands[0].args.at(-1),win32.join(root,'keyboard.cs'))
 assert.equal(nativeBuildPlan('win32',root,{}).commands[0].program,plan.commands[0].program)
 assert.throws(()=>nativeBuildPlan('linux',root),/supports/)
})
test('Windows launch removes case-insensitive runtime flags and duplicate metadata names',()=>{
 const source={ELECTRON_RUN_AS_NODE:'1',electron_run_as_node:'1',Node_Options:'--inspect',Emotion_Pet_Metadata:'stale',PATH:'C:\\Tools'}
 assert.deepEqual(desktopEnvironment(source,'C:\\用户 空间\\companion.json','win32'),{PATH:'C:\\Tools',EMOTION_PET_METADATA:'C:\\用户 空间\\companion.json'})
 assert.equal(source.ELECTRON_RUN_AS_NODE,'1')
 assert.equal(desktopEnvironment({node_options:'unrelated'},'/pet/companion.json','darwin').node_options,'unrelated')
})
test('source launches preserve path arguments without shell interpolation',()=>{
 const base={root:'/pet folder/desktop',directory:'/private pet',metadata:'/private pet/companion.json',packaged:false}
 const mac=desktopCommand({...base,platform:'darwin',executable:'/runtime/Electron.app/Contents/MacOS/Electron'})
 assert.equal(mac.args[2],'/runtime/Electron.app');assert.deepEqual(mac.args.slice(-2),['--args',base.root])
 assert.deepEqual(desktopCommand({...base,platform:'win32',executable:'C:\\Pet Folder\\electron.exe'}),{program:'C:\\Pet Folder\\electron.exe',args:[base.root]})
})
