import type { Edge, Node, Viewport } from '@xyflow/react'

export const components=['电阻','电容','电感','二极管','LED','开关','电池','电压源','接地','接点','保险丝','继电器','晶体管','运算放大器','灯泡'] as const
export type ComponentName=typeof components[number]
export type EntityType='person'|'project'|'note'|'custom'
export type ShapeType='emoji'
export type Card=Node<{text:string,image?:string,noteId?:string,topic?:boolean,parent?:string,part?:ComponentName,vertical?:boolean,vertex?:boolean,rotation?:number,flipX?:boolean,flipY?:boolean,color?:string,fontColor?:string,fontSize?:number,bold?:boolean,entityType?:EntityType,shape?:ShapeType,emoji?:string,points?:string,active?:boolean,strokeWidth?:number,strokeOpacity?:number,group?:boolean,groupId?:string,collapsed?:boolean,autoGroup?:boolean,autoGroupLocked?:boolean},'card'>
export type GridStyle='dots'|'lines'|'blank'
export type Graph={nodes:Card[],edges:Edge[],background?:'dots'|'blank',gridSize?:number,gridStyle?:GridStyle,snapToGrid?:boolean,mode?:'pan'|'select'}
export type Board=Graph & {viewport?:Viewport}

export function card(text:string,x:number,y:number,width=248,height=110):Card{
  return {id:crypto.randomUUID(),type:'card',position:{x,y},width,height,data:{text}}
}

export function serialise(board:Graph):Graph{
  const {nodes,edges}=board
  return {
    nodes:nodes.map(({id,position,width,height,data,hidden,zIndex})=>({id,type:'card',position,width,height,data,hidden,zIndex})),
    edges:edges.map(({id,source,target,sourceHandle,targetHandle,type,label,style,markerEnd,data})=>({
      id,source,target,sourceHandle,targetHandle,type:type==='smoothstep'||type==='step'?type:undefined,
      label:typeof label==='string'?label:undefined,style,markerEnd,data
    })),
    background:board.background,
    gridSize:normaliseGridSize(board.gridSize),
    gridStyle:board.gridStyle??(board.background==='blank'?'blank':'dots'),
    snapToGrid:board.snapToGrid,
    mode:board.mode
  }
}

function normaliseGridSize(value:number|undefined):number{
  if(value===12||value===48)return value
  return 24
}

/** Arrange ordinary canvas cards into a readable grid while preserving links and card sizes. */
export function arrangeGrid(g:Graph, ids?:Set<string>, gridSize=24):Graph{
  const size=normaliseGridSize(gridSize)
  const targets=g.nodes.filter(node=>ids?ids.has(node.id):!node.data.part&&node.data.shape!=='emoji')
    .sort((a,b)=>a.position.y-b.position.y||a.position.x-b.position.x)
  if(targets.length<2)return g
  const columns=Math.max(1,Math.ceil(Math.sqrt(targets.length)))
  const originX=Math.floor(Math.min(...targets.map(node=>node.position.x))/size)*size
  const originY=Math.floor(Math.min(...targets.map(node=>node.position.y))/size)*size
  const columnWidths=Array.from({length:columns},(_,column)=>Math.max(...targets.filter((_,index)=>index%columns===column).map(node=>node.width||0),0))
  const rowHeights=Array.from({length:Math.ceil(targets.length/columns)},(_,row)=>Math.max(...targets.slice(row*columns,(row+1)*columns).map(node=>node.height||0),0))
  const columnX=columnWidths.reduce<number[]>((values,width,index)=>{
    values[index]=(values[index-1]??originX)+(index?columnWidths[index-1]+size*2:0)
    return values
  },[])
  const rowY=rowHeights.reduce<number[]>((values,height,index)=>{
    values[index]=(values[index-1]??originY)+(index?rowHeights[index-1]+size*2:0)
    return values
  },[])
  const positions=new Map(targets.map((node,index)=>[node.id,{x:columnX[index%columns],y:rowY[Math.floor(index/columns)]}]))
  return {...g,nodes:g.nodes.map(node=>{
    const position=positions.get(node.id)
    return position?{...node,position}:node
  })}
}

function groupBounds(nodes:Card[], gridSize:number):{position:{x:number,y:number},width:number,height:number}{
  const padding=gridSize
  const header=gridSize+10
  const left=Math.min(...nodes.map(node=>node.position.x))
  const top=Math.min(...nodes.map(node=>node.position.y))
  const right=Math.max(...nodes.map(node=>node.position.x+(node.width||0)))
  const bottom=Math.max(...nodes.map(node=>node.position.y+(node.height||0)))
  return {
    position:{x:Math.floor((left-padding)/gridSize)*gridSize,y:Math.floor((top-padding-header)/gridSize)*gridSize},
    width:right-left+padding*2,
    height:bottom-top+padding*2+header
  }
}

function createGroup(nodes:Card[], gridSize:number, autoGroup=false):Card{
  const bounds=groupBounds(nodes,gridSize)
  const group=card(autoGroup?'临时笔记组':'笔记组',bounds.position.x,bounds.position.y,bounds.width,bounds.height)
  group.zIndex=-1
  group.data={...group.data,group:true,autoGroup,fontSize:14,color:'var(--accent)'}
  return group
}

/** Keep group frames around their current members after a member moves. */
export function refreshGroupBounds(g:Graph, gridSize=24):Graph{
  const size=normaliseGridSize(gridSize)
  let changed=false
  const nodes=g.nodes.map(group=>{
    if(!group.data.group)return group
    const members=g.nodes.filter(node=>node.data.groupId===group.id)
    if(!members.length)return group
    const bounds=groupBounds(members,size)
    if(group.position.x===bounds.position.x&&group.position.y===bounds.position.y&&group.width===bounds.width&&group.height===bounds.height)return group
    changed=true
    return {...group,position:bounds.position,width:bounds.width,height:bounds.height}
  })
  return changed?{...g,nodes}:g
}

/** Automatically group ordinary cards that form a vertically aligned stack. */
export function autoGroupAdjacent(g:Graph, gridSize=24):Graph{
  const size=normaliseGridSize(gridSize)
  const candidates=g.nodes.filter(node=>!node.data.group&&!node.data.groupId&&!node.data.part&&node.data.shape!=='emoji'&&!node.hidden&&!node.data.autoGroupLocked)
  const used=new Set<string>()
  const groups:Card[]=[]
  const members=new Map<string,string>()
  const sorted=[...candidates].sort((a,b)=>a.position.y-b.position.y||a.position.x-b.position.x)
  for(const first of sorted){
    if(used.has(first.id))continue
    const firstCenter=first.position.x+(first.width||0)/2
    const stack=[first]
    let current=first
    while(true){
      const currentBottom=current.position.y+(current.height||0)
      const next=sorted.filter(candidate=>!used.has(candidate.id)&&!stack.some(node=>node.id===candidate.id)&&
        Math.abs(candidate.position.x+(candidate.width||0)/2-firstCenter)<=size&&
        candidate.position.y>=currentBottom&&candidate.position.y-currentBottom<=size*2&&
        Math.abs((candidate.width||0)-(first.width||0))<=size)
        .sort((a,b)=>a.position.y-b.position.y||a.position.x-b.position.x)[0]
      if(!next)break
      stack.push(next)
      current=next
    }
    if(stack.length<2)continue
    const group=createGroup(stack,size,true)
    groups.push(group)
    for(const node of stack){
      used.add(node.id)
      members.set(node.id,group.id)
    }
  }
  if(!groups.length)return g
  return {...g,nodes:[...groups,...g.nodes.map(node=>{
    const groupId=members.get(node.id)
    return groupId?{...node,selected:false,data:{...node.data,groupId}}:node
  })]}
}

// Keep decorative Emoji cards consistent when loading boards created by older
// versions. Their old dimensions and text sizes could produce a large and a
// small copy after reopening a board.
export function normaliseEmojiCard(node:Card):Card{
  if(node.data.shape!=='emoji')return node
  const emoji=typeof node.data.emoji==='string'&&node.data.emoji?node.data.emoji:
    (typeof node.data.text==='string'&&node.data.text?node.data.text:'😀')
  return {
    ...node,
    width:64,
    height:64,
    data:{...node.data,text:emoji,emoji,fontSize:42}
  }
}

function emojiGlyph(node:Card):string{
  return typeof node.data.emoji==='string'&&node.data.emoji?node.data.emoji:
    (typeof node.data.text==='string'&&node.data.text?node.data.text:'😀')
}

// When a board contains a canonical Emoji card and an older, differently sized
// copy of the same glyph, keep the canonical card and drop only the stale copy.
// Intentional duplicate cards that already share the current format are kept.
export function normaliseEmojiCards(nodes:Card[]):Card[]{
  const canonical=new Set(nodes.filter(node=>node.data.shape==='emoji'&&node.width===64&&node.height===64&&node.data.fontSize===42).map(emojiGlyph))
  return nodes.filter(node=>!(node.data.shape==='emoji'&&canonical.has(emojiGlyph(node))&&
    !(node.width===64&&node.height===64&&node.data.fontSize===42))).map(normaliseEmojiCard)
}

export function readBoard(b:Board,ids:Map<string,string>):Board{
  const graph=serialise(b)
  graph.nodes=normaliseEmojiCards(graph.nodes)
  const seen=new Set<string>()
  for(const n of graph.nodes){
    if(typeof n.id!=='string'||seen.has(n.id)||typeof n.data.text!=='string'||
       ![n.position.x,n.position.y,n.width,n.height].every(Number.isFinite))throw Error()
    if(n.data.part&&!components.includes(n.data.part))throw Error()
    if(n.data.parent!==undefined&&typeof n.data.parent!=='string')throw Error()
    seen.add(n.id)
    if(n.data.noteId)n.data.noteId=ids.get(n.data.noteId)
    if(n.data.image&&!/^data:image\//.test(n.data.image))throw Error()
  }
  if(graph.edges.some(e=>typeof e.id!=='string'||!seen.has(e.source)||!seen.has(e.target)))throw Error()
  const v=b.viewport
  if(v&&[v.x,v.y,v.zoom].every(Number.isFinite)&&v.zoom>0)return {...graph,viewport:v}
  return graph
}

export function addBranch(g:Graph,parent?:Card){
  const n=card(parent?'分支主题':'中心主题',0,0,180,60)
  n.data={...n.data,topic:true,parent:parent?.id}
  const nodes=[...g.nodes,n]
  const edges=parent?[...g.edges,{id:crypto.randomUUID(),source:parent.id,target:n.id,sourceHandle:'right',targetHandle:'left'}]:g.edges
  if(parent){
    n.position={x:parent.position.x+250,y:parent.position.y}
    while(nodes.some(other=>other!==n&&Math.abs(other.position.x-n.position.x)<195&&Math.abs(other.position.y-n.position.y)<82))n.position.y+=96
  }
  return {nodes,edges}
}

export function layoutTopics(g:Graph){
  const topics=g.nodes.filter(n=>n.data.topic)
  const visited=new Set<string>()
  const positions=new Map<string,Card['position']>()
  let y=0
  function place(n:Card,x:number){
    if(visited.has(n.id))return
    visited.add(n.id)
    const start=y
    for(const child of topics.filter(c=>c.data.parent===n.id))place(child,x+(n.width||180)+76)
    y=Math.max(y,start+(n.height||60)+36)
    positions.set(n.id,{x,y:(start+y-(n.height||60)-36)/2})
  }
  const roots=topics.filter(n=>!topics.some(p=>p.id===n.data.parent))
  const origin=roots[0]?.position||{x:0,y:0}
  y=origin.y
  for(const root of roots){place(root,origin.x);y+=50}
  return {...g,nodes:g.nodes.map(n=>({...n,position:positions.get(n.id)||n.position}))}
}

export function linkGraph(g:Graph,items:{id:string,title:string,links:string[]}[]){
  const nodes=g.nodes.filter(n=>!n.data.vertex)
  const edges:Graph['edges']=[]
  const ids=new Map<string,string>()
  const radius=Math.max(230,items.length*212/(2*Math.PI))
  const center=nodes.reduce((x,n)=>Math.max(x,n.position.x+(n.width||0)+180),0)+radius
  items.forEach((item,i)=>{
    const angle=i*2*Math.PI/items.length-Math.PI/2
    const old=g.nodes.find(n=>n.data.vertex&&n.data.noteId===item.id)
    const n=old?{...old}:card(item.title,center+Math.cos(angle)*radius,Math.sin(angle)*radius,190,66)
    n.data={text:item.title,noteId:item.id,vertex:true}
    nodes.push(n)
    ids.set(item.id,n.id)
  })
  const keep=new Set(nodes.map(n=>n.id))
  edges.push(...g.edges.filter(e=>!e.id.startsWith('graph-')&&keep.has(e.source)&&keep.has(e.target)))
  for(const item of items)for(const link of new Set(item.links)){
    const source=ids.get(item.id)!,target=ids.get(link)
    if(target&&source!==target){
      const id='graph-'+source+'-'+target
      edges.push(g.edges.find(e=>e.id===id)??{id,source,target,sourceHandle:'right',targetHandle:'left'})
    }
  }
  return {nodes,edges}
}
