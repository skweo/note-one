import { useCallback, useLayoutEffect, useEffect, useMemo, useRef, useState, lazy, Suspense } from 'react'
import {Tabs,Outline,SearchDialog,pageOf,useJump,type Jump,type Go} from './Navigation'
import {Wiki} from './editor/Wiki'
import {passages,wikiLinkBlock,type Page} from './knowledge'
import { ListTree,Workflow,Table2,Sun,Moon,FolderSymlink,Settings,Pin,PinOff,FolderCog,FolderOpen,Archive,FolderMinus, Pencil, Copy, ExternalLink } from 'lucide-react'
import {PreferencesDialog,usePreferences} from './Preferences'
import {ImportCSV} from './ImportCSV'
import {Base} from './base/Base'
import {defaults,titleOf} from './base/model'
import {Folders} from './Folders'
import {useMath} from './math/Math'
import {formula,tokens} from './math/latex'
import { useFolding } from './folding'
const Canvas=lazy(()=>import('./Canvas'))
import { createRoot,type Root } from 'react-dom/client'
import { BlockNoteView } from '@blocknote/mantine'
import { FormattingToolbarController, useCreateBlockNote } from '@blocknote/react'
import {schema,highlight} from './editor/code'
import {BlockSelection} from './editor/BlockSelection'
import {BlockControls,InsertMenu} from './editor/InsertMenu'
import {SelectionToolbar} from './editor/Tools'
import { zh } from '@blocknote/core/locales'
import type { BlockNoteEditor } from '@blocknote/core'
import '@blocknote/mantine/style.css'
import { ArrowLeft, ArchiveRestore, BookOpen, Check, ChevronDown, ChevronRight, Clock3, Database, Download, Ellipsis, FileText, FolderClosed, FolderInput, Image as Picture, PanelLeft, Plus, Redo2, Search, Star, Trash2, Undo2, Upload, X } from 'lucide-react'
import { createNote, download, loadNotes, parseBackup, readNote, save, saveBatch, type Note } from './storage'
import { Landscape } from './Landscape'
import './style.css'
import './motion.css'
import './theme.css'
import {EmojiMenu} from './editor/Emoji'
import './editor/editor.css'
import './preferences.css'
import {SidebarResize} from './SidebarResize'
import './base/views.css'
import {local,mcp} from './local'

const rootHost=window as Window & {__noteOneRoot?:Root}
const root=rootHost.__noteOneRoot??createRoot(document.getElementById('root')!)
rootHost.__noteOneRoot=root
if(import.meta.hot){
  import.meta.hot.dispose(()=>{
    root.unmount()
    delete rootHost.__noteOneRoot
  })
}
type Theme='light'|'dark'
const time=(n:Note)=>new Date(n.updated).toLocaleString('zh-CN',{month:'long',day:'numeric',hour:'2-digit',minute:'2-digit'})
type Modal='设置'|'搜索笔记'|'我的收藏'|'回收站'|'新建项目'|'移动到项目'|'项目设置'|'备份与导入'|'本地文件夹'|null
type SidebarOrder={folders:string[],notes:Record<string,string[]>,pinnedFolders:string[],archivedFolders:string[],projectPaths:Record<string,string>}
type ContextMenuState=
  | {kind:'project',folder:string,x:number,y:number}
  | {kind:'note',noteId:string,x:number,y:number,selectedText?:string}
  | {kind:'tab',noteId:string,x:number,y:number}
const sidebarOrderKey='note-one.sidebar.order'
function readSidebarOrder():SidebarOrder{
  try{
    const value=JSON.parse(localStorage.getItem(sidebarOrderKey)||'null') as Partial<SidebarOrder>|null
    return {folders:Array.isArray(value?.folders)?value.folders.filter(x=>typeof x==='string'):[],notes:value?.notes&&typeof value.notes==='object'?Object.fromEntries(Object.entries(value.notes).filter(([,ids])=>Array.isArray(ids)&&ids.every(id=>typeof id==='string'))):{},pinnedFolders:Array.isArray(value?.pinnedFolders)?value.pinnedFolders.filter(x=>typeof x==='string'):[],archivedFolders:Array.isArray(value?.archivedFolders)?value.archivedFolders.filter(x=>typeof x==='string'):[],projectPaths:value?.projectPaths&&typeof value.projectPaths==='object'?Object.fromEntries(Object.entries(value.projectPaths).filter(([,path])=>typeof path==='string')):{}}
  }catch{return {folders:[],notes:{},pinnedFolders:[],archivedFolders:[],projectPaths:{}}}
}

async function uploadFile(file:File):Promise<string>{
  return new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(String(reader.result))
    reader.onerror=()=>reject(reader.error)
    reader.readAsDataURL(file)
  })
}

const latexLanguages=new Set(['latex','tex','math','mathematics'])
function formulaMarkdownFromPaste(text:string,language=''){
  const raw=text.replace(/\r\n/g,'\n').trim()
  if(!raw)return null
  const fence=raw.match(/^```([^\n`]*)\n([\s\S]*?)\n?```$/)
  const hinted=fence?.[1].trim().toLowerCase()||language.trim().toLowerCase()
  const source=(fence?.[2]??raw).trim()
  const matches=[...tokens(source)]
  if(matches.length===1&&matches[0][0]===source&&formula(matches[0]))return source
  if(!latexLanguages.has(hinted))return null
  if(!source)return null
  return `$$${source}$$`
}

function Sheet({note,patch,api,focusTitle,theme,pages,go,jump,create}:{pages:Page[],go:Go,jump?:Jump,create:(title:string)=>Page,theme:Theme,note:Note,patch:(p:Partial<Note>)=>void,api:React.RefObject<BlockNoteEditor|null>,focusTitle:boolean}){
  const editor=useCreateBlockNote({initialContent:note.body,schema,extensions:[highlight],uploadFile,
    pasteHandler:({event,editor,defaultPasteHandler})=>{
      const text=event.clipboardData?.getData('text/plain')||''
      const html=event.clipboardData?.getData('text/html')||''
      const customLanguage=event.clipboardData?.getData('application/x-note-one-code-language')||''
      const htmlLanguage=html.match(/language-([a-z0-9+#-]+)/i)?.[1]||''
      const language=customLanguage||htmlLanguage
      const markdown=formulaMarkdownFromPaste(text,language)
      if(!markdown)return defaultPasteHandler()
      event.preventDefault()
      editor.pasteMarkdown(markdown)
      return true
    },
    dictionary:{...zh,slash_menu:{...zh.slash_menu,divider:{...zh.slash_menu.divider,
      title:'分割线',subtext:'插入水平分割线',aliases:[...zh.slash_menu.divider.aliases,'分隔线','分割线','水平线','---']}}}})
  useMath(editor)
  const expand=useFolding(editor,note.folded||[],folded=>patch({folded,body:editor.document}))
  useJump(editor,jump,expand)
  useEffect(()=>{
    api.current=editor
    return ()=>{api.current=null}
  },[editor,api])
  useEffect(()=>{
    const view=editor.prosemirrorView
    function codeBlock(node:Node|null){
      const element=node instanceof Element?node:node?.parentElement
      return element?.closest('[data-content-type="codeBlock"]')
    }
    function copy(event:ClipboardEvent){
      const selection=window.getSelection()
      if(!selection||selection.isCollapsed||!event.clipboardData)return
      const range=selection.rangeCount?selection.getRangeAt(0):null
      const start=codeBlock(range?.startContainer??null)
      const end=codeBlock(range?.endContainer??null)
      if(!start||start!==end)return
      const text=selection.toString()
      if(!text)return
      event.preventDefault()
      event.stopImmediatePropagation()
      event.clipboardData.clearData()
      event.clipboardData.setData('text/plain',text)
      const language=start.querySelector('select')?.value?.trim().toLowerCase()
      if(language)event.clipboardData.setData('application/x-note-one-code-language',language)
    }
    view.dom.addEventListener('copy',copy,true)
    return ()=>view.dom.removeEventListener('copy',copy,true)
  },[editor])
  return <article>
    {note.cover&&<Landscape/>}
    <input className="title" aria-label="笔记标题" autoFocus={focusTitle} value={note.title} placeholder="无标题笔记"
      onChange={e=>patch({title:e.target.value})}
      onKeyDown={e=>{
        if(e.key==='Enter'&&!e.nativeEvent.isComposing){
          e.preventDefault()
          editor.setTextCursorPosition(editor.document[0],'start')
          editor.focus()
        }
      }}/>
    <div className="meta"><span className="timestamp"><Clock3 size={15}/>最后编辑于 {time(note)} ·</span><BookOpen size={15}/>{note.folder}</div>
    <BlockNoteView sideMenu={false} slashMenu={false} editor={editor} theme={theme} formattingToolbar={false} emojiPicker={false} onChange={()=>patch({body:editor.document})}>
      <BlockControls expand={expand}/>
      <InsertMenu expand={expand}/>
      <EmojiMenu/>
      <FormattingToolbarController formattingToolbar={SelectionToolbar}/>
    </BlockNoteView>
    <Wiki editor={editor} pages={pages} open={p=>go(p.note)} create={create}/>
    <BlockSelection editor={editor} expand={expand}/>
  </article>
}

function App({initial}:{initial:Note[]}){
  const settings=usePreferences()
  const {theme}=settings
  const desktop=typeof window!=='undefined'&&'__TAURI_INTERNALS__' in window
  useEffect(()=>{
    if(typeof window==='undefined'||!('__TAURI_INTERNALS__' in window))return
    void import('@tauri-apps/api/window').then(({getCurrentWindow})=>getCurrentWindow().setTheme(theme).catch(()=>{}))
  },[theme])
  const [notes,setNotes]=useState(initial)
  const live=useRef(initial)
  const [id,setId]=useState(()=>initial.find(n=>!n.trash&&n.id===(sessionStorage.getItem('activePage')||localStorage.getItem('current')))?.id||initial.find(n=>!n.trash)?.id)
  const current=notes.find(n=>n.id===id&&!n.trash)
  const active=notes.filter(n=>!n.trash)
  const pages=active.map(pageOf)
  const [outline,setOutline]=useState(()=>localStorage.getItem('outline')==='open')
  const [jump,setJump]=useState<Jump>()
  const scroller=useRef<HTMLDivElement>(null)
  const scrollPositions=useRef(new Map<string,number>())
  useLayoutEffect(()=>{
    const el=scroller.current
    if(!id||!el)return
    el.scrollTop=scrollPositions.current.get(id)??0
    return ()=>{scrollPositions.current.set(id,el.scrollTop)}
  },[id])
  const [tabIds,setTabs]=useState<string[]>(()=>{
    let ids:string[]=[]
    try{ids=JSON.parse(sessionStorage.getItem('openPages')||'[]')}catch{}
    return [...new Set([...(Array.isArray(ids)?ids:[]),id].filter((key):key is string=>active.some(n=>n.id===key)))]
  })
  const tabs=tabIds.flatMap(key=>active.find(n=>n.id===key)??[])
  useEffect(()=>{
    sessionStorage.setItem('openPages',JSON.stringify(tabIds))
    if(id)sessionStorage.setItem('activePage',id)
    else sessionStorage.removeItem('activePage')
  },[tabIds,id])
  function closeTab(n:Note){
    const index=tabs.findIndex(tab=>tab.id===n.id)
    setTabs(old=>old.filter(key=>key!==n.id))
    if(n.id===id)select(tabs[index+1]||tabs[index-1])
  }
  function reorderTabs(from:string,to:string){
    setTabs(old=>{
      const next=old.slice(),fromIndex=next.indexOf(from),toIndex=next.indexOf(to)
      if(fromIndex<0||toIndex<0||fromIndex===toIndex)return old
      next.splice(fromIndex,1)
      next.splice(fromIndex<toIndex?toIndex-1:toIndex,0,from)
      return next
    })
  }
  const go:Go=(n,at)=>{
    select(n)
    if(at)setJump({id:n.id,block:at.block,node:at.node})
  }
  const [sidebarOrder,setSidebarOrder]=useState<SidebarOrder>(readSidebarOrder)
  useEffect(()=>{localStorage.setItem(sidebarOrderKey,JSON.stringify(sidebarOrder))},[sidebarOrder])
  const [showArchived,setShowArchived]=useState(false)
  const allFolders=useMemo(()=>[...new Set([...sidebarOrder.folders,...active.map(n=>n.folder)])],[active,sidebarOrder.folders])
  const folders=useMemo(()=>{
    const visible=[...sidebarOrder.folders,...allFolders.filter(folder=>!sidebarOrder.folders.includes(folder))]
      .filter(folder=>showArchived||!sidebarOrder.archivedFolders.includes(folder))
    const pinned=new Set(sidebarOrder.pinnedFolders)
    const order=new Map(visible.map((folder,index)=>[folder,index]))
    return visible.sort((a,b)=>(Number(pinned.has(b))-Number(pinned.has(a)))||(order.get(a)!-order.get(b)!))
  },[allFolders,sidebarOrder.folders,sidebarOrder.pinnedFolders,sidebarOrder.archivedFolders,showArchived])
  function orderedNotes(folder:string){
    const list=active.filter(n=>n.folder===folder)
    const order=sidebarOrder.notes[folder]||[]
    const rank=new Map(order.map((id,index)=>[id,index]))
    return list.sort((a,b)=>{
      const pinned=(b.pinnedAt?1:0)-(a.pinnedAt?1:0)
      if(pinned)return pinned
      return (rank.get(a.id)??Number.MAX_SAFE_INTEGER)-(rank.get(b.id)??Number.MAX_SAFE_INTEGER)||b.updated-a.updated
    })
  }
  function updateSidebarOrder(next:SidebarOrder){setSidebarOrder(next)}
  function selectProject(folder:string){setSelectedFolder(folder)}
  function createProject(name:string,workspace:string){
    const next=name.trim()
    if(!next)return
    if(!workspace){notify('请先选择项目工作区');return}
    if(allFolders.includes(next)){notify('该项目已存在');return}
    setSidebarOrder(old=>({...old,folders:[...old.folders,next],projectPaths:{...old.projectPaths,[next]:workspace}}))
    selectProject(next)
    setExpanded(old=>old.includes(next)?old:[...old,next])
    show(null)
    notify('项目已创建')
  }
  function renameFolder(from:string,to:string){
    const next=to.trim()
    if(!next){setRenameProject(null);return}
    if(next===from){setRenameProject(null);return}
    if(allFolders.includes(next)){notify('该项目已存在');return}
    const affected=live.current.filter(n=>n.folder===from)
    affected.forEach(n=>storeNote({...n,folder:next,updated:Date.now()}))
    setSidebarOrder(old=>{
      const notes={...old.notes,[next]:old.notes[from]||[]}
      delete notes[from]
      const projectPaths={...old.projectPaths}
      if(projectPaths[from]){projectPaths[next]=projectPaths[from];delete projectPaths[from]}
      return {...old,folders:old.folders.map(x=>x===from?next:x),notes,pinnedFolders:old.pinnedFolders.map(x=>x===from?next:x),archivedFolders:old.archivedFolders.map(x=>x===from?next:x),projectPaths}
    })
    setSelectedFolder(next)
    setExpanded(old=>old.map(x=>x===from?next:x))
    setRenameProject(null)
    setContextMenu(null)
    notify('项目已重命名')
  }
  function toggleProjectPin(folder:string){
    setSidebarOrder(old=>({...old,pinnedFolders:old.pinnedFolders.includes(folder)?old.pinnedFolders.filter(x=>x!==folder):[...old.pinnedFolders,folder]}))
    setContextMenu(null)
  }
  function archiveProject(folder:string){
    const archived=sidebarOrder.archivedFolders.includes(folder)
    setSidebarOrder(old=>({...old,archivedFolders:archived?old.archivedFolders.filter(x=>x!==folder):[...old.archivedFolders,folder]}))
    setContextMenu(null)
    if(!archived&&selectedFolder===folder)setSelectedFolder(folders.find(x=>x!==folder)||'')
    notify(archived?'项目已恢复':'项目已归档')
  }
  function removeProject(folder:string){
    const hasPages=active.some(n=>n.folder===folder)
    if(hasPages){notify('请先移动或删除项目内的页面');setContextMenu(null);return}
    setSidebarOrder(old=>{const projectPaths={...old.projectPaths};delete projectPaths[folder];return {...old,folders:old.folders.filter(x=>x!==folder),pinnedFolders:old.pinnedFolders.filter(x=>x!==folder),archivedFolders:old.archivedFolders.filter(x=>x!==folder),projectPaths}})
    setContextMenu(null)
    notify('项目已移除')
  }
  async function chooseFolder(){
    const result=await local('open',{kind:'pick'}) as {cancelled?:boolean,path?:string}
    return result.cancelled?'':(result.path||'')
  }
  function workspaceName(path:string){
    return path.replace(/[\\/]+$/,'').split(/[\\/]/).pop()||'新项目'
  }
  async function pickNewProjectWorkspace(){
    setWorkspaceBusy(true)
    try{
      const path=await chooseFolder()
      if(path){
        setProjectWorkspacePath(path)
        if(!query.trim())setQuery(workspaceName(path))
      }
    }catch(e){notify(e instanceof Error?e.message:'无法选择项目工作区')}
    finally{setWorkspaceBusy(false)}
  }
  async function chooseProjectWorkspace(folder?:string){
    try{
      const path=await chooseFolder()
      if(!path)return ''
      if(folder)setSidebarOrder(old=>({...old,projectPaths:{...old.projectPaths,[folder]:path}}))
      return path
    }catch(e){notify(e instanceof Error?e.message:'无法打开项目目录')}
    return ''
  }
  async function openProjectDirectory(folder:string){
    try{
      let path=sidebarOrder.projectPaths[folder]
      if(!path)path=await chooseProjectWorkspace(folder)
      if(!path)return
      await local('open',{kind:'custom',path})
      notify('已打开项目文件夹')
    }catch(e){notify(e instanceof Error?e.message:'无法打开项目文件夹')}
    setContextMenu(null)
  }
  function moveSidebarItem<T>(items:T[],from:number,to:number){
    const next=items.slice(),[item]=next.splice(from,1)
    next.splice(Math.max(0,Math.min(to,next.length)),0,item)
    return next
  }
  function handleSidebarDrop(e:React.DragEvent, target:{type:'folder',folder:string,after?:boolean}|{type:'note',folder:string,noteId:string,after?:boolean}){
    e.preventDefault()
    const raw=e.dataTransfer.getData('text/plain')
    if(!raw)return
    const [kind,...rest]=raw.split(':')
    if(kind==='folder'){
      const source=rest.join(':')
      if(target.type!=='folder'||source===target.folder)return
      const nextFolders=folders.slice(),from=nextFolders.indexOf(source),to=nextFolders.indexOf(target.folder)
      if(from<0||to<0)return
      const insert=to+(target.after?1:0)-(from<to?1:0)
      const reordered=moveSidebarItem(nextFolders,from,insert)
      const hidden=sidebarOrder.folders.filter(folder=>!nextFolders.includes(folder))
      const discovered=allFolders.filter(folder=>!nextFolders.includes(folder)&&!hidden.includes(folder))
      updateSidebarOrder({...sidebarOrder,folders:[...reordered,...hidden,...discovered]})
      return
    }
    if(kind!=='note')return
    const noteId=rest.join(':')
    const note=live.current.find(n=>n.id===noteId&&!n.trash)
    if(!note)return
    const sourceFolder=note.folder
    const destinationFolder=target.folder
    const sourceIds=orderedNotes(sourceFolder).map(n=>n.id).filter(id=>id!==noteId)
    const destinationIds=destinationFolder===sourceFolder?sourceIds:orderedNotes(destinationFolder).map(n=>n.id).filter(id=>id!==noteId)
    if(target.type==='note'){
      const targetIndex=destinationIds.indexOf(target.noteId)
      if(targetIndex<0)return
      destinationIds.splice(Math.max(0,targetIndex+(target.after?1:0)),0,noteId)
    }else destinationIds.push(noteId)
    const notes={...sidebarOrder.notes,[sourceFolder]:sourceIds,[destinationFolder]:destinationIds}
    updateSidebarOrder({...sidebarOrder,notes})
    if(sourceFolder!==destinationFolder)storeNote({...note,folder:destinationFolder,updated:Date.now()})
  }
  const [expanded,setExpanded]=useState([current?.folder])
  const [selectedFolder,setSelectedFolder]=useState(()=>current?.folder||folders[0]||'')
  const [contextMenu,setContextMenu]=useState<ContextMenuState|null>(null)
  const [renameProject,setRenameProject]=useState<string|null>(null)
  const [renameDraft,setRenameDraft]=useState('')
  const [projectWorkspacePath,setProjectWorkspacePath]=useState('')
  const [workspaceBusy,setWorkspaceBusy]=useState(false)
  useEffect(()=>{
    if(current?.folder&&selectedFolder!==current.folder)setSelectedFolder(current.folder)
  },[current?.folder])
  const [hidden,setHidden]=useState(false)
  const [menu,setMenu]=useState(false)
  const [modal,setModal]=useState<Modal>(null)
  const [query,setQuery]=useState('')
  const [msg,setMsg]=useState('')
  const [saving,setSaving]=useState(false)
  const [failed,setFailed]=useState(false)
  const errors=useRef(new Set<string>())
  const channel=useRef<BroadcastChannel|null>(null)
  const [stale,setStale]=useState(false)
  const [revision,refresh]=useState(0)
  const unsaved=useRef(new Map<string,Note|undefined>())
  const pending=useRef(0)
  const backupTimer=useRef<number|undefined>(undefined)
  const backupInFlight=useRef(false)
  const backupQueued=useRef(false)
  const mcpTimer=useRef<number|undefined>(undefined)
  const mcpPollBusy=useRef(false)
  const currentId=useRef(id)
  currentId.current=id
  function replace(note:Note){
    const all=live.current
    live.current=all.some(x=>x.id===note.id)?all.map(x=>x.id===note.id?note:x):[...all,note]
    setNotes(live.current)
    scheduleMCPState()
  }
  async function sync(key:string,force=false){
    const snapshot=live.current.find(n=>n.id===key)
    const disk=await readNote(key)
    if(!disk||unsaved.current.has(key)||snapshot!==live.current.find(n=>n.id===key))return
    if(currentId.current===key){
      if(!force){setStale(true);return}
      setStale(false)
      refresh(v=>v+1)
      if(disk.trash)select(live.current.find(n=>!n.trash&&n.id!==key))
    }
    replace(disk)
  }
  useEffect(()=>{
    if(typeof BroadcastChannel==='undefined')return
    const bus=new BroadcastChannel('note-one-v1')
    channel.current=bus
    bus.onmessage=e=>{if(typeof e.data==='string')void sync(e.data)}
    return ()=>bus.close()
  },[])
  const api=useRef<BlockNoteEditor|null>(null)
  const boardActions=useRef<{undo:()=>void,redo:()=>void}|null>(null)
  const file=useRef<HTMLInputElement>(null)
  const newId=useRef('')
  const popup=useRef<HTMLDivElement>(null)
  const timer=useRef<number|undefined>(undefined)
  const notify=(message:string)=>{
    setMsg(message)
    window.clearTimeout(timer.current)
    timer.current=window.setTimeout(()=>setMsg(''),3000)
  }
  async function copyText(text:string,message:string){
    try{await navigator.clipboard.writeText(text);notify(message)}catch{notify('无法复制到剪贴板')}
  }
  async function autoBackup(){
    if(localStorage.getItem('autoBackupEnabled')==='false')return
    if(backupInFlight.current){backupQueued.current=true;return}
    backupInFlight.current=true
    try{
      await local('backup',{
        format:'note-one/1',
        notes:live.current,
        directory:localStorage.getItem('autoBackupPath')||undefined
      })
    }catch{
      notify('自动备份失败，请检查备份目录')
    }finally{
      backupInFlight.current=false
      if(backupQueued.current){
        backupQueued.current=false
        scheduleAutoBackup()
      }
    }
  }
  function scheduleAutoBackup(){
    if(localStorage.getItem('autoBackupEnabled')==='false')return
    window.clearTimeout(backupTimer.current)
    backupTimer.current=window.setTimeout(()=>void autoBackup(),1800)
  }
  async function publishMCPState(){
    try{await mcp({kind:'state',format:'note-one/1',notes:live.current})}catch{}
  }
  function scheduleMCPState(){
    window.clearTimeout(mcpTimer.current)
    mcpTimer.current=window.setTimeout(()=>void publishMCPState(),350)
  }
  function blockFromMCP(args:Record<string,unknown>){
    const type=typeof args.type==='string'?args.type:'paragraph'
    const content=typeof args.content==='string'?args.content:''
    const block:Record<string,unknown>={type,content}
    if(type==='heading')block.props={level:args.level===1||args.level===3?args.level:2}
    if(type==='codeBlock')block.props={language:typeof args.language==='string'?args.language:'text'}
    if(type==='checkListItem')block.props={checked:Boolean(args.checked)}
    return block
  }
  function noteByIdOrTitle(value:unknown){
    if(typeof value!=='string')return undefined
    return live.current.find(n=>n.id===value)||live.current.find(n=>titleOf(n)===value)
  }
  async function applyMCPCommand(command:{op:string,args:Record<string,unknown>}){
    const args=command.args||{}
    if(command.op==='create_note'){
      const n=createNote(typeof args.folder==='string'&&args.folder.trim()?args.folder:(selectedFolder||'我的项目'),typeof args.title==='string'?args.title:'')
      if(typeof args.content==='string'&&args.content)n.body=[blockFromMCP(args) as never]
      storeNote(n)
      return
    }
    const note=noteByIdOrTitle(args.id??args.title)
    if(!note)throw Error('找不到指定笔记')
    if(command.op==='read_note')return
    if(command.op==='update_note'){
      const next={...note,updated:Date.now()}
      if(typeof args.title==='string')next.title=args.title
      if(typeof args.content==='string')next.body=[blockFromMCP(args) as never]
      storeNote(next)
      return
    }
    if(command.op==='append_block'){
      storeNote({...note,body:[...note.body,blockFromMCP(args) as never],updated:Date.now()})
      return
    }
    if(command.op==='move_block'){
      const from=Number(args.fromIndex),to=Number(args.toIndex)
      if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=note.body.length||to>=note.body.length)throw Error('区块索引超出范围')
      const body=[...note.body]
      const [moved]=body.splice(from,1)
      body.splice(to,0,moved)
      storeNote({...note,body,updated:Date.now()})
      return
    }
    if(command.op==='link_notes'){
      const target=noteByIdOrTitle(args.targetId??args.targetTitle)
      if(!target)throw Error('找不到要链接的目标笔记')
      const sourceHas=passages(note).some(part=>part.links.includes(target.id))
      const targetHas=note.id===target.id||passages(target).some(part=>part.links.includes(note.id))
      if(!sourceHas)storeNote({...note,body:[...note.body,wikiLinkBlock(target.id,titleOf(target)) as never],updated:Date.now()})
      if(!targetHas)storeNote({...target,body:[...target.body,wikiLinkBlock(note.id,titleOf(note)) as never],updated:Date.now()})
      return
    }
    if(command.op==='delete_note'){
      storeNote({...note,trash:true,updated:Date.now()})
      return
    }
    if(command.op==='restore_note'){
      storeNote({...note,trash:false,updated:Date.now()})
      return
    }
    throw Error('不支持的 MCP 操作')
  }
  async function pollMCPCommands(){
    if(mcpPollBusy.current)return
    mcpPollBusy.current=true
    try{
      const result=await mcp({kind:'poll'}) as {commands?:{op:string,args:Record<string,unknown>}[]}
      for(const command of result.commands||[]){
        try{await applyMCPCommand(command)}catch(e){notify(e instanceof Error?e.message:'MCP 操作失败')}
      }
    }catch{}finally{mcpPollBusy.current=false}
  }
  function show(which:Modal){
    setQuery('')
    if(which==='新建项目'||which===null)setProjectWorkspacePath('')
    setModal(which)
    setMenu(false)
  }
  function select(n?:Note){
    if(stale&&id&&n?.id!==id){setStale(false);void sync(id)}
    setJump(undefined)
    setId(n?.id)
    if(n)setTabs(old=>old.includes(n.id)?old:[...old,n.id])
    newId.current=''
    if(n){
      localStorage.setItem('current',n.id)
      setSelectedFolder(n.folder)
      setExpanded(old=>old.includes(n.folder)?old:[...old,n.folder])
    }
    show(null)
  }
  function storeNote(n:Note){
    const previous=live.current.find(x=>x.id===n.id)
    if(!unsaved.current.has(n.id))unsaved.current.set(n.id,previous)
    replace(n)
    scheduleAutoBackup()
    pending.current++
    setSaving(true)
    const before=errors.current.has(n.id)?unsaved.current.get(n.id):previous
    save(n,before).then(({note,copy})=>{
      channel.current?.postMessage(n.id)
      if(copy){
        replace(copy)
        channel.current?.postMessage(copy.id)
        notify('检测到跨窗口修改，已保留「'+copy.title+'」')
      }
      if(live.current.find(x=>x.id===n.id)===n){
        unsaved.current.delete(n.id)
        errors.current.delete(n.id)
        if(JSON.stringify(note)!==JSON.stringify(n)){
          replace(note)
          if(currentId.current===n.id){
            refresh(v=>v+1)
            if(note.trash)select(copy)
          }
        }
        if(currentId.current===n.id)setStale(false)
      }
    },()=>errors.current.add(n.id)).finally(()=>{
      setFailed(errors.current.size>0)
      if(--pending.current===0)setSaving(false)
    })
  }
  function patch(p:Partial<Note>){
    const latest=live.current.find(n=>n.id===id)
    if(latest)storeNote({...latest,...p,updated:Date.now()})
  }
  function add(folder=selectedFolder||current?.folder||folders[0]||'我的项目',board=false,base=false,favorite=false){
    const n=createNote(folder)
    n.favorite=favorite
    if(base)n.base={...defaults}
    if(board)n.board={nodes:[],edges:[]}
    storeNote(n)
    selectProject(folder)
    select(n)
    newId.current=n.id
  }
  function togglePin(noteId:string){
    const note=live.current.find(n=>n.id===noteId&&!n.trash)
    if(note)storeNote({...note,pinnedAt:note.pinnedAt?undefined:Date.now()})
  }
  function trash(noteId:string){
    const note=live.current.find(n=>n.id===noteId&&!n.trash)
    if(!note)return
    storeNote({...note,trash:true,updated:Date.now()})
    closeTab(note)
    if(noteId===id&&tabs.length<=1)select(active.find(n=>n.id!==noteId))
    setMenu(false)
    setContextMenu(null)
    notify('已移入回收站，可随时恢复')
  }
  function move(folder:string){
    patch({folder})
    selectProject(folder)
    setExpanded(old=>old.includes(folder)?old:[...old,folder])
    show(null)
  }
  async function restore(f:File){
    try{
      const imported=parseBackup(await f.text())
      await saveBatch(imported)
      for(const item of imported)channel.current?.postMessage(item.id)
      live.current=[...imported,...live.current]
      setNotes(live.current)
      select(imported.find(n=>!n.trash)||current)
      notify('已导入 '+imported.length+' 篇笔记')
    }catch{show(null);notify('无法导入，请检查备份格式与浏览器剩余空间')}
  }

  useEffect(()=>{
    document.title=current?titleOf(current)+' · Sailpad':'Sailpad'
  },[current?.title,id])
  useEffect(()=>{
    void publishMCPState()
    const timer=window.setInterval(()=>void pollMCPCommands(),700)
    return ()=>window.clearInterval(timer)
  },[])
  useEffect(()=>{
    function outside(e:PointerEvent){
      if(!popup.current?.contains(e.target as Node))setMenu(false)
      if(!(e.target as Element)?.closest?.('.context-menu'))setContextMenu(null)
    }
    function context(e:MouseEvent){
      const target=e.target instanceof Element?e.target:null
      if(!target?.closest('.app')||target.closest('.context-menu'))return
      if(target.closest('.workspace'))return
      if(target.closest('input,textarea,select'))return
      e.preventDefault()
      const editorSurface=target.closest('article,.document-frame')
      if(editorSurface&&current){
        const selectedText=window.getSelection()?.toString().trim()||undefined
        setContextMenu({kind:'note',noteId:current.id,x:e.clientX,y:e.clientY,selectedText})
      }
    }
    function keyboard(e:KeyboardEvent){
      if(e.isComposing)return
      if(e.key==='Escape'){show(null);return}
      if(modal)return
      if(e.ctrlKey||e.metaKey){
        if(!e.altKey&&!e.shiftKey&&(e.code==='Backslash'||e.key==='\\')&&!document.querySelector('[role="dialog"]')){
          e.preventDefault()
          if(!e.repeat)setHidden(old=>!old)
          return
        }
        if(e.key===','){e.preventDefault();show('设置')}
        if(e.key.toLowerCase()==='k'&&!window.getSelection()?.toString()){e.preventDefault();show('搜索笔记')}
        if(e.altKey&&e.code==='KeyN'){e.preventDefault();add()}
      }
    }
    function leave(e:BeforeUnloadEvent){
      if(pending.current||errors.current.size){
        void autoBackup()
        e.preventDefault()
        e.returnValue=true
      }
    }
    document.addEventListener('pointerdown',outside)
    document.addEventListener('contextmenu',context,true)
    window.addEventListener('keydown',keyboard,true)
    window.addEventListener('beforeunload',leave)
    return ()=>{
      document.removeEventListener('pointerdown',outside)
      document.removeEventListener('contextmenu',context,true)
      window.removeEventListener('keydown',keyboard,true)
      window.removeEventListener('beforeunload',leave)
    }
  })

  const results=modal==='回收站'?notes.filter(n=>n.trash):modal==='我的收藏'?active.filter(n=>n.favorite):
    []
  const folderDialog=modal==='移动到项目'||modal==='新建项目'
  return <div className={'app '+theme+' '+settings.classes+(desktop?' desktop':'')+(current?.board?' drawing':'')+(hidden?' compact':'')}>
    <button className="sidebar-toggle" title={hidden?'展开侧栏':'收起侧栏'} aria-label={hidden?'展开侧栏':'收起侧栏'} aria-expanded={!hidden} onClick={()=>setHidden(!hidden)}>
      {hidden?<PanelLeft/>:<ArrowLeft/>}
    </button>
    <div className="sidebar" inert={hidden}><aside>
      <div className="brand" aria-hidden="true" />
      <button className="new" onClick={()=>add()}><Plus/>新建页面<kbd>Ctrl Alt N</kbd></button>
      <button onClick={()=>add(undefined,true)}><Workflow/>新建画布</button>
      <button onClick={()=>add(undefined,false,true)}><Table2/>新建 Base</button>
      <button onClick={()=>show('搜索笔记')}><Search/>搜索笔记<kbd>Ctrl K</kbd></button>
      <button onClick={()=>show('我的收藏')}><Star/>我的收藏<small>{active.filter(n=>n.favorite).length}</small></button>
      <div className="section">项目<div className="section-actions"><button title="显示或隐藏已归档项目" aria-pressed={showArchived} onClick={()=>setShowArchived(!showArchived)}><Archive/></button><button title="新建项目" onClick={()=>show('新建项目')}><Plus/></button></div></div>
      <nav onDragOver={e=>e.preventDefault()}>{folders.map((folder,i)=>{
        const open=expanded.includes(folder)
        const list=orderedNotes(folder)
        return <div key={folder} className={'group tone'+i%4+(sidebarOrder.archivedFolders.includes(folder)?' archived':'')}
          onDragOver={e=>{if(e.dataTransfer.types.includes('text/plain'))e.preventDefault()}}
          onDrop={e=>handleSidebarDrop(e,{type:'folder',folder})}>
          <div className={'folder'+(selectedFolder===folder?' selected':'')} draggable
            onDragStart={e=>{e.stopPropagation();e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','folder:'+folder);e.currentTarget.parentElement?.classList.add('dragging')}}
            onDragEnd={e=>e.currentTarget.parentElement?.classList.remove('dragging')}
            onContextMenu={e=>{e.preventDefault();setSelectedFolder(folder);setContextMenu({kind:'project',folder,x:e.clientX,y:e.clientY})}}
            onDragOver={e=>{e.preventDefault();e.stopPropagation();e.currentTarget.parentElement?.classList.add('drop-target')}}
            onDragLeave={e=>e.currentTarget.parentElement?.classList.remove('drop-target')}
            onDrop={e=>{e.preventDefault();e.stopPropagation();e.currentTarget.parentElement?.classList.remove('drop-target');const after=e.clientY>e.currentTarget.getBoundingClientRect().top+e.currentTarget.getBoundingClientRect().height/2;handleSidebarDrop(e,{type:'folder',folder,after})}}>
            {renameProject===folder?<input className="project-rename" autoFocus value={renameDraft} aria-label="重命名项目" onClick={e=>e.stopPropagation()} onChange={e=>setRenameDraft(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur()}if(e.key==='Escape')setRenameProject(null)}} onBlur={e=>renameFolder(folder,e.currentTarget.value)}/>:<button aria-expanded={open} onClick={()=>{setSelectedFolder(folder);setExpanded(old=>old.includes(folder)?old.filter(f=>f!==folder):[...old,folder])}}>
              {open?<ChevronDown/>:<ChevronRight/>}{open?<FolderOpen/>:<FolderClosed/>}<span>{folder}</span>
            </button>}
            <button title={'在“'+folder+'”中新建页面'} onClick={()=>{selectProject(folder);add(folder)}}><Plus/></button>
          </div>
          <div className="folderList" inert={!open}><div>{list.map(n=>{
            const title=titleOf(n)
            const pin=n.pinnedAt?'取消置顶':'置顶'
            return <div key={n.id} draggable className={'doc-row'+(n.id===id?' current':'')+(n.pinnedAt?' pinned':'')}
              onContextMenu={e=>{e.preventDefault();setContextMenu({kind:'note',noteId:n.id,x:e.clientX,y:e.clientY})}}
              onDragStart={e=>{e.stopPropagation();e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','note:'+n.id);e.currentTarget.classList.add('dragging')}}
              onDragEnd={e=>e.currentTarget.classList.remove('dragging')}
              onDragOver={e=>{e.preventDefault();e.stopPropagation();e.currentTarget.classList.add('drop-target')}}
              onDragLeave={e=>e.currentTarget.classList.remove('drop-target')}
              onDrop={e=>{e.preventDefault();e.stopPropagation();e.currentTarget.classList.remove('drop-target');const after=e.clientY>e.currentTarget.getBoundingClientRect().top+e.currentTarget.getBoundingClientRect().height/2;handleSidebarDrop(e,{type:'note',folder,noteId:n.id,after})}}>
              <button className={'doc '+(n.id===id?'active':'')} title={title} aria-current={n.id===id?'page':undefined} onClick={()=>select(n)}>
                {n.base?<Table2/>:n.board?<Workflow/>:<FileText/>}<span>{title}</span>{n.board&&<small>画布</small>}
              </button>
              <div className="doc-actions">
                <button title={pin} aria-label={pin+'「'+title+'」'} aria-pressed={!!n.pinnedAt}
                  onClick={()=>togglePin(n.id)}><Pin/></button>
                <button title="删除（移入回收站）" aria-label={'删除「'+title+'」'}
                  onClick={()=>trash(n.id)}><Trash2/></button>
              </div>
            </div>
          })}</div></div>
        </div>
      })}</nav>
      <footer>
        <button onClick={()=>show('设置')}><Settings/>设置<kbd>Ctrl ,</kbd></button>
        <button onClick={()=>show('本地文件夹')}><FolderSymlink/>本地文件夹</button>
        <button onClick={()=>show('回收站')}><Trash2/>回收站</button>
        <button onClick={()=>show('备份与导入')}><Database/>备份与导入</button>
      </footer>
    </aside></div>
    {!hidden&&<SidebarResize collapse={()=>setHidden(true)}/>}
    <main>
      <header>
        <i/><div className="crumb">{current&&<><span>{current.folder}</span><ChevronRight/>{current.board||current.base?
          <input key={id} className="boardTitle" aria-label={current.base?'Base 标题':'画布标题'} placeholder={current.base?'未命名 Base':'未命名画布'} autoFocus={newId.current===id} value={current.title} onChange={e=>patch({title:e.target.value})} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing)e.currentTarget.blur()}}/>:<strong>{titleOf(current)}</strong>}</>}</div>
        {failed?<button className="error" onClick={()=>show('备份与导入')}>保存失败，请导出备份</button>:current&&<small>{saving?'保存中…':<><Check/>已保存到本机</>}</small>}
        <button title={theme==='dark'?'切换到亮色':'切换到暗色'} onClick={()=>{
          const next=theme==='light'?'dark':'light'
          settings.update('theme',next==='dark'?2:1)
        }}>{theme==='dark'?<Sun/>:<Moon/>}</button>
        {current&&<>
          {!current.base&&<><button title={current.board?'撤销画布操作':'撤销正文编辑 (Ctrl Z)'} onClick={()=>(current.board?boardActions:api).current?.undo()}><Undo2/></button>
          <button title={current.board?'重做画布操作':'重做正文编辑 (Ctrl Y)'} onClick={()=>(current.board?boardActions:api).current?.redo()}><Redo2/></button></>}
          <button title="目录与反向链接" aria-pressed={outline} onClick={()=>{localStorage.setItem('outline',outline?'closed':'open');setOutline(!outline)}}><ListTree/></button>
          <i/><button title={current.favorite?'取消收藏':'收藏'} onClick={()=>patch({favorite:!current.favorite})}>
            <Star className={current.favorite?'star':''}/></button>
          <div className="popup" ref={popup}>
            <button title="更多操作" onClick={()=>setMenu(!menu)}><Ellipsis/></button>
            {menu&&<div className="menu">
              {!current.board&&!current.base&&<button onClick={()=>{patch({cover:!current.cover});setMenu(false)}}><Picture/>{current.cover?'移除封面':'添加山水封面'}</button>}
              <button onClick={()=>show('移动到项目')}><FolderInput/>移动到项目</button>
              {current.base?<button onClick={()=>show('备份与导入')}><Download/>备份全部数据</button>:current.board?<button onClick={()=>{
                const links=new Set(current.board?.nodes.map(n=>n.data.noteId))
                download(titleOf(current)+'.json',JSON.stringify({format:'note-one/1',notes:[current,...active.filter(n=>links.has(n.id))]}))
                setMenu(false)
              }}><Download/>导出画布与引用笔记</button>:<button onClick={()=>{
                download(titleOf(current)+'.md','# '+titleOf(current)+'\n\n'+api.current?.blocksToMarkdownLossy())
                setMenu(false)
              }}><Download/>导出 Markdown</button>}
              <button className="error" onClick={()=>trash(current.id)}><Trash2/>移入回收站</button>
            </div>}
          </div>
        </>}
      </header>
      <Tabs tabs={tabs} id={id} close={closeTab} go={go} add={()=>add()} reorder={reorderTabs}
        onContextMenu={(note,x,y)=>setContextMenu({kind:'tab',noteId:note.id,x,y})}/>
      {stale&&id&&<button className="sync-notice" disabled={saving||failed} onClick={()=>void sync(id,true)}>此页在其他窗口有更新，点击载入最新内容</button>}
      <div className="document-frame">
      <div className="scroll" ref={scroller} key={id+'-'+revision}>
        {current?.base?<Base owner={current} config={current.base} notes={active} save={base=>patch({base})} update={storeNote} open={select} create={add}/>:current?.board?<Suspense fallback={<div className="empty">正在打开画布…</div>}>
          <Canvas jump={jump} theme={theme} initial={current.board} save={board=>patch({board})} actions={boardActions} notes={active.filter(n=>!n.board&&!n.base)} open={select}/>
        </Suspense>:current?<Sheet pages={pages} go={go} jump={jump} create={title=>{
          const linked=createNote(current.folder,title)
          storeNote(linked)
          return pageOf(linked)
        }} theme={theme} note={current} patch={patch} api={api} focusTitle={newId.current===id}/>:
          <div className="empty"><BookOpen/><p>没有打开的页面</p><button className="new" onClick={()=>add()}>新建页面</button></div>}
      </div>
      {outline&&current&&<Outline pages={pages} note={current} go={go} close={()=>{localStorage.setItem('outline','closed');setOutline(false)}}/>}
      </div>
    </main>
    {modal==='设置'||modal==='本地文件夹'||modal==='备份与导入'?
      <PreferencesDialog initial={modal} settings={settings} close={()=>show(null)}
        folders={<Folders notes={notes}/>} transfer={<>
          <p>笔记存放在当前浏览器。清理网站数据或更换电脑前，请先导出备份。备份包含全部笔记和回收站内容。</p>
          <button className="new" onClick={()=>{download('Sailpad-'+Date.now()+'.json',JSON.stringify({format:'note-one/1',notes:live.current}));show(null)}}><Download/>导出全部笔记 (.json)</button>
          <button onClick={()=>file.current?.click()}><Upload/>导入备份为副本</button>
          <input type="file" accept=".json" hidden ref={file} onChange={e=>{const f=e.target.files?.[0];if(f)void restore(f);e.target.value=''}}/>
          <ImportCSV folder={current?.folder||selectedFolder||'我的项目'} save={async note=>{
            await save(note)
            channel.current?.postMessage(note.id)
            live.current=[note,...live.current]
            setNotes(live.current)
            select(note)
            notify('已导入 CSV 表格')
          }}/>
      </>}/>:modal==='搜索笔记'?<SearchDialog pages={pages} go={go} close={()=>show(null)}/>:modal==='新建项目'?<div className="overlay project-create-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)show(null)}}>
      <section className="project-create-dialog" role="dialog" aria-modal="true" aria-label="新建项目">
        <div className="project-create-head"><div><span className="project-create-icon"><FolderOpen/></span><div><h2>新建项目</h2><p>先选择工作区，再开始整理页面</p></div></div><button title="关闭" onClick={()=>show(null)}><X/></button></div>
        <label className="project-field"><span>项目名称</span><input autoFocus value={query} placeholder="例如：嵌入式学习" onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing&&query.trim()&&projectWorkspacePath)createProject(query.trim(),projectWorkspacePath)}}/></label>
        <div className="workspace-field"><div className="workspace-field-head"><span>工作区</span><small>项目的本地文件夹</small></div>
          <button className="workspace-pick-button" disabled={workspaceBusy} onClick={()=>void pickNewProjectWorkspace()}><FolderOpen/>{workspaceBusy?'正在打开选择器…':projectWorkspacePath?'更换工作区':'选择工作区'}</button>
          {projectWorkspacePath?<div className="workspace-path"><FolderOpen/><span title={projectWorkspacePath}>{projectWorkspacePath}</span><button title="清除工作区" onClick={()=>setProjectWorkspacePath('')}><X/></button></div>:<div className="workspace-empty">选择一个本地文件夹作为这个项目的工作区</div>}
        </div>
        <div className="project-create-actions"><button onClick={()=>show(null)}>取消</button><button className="new" disabled={!query.trim()||!projectWorkspacePath} onClick={()=>createProject(query.trim(),projectWorkspacePath)}>创建项目</button></div>
      </section>
    </div>:modal&&<div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget)show(null)}}>
      <section role="dialog" aria-modal="true" aria-label={modal}>
        <div className="modalHead">{modal}<button title="关闭" onClick={()=>show(null)}><X/></button></div>
          {folderDialog&&<form onSubmit={e=>{
            e.preventDefault()
            if(query.trim())move(query.trim())
          }}>
            <input autoFocus placeholder="输入项目名称" value={query} onChange={e=>setQuery(e.target.value)}/>
            <button className="new" disabled={!query.trim()}>移动</button>
          </form>}
          {modal==='移动到项目'&&folders.map(f=><button key={f} onClick={()=>move(f)}><FolderClosed/>{f}</button>)}
          {modal==='项目设置'&&selectedFolder&&<>
            <p>项目内有 {active.filter(n=>n.folder===selectedFolder).length} 个页面。</p>
            <button onClick={()=>{setRenameDraft(selectedFolder);setRenameProject(selectedFolder);show(null)}}><Pencil/>重命名项目</button>
            <p>{sidebarOrder.projectPaths[selectedFolder]||'尚未设置工作区'}</p>
            <button onClick={async()=>{const path=await chooseProjectWorkspace(selectedFolder);if(path)notify('项目工作区已更新')}}><FolderOpen/>设置工作区</button>
            <button onClick={()=>{setSidebarOrder(old=>({...old,archivedFolders:old.archivedFolders.filter(x=>x!==selectedFolder)}));show(null);notify('项目已恢复')}}><Archive/>恢复项目</button>
            <button onClick={()=>{setContextMenu({kind:'project',folder:selectedFolder,x:window.innerWidth/2-100,y:window.innerHeight/2});show(null)}}><FolderCog/>打开项目操作菜单</button>
          </>}
          {results.map(n=><button key={n.id} onClick={()=>{
            if(n.trash)storeNote({...n,trash:false})
            select(n)
          }}>{n.base?<Table2/>:n.board?<Workflow/>:<FileText/>}<span>{titleOf(n)}</span><small>{n.folder}</small>{n.trash&&<><ArchiveRestore/>恢复</>}</button>)}
          {!results.length&&!folderDialog&&<p>{modal==='回收站'?'回收站是空的':'点击笔记右上角的星标即可收藏'}</p>}
      </section>
    </div>}
    {contextMenu?.kind==='project'&&(()=>{
      const folder=contextMenu.folder
      const pinned=sidebarOrder.pinnedFolders.includes(folder)
      const archived=sidebarOrder.archivedFolders.includes(folder)
      const workspace=sidebarOrder.projectPaths[folder]
      const close=()=>setContextMenu(null)
      return <div className="context-menu context-menu-project" style={{left:Math.max(8,Math.min(contextMenu.x,window.innerWidth-276)),top:Math.max(8,Math.min(contextMenu.y,window.innerHeight-390))}} role="menu" onPointerDown={e=>e.stopPropagation()}>
        <div className="context-menu-head"><div className="context-menu-heading"><span className="context-menu-icon"><FolderOpen/></span><span><strong>{folder}</strong><small>项目</small></span></div><button className="context-menu-close" aria-label="关闭菜单" onClick={close}><X/></button></div>
        <div className="context-menu-label">项目操作</div>
        <button onClick={()=>{selectProject(folder);setExpanded(old=>old.includes(folder)?old:[...old,folder]);add(folder);close()}}><Plus/><span>新建页面</span><kbd>Ctrl Alt N</kbd></button>
        <button onClick={()=>{selectProject(folder);setExpanded(old=>old.includes(folder)?old:[...old,folder]);close()}}><FolderOpen/><span>打开项目</span></button>
        <button onClick={()=>{setRenameDraft(folder);setRenameProject(folder);close()}}><Pencil/><span>重命名项目</span></button>
        <button onClick={()=>toggleProjectPin(folder)}>{pinned?<PinOff/>:<Pin/>}<span>{pinned?'取消置顶项目':'置顶项目'}</span></button>
        <button onClick={()=>{selectProject(folder);close();show('项目设置')}}><FolderCog/><span>项目设置</span></button>
        <button onClick={()=>void openProjectDirectory(folder)}><ExternalLink/><span>{workspace?'打开项目文件夹':'设置项目工作区'}</span></button>
        {workspace&&<button onClick={()=>{void copyText(workspace,'已复制工作区路径');close()}}><Copy/><span>复制工作区路径</span></button>}
        <div className="context-separator"/>
        <button onClick={()=>archiveProject(folder)}><Archive/><span>{archived?'恢复项目':'归档项目'}</span></button>
        <button className="error" onClick={()=>removeProject(folder)}><FolderMinus/><span>移除项目</span></button>
      </div>
    })()}
    {contextMenu?.kind==='note'&&(()=>{
      const note=live.current.find(item=>item.id===contextMenu.noteId)
      if(!note)return null
      const pinned=!!note.pinnedAt
      const close=()=>setContextMenu(null)
      return <div className="context-menu context-menu-note" style={{left:Math.max(8,Math.min(contextMenu.x,window.innerWidth-276)),top:Math.max(8,Math.min(contextMenu.y,window.innerHeight-310))}} role="menu" onPointerDown={e=>e.stopPropagation()}>
        <div className="context-menu-head"><div className="context-menu-heading"><span className="context-menu-icon">{note.board?<Workflow/>:note.base?<Table2/>:<FileText/>}</span><span><strong>{titleOf(note)}</strong><small>{note.folder} · {note.board?'画布':note.base?'Base':'页面'}</small></span></div><button className="context-menu-close" aria-label="关闭菜单" onClick={close}><X/></button></div>
        <div className="context-menu-label">{note.board?'画布操作':note.base?'Base 操作':'页面操作'}</div>
        <button onClick={()=>{select(note);close()}}><ExternalLink/><span>打开{note.board?'画布':note.base?'Base':'页面'}</span></button>
        <button onClick={()=>togglePin(note.id)}>{pinned?<PinOff/>:<Pin/>}<span>{pinned?'取消置顶':`置顶${note.board?'画布':note.base?'Base':'页面'}`}</span></button>
        <button onClick={()=>{close();select(note);show('移动到项目')}}><FolderInput/><span>移动到项目</span></button>
        {note.board&&<button onClick={()=>{const links=new Set(note.board?.nodes.map(node=>node.data.noteId));download(titleOf(note)+'.json',JSON.stringify({format:'note-one/1',notes:[note,...active.filter(item=>links.has(item.id))]}));close()}}><Download/><span>导出画布与引用笔记</span></button>}
        {note.base&&<button onClick={()=>{close();show('备份与导入')}}><Download/><span>备份 Base 数据</span></button>}
        {!note.board&&!note.base&&<button onClick={()=>{storeNote({...note,cover:!note.cover,updated:Date.now()});close()}}><Picture/><span>{note.cover?'移除封面':'添加封面'}</span></button>}
        {contextMenu.selectedText&&<button onClick={()=>{void copyText(contextMenu.selectedText!,'已复制选中内容');close()}}><Copy/><span>复制选中内容</span></button>}
        <button onClick={()=>{void copyText(titleOf(note),'已复制页面标题');close()}}><Copy/><span>复制页面标题</span></button>
        <div className="context-separator"/>
        <button className="error" onClick={()=>trash(note.id)}><Trash2/><span>移入回收站</span></button>
      </div>
    })()}
    {contextMenu?.kind==='tab'&&(()=>{
      const note=tabs.find(item=>item.id===contextMenu.noteId)
      if(!note)return null
      const index=tabs.findIndex(item=>item.id===note.id)
      const close=()=>setContextMenu(null)
      return <div className="context-menu context-menu-tab" style={{left:Math.max(8,Math.min(contextMenu.x,window.innerWidth-276)),top:Math.max(8,Math.min(contextMenu.y,window.innerHeight-250))}} role="menu" onPointerDown={e=>e.stopPropagation()}>
        <div className="context-menu-head"><div className="context-menu-heading"><span className="context-menu-icon"><FileText/></span><span><strong>{titleOf(note)}</strong><small>标签页</small></span></div><button className="context-menu-close" aria-label="关闭菜单" onClick={close}><X/></button></div>
        <button onClick={()=>{select(note);close()}}><ExternalLink/><span>切换到此标签</span></button>
        <button onClick={()=>{closeTab(note);close()}}><X/><span>关闭标签</span></button>
        <button disabled={tabs.length<2} onClick={()=>{setTabs([note.id]);if(id!==note.id)select(note);close()}}><Copy/><span>仅保留此标签</span></button>
        <button disabled={index===tabs.length-1} onClick={()=>{setTabs(old=>old.slice(0,index+1));if(id&&tabs.findIndex(item=>item.id===id)>index)select(note);close()}}><FolderInput/><span>关闭右侧标签</span></button>
      </div>
    })()}
    {msg&&<div className="toast" role="status">{msg}</div>}
  </div>
}
loadNotes().then(notes=>root.render(<App initial={notes}/>)).catch(()=>root.render(<p>本地数据库无法打开。请允许浏览器使用网站存储，再刷新页面。</p>))
