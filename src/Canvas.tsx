import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ReactFlow, ReactFlowProvider, Background, BackgroundVariant, Handle, NodeResizer, ConnectionMode, Position, MarkerType, SelectionMode, addEdge, applyNodeChanges, applyEdgeChanges, useReactFlow, useViewport, type NodeProps } from '@xyflow/react'
import {Circuit} from './Circuit'
import {passages} from './knowledge'
import {titleOf} from './base/model'
import {Network,GitFork,CircuitBoard,RotateCw,FileText, ImagePlus, Maximize, Minus, Plus, Scan, SquarePen, Trash2, Workflow, ExternalLink, CircleHelp, X, MousePointer2, Move, AlignLeft, AlignCenterVertical, AlignCenterHorizontal, Grid3X3, LayoutGrid, Layers2, Smile, UserRound, FolderKanban, Tag, Copy, Power, Rotate3D, Palette, Type, Bold, ArrowRight, Waypoints, Ungroup } from 'lucide-react'
import '@xyflow/react/dist/style.css'
import { addBranch,arrangeGrid,autoGroupAdjacent,layoutTopics,linkGraph,components,card,normaliseEmojiCards,refreshGroupBounds, serialise, type Board, type Graph, type Card, type GridStyle } from './graph'
import { extractText, type Note } from './storage'
import {MathText} from './math/Math'
import {analyseCircuit, type CircuitAnalysis} from './circuitState'
import './canvas.css'

type Props={
  jump?:import('./Navigation').Jump,
  theme:'light'|'dark',initial:Board, save:(b:Board)=>void, notes:Note[], open:(n:Note)=>void,
  actions:React.RefObject<{undo:()=>void,redo:()=>void}|null>
}
type Interaction={
  editing:string|null,edit:(id:string|null)=>void,change:(id:string,value:string)=>void,
  notes:Note[],open:(note:Note)=>void,powered:ReadonlySet<string>,analysis:CircuitAnalysis
}
const Context=createContext<Interaction>(null!)
const positions=[Position.Left,Position.Right,Position.Top,Position.Bottom]
const edgesStyle={type:'default',style:{stroke:'#91a09d',strokeWidth:1.8},markerEnd:{type:MarkerType.ArrowClosed,color:'#91a09d',width:16,height:16}}
const removedShapes=new Set(['triangle','pentagon','hexagon','star','stroke'])
const emojiGroups=[
  {label:'常用',items:['😀','😂','😍','🥳','🤔','😎','😭','😡','👍','👏','✨','💯','🔥','❤️','✅','⭐','🎉','💡','🚀','📌','📝','💻','📚','🌱','🌈','☀️','🌙','🌍','🎵','🔗']},
  {label:'表情',items:['😀','😃','😄','😁','😆','😅','😂','🤣','😊','😇','🙂','🙃','😉','😌','😍','🥰','😘','😗','😎','🤓','🤔','🫡','😮','😴','😭','😤','😡','🤯','🥳','🤩']},
  {label:'人物',items:['👋','🤚','🖐️','✋','👌','🤏','✌️','🤞','🤟','🤘','🤙','👈','👉','☝️','👍','👎','👏','🙌','🙏','💪','🤝','👀','🧠','💬','🫶','👨‍💻','👩‍💻','🧑‍🎨','🧑‍🔬','🧑‍🚀']},
  {label:'自然',items:['🌱','🌿','🍀','🌸','🌺','🌻','🌹','🌷','🌈','☀️','🌤️','🌙','⭐','🌟','❄️','☁️','🌊','🔥','🌍','🌎','🌌','🍎','🍋','🍉','🍇','☕','🍵','🍔','🍰','🎂']},
  {label:'物品',items:['📌','📎','📝','📚','💻','🖥️','📱','⌨️','🖱️','🎨','🎵','🎧','📁','📂','🔗','⚙️','🚀','🎁','🧰','🔒','🔑','💡','🕯️','📷','📍','✏️','🖊️','📐','📊','🧪']},
  {label:'符号',items:['✨','💯','✅','❌','⚠️','❗','❓','💬','💭','❤️','💚','💙','💜','🖤','🤍','⭐','☑️','➕','➖','➡️','⬅️','⬆️','⬇️','↗️','∞','≈','≠','√','π','∑']}
]
function cleanBoard(board:Board):Graph{
  const graph=serialise(board)
  const nodes=normaliseEmojiCards(graph.nodes.filter(n=>!removedShapes.has(n.data.shape||'')))
  const ids=new Set(nodes.map(n=>n.id))
  const cleaned={...graph,nodes,edges:graph.edges.filter(e=>ids.has(e.source)&&ids.has(e.target))}
  return autoGroupAdjacent(cleaned,cleaned.gridSize||24)
}

function CardView({id,data,selected,width,height}:NodeProps<Card>){
  const {editing,edit,change,notes,open,powered,analysis}=useContext(Context)
  const linked=notes.find(n=>n.id===data.noteId)
  const active=editing===id
  const poweredOn=!!data.part&&(data.part==='开关'?!!data.active:powered.has(id))
  const faulty=analysis.reverseDiodes.has(id)||analysis.openSwitches.has(id)
  const rotatedVertical=!!data.part&&((data.rotation||0)%180!==0)
  const vertical=!!data.vertical||rotatedVertical
  const handles=data.part==='接地'?[Position.Top]:data.part&&data.part!=='接点'?
    (vertical?positions.slice(2):positions.slice(0,2)):positions
  const style={color:data.fontColor||undefined,fontSize:data.fontSize?`${data.fontSize}px`:undefined,fontWeight:data.bold?700:undefined,borderColor:data.color||undefined}
  const shape=data.shape
  const shapeContent=shape==='emoji'?<span className="emoji-node">{data.emoji||'😀'}</span>:null
  const visibleShape=shape==='emoji'?shape:undefined
  return <div className={'card'+(selected?' chosen':'')+(data.group?' group-card':'')+(data.topic?' topic'+(data.parent?'':' central'):'')+(data.part?' electric part-'+data.part:'')+(data.vertex?' vertex':'')+(data.entityType?' entity-'+data.entityType:'')+(visibleShape?' shape-'+visibleShape:'')+(data.active?' active':'')+(powered.has(id)?' powered':'')+(faulty?' fault':'')} style={style} onDoubleClick={e=>{
    e.stopPropagation()
    if(linked)open(linked)
    else if(!data.image)edit(id)
  }}>
    <NodeResizer minWidth={148} minHeight={62} color="#87d4bd" isVisible={!!selected&&!active&&!data.part&&!data.topic&&!data.group&&data.shape!=='emoji'} handleStyle={{width:8,height:8,borderRadius:3}}/>
    {!data.group&&handles.map(p=><Handle key={p} position={p} type="source" id={p} title="拖到另一张卡片的连接点"/>)}
    {data.part&&<div className="component-body" style={{transform:`rotate(${data.rotation||0}deg) scale(${data.flipX?-1:1},${data.flipY?-1:1})`}}><Circuit part={data.part} vertical={data.vertical} active={data.active}/>{poweredOn&&data.part==='LED'&&<span className="led-glow"/>}{poweredOn&&data.part==='二极管'&&<span className="diode-glow"/>}</div>}
    {data.group?(active?<textarea className="nodrag nowheel group-title-editor" aria-label="组合标题" autoFocus value={data.text} onBlur={()=>edit(null)} onChange={e=>change(id,e.target.value)} onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape'||(e.key==='Enter'&&!e.shiftKey))e.currentTarget.blur()}}/>:<div className="group-content"><span>{data.autoGroup?'自动组合':'组合容器'}</span><b>{data.text||'临时笔记组'}</b><small>{data.collapsed?'已折叠':'拖动外框可移动内部卡片'}</small></div>):shapeContent}
    {data.group||shape==='emoji'?null:data.image?<img src={data.image} alt={data.text} draggable={false}/>:linked?
      <div className="citation">
        <button className="nodrag" title="打开原笔记" onClick={()=>open(linked)}><ExternalLink size={15}/></button>
        <b><FileText size={15}/>{linked.title||'无标题笔记'}</b>
        {!data.vertex&&<div>{extractText(linked.body).slice(0,250)}</div>}
      </div>:active?
      <textarea className="nodrag nowheel" aria-label="卡片文字" placeholder="写点什么…" autoFocus value={data.text}
        onBlur={()=>edit(null)} onChange={e=>change(id,e.target.value)}
        onKeyDown={e=>{e.stopPropagation();if(!e.nativeEvent.isComposing&&(e.key==='Escape'||(e.ctrlKey&&e.key==='Enter')))e.currentTarget.blur()}}/>:
      <div className="cardText nowheel"><MathText text={data.text||(data.part?'':'双击编辑文字')}/></div>}
  </div>
}
const nodeTypes={card:CardView}
function ZoomLevel(){
  const {zoom}=useViewport()
  return <>{Math.round(zoom*100)}%</>
}
const duration=()=>matchMedia('(prefers-reduced-motion: reduce)').matches||document.querySelector('.app.reduce')?0:240

function Workspace({jump,theme,initial,save,notes,open,actions}:Props){
  const flow=useReactFlow<Card>()
  const [graph,setGraph]=useState<Graph>(()=>cleanBoard(initial))
  const live=useRef(graph)
  const view=useRef(initial.viewport)
  const [editing,setEditing]=useState<string|null>(null)
  const [panel,setPanel]=useState<'notes'|'help'|'mind'|'circuit'|'graph'|null>(null)
  const [emojiPicker,setEmojiPicker]=useState(false)
  const [emojiPoint,setEmojiPoint]=useState<{x:number,y:number} | undefined>()
  const [emojiCategory,setEmojiCategory]=useState(0)
  const emojiInsertLock=useRef(false)
  const [menu,setMenu]=useState<{x:number,y:number,kind:'node'|'edge'|'pane',id?:string}|null>(null)
  const [mode,setMode]=useState<'pan'|'select'>(initial.mode||'pan')
  const [error,setError]=useState('')
  const past=useRef<Graph[]>([])
  const future=useRef<Graph[]>([])
  const beforeMove=useRef<Graph|null>(null)
  const writing=useRef('')
  const wrap=useRef<HTMLDivElement>(null)
  const file=useRef<HTMLInputElement>(null)
  const active=useRef(true)
  const saveRef=useRef(save)
  saveRef.current=save
  useEffect(()=>{
    const needsCleanup=initial.nodes.length!==graph.nodes.length||initial.nodes.some(n=>removedShapes.has(n.data.shape||''))||initial.nodes.some(n=>{
      if(n.data.shape!=='emoji')return false
      const emoji=typeof n.data.emoji==='string'&&n.data.emoji?n.data.emoji:(n.data.text||'😀')
      return n.width!==64||n.height!==64||n.data.fontSize!==42||n.data.text!==emoji||n.data.emoji!==emoji
    })
    if(needsCleanup)saveRef.current({...graph,viewport:initial.viewport})
  },[])

  useEffect(()=>{
    if(!jump?.node)return
    const n=live.current.nodes.find(n=>n.id===jump.node)
    if(!n)return
    const frame=requestAnimationFrame(()=>{
      update({...live.current,nodes:live.current.nodes.map(item=>({...item,selected:item.id===n.id}))})
      void flow.setCenter(n.position.x+n.width!/2,n.position.y+n.height!/2,{zoom:1,duration:duration()})
    })
    return ()=>cancelAnimationFrame(frame)
  },[jump,flow])
  useEffect(()=>{
    const close=(e:PointerEvent)=>{
      const target=e.target as Element|null
      if(!target?.closest?.('.canvas-context'))setMenu(null)
      if(!target?.closest?.('.emoji-canvas-picker')&&!target?.closest?.('[title="贴 Emoji"]')){
        setEmojiPicker(false)
        setEmojiPoint(undefined)
      }
    }
    window.addEventListener('pointerdown',close)
    return ()=>window.removeEventListener('pointerdown',close)
  },[])
  function update(g:Graph){
    live.current=g
    setGraph(g)
  }
  function store(g:Graph){
    if(active.current)saveRef.current({...serialise(g),viewport:view.current})
  }
  function commit(g:Graph,previous:Graph|null=live.current){
    if(previous)past.current=[...past.current.slice(-59),previous]
    future.current=[]
    update(g)
    store(g)
  }
  function edit(id:string|null){
    writing.current=''
    setEditing(id)
    setPanel(p=>p==='mind'||p==='circuit'?p:null)
  }
  function history(back:boolean){
    const from=back?past.current:future.current
    const to=back?future.current:past.current
    const g=from.pop()
    if(!g)return
    to.push(live.current)
    edit(null)
    update(g)
    store(g)
  }
  function remove(){
    const removedIds=new Set(live.current.nodes.filter(n=>n.selected).map(n=>n.id))
    const nodes=live.current.nodes.filter(n=>!n.selected)
    const ids=new Set(nodes.map(n=>n.id))
    const edges=live.current.edges.filter(e=>!e.selected&&ids.has(e.source)&&ids.has(e.target))
    if(nodes.length===live.current.nodes.length&&edges.length===live.current.edges.length)return
    edit(null)
    commit({nodes:nodes.map(n=>{
      const data=n.data.parent&&!edges.some(e=>e.source===n.data.parent&&e.target===n.id)?{...n.data,parent:undefined}:n.data
      return data.groupId&&removedIds.has(data.groupId)?{...n,hidden:false,data:{...data,groupId:undefined}}:{...n,data}
    }),edges})
  }
  function combineSelected(){
    const g=live.current
    const selectedNodes=g.nodes.filter(node=>node.selected&&!node.data.group)
    if(selectedNodes.length<2)return
    const padding=24,header=34
    const left=Math.min(...selectedNodes.map(node=>node.position.x))
    const top=Math.min(...selectedNodes.map(node=>node.position.y))
    const right=Math.max(...selectedNodes.map(node=>node.position.x+(node.width||0)))
    const bottom=Math.max(...selectedNodes.map(node=>node.position.y+(node.height||0)))
    const group=card('临时笔记组',left-padding,top-padding-header,right-left+padding*2,bottom-top+padding*2+header)
    group.selected=true
    group.zIndex=-1
    group.data={...group.data,group:true,fontSize:14,color:'var(--accent)'}
    const ids=new Set(selectedNodes.map(node=>node.id))
    commit({...g,nodes:[group,...g.nodes.map(node=>ids.has(node.id)?{...node,selected:false,data:{...node.data,groupId:group.id}}:node)]})
  }
  function toggleGroup(id:string){
    const group=live.current.nodes.find(node=>node.id===id)
    if(!group?.data.group)return
    const collapsed=!group.data.collapsed
    commit({...live.current,nodes:live.current.nodes.map(node=>node.id===id?{...node,data:{...node.data,collapsed}}:node.data.groupId===id?{...node,hidden:collapsed}:node)})
  }
  function ungroup(id:string){
    const group=live.current.nodes.find(node=>node.id===id)
    if(!group?.data.group)return
    commit({...live.current,nodes:live.current.nodes.filter(node=>node.id!==id).map(node=>node.data.groupId===id?{...node,hidden:false,data:{...node.data,groupId:undefined,autoGroupLocked:true}}:node)})
  }
  useLayoutEffect(()=>{
    active.current=true
    actions.current={undo:()=>history(true),redo:()=>history(false)}
    const keys=(e:KeyboardEvent)=>{
      if(e.key==='Escape'&&document.querySelector('.emoji-canvas-picker')){
        e.preventDefault()
        setEmojiPicker(false)
        setEmojiPoint(undefined)
        return
      }
      if(e.isComposing||document.querySelector('[role=dialog]')||(e.target as HTMLElement).closest('input,textarea,[contenteditable=true]'))return
      if(e.key==='Escape'){edit(null);setEmojiPicker(false);setEmojiPoint(undefined);setMenu(null);return}
      if(e.key==='Backspace'||e.key==='Delete'){e.preventDefault();remove()}
      if((e.ctrlKey||e.metaKey)&&['KeyZ','KeyY'].includes(e.code)){
        e.preventDefault()
        history(e.code==='KeyZ'&&!e.shiftKey)
      }
    }
    window.addEventListener('keydown',keys)
    return ()=>{active.current=false;actions.current=null;window.removeEventListener('keydown',keys)}
  },[actions])

  function add(n:Card,point?:{x:number,y:number}){
    const r=wrap.current!.getBoundingClientRect()
    const p=flow.screenToFlowPosition(point||{x:r.left+r.width/2,y:r.top+r.height/2})
    n.position={x:p.x-n.width!/2,y:p.y-n.height!/2}
    if(!point)while(live.current.nodes.some(other=>!other.data.group&&n.position.x<other.position.x+other.width!+16&&n.position.x+n.width!+16>other.position.x&&n.position.y<other.position.y+other.height!+30&&n.position.y+n.height!+30>other.position.y)){
      n.position.y+=n.height!+36
    }
    n.selected=true
    const g=serialise(live.current)
    const next={...g,nodes:[...g.nodes,n]}
    commit(refreshGroupBounds(autoGroupAdjacent(next,next.gridSize||24),next.gridSize||24),g)
    if(!point&&n.position.y+n.height!>flow.screenToFlowPosition({x:r.right,y:r.bottom-88}).y)
      void flow.setCenter(n.position.x+n.width!/2,n.position.y+n.height!/2,{zoom:flow.getZoom(),duration:duration()})
    if(n.data.part)setEditing(null)
    else edit(n.data.noteId||n.data.image?null:n.id)
    setError('')
  }
  function imageFile(f:File){
    if(!f.type.startsWith('image/'))return
    const reader=new FileReader()
    reader.onerror=()=>setError('图片读取失败，请重新选择')
    reader.onload=()=>{
      if(!active.current)return
      const n=card(f.name,0,0,300,200)
      n.data.image=String(reader.result)
      add(n)
    }
    reader.readAsDataURL(f)
  }
  useEffect(()=>{
    const paste=(e:ClipboardEvent)=>{
      if(document.querySelector('[role=dialog]')||(e.target as HTMLElement).closest('input,textarea'))return
      const f=e.clipboardData?.files[0]
      if(f?.type.startsWith('image/')){e.preventDefault();imageFile(f)}
    }
    window.addEventListener('paste',paste)
    return ()=>window.removeEventListener('paste',paste)
  })
  function fit(){
    if(live.current.nodes.length)void flow.fitView({padding:.22,maxZoom:1.25,duration:duration()})
    else void flow.setViewport({x:0,y:0,zoom:1},{duration:duration()})
  }
  const picked=graph.nodes.find(n=>n.selected)
  const topic=picked?.data.topic?picked:undefined
  const parent=topic&&graph.nodes.find(n=>n.id===topic.data.parent)
  const wire=graph.edges.find(e=>e.selected)
  const circuit=analyseCircuit(graph)
  const powered=circuit.powered
  function updateNode(id:string, patch:Partial<Card['data']>){
    const g=live.current
    commit({...g,nodes:g.nodes.map(n=>n.id===id?{...n,data:{...n.data,...patch}}:n)})
  }
  function rotateNode(id:string, amount=90){
    const n=live.current.nodes.find(item=>item.id===id)
    if(n)updateNode(id,{rotation:((n.data.rotation||0)+amount+360)%360})
  }
  function flipNode(id:string,axis:'x'|'y'){
    const n=live.current.nodes.find(item=>item.id===id)
    if(n)updateNode(id,axis==='x'?{flipX:!n.data.flipX}:{flipY:!n.data.flipY})
  }
  function align(kind:'left'|'right'|'top'|'bottom'|'hcenter'|'vcenter'){
    const nodes=live.current.nodes.filter(n=>n.selected)
    if(nodes.length<2)return
    const xs=nodes.map(n=>n.position.x), ys=nodes.map(n=>n.position.y)
    const right=nodes.map(n=>n.position.x+(n.width||0)), bottom=nodes.map(n=>n.position.y+(n.height||0))
    const value=kind==='left'?Math.min(...xs):kind==='right'?Math.max(...right):kind==='top'?Math.min(...ys):kind==='bottom'?Math.max(...bottom):0
    const xCenter=kind==='hcenter'?(Math.min(...xs)+Math.max(...right))/2:0
    const yCenter=kind==='vcenter'?(Math.min(...ys)+Math.max(...bottom))/2:0
    commit({...live.current,nodes:nodes.length?live.current.nodes.map(n=>{
      if(!n.selected)return n
      const w=n.width||0,h=n.height||0
      const p={...n.position}
      if(kind==='left')p.x=value
      if(kind==='right')p.x=value-w
      if(kind==='top')p.y=value
      if(kind==='bottom')p.y=value-h
      if(kind==='hcenter')p.x=xCenter-w/2
      if(kind==='vcenter')p.y=yCenter-h/2
      return {...n,position:p}
    }):live.current.nodes})
  }
  function arrange(){
    const selectedIds=new Set(live.current.nodes.filter(node=>node.selected).map(node=>node.id))
    commit(arrangeGrid(live.current,selectedIds.size?selectedIds:undefined,live.current.gridSize||24))
  }
  function setGridSize(size:number){
    commit({...live.current,gridSize:size})
  }
  function setGridStyle(style:GridStyle){
    commit({...live.current,gridStyle:style,background:style==='blank'?'blank':'dots'})
  }
  function setEdge(id:string, patch:Partial<import('@xyflow/react').Edge>){
    commit({...live.current,edges:live.current.edges.map(e=>e.id===id?{...e,...patch}:e)})
  }
  function addJunction(edgeId:string){
    const edge=live.current.edges.find(e=>e.id===edgeId),source=live.current.nodes.find(n=>n.id===edge?.source),target=live.current.nodes.find(n=>n.id===edge?.target)
    if(!edge||!source||!target)return
    const n=card('',(source.position.x+target.position.x)/2,(source.position.y+target.position.y)/2,26,26)
    n.data={...n.data,part:'接点'}
    const rest=live.current.edges.filter(e=>e.id!==edgeId)
    commit({...live.current,nodes:[...live.current.nodes,n],edges:[...rest,{...edge,id:crypto.randomUUID(),target:n.id},{...edge,id:crypto.randomUUID(),source:n.id}]})
  }
  function addEntity(entityType:Card['data']['entityType']){
    const labels:{person:string,project:string,note:string,custom:string}={person:'人物',project:'项目',note:'笔记',custom:'实体'}
    const n=card(labels[entityType||'custom'],0,0,190,72)
    n.data={...n.data,entityType}
    add(n)
  }
  function addEmoji(emoji='😀',point?:{x:number,y:number}){
    // A picker selection should create one card even if pointer and click
    // handlers both reach this function in the same event turn. The lock is
    // released immediately so consecutive selections remain possible.
    if(emojiInsertLock.current)return
    emojiInsertLock.current=true
    queueMicrotask(()=>{emojiInsertLock.current=false})
    const target=point??emojiPoint
    const n=card(emoji,0,0,64,64)
    n.data={...n.data,shape:'emoji',emoji,fontSize:42}
    add(n,target)
    // Keep the picker open so several emoji can be placed in one pass.
    // A context-menu insertion uses its click position only once, then falls back
    // to the normal auto-placement logic to avoid stacking every new emoji.
    setEmojiPoint(undefined)
  }
  function openEmoji(point?:{x:number,y:number}){
    setEmojiPoint(point)
    setEmojiPicker(true)
    closeMenu()
  }
  function toggleEmoji(){
    setEmojiPoint(undefined)
    setEmojiPicker(open=>!open)
  }
  function closeMenu(){setMenu(null)}
  function branch(from?:Card){
    const g=addBranch(serialise(live.current),from)
    const n=g.nodes.at(-1)!
    if(!from){add(n);return}
    n.selected=true
    commit(g)
    edit(n.id)
    void flow.setCenter(n.position.x+90,n.position.y+30,{zoom:flow.getZoom(),duration:duration()})
  }
  function fitNext(){
    requestAnimationFrame(()=>requestAnimationFrame(fit))
  }
  function generate(){
    const items=notes.map(n=>({id:n.id,title:titleOf(n),links:passages(n).flatMap(p=>p.links)}))
    commit(linkGraph(serialise(live.current),items))
    setPanel(null)
    fitNext()
  }
  const selected=graph.nodes.some(n=>n.selected)||graph.edges.some(e=>e.selected)
  const selectedCards=graph.nodes.filter(node=>node.selected)
  const canCombine=selectedCards.length>=2&&selectedCards.every(node=>!node.data.group)
  const gridSize=graph.gridSize||24
  const gridStyle:GridStyle=graph.gridStyle??(graph.background==='blank'?'blank':'dots')
  return <div className="workspace" ref={wrap}>
    <Context.Provider value={{editing,edit,notes,open,powered,analysis:circuit,change:(id,text)=>{
      const g=live.current
      commit({...g,nodes:g.nodes.map(n=>n.id===id?{...n,data:{...n.data,text}}:n)},writing.current===id?null:g)
      writing.current=id
    }}}>
      <ReactFlow<Card> nodes={graph.nodes} edges={graph.edges.map(e=>e.type==='step'?{...e,markerEnd:undefined,style:{...(e.style||{}),stroke:circuit.conductingEdges.has(e.id)?'#71d8aa':'#65716b',strokeWidth:Number((e.style as any)?.strokeWidth||2.2)}}:e)} nodeTypes={nodeTypes}
        defaultViewport={initial.viewport} minZoom={.08} maxZoom={4} colorMode={theme}
        connectionMode={ConnectionMode.Loose} defaultEdgeOptions={edgesStyle}
        deleteKeyCode={null} zoomOnDoubleClick={false} selectionOnDrag={mode==='select'} panOnDrag={mode==='pan'} selectionMode={SelectionMode.Partial}
        snapToGrid={graph.snapToGrid!==false} snapGrid={[gridSize,gridSize]}
        onDoubleClick={e=>{if((e.target as HTMLElement).classList.contains('react-flow__pane'))add(card('',0,0),{x:e.clientX,y:e.clientY})}}
        onPaneClick={()=>edit(null)}
        onPaneContextMenu={e=>{e.preventDefault();setMenu({kind:'pane',x:e.clientX,y:e.clientY})}}
        onNodeContextMenu={(e,n)=>{e.preventDefault();update({...live.current,nodes:live.current.nodes.map(item=>({...item,selected:item.id===n.id}))});setMenu({kind:'node',id:n.id,x:e.clientX,y:e.clientY})}}
        onEdgeContextMenu={(e,e2)=>{e.preventDefault();update({...live.current,edges:live.current.edges.map(item=>({...item,selected:item.id===e2.id}))});setMenu({kind:'edge',id:e2.id,x:e.clientX,y:e.clientY})}}
        onMoveEnd={(_,v)=>{view.current=v;store(live.current)}}
        onNodesChange={changes=>{
          const g=live.current
          const groupMoves=changes.flatMap(change=>{
            if(change.type!=='position'||!change.position)return []
            const node=g.nodes.find(item=>item.id===change.id)
            if(!node?.data.group)return []
            return [{id:change.id,dx:change.position.x-node.position.x,dy:change.position.y-node.position.y}]
          })
          let nextNodes=applyNodeChanges(changes,g.nodes)
          const movedCards=new Set(changes.flatMap(change=>change.type==='position'&&change.position?[change.id]:[]))
          if(movedCards.size)nextNodes=nextNodes.map(node=>
            movedCards.has(node.id)&&!node.data.group&&node.data.autoGroupLocked
              ?{...node,data:{...node.data,autoGroupLocked:undefined}}
              :node
          )
          for(const move of groupMoves){
            nextNodes=nextNodes.map(node=>node.data.groupId===move.id?{...node,position:{x:node.position.x+move.dx,y:node.position.y+move.dy}}:node)
          }
          const next={...g,nodes:nextNodes}
          const moving=changes.some(c=>c.type==='position'&&c.dragging||c.type==='dimensions'&&c.resizing)
          const finished=changes.some(c=>c.type==='position'&&c.dragging===false||c.type==='dimensions'&&c.resizing===false)
          if(moving&&!beforeMove.current)beforeMove.current=g
          if(finished||(!moving&&!beforeMove.current&&changes.some(c=>c.type==='position'&&c.position))){
            const changedLayout=changes.some(c=>(c.type==='position'&&c.position)||(c.type==='dimensions'&&c.dimensions))
            const settled=changedLayout?refreshGroupBounds(autoGroupAdjacent(next,next.gridSize||24),next.gridSize||24):next
            commit(settled,beforeMove.current||g)
            beforeMove.current=null
          }else update(next)
        }}
        onEdgesChange={changes=>{const next={...live.current,edges:applyEdgeChanges(changes,live.current.edges)};update(next);if(changes.some(c=>c.type==='remove'))store(next)}}
        onConnect={c=>{
          if(c.source===c.target)return
          const g=live.current
          const circuit=g.nodes.some(n=>(n.id===c.source||n.id===c.target)&&n.data.part)
          const edges=addEdge({...c,type:circuit?'step':'default',data:{direction:'forward'},style:{stroke:circuit?'var(--accent)':'#91a09d',strokeWidth:circuit?2.4:1.8}},g.edges)
          if(edges.length>g.edges.length)commit({...g,edges})
        }}>
        {gridStyle!=='blank'&&<Background variant={gridStyle==='lines'?BackgroundVariant.Lines:BackgroundVariant.Dots} gap={gridSize} size={gridSize>=48?1.4:1.2} color={theme==='dark'?'#444c4a':'#b8c9c0'}/>}
      </ReactFlow>
    </Context.Provider>
    {!graph.nodes.length&&<div className="blank">
      <Workflow size={38} strokeWidth={1.4}/>
      <h2>双击空白处，写下第一张卡片</h2>
      <p>拖动背景平移，滚轮缩放。拖动卡片边缘的圆点建立连线。</p>
    </div>}
    <div className="diagram-tools dock">
      <button aria-pressed={panel==='graph'} onClick={()=>setPanel(panel==='graph'?null:'graph')}><Network/>关系图谱</button>
      <button aria-pressed={panel==='mind'} onClick={()=>setPanel(panel==='mind'?null:'mind')}><GitFork/>脑图</button>
      <button aria-pressed={panel==='circuit'} onClick={()=>setPanel(panel==='circuit'?null:'circuit')}><CircuitBoard/>电路图</button>
    </div>
    <div className="canvas-tools dock">
      <button title="拖动画布模式" aria-pressed={mode==='pan'} onClick={()=>{setMode('pan');commit({...live.current,mode:'pan'})}}><Move/></button>
      <button title="框选模式" aria-pressed={mode==='select'} onClick={()=>{setMode('select');commit({...live.current,mode:'select'})}}><MousePointer2/></button>
      <button title="网格吸附" aria-pressed={graph.snapToGrid!==false} onClick={()=>commit({...live.current,snapToGrid:graph.snapToGrid===false})}><Grid3X3/></button>
      <div className="grid-size-tools" role="group" aria-label="网格尺寸">
        {[12,24,48].map(size=><button key={size} title={`网格 ${size}px`} aria-pressed={gridSize===size} onClick={()=>setGridSize(size)}>{size}</button>)}
      </div>
      <button title={`网格样式：${gridStyle==='dots'?'点阵':gridStyle==='lines'?'线格':'空白'}，点击切换`} onClick={()=>setGridStyle(gridStyle==='dots'?'lines':gridStyle==='lines'?'blank':'dots')}><span className={'background-dot '+(gridStyle==='lines'?'lines':'')}/></button>
      <button title="网格整理卡片" onClick={arrange}><LayoutGrid/></button>
      {canCombine&&<button title="组合选中卡片" onClick={combineSelected}><Layers2/></button>}
      {selected&&<><i/><button title="左对齐" onClick={()=>align('left')}><AlignLeft/></button><button title="水平居中" onClick={()=>align('hcenter')}><AlignCenterHorizontal/></button><button title="垂直居中" onClick={()=>align('vcenter')}><AlignCenterVertical/></button></>}
    </div>
    {panel==='graph'&&<div className="diagram-box">
      <b>关系图谱</b><p>手动建立人物、项目、笔记和自定义实体之间的关系，也可以从笔记链接生成图谱。</p>
      <div className="entity-grid"><button onClick={()=>addEntity('person')}><UserRound/>人物</button><button onClick={()=>addEntity('project')}><FolderKanban/>项目</button><button onClick={()=>addEntity('note')}><FileText/>笔记</button><button onClick={()=>addEntity('custom')}><Tag/>自定义</button></div>
      <button disabled={!notes.length} onClick={generate}>{graph.nodes.some(n=>n.data.vertex)?'更新笔记图谱':'从笔记生成图谱'}</button>
    </div>}
    {panel==='mind'&&<div className="diagram-box">
      <button onClick={()=>branch()}>＋ 中心主题</button>
      <button disabled={!topic} onClick={()=>branch(topic)}>＋ 子主题</button>
      <button disabled={!parent} onClick={()=>branch(parent)}>＋ 同级主题</button>
      <button disabled={!graph.nodes.some(n=>n.data.topic)} onClick={()=>{commit(layoutTopics(live.current));fitNext()}}>自动排版</button>
      <p>选中主题后可添加分支。双击编辑文字。</p>
    </div>}
    {panel==='circuit'&&<div className="diagram-box">
      <b>电路元件</b><div className={'circuit-status'+(powered.size?' is-on':'')+(circuit.openSwitches.size||circuit.reverseDiodes.size?' has-warning':'')}><span/><strong>{circuit.message}</strong><small>{powered.size?`${powered.size} 个元件参与导通`:`${graph.edges.filter(edge=>edge.type==='step').length} 条导线`}</small></div><div className="parts">{components.map(name=><button key={name} onClick={()=>{
        const dot=name==='接点'
        const n=card(dot?'':name,0,0,dot?26:120,dot?26:64)
        n.data.part=name
        add(n)
      }}><Circuit part={name}/>{name}</button>)}</div>
      <p>拖动端点接线。绿色导线表示电路已导通。二极管和 LED 需要正向连接，开关需要闭合。</p>
    </div>}
    {picked?.data.part&&!['接地','接点'].includes(picked.data.part)&&<button className="rotate-part" onClick={()=>rotateNode(picked.id)}><RotateCw size={16}/>旋转 90°</button>}
    {wire&&<input className="edge-label" placeholder="输入连线说明" aria-label="连线说明" value={String(wire.label||'')} onChange={e=>{
      const g=live.current
      commit({...g,edges:g.edges.map(edge=>edge.id===wire.id?{...edge,label:e.target.value}:edge)})
    }}/>}
    <div className="zoomTools dock">
      <button title="放大" onClick={()=>flow.zoomIn({duration:duration()})}><Plus/></button>
      <button title="恢复至 100%" onClick={()=>flow.zoomTo(1,{duration:duration()})}><ZoomLevel/></button>
      <button title="缩小" onClick={()=>flow.zoomOut({duration:duration()})}><Minus/></button>
      <hr/><button title="适应全部卡片" onClick={fit}><Maximize/></button>
      <button title="回到原点" onClick={()=>flow.setViewport({x:0,y:0,zoom:1},{duration:duration()})}><Scan/></button>
      <button title="操作说明" onClick={()=>setPanel(panel==='help'?null:'help')}><CircleHelp/></button>
    </div>
    <div className="bar dock">
      <button title="添加文字卡片" onClick={()=>add(card('',0,0))}><SquarePen/>文字</button>
      <button title="引用已有笔记" onClick={()=>setPanel(panel==='notes'?null:'notes')}><FileText/>笔记</button>
      <button title="插入图片" onClick={()=>file.current?.click()}><ImagePlus/>图片</button>
      <button title="贴 Emoji" aria-expanded={emojiPicker} onClick={toggleEmoji}><Smile/>Emoji</button>
      <input hidden type="file" accept="image/*" ref={file} onChange={e=>{const f=e.target.files?.[0];if(f)imageFile(f);e.target.value=''}}/>
      {selected&&<button title="删除选中项" onClick={remove}><Trash2/></button>}
    </div>
    {emojiPicker&&<div className="emoji-canvas-picker dock" role="dialog" aria-label="选择 Emoji">
      <div className="emoji-canvas-tabs" role="tablist" aria-label="Emoji 分类">
        {emojiGroups.map((group,index)=><button key={group.label} role="tab" aria-selected={emojiCategory===index} onClick={()=>setEmojiCategory(index)}>{group.label}</button>)}
      </div>
      <div className="emoji-canvas-grid">
        {emojiGroups[emojiCategory].items.map(emoji=><button key={emoji} title={emoji} aria-label={emoji}
          onPointerDown={e=>{e.preventDefault();e.stopPropagation()}}
          onClick={e=>{e.preventDefault();e.stopPropagation();addEmoji(emoji)}}>{emoji}</button>)}
      </div>
    </div>}
    <div className="counts">{graph.nodes.length} 张卡片　·　{graph.edges.length} 条连线</div>
    {(panel==='help'||panel==='notes')&&<div className="panel">
      <button title="收起" onClick={()=>setPanel(null)}><X/></button>
      {panel==='notes'?<><b>添加笔记引用</b>
        {notes.map(n=><button key={n.id} onClick={()=>{
          const c=card(n.title||'无标题笔记',0,0,295,164)
          c.data.noteId=n.id
          add(c)
        }}><FileText/>{n.title||'无标题笔记'}</button>)}
        {!notes.length&&<p>请先在侧栏新建一篇笔记。</p>}</>:
        <><b>画布操作</b><p>双击空白处创建卡片，双击文字编辑。拖动卡片调整位置，选中后拖动四角调整大小。</p>
        <p>将卡片边缘的圆点拖到另一张卡片的圆点。选中连线或卡片后按 Delete 删除。</p>
        <p>拖动背景平移，滚轮缩放。按 Ctrl + Z 撤销，Ctrl + Y 重做。</p></>}
    </div>}
    {menu&&<div className="canvas-context" style={{left:Math.max(8,Math.min(menu.x,window.innerWidth-270)),top:Math.max(8,Math.min(menu.y,window.innerHeight-420))}} onPointerDown={e=>e.stopPropagation()}>
      {menu.kind==='node'&&(()=>{const n=live.current.nodes.find(item=>item.id===menu.id);if(!n)return null;return <>
        <div className="context-title">{n.data.group?'组合容器':n.data.part||n.data.entityType||(n.data.shape==='emoji'?'Emoji':n.data.shape)||'卡片'}</div>
        {n.data.group?<>
          <button onClick={()=>{edit(n.id);closeMenu()}}><SquarePen/>编辑组合标题</button>
          <button onClick={()=>{toggleGroup(n.id);closeMenu()}}>{n.data.collapsed?'展开组合':'折叠组合'}</button>
          <button onClick={()=>{ungroup(n.id);closeMenu()}}><Ungroup/>取消组合</button>
          <button className="danger" onClick={()=>{ungroup(n.id);closeMenu()}}><Trash2/>删除容器并保留内容</button>
        </>:<>
        <button onClick={()=>{edit(n.id);closeMenu()}}><SquarePen/>编辑文字</button>
        <div className="context-row"><Rotate3D/><span>旋转</span><button onClick={()=>rotateNode(n.id,90)}>90°</button><button onClick={()=>rotateNode(n.id,180)}>180°</button></div>
        <div className="context-row"><span>翻转</span><button onClick={()=>flipNode(n.id,'x')}>水平</button><button onClick={()=>flipNode(n.id,'y')}>垂直</button></div>
        {n.data.shape!=='emoji'&&<div className="context-row"><Type/><span>字号</span><button onClick={()=>updateNode(n.id,{fontSize:12})}>小</button><button onClick={()=>updateNode(n.id,{fontSize:16})}>中</button><button onClick={()=>updateNode(n.id,{fontSize:20})}>大</button></div>}
        <div className="context-row"><Palette/><span>颜色</span>{[['#ffffff00','透明'],['#d7f1e5','薄荷'],['#dbe8ff','雾蓝'],['#ffe3c7','杏色'],['#f3d7e7','淡粉']].map(([c,label])=><button key={c} title={label} aria-label={label+'边框'} className="color-chip" style={{background:c}} onClick={()=>updateNode(n.id,{color:c})}/>)}</div>
        <div className="context-row"><span>文字</span>{[['var(--fg)','默认'],['#82ddbb','薄荷'],['#f5c76b','金色'],['#ff9a9a','珊瑚']].map(([c,label])=><button key={c} title={label} aria-label={label+'文字'} className="color-chip" style={{background:c}} onClick={()=>updateNode(n.id,{fontColor:c})}/>)}</div>
        <button onClick={()=>updateNode(n.id,{bold:!n.data.bold})}><Bold/>加粗</button>
        {(n.data.part==='LED'||n.data.part==='二极管')&&<div className="context-status"><Power size={15}/>{powered.has(n.id)?'电路已导通':circuit.reverseDiodes.has(n.id)?'方向反接':circuit.message}</div>}
        {(n.data.part==='LED'||n.data.part==='二极管')&&<button onClick={()=>{rotateNode(n.id,180);closeMenu()}}><RotateCw/>反转方向</button>}
        {n.data.part==='开关'&&<><div className="context-status"><Power size={15}/>{n.data.active?'开关已闭合':'开关已断开'}</div><button onClick={()=>updateNode(n.id,{active:!n.data.active})}><Power/>{n.data.active?'切换为断开':'切换为闭合'}</button></>}
        <button onClick={()=>{const copy={...n,id:crypto.randomUUID(),position:{x:n.position.x+32,y:n.position.y+32},selected:true};commit({...live.current,nodes:[...live.current.nodes.map(item=>({...item,selected:false})),copy]});closeMenu()}}><Copy/>复制</button>
        <button className="danger" onClick={()=>{commit({...live.current,nodes:live.current.nodes.filter(item=>item.id!==n.id),edges:live.current.edges.filter(edge=>edge.source!==n.id&&edge.target!==n.id)});closeMenu()}}><Trash2/>删除</button>
        </>}
      </>})()}
      {menu.kind==='edge'&&(()=>{const e=live.current.edges.find(item=>item.id===menu.id);if(!e)return null;return <>
        <div className="context-title">连线</div>
        <div className="context-row"><ArrowRight/><span>方向</span><button onClick={()=>setEdge(e.id,{markerEnd:{type:MarkerType.ArrowClosed,color:'var(--accent)'}})}>箭头</button><button onClick={()=>setEdge(e.id,{markerEnd:undefined})}>无箭头</button></div>
        <div className="context-row"><span>颜色</span>{[['#91a09d','灰绿'],['var(--accent)','主题'],['#f5c76b','金色'],['#e98a9a','珊瑚'],['#8db6ff','雾蓝']].map(([c,label])=><button key={c} title={label} aria-label={label+'连线'} className="color-chip" style={{background:c}} onClick={()=>setEdge(e.id,{style:{...(e.style||{}),stroke:c}})}/>)}</div>
        <div className="context-row"><span>粗细</span><button onClick={()=>setEdge(e.id,{style:{...(e.style||{}),strokeWidth:1.5}})}>细</button><button onClick={()=>setEdge(e.id,{style:{...(e.style||{}),strokeWidth:3.5}})}>粗</button></div>
        <button onClick={()=>setEdge(e.id,{type:e.type==='smoothstep'?'default':'smoothstep'})}><Waypoints/>切换折线</button>
        <button onClick={()=>{addJunction(e.id);closeMenu()}}><Plus/>添加中间连接点</button>
        <label className="context-input"><Tag/><input autoFocus placeholder="连线标签" value={String(e.label||'')} onChange={ev=>setEdge(e.id,{label:ev.target.value})}/></label>
        <button className="danger" onClick={()=>{commit({...live.current,edges:live.current.edges.filter(item=>item.id!==e.id)});closeMenu()}}><Trash2/>删除连线</button>
      </>})()}
      {menu.kind==='pane'&&<>
        <div className="context-title">画布</div>
        <button onClick={()=>{add(card('',0,0),{x:menu.x,y:menu.y});closeMenu()}}><SquarePen/>添加文字</button>
        <button onClick={()=>openEmoji({x:menu.x,y:menu.y})}><Smile/>选择 Emoji</button>
        <button onClick={()=>{arrange();closeMenu()}}><LayoutGrid/>网格整理卡片</button>
        <button onClick={()=>{setGridStyle(gridStyle==='blank'?'dots':'blank');closeMenu()}}><Grid3X3/>切换背景</button>
      </>}
    </div>}
    {error&&<div className="toast">{error}</div>}
  </div>
}
export default function Canvas(props:Props){
  return <ReactFlowProvider><Workspace {...props}/></ReactFlowProvider>
}
