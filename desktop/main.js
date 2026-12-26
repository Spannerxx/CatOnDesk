import {createRoaming} from './roaming.js'
import {createEnvironment} from './environment.js'
import { net, powerMonitor, app, BrowserWindow, ipcMain, screen, clipboard, Tray, Menu, nativeImage, nativeTheme, shell } from 'electron'
import { fileURLToPath } from 'node:url'
import { createBridge } from './bridge.js'
import {mkdir,writeFile,rename,readFile,unlink} from 'node:fs/promises'
import {dirname,join} from 'node:path'
import {homedir} from 'node:os'
import {mkdirSync} from 'node:fs'
import {dragBounds,fitBounds,docking,placeOnDisplay,displayChoices} from './displays.js'
import {createGlobalInput} from './global-input.js'
import {createInputState} from './input-state.js'
import {configureGlobalWindow} from './window-policy.js'
import {createTrayImage} from './tray-image.js'
import {runNativeSelfTest} from './self-test.js'
const selfTest=process.argv.includes('--self-test')
let win, bridge, snapshot = null, dock = null, expanded = null, timer, staleTimer, dragTimer, pointerTimer,tray
app.setName('CatOnDesk')
if(!process.env.EMOTION_PET_METADATA)process.env.EMOTION_PET_METADATA=join(process.env.DSH_HOME||join(homedir(),'.dsh'),'emotion-pet','companion.json')
if(process.env.EMOTION_PET_METADATA){const directory=join(dirname(process.env.EMOTION_PET_METADATA),'desktop-runtime');mkdirSync(directory,{recursive:true,mode:0o700});app.setPath('userData',directory);app.setPath('sessionData',directory)}
if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => win?.show())
  app.whenReady().then(async () => {
    app.dock?.hide()
    const inputState=createInputState(),inputPath=join(app.getPath('userData'),'global-input.json')
    let inputEnabled=true,inputStatus='off',input=null
    let locked=false,suspended=false
    powerMonitor.on('lock-screen',()=>{locked=true})
    powerMonitor.on('unlock-screen',()=>{locked=false})
    powerMonitor.on('suspend',()=>{suspended=true})
    powerMonitor.on('resume',()=>{suspended=false})
    const present=()=>Boolean(win&&!win.isDestroyed()&&win.isVisible()&&!win.isMinimized()&&!locked&&!suspended&&powerMonitor.getSystemIdleState(300)==='active')
    bridge = createBridge(value => { snapshot = value; if(win && !win.isDestroyed()){win.setAlwaysOnTop(value.prefs.top,'floating');win.setIgnoreMouseEvents(value.prefs.passThrough,{forward:true});win.webContents.send('pet:snapshot', value)} },selfTest?0:19437,{version:app.getVersion(),present,input:()=>inputState.snapshot(),configureInput,show:()=>{if(win&&!win.isDestroyed()){environment.manual(true);expand();win.showInactive()}}})
    const port=await bridge.listen()
    const initialDisplay=screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
    win = new BrowserWindow({ ...placeOnDisplay(initialDisplay), transparent: true, frame: false, resizable: false, alwaysOnTop: true, skipTaskbar: true, webPreferences: { preload: fileURLToPath(new URL('./preload.cjs', import.meta.url)), contextIsolation: true, nodeIntegration: false, sandbox: true } })
    win.setAlwaysOnTop(true, 'floating')
    configureGlobalWindow(win,process.platform)
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    win.webContents.on('will-navigate', e => e.preventDefault())
    ipcMain.handle('pet:offer',(event,file)=>event.sender===win.webContents&&Boolean(snapshot&&Date.now()-snapshot.at<6000)&&bridge.offer(file))
    ipcMain.handle('pet:init', () => ({ token: bridge.token, snapshot,input:inputState.snapshot() }))
    ipcMain.handle('pet:input-configure',(_,enabled)=>{if(typeof enabled!=='boolean')return;configureInput(enabled,true);return inputState.snapshot()})
    const roaming=createRoaming(win,screen,()=>!selfTest&&!environment.tracking()&&!dragging&&!dock&&!hoverExpanded&&snapshot&&
      Date.now()-snapshot.at<6000&&snapshot.mood==='idle'&&snapshot.prefs.idle&&!snapshot.prefs.reduced&&present(),
      value=>win.webContents.send('pet:motion',value))
    const environment=createEnvironment(win,screen,net,powerMonitor,(bounds,jump)=>{
      roaming.stop()
      clearTimeout(timer)
      if(jump)win.webContents.send('pet:motion',{kind:'pounce'})
      win.setBounds(bounds,false)
    })
    app.on('before-quit',()=>environment.stop())
    pointerTimer=setInterval(()=>{
      if(win.isDestroyed())return
      const cursor=screen.getCursorScreenPoint()
      if(!selfTest)environment.tick(snapshot&&Date.now()-snapshot.at<6000?snapshot.prefs:{},cursor,
        Boolean(dragging||locked||suspended),Boolean(dock||hoverExpanded))
      roaming.tick(cursor,snapshot?.prefs)
      if(inputState.pointer(cursor,win.getBounds()))win.webContents.send('pet:pointer',inputState.snapshot().pointer)
    },40)
    ipcMain.on('pet:action', (_, id) => { if (snapshot && Date.now()-snapshot.at < 6000) bridge.queue(id) })
    let dragging=null, hoverExpanded=false, dragMotion
    function expand(){
      if(!expanded || !dock)return
      dock=null
      hoverExpanded=true
      win.setBounds(expanded,false)
      win.webContents.send('pet:dock',null)
      clearTimeout(timer)
      timer=setTimeout(snap,1600)
    }
    function moveDrag(){
      if(!dragging||!win||win.isDestroyed())return
      const next=dragBounds(dragging,screen.getCursorScreenPoint()),current=win.getBounds()
      if(next.x!==current.x||next.y!==current.y)win.setBounds(next,false)
    }
    function finishDrag(){
      if(!dragging)return
      moveDrag()
      const cursor=screen.getCursorScreenPoint()
      const dx=cursor.x-dragging.cursor.x,dy=cursor.y-dragging.cursor.y
      if(dx||dy)dragMotion={dx,dy}
      dragging=null;clearInterval(dragTimer);clearTimeout(timer);timer=setTimeout(snap,1600)
    }
    ipcMain.on('pet:drag',(_,phase)=>{
      if(phase==='begin'){environment.manual();roaming.stop();clearTimeout(timer);clearInterval(dragTimer);expand();hoverExpanded=false;dragging={cursor:screen.getCursorScreenPoint(),bounds:win.getBounds()};dragTimer=setInterval(moveDrag,16)}
      else if(phase==='move')moveDrag()
      else if(phase==='end')finishDrag()
    })
    win.on('blur',finishDrag)
    ipcMain.on('pet:open-task',()=>{if(snapshot&&Date.now()-snapshot.at<6000)bridge.queue('open-task')})
    ipcMain.on('pet:copy', () => clipboard.writeText(bridge.token))
    ipcMain.on('pet:close', () => app.quit())
    ipcMain.on('pet:expand',expand)
    function snap(){
      if(!win||win.isDestroyed()||dock||dragging||roaming.moving()||environment.tracking())return
      const bounds=win.getBounds(),result=docking(bounds,screen.getDisplayMatching(bounds),screen.getAllDisplays(),dragMotion)
      if(!result)return
      if(hoverExpanded){
        const {x,y}=screen.getCursorScreenPoint()
        if(x>=bounds.x && x<bounds.x+bounds.width && y>=bounds.y && y<bounds.y+bounds.height){
          timer=setTimeout(snap,350)
          return
        }
        hoverExpanded=false
      }
      dock=result.edge;expanded=result.expanded
      win.setBounds(result.hidden,false);win.webContents.send('pet:dock',dock)
    }
    win.on('move',()=>{clearTimeout(timer);if(!dragging&&!selfTest&&!roaming.moving()&&!environment.tracking())timer=setTimeout(snap,1600)})
    function recoverDisplay(){
      environment.reset();roaming.stop();finishDrag();clearTimeout(timer)
      if(!win||win.isDestroyed())return
      const bounds=dock&&expanded?expanded:win.getBounds()
      dock=null;expanded=null;hoverExpanded=false;dragMotion=undefined
      win.setBounds(fitBounds(bounds,screen.getDisplayMatching(bounds).workArea),false)
      win.webContents.send('pet:dock',null)
    }
    screen.on('display-removed',recoverDisplay)
    screen.on('display-metrics-changed',recoverDisplay)
    screen.on('display-added',()=>{if(tray)refreshTray()})
    screen.on('display-removed',()=>{if(tray)refreshTray()})
    screen.on('display-metrics-changed',()=>{if(tray)refreshTray()})
    staleTimer = setInterval(() => { if (snapshot && Date.now()-snapshot.at > 6000) win?.webContents.send('pet:snapshot', { ...snapshot, mood: 'offline' }) }, 2000)
    await win.loadFile(fileURLToPath(new URL('./index.html', import.meta.url)))
    try{inputEnabled=JSON.parse(await readFile(inputPath,'utf8')).enabled===true}catch{}
    if(selfTest)inputEnabled=false
    const inputLabels={off:'已关闭',starting:'正在连接',ready:'已开启', 'permission-required':'需要输入监控权限',unavailable:'不可用，请重新开启'}
    input=createGlobalInput({executable:fileURLToPath(new URL('./native/bin/keyboard-monitor'+(process.platform==='win32'?'.exe':''),import.meta.url)),onPulse:()=>{inputState.pulse();if(!win.isDestroyed())win.webContents.send('pet:typing')},onStatus:value=>{inputStatus=value;inputState.keyboard(inputEnabled,value);if(!win.isDestroyed())win.webContents.send('pet:input-status',inputState.snapshot());if(tray)refreshTray()}})
    function configureInput(enabled,request=false){
      const permissionRequired=inputStatus==='permission-required'
      inputEnabled=enabled;void writeFile(inputPath,JSON.stringify({enabled}),{mode:0o600}).catch(()=>{})
      if(enabled)input?.start(request);else input?.stop()
      if(enabled&&request&&permissionRequired&&process.platform==='darwin')void shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ListenEvent').catch(()=>{})
      if(tray)refreshTray()
    }
    app.on('before-quit',()=>input.stop())
    const image=createTrayImage(nativeImage,process.platform,nativeTheme.shouldUseDarkColorsForSystemIntegratedUI)
    tray=new Tray(image)
    nativeTheme.on('updated',()=>{if(tray&&!tray.isDestroyed())tray.setImage(createTrayImage(nativeImage,process.platform,nativeTheme.shouldUseDarkColorsForSystemIntegratedUI))})
    tray.setToolTip('CatOnDesk')
    function moveToDisplay(id){
      const display=screen.getAllDisplays().find(d=>d.id===id)
      if(!display)return
      environment.manual(true);roaming.stop();dragging=null;clearInterval(dragTimer);clearTimeout(timer);dock=null;expanded=null;hoverExpanded=false;dragMotion=undefined
      win.setBounds(placeOnDisplay(display),false);win.showInactive();win.webContents.send('pet:dock',null)
    }
    function refreshTray(){if(!tray||tray.isDestroyed())return;tray.setContextMenu(Menu.buildFromTemplate([
      {label:'显示宠物',click:()=>{environment.manual(true);win.show();expand()}},
      {label:'隐藏宠物',click:()=>{environment.manual();win.hide()}},
      {label:'恢复到当前屏幕',click:()=>moveToDisplay(screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).id)},
      {label:'移动到显示器',submenu:displayChoices(screen.getAllDisplays()).map(d=>({label:d.label,click:()=>moveToDisplay(d.id)}))},
      {label:'打开当前任务',click:()=>bridge.queue('open-task')},
      {type:'separator'},
      {label:'跨应用敲键盘响应',type:'checkbox',checked:inputEnabled,enabled:['darwin','win32'].includes(process.platform),click:item=>{
        configureInput(item.checked,true)
      }},
      {label:'键盘响应：'+inputLabels[inputStatus],enabled:false},
      {label:'重新连接键盘响应',enabled:inputEnabled,click:()=>input.start(true)},
      ...(process.platform==='darwin'?[{label:'打开输入监控权限设置',click:()=>{void shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ListenEvent').catch(()=>{})}}]:[]),
      {type:'separator'},{label:'退出 CatOnDesk',click:()=>app.quit()},
    ]))}
    refreshTray()
    if(inputEnabled&&['darwin','win32'].includes(process.platform))input.start()
    else{inputState.keyboard(false,'off');win.webContents.send('pet:input-status',inputState.snapshot())}
    if(process.env.EMOTION_PET_METADATA){
      const path=process.env.EMOTION_PET_METADATA
      await mkdir(dirname(path),{recursive:true,mode:0o700})
      const temp=path+'.'+process.pid+'.tmp'
      await writeFile(temp,JSON.stringify({pid:process.pid,token:bridge.token}),{mode:0o600})
      await rename(temp,path)
    }
    if(selfTest){
      try{await runNativeSelfTest({win,screen,port,version:app.getVersion(),token:bridge.token,reportPath:process.env.EMOTION_PET_SELF_TEST_REPORT,trayImages:[{name:'tray-mac-template',image:createTrayImage(nativeImage,'darwin')},{name:'tray-windows-light',image:createTrayImage(nativeImage,'win32',false)},{name:'tray-windows-dark',image:createTrayImage(nativeImage,'win32',true)}]});app.quit()}
      catch(error){console.error('Desktop self-test failed:',error.message);app.exit(1)}
    }
  }).catch(error=>{console.error('CatOnDesk startup failed:',error?.message||error);app.exit(1)})
  app.on('window-all-closed', () => app.quit())
  app.on('before-quit', () => { clearTimeout(timer); clearInterval(pointerTimer);clearInterval(dragTimer); clearInterval(staleTimer);tray?.destroy(); bridge?.close();if(process.env.EMOTION_PET_METADATA)void readFile(process.env.EMOTION_PET_METADATA,'utf8').then(v=>{if(JSON.parse(v).pid===process.pid)return unlink(process.env.EMOTION_PET_METADATA)}).catch(()=>{}) })
}
