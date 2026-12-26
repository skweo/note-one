export type DropPlacement='before'|'after'|'first-child'|'last-child'
export type DropRect={left:number;right:number;top:number;bottom:number}
export type DropRow={id:string;parentId?:string;own:DropRect;full:DropRect;group?:DropRect}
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

function descendants(rows:DropRow[],id:string){
  const result=new Set<string>()
  let changed=true
  while(changed){
    changed=false
    for(const row of rows){
      if(row.parentId===id||row.parentId&&result.has(row.parentId)){
        if(!result.has(row.id)){result.add(row.id);changed=true}
      }
    }
  }
  return result
}

function levelDrop(rows:DropRow[],parentId:string|undefined,y:number,blockedIds:Set<string>):DropPreview{
  const candidates=rows.filter(row=>row.parentId===parentId&&!blockedIds.has(row.id))
  const index=candidates.findIndex(row=>y<(row.full.top+row.full.bottom)/2)
  if(index<0&&candidates.length){
    const target=candidates.at(-1)!
    return {targetId:target.id,placement:'after',line:target.full.bottom,left:target.full.left,right:target.full.right}
  }
  if(index>=0){
    const target=candidates[index]
    return {targetId:target.id,placement:'before',line:target.full.top,left:target.full.left,right:target.full.right}
  }
  return {}
}

/** Resolves a precise insertion preview for a block drag. */
export function resolveBlockDrop(rows:DropRow[],sourceIds:string[],x:number,y:number,root:DropRect):DropPreview{
  const sources=new Set(sourceIds)
  const blockedIds=new Set(sourceIds)
  for(const id of sourceIds)for(const child of descendants(rows,id))blockedIds.add(child)
  const depth=(id:string)=>{
    let value=0
    let parent=rows.find(row=>row.id===id)?.parentId
    while(parent){value++;parent=rows.find(row=>row.id===parent)?.parentId}
    return value
  }

  // A block's own content wins over its child group. This makes the
  // before/after line visible when the pointer is over an existing child.
  const ownTarget=rows
    .filter(row=>!blockedIds.has(row.id)&&contains(row.own,x,y))
    .sort((a,b)=>depth(b.id)-depth(a.id))
    .at(0)
  if(ownTarget){
    const placement=y<(ownTarget.own.top+ownTarget.own.bottom)/2?'before':'after'
    return {targetId:ownTarget.id,placement,line:placement==='before'?ownTarget.full.top:ownTarget.full.bottom,left:ownTarget.full.left,right:ownTarget.full.right}
  }

  // Empty space between children belongs to the deepest visible group under
  // the pointer. Its preview is still an insertion line, with that group's
  // indentation, rather than a large ambiguous rectangle around the parent.
  const groupTargets=rows
    .filter(row=>row.group&&!blockedIds.has(row.id)&&contains(row.group,x,y))
    .sort((a,b)=>depth(b.id)-depth(a.id))
  for(const groupTarget of groupTargets){
    const childDrop=levelDrop(rows,groupTarget.id,y,blockedIds)
    if(childDrop.targetId)return childDrop
    const group=groupTarget.group!
    const line=Math.max(groupTarget.own.bottom+8,group.top+4)
    return {targetId:groupTarget.id,placement:'first-child',line,left:group.left,right:group.right}
  }

  // A block without children gets a small insertion slot just below its own
  // content. This is the path used to enter an empty container.
  const emptyTarget=rows.find(row=>{
    if(blockedIds.has(row.id)||row.group)return false
    return x>=row.own.left&&x<=row.own.right&&y>=row.own.bottom&&y<=row.own.bottom+28
  })
  if(emptyTarget){
    return {targetId:emptyTarget.id,placement:'first-child',line:emptyTarget.own.bottom+8,left:emptyTarget.own.left,right:emptyTarget.own.right}
  }

  // When dragging a child outside its parent, resolve against the parent's
  // parent. While the pointer remains inside the parent, keep the same level.
  const source=rows.find(row=>sources.has(row.id))
  const sourceParent=source?.parentId&&rows.find(row=>row.id===source.parentId)
  const outsideParent=!!sourceParent&&!contains(sourceParent.full,x,y)
  const destinationParent=outsideParent?sourceParent?.parentId:source?.parentId
  const fallback=levelDrop(rows,destinationParent,y,blockedIds)
  return fallback.targetId?fallback:{left:root.left,right:root.right}
}
