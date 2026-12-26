export type DropPlacement='before'|'after'|'first-child'|'last-child'
export type DropRect={left:number;right:number;top:number;bottom:number}
export type DropRow={id:string;parentId?:string;own:DropRect;full:DropRect;group?:DropRect;toggle?:DropRect}
export type DropPreview={targetId?:string;placement?:DropPlacement;line?:number;left?:number;right?:number}
export type DropDocumentNode={id:string;children?:DropDocumentNode[]}

export function orderBlockIds(ids:string[],document:DropDocumentNode[]){
  const order:string[]=[]
  const walk=(items:DropDocumentNode[])=>{
    for(const item of items){
      order.push(item.id)
      walk(item.children??[])
    }
  }
  walk(document)
  const index=new Map(order.map((id,position)=>[id,position]))
  return [...new Set(ids)].sort((a,b)=>(index.get(a)??Number.MAX_SAFE_INTEGER)-(index.get(b)??Number.MAX_SAFE_INTEGER))
}

function contains(rect:DropRect,x:number,y:number){
  return x>=rect.left&&x<=rect.right&&y>=rect.top&&y<=rect.bottom
}

function beside(row:DropRow,placement:'before'|'after'):DropPreview{
  const {left,right,top,bottom}=row.full
  return {targetId:row.id,placement,line:placement==='before'?top:bottom,left,right}
}

// Walk only the branch under the pointer. A source remains a dead zone,
// so hovering over it never selects a distant sibling or one of its children.
export function resolveBlockDrop(rows:DropRow[],sourceIds:string[],x:number,y:number,root:DropRect,previous?:DropPreview):DropPreview{
  if(x<root.left-64||x>root.right+32)return {}
  const blocked=new Set(sourceIds)
  const levels=new Map<string|undefined,DropRow[]>()
  for(const row of rows){
    const siblings=levels.get(row.parentId)
    if(siblings)siblings.push(row)
    else levels.set(row.parentId,[row])
  }
  function atLevel(parentId?:string):DropPreview{
    const siblings=levels.get(parentId)??[]
    let last:DropRow|undefined
    for(const row of siblings){
      const {full,own,group,toggle,id}=row
      if(y>=full.bottom){last=row;continue}
      if(y<full.top){
        if(last&&!blocked.has(last.id)&&(blocked.has(id)||y-last.full.bottom<full.top-y))return beside(last,'after')
        return blocked.has(id)?{}:beside(row,'before')
      }
      if(blocked.has(id))return {}
      const children=levels.get(id)
      const indent=children?.[0].full.left??group?.left??own.left
      if(toggle&&contains(toggle,x,y)){
        return {targetId:id,placement:'first-child',line:own.bottom,left:indent,right:own.right}
      }
      if(y<own.bottom){
        const middle=(own.top+own.bottom)/2
        const tolerance=Math.min(5,(own.bottom-own.top)*.16)
        const same=previous?.targetId===id
        const wasBelow=same?previous.placement==='after':previous?.targetId===children?.[0].id&&previous?.placement==='before'
        const threshold=middle+(wasBelow?-tolerance:same&&previous.placement==='before'?tolerance:0)
        if(y<threshold)return beside(row,'before')
        if(children?.length){
          const first=children[0]
          return blocked.has(first.id)?{}:beside(first,'before')
        }
        return beside(row,'after')
      }
      if(children?.length&&x>=indent-4)return atLevel(id)
      return beside(row,'after')
    }
    return last&&!blocked.has(last.id)?beside(last,'after'):{}
  }
  return atLevel()
}

// Pixels per second. Only the last 36 px of the viewport accelerate.
export function edgeSpeed(y:number,bounds:DropRect){
  const depth=Math.max(0,36-Math.min(y-bounds.top,bounds.bottom-y))
  return (y<bounds.top+36?-1:1)*210*Math.min(1,depth/36)**2
}
