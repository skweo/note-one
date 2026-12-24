import type { Edge, Node, Viewport } from '@xyflow/react'

export type Card=Node<{text:string,image?:string,noteId?:string},'card'>
export type Graph={nodes:Card[],edges:Edge[]}
export type Board=Graph & {viewport?:Viewport}

export function card(text:string,x:number,y:number,width=248,height=110):Card{
  return {id:crypto.randomUUID(),type:'card',position:{x,y},width,height,data:{text}}
}

export function example():Graph {
  const nodes=[
    card('CPU 中央处理器',0,149,220,78),
    card('CU 控制单元\n指挥各部件协同工作',386,0,270,86),
    card('ALU 算术逻辑单元\n执行算术和逻辑运算',386,145,270,86),
    card('寄存器\n暂存指令与数据',386,290,270,86)
  ]
  const edges=nodes.slice(1).map(n=>({id:crypto.randomUUID(),source:nodes[0].id,target:n.id,sourceHandle:'right',targetHandle:'left'}))
  return {nodes,edges}
}

export function serialise({nodes,edges}:Graph):Graph{
  return {
    nodes:nodes.map(({id,position,width,height,data})=>({id,type:'card',position,width,height,data})),
    edges:edges.map(({id,source,target,sourceHandle,targetHandle})=>({id,source,target,sourceHandle,targetHandle}))
  }
}

export function readBoard(b:Board,ids:Map<string,string>):Board{
  const graph=serialise(b)
  const seen=new Set<string>()
  for(const n of graph.nodes){
    if(typeof n.id!=='string'||seen.has(n.id)||typeof n.data.text!=='string'||
       ![n.position.x,n.position.y,n.width,n.height].every(Number.isFinite))throw Error()
    seen.add(n.id)
    if(n.data.noteId)n.data.noteId=ids.get(n.data.noteId)
    if(n.data.image&&!/^data:image\//.test(n.data.image))throw Error()
  }
  if(graph.edges.some(e=>typeof e.id!=='string'||!seen.has(e.source)||!seen.has(e.target)))throw Error()
  const v=b.viewport
  if(v&&[v.x,v.y,v.zoom].every(Number.isFinite)&&v.zoom>0)return {...graph,viewport:v}
  return graph
}
