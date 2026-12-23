import {posix,win32} from 'node:path'
const pathsFor=platform=>platform==='win32'?win32:posix
export function desktopEnvironment(source,metadata,platform){
  const env={...source}
  for(const key of Object.keys(env))if(['ELECTRON_RUN_AS_NODE','NODE_OPTIONS','EMOTION_PET_METADATA'].includes(platform==='win32'?key.toUpperCase():key))delete env[key]
  env.EMOTION_PET_METADATA=metadata
  return env
}
export function packagedDesktop(root,platform,external=false){
  const {join}=pathsFor(platform)
  const directory=external?join(root,'..','..'):join(root,'dist')
  if(platform==='darwin'){const bundle=join(directory,'EmotionPet.app');return {program:'/usr/bin/open',bundle,executable:join(bundle,'Contents','MacOS','Electron')}}
  if(platform==='win32'){const executable=join(directory,'EmotionPet-win','EmotionPet.exe');return {program:executable,executable}}
  throw Error('桌面伴侣目前支持 macOS 和 Windows')
}
export function desktopCommand({root,platform,packaged,executable,metadata,directory,layout=packagedDesktop(root,platform)}){
  const {join,dirname}=pathsFor(platform)
  if(platform==='win32')return {program:packaged?layout.program:executable,args:packaged?[]:[root]}
  const bundle=packaged?layout.bundle:dirname(dirname(dirname(executable)))
  return {program:'/usr/bin/open',args:['-n','-a',bundle,'--env','EMOTION_PET_METADATA='+metadata,'--stdout',join(directory,'desktop.log'),'--stderr',join(directory,'desktop.log'),...(packaged?[]:['--args',root])]}
}
