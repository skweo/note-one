import type {Graph, Card} from './graph'

const powerParts = new Set(['电压源','电池'])
const twoTerminalParts = new Set(['电阻','电容','电感','二极管','LED','开关','保险丝','继电器','晶体管','运算放大器','灯泡','电压源','电池'])
type Side='left'|'right'|'top'|'bottom'

export type CircuitAnalysis={
  powered:Set<string>
  conductingEdges:Set<string>
  openSwitches:Set<string>
  reverseDiodes:Set<string>
  unconnected:Set<string>
  message:string
}

function rotationOf(node:Card){
  return ((node.data.rotation||0)+(node.data.vertical?90:0)+3600)%360
}

function rotateVector(x:number,y:number,rotation:number){
  const turns=Math.round(rotation/90)%4
  for(let i=0;i<turns;i++) [x,y]=[-y,x]
  return [x,y] as const
}

function physicalSide(node:Card,base:'left'|'right'):Side{
  let x=base==='left'?-1:1
  let y=0
  if(node.data.flipX)x=-x
  if(node.data.flipY)y=-y
  const [rx,ry]=rotateVector(x,y,rotationOf(node))
  if(Math.abs(rx)>Math.abs(ry))return rx<0?'left':'right'
  return ry<0?'top':'bottom'
}

function ports(node:Card):Side[]{
  if(node.data.part==='接地')return ['top']
  if(node.data.part==='接点')return ['left','right','top','bottom']
  if(!twoTerminalParts.has(node.data.part||''))return []
  return [physicalSide(node,'left'),physicalSide(node,'right')]
}

function key(id:string,side:Side){return `${id}:${side}`}

function inferredSide(node:Card,other:Card):Side{
  const dx=(other.position.x+(other.width||0)/2)-(node.position.x+(node.width||0)/2)
  const dy=(other.position.y+(other.height||0)/2)-(node.position.y+(node.height||0)/2)
  if(Math.abs(dx)>=Math.abs(dy))return dx<0?'left':'right'
  return dy<0?'top':'bottom'
}

function edgeSide(value:unknown,fallback:Side):Side{
  return value==='left'||value==='right'||value==='top'||value==='bottom'?value:fallback
}

export function analyseCircuit(graph:Graph):CircuitAnalysis{
  const conductors=graph.nodes.filter(node=>!!node.data.part)
  const blocked=new Set(conductors.filter(node=>node.data.part==='开关'&&!node.data.active).map(node=>node.id))
  const byId=new Map(conductors.map(node=>[node.id,node] as const))
  const allAdjacency=new Map<string,Set<string>>()
  for(const node of conductors)allAdjacency.set(node.id,new Set())
  for(const edge of graph.edges){
    if(!byId.has(edge.source)||!byId.has(edge.target)||edge.source===edge.target)continue
    allAdjacency.get(edge.source)!.add(edge.target)
    allAdjacency.get(edge.target)!.add(edge.source)
  }
  const openSwitches=new Set(conductors.filter(node=>blocked.has(node.id)&&(allAdjacency.get(node.id)?.size||0)>0).map(node=>node.id))
  const unconnected=new Set(conductors.filter(node=>(allAdjacency.get(node.id)?.size||0)===0).map(node=>node.id))
  const adjacency=new Map<string,Set<string>>()
  for(const node of conductors)adjacency.set(node.id,new Set())
  const wires:{id:string,a:string,b:string,aSide:Side,bSide:Side}[]=[]
  for(const edge of graph.edges){
    const a=byId.get(edge.source),b=byId.get(edge.target)
    if(!a||!b||blocked.has(a.id)||blocked.has(b.id)||a.id===b.id)continue
    const aSide=edgeSide(edge.sourceHandle,inferredSide(a,b))
    const bSide=edgeSide(edge.targetHandle,inferredSide(b,a))
    wires.push({id:edge.id,a:a.id,b:b.id,aSide,bSide})
    adjacency.get(a.id)!.add(b.id)
    adjacency.get(b.id)!.add(a.id)
  }

  const powered=new Set<string>()
  const conductingEdges=new Set<string>()
  const reverseDiodes=new Set<string>()
  const seen=new Set<string>()
  let hasSource=false
  let hasCycle=false
  for(const start of conductors){
    if(seen.has(start.id)||blocked.has(start.id))continue
    const component:Card[]=[]
    const queue=[start.id]
    seen.add(start.id)
    while(queue.length){
      const id=queue.shift()!
      const node=byId.get(id)
      if(node)component.push(node)
      for(const next of adjacency.get(id)??[]){
        if(!seen.has(next)){seen.add(next);queue.push(next)}
      }
    }
    const source=component.find(node=>powerParts.has(node.data.part||''))
    if(!source)continue
    hasSource=true
    const componentIds=new Set(component.map(node=>node.id))
    const internalWires=wires.filter(wire=>componentIds.has(wire.a)&&componentIds.has(wire.b))
    if(internalWires.length<component.length)continue
    hasCycle=true
    const graphLinks=new Map<string,Set<string>>()
    const connect=(from:string,to:string)=>{
      if(!graphLinks.has(from))graphLinks.set(from,new Set())
      graphLinks.get(from)!.add(to)
    }
    for(const wire of internalWires){
      const a=key(wire.a,wire.aSide),b=key(wire.b,wire.bSide)
      connect(a,b);connect(b,a)
    }
    for(const node of component){
      const nodePorts=ports(node)
      if(node.id===source.id||node.data.part==='接地'||nodePorts.length<2)continue
      const left=key(node.id,physicalSide(node,'left'))
      const right=key(node.id,physicalSide(node,'right'))
      if(node.data.part==='二极管'||node.data.part==='LED')connect(left,right)
      else {connect(left,right);connect(right,left)}
      if(node.data.part==='接点'){
        for(const a of nodePorts)for(const b of nodePorts)if(a!==b)connect(key(node.id,a),key(node.id,b))
      }
    }
    const sourcePlus=key(source.id,physicalSide(source,'left'))
    const sourceMinus=key(source.id,physicalSide(source,'right'))
    const reached=new Set<string>([sourcePlus])
    const search=[sourcePlus]
    while(search.length){
      const from=search.shift()!
      for(const to of graphLinks.get(from)??[]){
        if(!reached.has(to)){reached.add(to);search.push(to)}
      }
    }
    if(!reached.has(sourceMinus)){
      for(const node of component)if(node.data.part==='二极管'||node.data.part==='LED')reverseDiodes.add(node.id)
      continue
    }
    for(const node of component)powered.add(node.id)
    for(const wire of internalWires)conductingEdges.add(wire.id)
  }

  let message='未检测到电路元件'
  if(powered.size)message='电路已导通'
  else if(!hasSource)message='请添加电压源或电池'
  else if(openSwitches.size)message='请闭合开关'
  else if(reverseDiodes.size&&hasCycle)message='检测到反向二极管'
  else if(unconnected.size)message='有元件尚未连接'
  else if(!hasCycle)message='回路尚未闭合'
  else message='电路未导通'
  return {powered,conductingEdges,openSwitches,reverseDiodes,unconnected,message}
}

export function poweredCircuitNodes(graph:Graph):Set<string>{
  return analyseCircuit(graph).powered
}
