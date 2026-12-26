import type {Graph, Card} from './graph'

const powerParts = new Set(['电压源','电池'])
const twoTerminalParts = new Set(['电阻','电容','电感','二极管','LED','开关','保险丝','继电器','晶体管','运算放大器','灯泡','电压源','电池'])
type Side='left'|'right'|'top'|'bottom'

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

/** Find components in a closed powered loop with switch and diode polarity. */
export function poweredCircuitNodes(graph:Graph):Set<string>{
  const conductors=graph.nodes.filter(node=>!!node.data.part)
  const blocked=new Set(conductors.filter(node=>node.data.part==='开关'&&!node.data.active).map(node=>node.id))
  const byId=new Map(conductors.map(node=>[node.id,node] as const))
  const adjacency=new Map<string,Set<string>>()
  for(const node of conductors)adjacency.set(node.id,new Set())
  const wires:{a:string,b:string,aSide:Side,bSide:Side}[]=[]
  for(const edge of graph.edges){
    const a=byId.get(edge.source),b=byId.get(edge.target)
    if(!a||!b||blocked.has(a.id)||blocked.has(b.id))continue
    const aSide=edgeSide(edge.sourceHandle,inferredSide(a,b))
    const bSide=edgeSide(edge.targetHandle,inferredSide(b,a))
    wires.push({a:a.id,b:b.id,aSide,bSide})
    adjacency.get(a.id)!.add(b.id)
    adjacency.get(b.id)!.add(a.id)
  }

  const active=new Set<string>()
  const seen=new Set<string>()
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
    const componentIds=new Set(component.map(node=>node.id))
    const graphLinks=new Map<string,Set<string>>()
    const connect=(from:string,to:string)=>{
      if(!graphLinks.has(from))graphLinks.set(from,new Set())
      graphLinks.get(from)!.add(to)
    }
    for(const wire of wires){
      if(!componentIds.has(wire.a)||!componentIds.has(wire.b))continue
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
    if(!reached.has(sourceMinus))continue
    for(const node of component)active.add(node.id)
  }
  return active
}
