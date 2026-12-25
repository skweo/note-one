import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ReactFlow, ReactFlowProvider, Background, Handle, NodeResizer, ConnectionMode, Position, MarkerType, SelectionMode, addEdge, applyNodeChanges, applyEdgeChanges, useReactFlow, useViewport, type NodeProps } from '@xyflow/react'
import {Circuit} from './Circuit'
import {passages} from './knowledge'
import {titleOf} from './base/model'
import {Network,GitFork,CircuitBoard,RotateCw,FileText, ImagePlus, Maximize, Minus, Plus, Scan, SquarePen, Trash2, Workflow, ExternalLink, CircleHelp, X, MousePointer2, Move, AlignLeft, AlignCenterVertical, AlignCenterHorizontal, Grid3X3, Eraser, Pencil, Brush, Shapes, Smile, UserRound, FolderKanban, Tag, Copy, Power, Rotate3D, Palette, Type, Bold, ArrowRight, Waypoints } from 'lucide-react'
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

function CardView({id,data,selected,width,height}:NodeProps<Card>){
  const {editing,edit,change,notes,open}=useContext(Context)
  const linked=notes.find(n=>n.id===data.noteId)
  const active=editing===id
  const handles=data.part==='接地'?[Position.Top]:data.part&&data.part!=='接点'?
    (data.vertical?positions.slice(2):positions.slice(0,2)):positions
  const style={color:data.fontColor||undefined,fontSize:data.fontSize?`${data.fontSize}px`:undefined,fontWeight:data.bold?700:undefined,background:data.color||undefined}
  const shape=data.shape
  const shapeContent=shape==='emoji'?<span className="emoji-node">{data.emoji||'😀'}</span>:shape==='stroke'?<svg className="stroke-node" viewBox={`0 0 ${Math.max(1,width||100)} ${Math.max(1,height||100)}`}><path d={data.points||'M 10 50 Q 50 10 90 50'} style={{strokeWidth:data.strokeWidth||3,opacity:data.strokeOpacity??1}} /></svg>:shape?<span className="shape-label">{data.text||'形状'}</span>:null
  return <div className={'card'+(selected?' chosen':'')+(data.topic?' topic'+(data.parent?'':' central'):'')+(data.part?' electric':'')+(data.vertex?' vertex':'')+(data.entityType?' entity-'+data.entityType:'')+(shape?' shape-'+shape:'')+(data.active?' active':'')} style={style} onDoubleClick={e=>{
    e.stopPropagation()
    if(linked)open(linked)
    else if(!data.image)edit(id)
  }}>
    <NodeResizer minWidth={148} minHeight={62} color="#87d4bd" isVisible={!!selected&&!active&&!data.part&&!data.topic} handleStyle={{width:8,height:8,borderRadius:3}}/>
    {handles.map(p=><Handle key={p} position={p} type="source" id={p} title="拖到另一张卡片的连接点"/>)}
    {data.part&&<div className="component-body" style={{transform:`rotate(${data.rotation||0}deg)`}}><Circuit part={data.part} vertical={data.vertical} active={data.active}/>{data.active&&data.part==='LED'&&<span className="led-glow"/>}</div>}
    {shapeContent}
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
  const [menu,setMenu]=useState<{x:number,y:number,kind:'node'|'edge'|'pane',id?:string}|null>(null)
  const [mode,setMode]=useState<'pan'|'select'>(initial.mode||'pan')
  const [tool,setTool]=useState<'none'|'pen'|'erase'>('none')
  const [brush,setBrush]=useState<'pencil'|'marker'|'highlighter'>('pencil')
  const drawing=useRef<{x:number,y:number}[]>([])
  const drawingActive=useRef(false)
  const [drawPreview,setDrawPreview]=useState('')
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
  useEffect(()=>{
    const close=(e:PointerEvent)=>{if(!(e.target as Element)?.closest?.('.canvas-context'))setMenu(null)}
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
  function updateNode(id:string, patch:Partial<Card['data']>){
    const g=live.current
    commit({...g,nodes:g.nodes.map(n=>n.id===id?{...n,data:{...n.data,...patch}}:n)})
  }
  function rotateNode(id:string, amount=15){
    const n=live.current.nodes.find(item=>item.id===id)
    if(n)updateNode(id,{rotation:((n.data.rotation||0)+amount+360)%360})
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
  function addShape(shape:Card['data']['shape']){
    const n=card(shape==='emoji'?'😀':'形状',0,0,130,100)
    n.data={...n.data,shape,emoji:shape==='emoji'?'😀':undefined}
    add(n)
  }
  function closeMenu(){setMenu(null)}
  function strokePath(points:{x:number,y:number}[]){
    if(!points.length)return ''
    return points.map((p,i)=>`${i?'L':'M'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
  }
  function finishStroke(){
    if(!drawingActive.current||drawing.current.length<2){drawingActive.current=false;drawing.current=[];setDrawPreview('');return}
    const points=drawing.current
    const minX=Math.min(...points.map(p=>p.x)),minY=Math.min(...points.map(p=>p.y)),maxX=Math.max(...points.map(p=>p.x)),maxY=Math.max(...points.map(p=>p.y))
    const local=points.map(p=>({x:p.x-minX,y:p.y-minY}))
    const n=card('',minX,minY,Math.max(48,maxX-minX+16),Math.max(48,maxY-minY+16))
    const brushStyle={pencil:{width:3,opacity:.95},marker:{width:6,opacity:.9},highlighter:{width:12,opacity:.34}}[brush]
    n.data={...n.data,shape:'stroke',points:strokePath(local),fontColor:'var(--fg)',strokeWidth:brushStyle.width,strokeOpacity:brushStyle.opacity}
    const g=serialise(live.current)
    n.selected=true
    commit({...g,nodes:[...g.nodes,n]})
    drawingActive.current=false;drawing.current=[];setDrawPreview('');setTool('none')
  }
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
      <ReactFlow<Card> nodes={graph.nodes} edges={graph.edges.map(e=>e.type==='step'?{...e,markerEnd:undefined,style:{stroke:'var(--accent)',strokeWidth:Number((e.style as any)?.strokeWidth||2)}}:e)} nodeTypes={nodeTypes}
        defaultViewport={initial.viewport} minZoom={.08} maxZoom={4} colorMode={theme}
        connectionMode={ConnectionMode.Loose} defaultEdgeOptions={edgesStyle}
        deleteKeyCode={null} zoomOnDoubleClick={false} selectionOnDrag={mode==='select'} panOnDrag={mode==='pan'} selectionMode={SelectionMode.Partial}
        snapToGrid={graph.snapToGrid!==false} snapGrid={[24,24]}
        onDoubleClick={e=>{if(tool==='none'&&(e.target as HTMLElement).classList.contains('react-flow__pane'))add(card('',0,0),{x:e.clientX,y:e.clientY})}}
        onPaneClick={()=>edit(null)}
        onPaneContextMenu={e=>{e.preventDefault();setMenu({kind:'pane',x:e.clientX,y:e.clientY})}}
        onNodeContextMenu={(e,n)=>{e.preventDefault();update({...live.current,nodes:live.current.nodes.map(item=>({...item,selected:item.id===n.id}))});setMenu({kind:'node',id:n.id,x:e.clientX,y:e.clientY})}}
        onEdgeContextMenu={(e,e2)=>{e.preventDefault();update({...live.current,edges:live.current.edges.map(item=>({...item,selected:item.id===e2.id}))});setMenu({kind:'edge',id:e2.id,x:e.clientX,y:e.clientY})}}
        onNodeClick={(e,n)=>{if(tool==='erase'){e.preventDefault();commit({...live.current,nodes:live.current.nodes.filter(item=>item.id!==n.id),edges:live.current.edges.filter(edge=>edge.source!==n.id&&edge.target!==n.id)});setTool('none')}}}
        onEdgeClick={(e,e2)=>{if(tool==='erase'){e.preventDefault();commit({...live.current,edges:live.current.edges.filter(edge=>edge.id!==e2.id)});setTool('none')}}}
        onMouseDown={e=>{if(tool!=='pen'||!(e.target as HTMLElement).classList.contains('react-flow__pane'))return;drawingActive.current=true;const p=flow.screenToFlowPosition({x:e.clientX,y:e.clientY});drawing.current=[p];setDrawPreview(`M ${p.x} ${p.y}`)}}
        onMouseMove={e=>{if(!drawingActive.current)return;const p=flow.screenToFlowPosition({x:e.clientX,y:e.clientY});drawing.current.push(p);setDrawPreview(strokePath(drawing.current))}}
        onMouseUp={finishStroke}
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
        onEdgesChange={changes=>{const next={...live.current,edges:applyEdgeChanges(changes,live.current.edges)};update(next);if(changes.some(c=>c.type==='remove'))store(next)}}
        onConnect={c=>{
          if(c.source===c.target)return
          const g=live.current
          const circuit=g.nodes.some(n=>(n.id===c.source||n.id===c.target)&&n.data.part)
          const edges=addEdge({...c,type:circuit?'step':'default',data:{direction:'forward'},style:{stroke:circuit?'var(--accent)':'#91a09d',strokeWidth:circuit?2.4:1.8}},g.edges)
          if(edges.length>g.edges.length)commit({...g,edges})
        }}>
        {graph.background!=='blank'&&<Background gap={24} size={1.2} color={theme==='dark'?'#444c4a':'#b8c9c0'}/>}
      </ReactFlow>
    </Context.Provider>
    {drawPreview&&<svg className="draw-preview" style={{transform:`translate(${view.current?.x||0}px,${view.current?.y||0}px) scale(${view.current?.zoom||1})`,transformOrigin:'0 0'}}><path d={drawPreview}/></svg>}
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
      <button title="网格或空白背景" onClick={()=>commit({...live.current,background:graph.background==='blank'?'dots':'blank'})}><span className="background-dot"/></button>
      <button title="铅笔" aria-pressed={tool==='pen'&&brush==='pencil'} onClick={()=>{setBrush('pencil');setTool(tool==='pen'&&brush==='pencil'?'none':'pen')}}><Pencil/></button>
      <button title="记号笔" aria-pressed={tool==='pen'&&brush==='marker'} onClick={()=>{setBrush('marker');setTool('pen')}}><Brush/></button>
      <button title="荧光笔" aria-pressed={tool==='pen'&&brush==='highlighter'} onClick={()=>{setBrush('highlighter');setTool('pen')}}><span className="highlighter-icon"/></button>
      <button title="橡皮擦" aria-pressed={tool==='erase'} onClick={()=>setTool(tool==='erase'?'none':'erase')}><Eraser/></button>
      <button title="贴 Emoji" onClick={()=>addShape('emoji')}><Smile/></button>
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
      <b>电路元件</b><div className="parts">{components.map(name=><button key={name} onClick={()=>{
        const dot=name==='接点'
        const n=card(dot?'':name,0,0,dot?26:120,dot?26:64)
        n.data.part=name
        add(n)
      }}><Circuit part={name}/>{name}</button>)}</div>
      <div className="circuit-actions"><button onClick={()=>addShape('triangle')}>三角形</button><button onClick={()=>addShape('hexagon')}>六边形</button><button onClick={()=>addShape('star')}>星形</button></div>
      <p>拖动端点接线，右键元件设置名称、颜色、角度和互动状态。</p>
    </div>}
    {picked?.data.part&&!['接地','接点'].includes(picked.data.part)&&<button className="rotate-part" onClick={()=>rotateNode(picked.id)}><RotateCw size={16}/>旋转元件</button>}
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
      <button title="贴 Emoji" onClick={()=>addShape('emoji')}><Smile/>Emoji</button>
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
    {menu&&<div className="canvas-context" style={{left:Math.min(menu.x,window.innerWidth-270),top:Math.min(menu.y,window.innerHeight-420)}} onPointerDown={e=>e.stopPropagation()}>
      {menu.kind==='node'&&(()=>{const n=live.current.nodes.find(item=>item.id===menu.id);if(!n)return null;return <>
        <div className="context-title">{n.data.part||n.data.entityType||n.data.shape||'卡片'}</div>
        <button onClick={()=>{edit(n.id);closeMenu()}}><SquarePen/>编辑文字</button>
        <button onClick={()=>{rotateNode(n.id);closeMenu()}}><Rotate3D/>旋转 15°</button>
        <div className="context-row"><Type/><span>字号</span><button onClick={()=>updateNode(n.id,{fontSize:12})}>小</button><button onClick={()=>updateNode(n.id,{fontSize:16})}>中</button><button onClick={()=>updateNode(n.id,{fontSize:20})}>大</button></div>
        <div className="context-row"><Palette/><span>颜色</span>{['#ffffff00','#d7f1e5','#dbe8ff','#ffe3c7','#f3d7e7'].map(c=><button key={c} className="color-chip" style={{background:c}} onClick={()=>updateNode(n.id,{color:c})}/>)}</div>
        <div className="context-row"><span>文字</span>{['var(--fg)','#82ddbb','#f5c76b','#ff9a9a'].map(c=><button key={c} className="color-chip" style={{background:c}} onClick={()=>updateNode(n.id,{fontColor:c})}/>)}</div>
        <button onClick={()=>updateNode(n.id,{bold:!n.data.bold})}><Bold/>加粗</button>
        {n.data.part==='LED'&&<button onClick={()=>updateNode(n.id,{active:!n.data.active})}><Power/>{n.data.active?'关闭发光':'打开发光'}</button>}
        {n.data.part==='开关'&&<button onClick={()=>updateNode(n.id,{active:!n.data.active})}><Power/>{n.data.active?'切换为断开':'切换为闭合'}</button>}
        <button onClick={()=>{const copy={...n,id:crypto.randomUUID(),position:{x:n.position.x+32,y:n.position.y+32},selected:true};commit({...live.current,nodes:[...live.current.nodes.map(item=>({...item,selected:false})),copy]});closeMenu()}}><Copy/>复制</button>
        <button className="danger" onClick={()=>{commit({...live.current,nodes:live.current.nodes.filter(item=>item.id!==n.id),edges:live.current.edges.filter(edge=>edge.source!==n.id&&edge.target!==n.id)});closeMenu()}}><Trash2/>删除</button>
      </>})()}
      {menu.kind==='edge'&&(()=>{const e=live.current.edges.find(item=>item.id===menu.id);if(!e)return null;return <>
        <div className="context-title">连线</div>
        <div className="context-row"><ArrowRight/><span>方向</span><button onClick={()=>setEdge(e.id,{markerEnd:{type:MarkerType.ArrowClosed,color:'var(--accent)'}})}>箭头</button><button onClick={()=>setEdge(e.id,{markerEnd:undefined})}>无箭头</button></div>
        <div className="context-row"><span>颜色</span>{['#91a09d','var(--accent)','#f5c76b','#e98a9a','#8db6ff'].map(c=><button key={c} className="color-chip" style={{background:c}} onClick={()=>setEdge(e.id,{style:{...(e.style||{}),stroke:c}})}/>)}</div>
        <div className="context-row"><span>粗细</span><button onClick={()=>setEdge(e.id,{style:{...(e.style||{}),strokeWidth:1.5}})}>细</button><button onClick={()=>setEdge(e.id,{style:{...(e.style||{}),strokeWidth:3.5}})}>粗</button></div>
        <button onClick={()=>setEdge(e.id,{type:e.type==='smoothstep'?'default':'smoothstep'})}><Waypoints/>切换折线</button>
        <button onClick={()=>{addJunction(e.id);closeMenu()}}><Plus/>添加中间连接点</button>
        <label className="context-input"><Tag/><input autoFocus placeholder="连线标签" value={String(e.label||'')} onChange={ev=>setEdge(e.id,{label:ev.target.value})}/></label>
        <button className="danger" onClick={()=>{commit({...live.current,edges:live.current.edges.filter(item=>item.id!==e.id)});closeMenu()}}><Trash2/>删除连线</button>
      </>})()}
      {menu.kind==='pane'&&<>
        <div className="context-title">画布</div>
        <button onClick={()=>{add(card('',0,0),{x:menu.x,y:menu.y});closeMenu()}}><SquarePen/>添加文字</button>
        <button onClick={()=>{addShape('triangle');closeMenu()}}><Shapes/>添加形状</button>
        <button onClick={()=>{addShape('emoji');closeMenu()}}><Smile/>贴 Emoji</button>
        <button onClick={()=>{commit({...live.current,background:graph.background==='blank'?'dots':'blank'});closeMenu()}}><Grid3X3/>切换背景</button>
      </>}
    </div>}
    {error&&<div className="toast">{error}</div>}
  </div>
}
export default function Canvas(props:Props){
  return <ReactFlowProvider><Workspace {...props}/></ReactFlowProvider>
}
