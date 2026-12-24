import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ReactFlow, ReactFlowProvider, Background, Handle, NodeResizer, ConnectionMode, Position, MarkerType, addEdge, applyNodeChanges, applyEdgeChanges, useReactFlow, useViewport, type NodeProps } from '@xyflow/react'
import {Circuit} from './Circuit'
import {passages} from './knowledge'
import {titleOf} from './base/model'
import {Network,GitFork,CircuitBoard,RotateCw,FileText, ImagePlus, Maximize, Minus, Plus, Scan, SquarePen, Trash2, Workflow, ExternalLink, CircleHelp, X } from 'lucide-react'
import '@xyflow/react/dist/style.css'
import { addBranch,layoutTopics,linkGraph,components,card, serialise, type Board, type Graph, type Card } from './graph'
import { extractText, type Note } from './storage'
import {MathText} from './math/Math'
import './canvas.css'

type Props={
  jump?:import('./Navigation').Jump,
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
  const handles=data.part==='接地'?[Position.Top]:data.part&&data.part!=='接点'?
    (data.vertical?positions.slice(2):positions.slice(0,2)):positions
  return <div className={'card'+(selected?' chosen':'')+(data.topic?' topic'+(data.parent?'':' central'):'')+(data.part?' electric':'')+(data.vertex?' vertex':'')} onDoubleClick={e=>{
    e.stopPropagation()
    if(linked)open(linked)
    else if(!data.image)edit(id)
  }}>
    <NodeResizer minWidth={148} minHeight={62} color="#87d4bd" isVisible={!!selected&&!active&&!data.part&&!data.topic} handleStyle={{width:8,height:8,borderRadius:3}}/>
    {handles.map(p=><Handle key={p} position={p} type="source" id={p} title="拖到另一张卡片的连接点"/>)}
    {data.part&&<Circuit part={data.part} vertical={data.vertical}/>}
    {data.image?<img src={data.image} alt={data.text} draggable={false}/>:linked?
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
  const [graph,setGraph]=useState<Graph>(()=>serialise(initial))
  const live=useRef(graph)
  const view=useRef(initial.viewport)
  const [editing,setEditing]=useState<string|null>(null)
  const [panel,setPanel]=useState<'notes'|'help'|'mind'|'circuit'|'graph'|null>(null)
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
    if(!jump?.node)return
    const n=live.current.nodes.find(n=>n.id===jump.node)
    if(!n)return
    const frame=requestAnimationFrame(()=>{
      update({...live.current,nodes:live.current.nodes.map(item=>({...item,selected:item.id===n.id}))})
      void flow.setCenter(n.position.x+n.width!/2,n.position.y+n.height!/2,{zoom:1,duration:duration()})
    })
    return ()=>cancelAnimationFrame(frame)
  },[jump,flow])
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
    const nodes=live.current.nodes.filter(n=>!n.selected)
    const ids=new Set(nodes.map(n=>n.id))
    const edges=live.current.edges.filter(e=>!e.selected&&ids.has(e.source)&&ids.has(e.target))
    if(nodes.length===live.current.nodes.length&&edges.length===live.current.edges.length)return
    edit(null)
    commit({nodes:nodes.map(n=>n.data.parent&&!edges.some(e=>e.source===n.data.parent&&e.target===n.id)?
      {...n,data:{...n.data,parent:undefined}}:n),edges})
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
    if(!point)while(live.current.nodes.some(other=>n.position.x<other.position.x+other.width!+16&&n.position.x+n.width!+16>other.position.x&&n.position.y<other.position.y+other.height!+30&&n.position.y+n.height!+30>other.position.y)){
      n.position.y+=n.height!+36
    }
    n.selected=true
    const g=serialise(live.current)
    commit({...g,nodes:[...g.nodes,n]})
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
  return <div className="workspace" ref={wrap}>
    <Context.Provider value={{editing,edit,notes,open,change:(id,text)=>{
      const g=live.current
      commit({...g,nodes:g.nodes.map(n=>n.id===id?{...n,data:{...n.data,text}}:n)},writing.current===id?null:g)
      writing.current=id
    }}}>
      <ReactFlow<Card> nodes={graph.nodes} edges={graph.edges.map(e=>e.type==='step'?{...e,markerEnd:undefined,style:{stroke:'var(--accent)',strokeWidth:2}}:e)} nodeTypes={nodeTypes}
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
          const circuit=g.nodes.some(n=>(n.id===c.source||n.id===c.target)&&n.data.part)
          const edges=addEdge({...c,type:circuit?'step':'default'},g.edges)
          if(edges.length>g.edges.length)commit({...g,edges})
        }}>
        <Background gap={24} size={1.2} color={theme==='dark'?'#444c4a':'#b8c9c0'}/>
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
    {panel==='graph'&&<div className="diagram-box">
      <b>笔记关系图谱</b><p>从 {notes.length} 篇笔记生成节点。箭头指向被引用的笔记。更新时会保留已有节点位置。</p>
      <button disabled={!notes.length} onClick={generate}>{graph.nodes.some(n=>n.data.vertex)?'更新图谱':'生成图谱'}</button>
    </div>}
    {panel==='mind'&&<div className="diagram-box">
      <button onClick={()=>branch()}>＋ 中心主题</button>
      <button disabled={!topic} onClick={()=>branch(topic)}>＋ 子主题</button>
      <button disabled={!parent} onClick={()=>branch(parent)}>＋ 同级主题</button>
      <button disabled={!graph.nodes.some(n=>n.data.topic)} onClick={()=>{commit(layoutTopics(live.current));fitNext()}}>自动排版</button>
      <p>选中主题后可添加分支。双击编辑文字。</p>
    </div>}
    {panel==='circuit'&&<div className="diagram-box">
      <b>电路元件</b><div className="parts">{components.map(name=><button key={name} onClick={()=>{
        const dot=name==='接点'
        const n=card(dot?'':name,0,0,dot?26:120,dot?26:64)
        n.data.part=name
        add(n)
      }}><Circuit part={name}/>{name}</button>)}</div>
      <p>拖动端点接线，双击标注参数。接点可连接多条导线。</p>
    </div>}
    {picked?.data.part&&!['接地','接点'].includes(picked.data.part)&&<button className="rotate-part" onClick={()=>{
      const g=live.current
      const vertical=!picked.data.vertical
      const rotate=(handle?:string|null)=>vertical?(handle==='left'?'top':'bottom'):(handle==='top'?'left':'right')
      commit({nodes:g.nodes.map(n=>n!==picked?n:{...n,width:n.height,height:n.width,
        position:{x:n.position.x+(n.width!-n.height!)/2,y:n.position.y+(n.height!-n.width!)/2},data:{...n.data,vertical}}),
        edges:g.edges.map(e=>({...e,sourceHandle:e.source===picked.id?rotate(e.sourceHandle):e.sourceHandle,
          targetHandle:e.target===picked.id?rotate(e.targetHandle):e.targetHandle}))})
    }}><RotateCw size={16}/>旋转元件</button>}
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
      <input hidden type="file" accept="image/*" ref={file} onChange={e=>{const f=e.target.files?.[0];if(f)imageFile(f);e.target.value=''}}/>
      {selected&&<button title="删除选中项" onClick={remove}><Trash2/></button>}
    </div>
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
    {error&&<div className="toast">{error}</div>}
  </div>
}
export default function Canvas(props:Props){
  return <ReactFlowProvider><Workspace {...props}/></ReactFlowProvider>
}
