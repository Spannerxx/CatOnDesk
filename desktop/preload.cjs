const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('petDesktop', {
  offer:file=>ipcRenderer.invoke('pet:offer',file),
  init: () => ipcRenderer.invoke('pet:init'),
  action: id => ipcRenderer.send('pet:action', id),
  drag: phase => ipcRenderer.send('pet:drag',phase),
  openTask:()=>ipcRenderer.send('pet:open-task'),
  copy: () => ipcRenderer.send('pet:copy'),
  close: () => ipcRenderer.send('pet:close'),
  expand: () => ipcRenderer.send('pet:expand'),
  onSnapshot: fn => ipcRenderer.on('pet:snapshot', (_, value) => fn(value)),
  onSystem: fn => ipcRenderer.on('pet:system', (_, value) => fn(value)),
  onMotion: fn => ipcRenderer.on('pet:motion', (_, value) => fn(value)),
  onDock: fn => ipcRenderer.on('pet:dock', (_, value) => fn(value)),
  onTyping: fn => ipcRenderer.on('pet:typing', () => fn()),
  onPointer:fn=>ipcRenderer.on('pet:pointer',(_,value)=>fn(value)),
  configureInput:enabled=>ipcRenderer.invoke('pet:input-configure',enabled),
  onInputStatus:fn=>ipcRenderer.on('pet:input-status',(_,value)=>fn(value)),
})
