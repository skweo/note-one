import type { Edge, Node, Viewport } from '@xyflow/react'

export type Card=Node<{text:string,image?:string,noteId?:string},'card'>
export type Graph={nodes:Card[],edges:Edge[]}
export type Board=Graph & {viewport?:Viewport}

export function card(text:string,x:number,y:number,width=248,height=110):Card{
  return {id:crypto.randomUUID(),type:'card',position:{x,y},width,height,data:{text}}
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
