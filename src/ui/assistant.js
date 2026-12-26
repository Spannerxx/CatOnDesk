// The DSH conversation service owns upload receipts, model selection and queueing.
export function assistantDestination(tasks,id){
  const target=tasks.find(t=>t.id===id)
  if(!target)throw Error('请选择仍在列表中的目标会话')
  if(target.mood==='waiting')throw Error('请先到会话处理待确认事项')
  return target
}
export function assistantFile(files){
  if(files.length!==1)throw Error('每次请选择一个文件')
  const file=files[0]
  if(!file.size||file.size>20*1024*1024)throw Error('请选择非空且不超过 20 MB 的文件')
  return file
}
export function awaitUpload(store,id,signal){
  return new Promise((resolve,reject)=>{
    let unsubscribe
    const cancel=()=>finish(Error('上传已取消或超时'))
    function finish(error){
      unsubscribe?.()
      signal.removeEventListener('abort',cancel)
      if(error)reject(error)
      else resolve()
    }
    const check=()=>{
      const entry=store.getSnapshot()[id]
      if(entry?.status==='ready')finish()
      else if(!entry||entry.status==='error')finish(Error('附件上传失败，请检查 DSH 的文件限制'))
    }
    if(signal.aborted)return cancel()
    signal.addEventListener('abort',cancel,{once:true})
    unsubscribe=store.subscribe(check)
    check()
  })
}
export async function submitAssistant(ctx,list,id,text,file,signal){
  assistantDestination(list(),id)
  const prompt=text.trim()||(file?'请分析附件，概括主要内容、问题和建议。':'')
  if(!prompt||prompt.length>8000)throw Error('请填写不超过 8000 字的问题')
  if(file)assistantFile([file])
  const sessions=ctx.get('sessions'),chat=ctx.get('conversation')
  if(!sessions?.using||!chat?.sendSession||file&&(!chat.createDrafts||!chat.fileUploads||!chat.releaseDraftAttachments))
    throw Error('当前 DSH 缺少会话或附件接口，请打开原会话操作')
  await sessions.using(id,{source:'CatOnDesk',facets:{conversation:true},signal},async reference=>{
    const session=reference.binding.session
    if(session.sessionId!==id)throw Error('会话已切换，请重新选择')
    assistantDestination(list(),id)
    signal.throwIfAborted()
    const drafts=file?chat.createDrafts(id,[file],true):[]
    let accepted=false
    try{
      if(file)await awaitUpload(chat.fileUploads,drafts[0].id,signal)
      assistantDestination(list(),id)
      signal.throwIfAborted()
      const response=await chat.sendSession(session,prompt,drafts.map(d=>d.id),'queue',signal,()=>{accepted=true})
      if(response?.kind!=='success'&&!accepted)throw Error('DSH 未确认接收，请查看原会话')
      accepted=true
    }finally{
      if(!accepted&&drafts.length)chat.releaseDraftAttachments(drafts)
    }
  })
}
export async function captureAssistantFrame(media,doc){
  if(!media?.getDisplayMedia)throw Error('当前窗口无法截屏，请粘贴系统截图')
  const stream=await media.getDisplayMedia({video:true,audio:false})
  try{
    const video=doc.createElement('video')
    video.muted=true
    video.srcObject=stream
    await video.play()
    const canvas=doc.createElement('canvas')
    canvas.width=video.videoWidth;canvas.height=video.videoHeight
    if(!canvas.width||!canvas.height)throw Error('无法读取画面')
    canvas.getContext('2d').drawImage(video,0,0)
    const image=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
    if(!image)throw Error('截图失败')
    return new File([image],'屏幕截图.png',{type:'image/png'})
  }finally{for(const track of stream.getTracks())track.stop()}
}
export function createAssistant(React,h){
  return function Assistant({ctx,tasks,currentTasks,openTask,initialFile,onClose}){
    const [id,target]=React.useState(''),[text,write]=React.useState(''),[file,attach]=React.useState(null)
    const [url,preview]=React.useState(''),[message,tell]=React.useState(''),[busy,setBusy]=React.useState(false)
    const [filter,show]=React.useState('all'),[search,find]=React.useState('')
    const lock=React.useRef(null)
    const button=(name,onClick,props={})=>h('button',{type:'button',onClick,disabled:busy,...props},name)
    function pick(files){
      if(lock.current)return
      try{attach(assistantFile(files));tell('文件仅在本地预览，发送后交给 DSH 处理。')}
      catch(e){attach(null);tell(e.message)}
    }
    React.useEffect(()=>{if(initialFile)pick([initialFile])},[initialFile])
    React.useEffect(()=>{
      if(!file||!['image/jpeg','image/png','image/webp','image/gif'].includes(file.type)){preview('');return}
      const src=URL.createObjectURL(file)
      preview(src)
      return ()=>URL.revokeObjectURL(src)
    },[file])
    React.useEffect(()=>()=>lock.current?.abort(),[])
    async function send(){
      if(lock.current)return
      const abort=new AbortController()
      lock.current=abort;setBusy(true);tell('正在提交给 DSH…')
      const timeout=setTimeout(()=>abort.abort(),120000)
      try{
        await submitAssistant(ctx,currentTasks,id,text,file,abort.signal)
        write('');attach(null);tell('已提交。打开目标会话查看回复。')
      }catch(error){tell(abort.signal.aborted?'操作超时，请先检查目标会话再重试':error.message)}
      finally{clearTimeout(timeout);lock.current=null;setBusy(false)}
    }
    const selected=tasks.find(t=>t.id===id)
    const groups={all:'全部',waiting:'待处理',active:'运行中',error:'失败',happy:'已完成'}
    const group=t=>['coding','thinking'].includes(t.mood)?'active':t.mood
    const rank={waiting:0,error:1,active:2,happy:3,idle:4}
    const rows=tasks.filter(t=>(filter==='all'||group(t)===filter)&&t.title.toLowerCase().includes(search.toLowerCase()))
      .sort((a,b)=>rank[group(a)]-rank[group(b)])
    return h('div',{className:'ep-assistant',onDragOver:e=>e.preventDefault(),onDrop:e=>{e.preventDefault();e.stopPropagation();pick(e.dataTransfer.files)},
      onPaste:e=>{if(e.clipboardData.files.length){e.preventDefault();pick(e.clipboardData.files)}}},
      h('div',{className:'ep-row'},h('h2',null,'快捷对话'),onClose&&button('关闭',onClose)),
      h('select',{'aria-label':'目标会话',value:selected?id:'',disabled:busy,onChange:e=>{target(e.target.value);tell('')}},
        h('option',{value:''},'选择接收消息的 DSH 会话'),...tasks.map(t=>h('option',{key:t.id,value:t.id},t.title+' · '+t.id.slice(-6)))),
      h('textarea',{placeholder:'输入问题、拖入一个文件，或粘贴截图',maxLength:8000,rows:4,value:text,disabled:busy,onChange:e=>write(e.target.value)}),
      h('div',{className:'ep-row'},
        h('label',null,'选择文件 ',h('input',{type:'file',disabled:busy,onChange:e=>{if(e.target.files.length)pick(e.target.files);e.target.value=''}})),
        button('截取画面',async()=>{try{pick([await captureAssistantFrame(navigator.mediaDevices,document)])}catch{tell('未获得截图，可用系统截图后粘贴。')}})),
      file&&h('div',{className:'ep-memory'},url&&h('img',{src:url,alt:'待发送图片预览'}),file.name+' · '+Math.ceil(file.size/1024)+' KB',button('移除',()=>{attach(null);tell('')})),
      h('p',{className:'ep-muted'},'文件上限 20 MB。发送后将使用目标会话的模型和权限。'),
      h('div',{className:'ep-row'},
        button(busy?'发送中…':'发送到所选会话',send,{disabled:busy||!selected||selected.mood==='waiting'||(!file&&!text.trim())}),
        selected&&button(selected.mood==='waiting'?'打开会话处理待确认事项':'打开目标会话',()=>openTask(id)),
        !file&&button('新会话草稿',()=>ctx.uiWorkspace.startSession(undefined,{prompt:text,whenDraftExists:'append'}),{disabled:busy||!text.trim()||!ctx.uiWorkspace?.startSession})),
      h('p',{role:'status'},message),
      h('h2',null,'多会话任务'),h('div',{className:'ep-row'},...Object.entries(groups).map(([key,name])=>button(name+' '+tasks.filter(t=>key==='all'||group(t)===key).length,()=>show(key),{key,'aria-pressed':filter===key}))),
      h('input',{placeholder:'搜索任务名称',type:'search',value:search,onChange:e=>find(e.target.value)}),
      !rows.length&&h('p',null,'没有匹配的任务'),
      ...rows.map(t=>h('div',{key:t.id,className:'ep-task'},button(t.title,()=>openTask(t.id)),h('span',null,groups[group(t)]||'空闲'),
        button(t.id===id?'当前目标':'选为目标',()=>{target(t.id);tell('')}))))
  }
}
