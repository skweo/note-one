import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ReactFlow, ReactFlowProvider, Background, Handle, NodeResizer, ConnectionMode, Position, MarkerType, addEdge, applyNodeChanges, applyEdgeChanges, useReactFlow, useViewport, type NodeProps } from '@xyflow/react'
import { FileText, ImagePlus, Maximize, Minus, Plus, Scan, SquarePen, Trash2, Workflow, ExternalLink, CircleHelp, X } from 'lucide-react'
import '@xyflow/react/dist/style.css'
import { card, example, serialise, type Board, type Graph, type Card } from './graph'
import { extractText, type Note } from './storage'
import {MathText} from './math/Math'
import './canvas.css'

type Props={
  theme:'light'|'dark',initial:Board, save:(b:Board)=>void, notes:Note[], open:(n:Note)=>void,
  actions:React.RefObject<{undo:()=>void,redo:()=>void}|null>
}
type Interaction={
  editing:string|null,edit:(id:string|null)=>void,change:(id:string,value:string)=>void,
  notes:Note[],open:(note:Note)=>void
}
const Context=createContext<Interaction>(null!)
const positions=[Position.Left,Position.Right,Position.Top,Position.Bottom]
const edgesStyle={type:'default',style:{stroke:'#91a09d',strokeWidth:1.8},markerEnd:{type:MarkerType.ArrowClosed,color:'#91a09d',width:16,height:16}}

function CardView({id,data,selected}:NodeProps<Card>){
  const {editing,edit,change,notes,open}=useContext(Context)
  const linked=notes.find(n=>n.id===data.noteId)
  const active=editing===id
  return <div className={'card'+(selected?' chosen':'')} onDoubleClick={e=>{
    e.stopPropagation()
    if(linked)open(linked)
    else if(!data.image)edit(id)
  }}>
    <NodeResizer minWidth={148} minHeight={62} color="#87d4bd" isVisible={!!selected&&!active} handleStyle={{width:8,height:8,borderRadius:3}}/>
    {positions.map(p=><Handle key={p} position={p} type="source" id={p} title="拖到另一张卡片的连接点"/>)}
    {data.image?<img src={data.image} alt={data.text} draggable={false}/>:linked?
      <div className="citation">
        <button className="nodrag" title="打开原笔记" onClick={()=>open(linked)}><ExternalLink size={15}/></button>
        <b><FileText size={15}/>{linked.title||'无标题笔记'}</b>
        <div>{extractText(linked.body).slice(0,250)}</div>
      </div>:active?
      <textarea className="nodrag nowheel" aria-label="卡片文字" placeholder="写点什么…" autoFocus value={data.text}
        onBlur={()=>edit(null)} onChange={e=>change(id,e.target.value)}
        onKeyDown={e=>{e.stopPropagation();if(!e.nativeEvent.isComposing&&(e.key==='Escape'||(e.ctrlKey&&e.key==='Enter')))e.currentTarget.blur()}}/>:
      <div className="cardText nowheel"><MathText text={data.text||'双击编辑文字'}/></div>}
  </div>
}
const nodeTypes={card:CardView}
function ZoomLevel(){
  const {zoom}=useViewport()
  return <>{Math.round(zoom*100)}%</>
}
const duration=()=>matchMedia('(prefers-reduced-motion: reduce)').matches?0:240

function Workspace({theme,initial,save,notes,open,actions}:Props){
  const flow=useReactFlow<Card>()
  const [graph,setGraph]=useState<Graph>(()=>serialise(initial))
  const live=useRef(graph)
  const view=useRef(initial.viewport)
  const [editing,setEditing]=useState<string|null>(null)
  const [panel,setPanel]=useState<'notes'|'help'|null>(null)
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
    setPanel(null)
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
    const nodes=live.current.nodes.filter(n=>!n.selected)
    const ids=new Set(nodes.map(n=>n.id))
    const edges=live.current.edges.filter(e=>!e.selected&&ids.has(e.source)&&ids.has(e.target))
    if(nodes.length===live.current.nodes.length&&edges.length===live.current.edges.length)return
    edit(null)
    commit({nodes,edges})
  }
  useLayoutEffect(()=>{
    active.current=true
    actions.current={undo:()=>history(true),redo:()=>history(false)}
    const keys=(e:KeyboardEvent)=>{
      if(e.isComposing||document.querySelector('[role=dialog]')||(e.target as HTMLElement).closest('input,textarea,[contenteditable=true]'))return
      if(e.key==='Escape'){edit(null);return}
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
    if(!point)while(live.current.nodes.some(other=>Math.hypot(n.position.x-other.position.x,n.position.y-other.position.y)<24)){
      n.position.x+=32
      n.position.y+=32
    }
    n.selected=true
    const g=serialise(live.current)
    commit({...g,nodes:[...g.nodes,n]})
    edit(n.data.noteId||n.data.image?null:n.id)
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
  const selected=graph.nodes.some(n=>n.selected)||graph.edges.some(e=>e.selected)
  return <div className="workspace" ref={wrap}>
    <Context.Provider value={{editing,edit,notes,open,change:(id,text)=>{
      const g=live.current
      commit({...g,nodes:g.nodes.map(n=>n.id===id?{...n,data:{...n.data,text}}:n)},writing.current===id?null:g)
      writing.current=id
    }}}>
      <ReactFlow<Card> nodes={graph.nodes} edges={graph.edges} nodeTypes={nodeTypes}
        defaultViewport={initial.viewport} minZoom={.08} maxZoom={4} colorMode={theme}
        connectionMode={ConnectionMode.Loose} defaultEdgeOptions={edgesStyle}
        deleteKeyCode={null} zoomOnDoubleClick={false}
        onDoubleClick={e=>{if((e.target as HTMLElement).classList.contains('react-flow__pane'))add(card('',0,0),{x:e.clientX,y:e.clientY})}}
        onPaneClick={()=>edit(null)}
        onMoveEnd={(_,v)=>{view.current=v;store(live.current)}}
        onNodesChange={changes=>{
          const g=live.current
          const next={...g,nodes:applyNodeChanges(changes,g.nodes)}
          const moving=changes.some(c=>c.type==='position'&&c.dragging||c.type==='dimensions'&&c.resizing)
          const finished=changes.some(c=>c.type==='position'&&c.dragging===false||c.type==='dimensions'&&c.resizing===false)
          if(moving&&!beforeMove.current)beforeMove.current=g
          if(finished||(!moving&&!beforeMove.current&&changes.some(c=>c.type==='position'&&c.position))){
            commit(next,beforeMove.current||g)
            beforeMove.current=null
          }else update(next)
        }}
        onEdgesChange={changes=>update({...live.current,edges:applyEdgeChanges(changes,live.current.edges)})}
        onConnect={c=>{
          if(c.source===c.target)return
          const g=live.current
          const edges=addEdge(c,g.edges)
          if(edges.length>g.edges.length)commit({...g,edges})
        }}>
        <Background gap={24} size={1.2} color={theme==='dark'?'#444c4a':'#b8c9c0'}/>
      </ReactFlow>
    </Context.Provider>
    {!graph.nodes.length&&<div className="blank">
      <Workflow size={38} strokeWidth={1.4}/>
      <h2>双击空白处，写下第一张卡片</h2>
      <p>拖动背景平移，滚轮缩放。拖动卡片边缘的圆点建立连线。</p>
      <button onClick={()=>{commit(example());requestAnimationFrame(()=>requestAnimationFrame(fit))}}>试试「计算机组成」示例</button>
    </div>}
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
      <input hidden type="file" accept="image/*" ref={file} onChange={e=>{const f=e.target.files?.[0];if(f)imageFile(f);e.target.value=''}}/>
      {selected&&<button title="删除选中项" onClick={remove}><Trash2/></button>}
    </div>
    <div className="counts">{graph.nodes.length} 张卡片　·　{graph.edges.length} 条连线</div>
    {panel&&<div className="panel">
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
    {error&&<div className="toast">{error}</div>}
  </div>
}
export default function Canvas(props:Props){
  return <ReactFlowProvider><Workspace {...props}/></ReactFlowProvider>
}
