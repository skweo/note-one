import {useLayoutEffect,useRef,useState} from 'react'
import type {BlockNoteEditor,Block} from '@blocknote/core'
import {ArrowUp,ArrowDown,Copy,CopyPlus,Trash2,GripVertical,X} from 'lucide-react'
import {Fragment,type Node as PMNode} from '@tiptap/pm/model'
import {closeHistory} from '@tiptap/pm/history'
import {Plugin,PluginKey,Selection} from '@tiptap/pm/state'
import {Decoration,DecorationSet} from '@tiptap/pm/view'

const key=new PluginKey<string[]>('blockMarquee')
type Command='up'|'down'|'delete'|'copy'|'duplicate'|'cancel'
function cloneBlock(block:Block):Block{
  return {...block,id:crypto.randomUUID(),children:block.children.map(cloneBlock)}
}

export function BlockSelection({editor}:{editor:BlockNoteEditor}){
  const [count,setCount]=useState(0)
  const [notice,tell]=useState('')
  const bar=useRef<HTMLDivElement>(null)
  const box=useRef<HTMLDivElement>(null)
  const action=useRef<(cmd:Command)=>void>(()=>{})
  useLayoutEffect(()=>{
    const view=editor.prosemirrorView
    const scroller=bar.current!.closest<HTMLElement>('.scroll')!
    const rect=box.current!
    const plugin=new Plugin<string[]>({
      key,state:{init:()=>[],apply:(tr,old)=>tr.getMeta(key)??(tr.docChanged?[]:old)},
      props:{decorations(state){
        const ids=new Set(key.getState(state))
        if(!ids.size)return null
        const marks:Decoration[]=[]
        state.doc.firstChild?.forEach((node,pos)=>{
          if(ids.has(node.attrs.id))marks.push(Decoration.node(pos+1,pos+1+node.nodeSize,{class:'block-picked'}))
        })
        return DecorationSet.create(state.doc,marks)
      }},
      view:()=>({update(v,prev){
        if(key.getState(v.state)!==key.getState(prev)){
          setCount(key.getState(v.state)?.length||0)
          tell('')
        }
      }})
    })
    editor._tiptapEditor.registerPlugin(plugin)
    const selected=()=>key.getState(view.state)??[]
    function mark(ids:string[]){
      const old=selected()
      if(ids.length===old.length&&ids.every((id,i)=>id===old[i]))return
      view.dispatch(view.state.tr.setMeta(key,ids).setMeta('addToHistory',false))
    }
    // A collapsed heading owns the invisible siblings up to the next visible block.
    function rows(){
      const visible:{el:HTMLElement,nodes:PMNode[],pos:number}[]=[]
      view.state.doc.firstChild?.forEach((node,offset)=>{
        const el=view.nodeDOM(offset+1)
        if(!(el instanceof HTMLElement))return
        if(!el.getClientRects().length||el.matches('.fold-hidden')||el.querySelector(':scope > .fold-hidden')){
          visible.at(-1)?.nodes.push(node)
        }else visible.push({el,nodes:[node],pos:offset+1})
      })
      return visible
    }
    function nestedRows(){
      return [...view.dom.querySelectorAll<HTMLElement>('[data-node-type="blockContainer"][data-id]')]
        .filter(el=>el.getClientRects().length&&!el.closest('.fold-hidden'))
        .map(el=>({el,id:el.getAttribute('data-id')!}))
    }
    type Row={el:HTMLElement,id:string}
    function ownElement(row:Row){
      return [...row.el.children].find(el=>el instanceof HTMLElement&&(
        el.classList.contains('bn-block')||el.classList.contains('bn-block-content')||el.hasAttribute('data-content-type')
      )) as HTMLElement|undefined
    }
    function ownRect(row:{el:HTMLElement,id:string}){
      const content=ownElement(row)
      return (content||row.el).getBoundingClientRect()
    }
    function fullRect(row:Row){
      const own=ownRect(row)
      const group=[...row.el.children].find(el=>el instanceof HTMLElement&&el.classList.contains('bn-block-group')) as HTMLElement|undefined
      const child=group?.getBoundingClientRect()
      if(!child)return row.el.getBoundingClientRect()
      return {
        left:Math.min(own.left,child.left),
        right:Math.max(own.right,child.right),
        top:Math.min(own.top,child.top),
        bottom:Math.max(own.bottom,child.bottom),
      }
    }
    function levelRows(parentId?:string){
      return nestedRows().filter(row=>editor.getParentBlock(row.id)?.id===parentId)
    }
    function contains(rect:{left:number,right:number,top:number,bottom:number},x:number,y:number){
      return x>=rect.left&&x<=rect.right&&y>=rect.top&&y<=rect.bottom
    }
    function siblings(id:string){
      const parent=editor.getParentBlock(id)?.id
      return levelRows(parent)
    }
    function isDescendant(ancestorId:string,candidateId:string){
      let parent=editor.getParentBlock(candidateId)
      while(parent){
        if(parent.id===ancestorId)return true
        parent=editor.getParentBlock(parent.id)
      }
      return false
    }
    function moveNested(sourceId:string,targetId:string,placement:'before'|'after'|'first-child'|'last-child'){
      if(sourceId===targetId)return
      const source=editor.getBlock(sourceId)
      const target=editor.getBlock(targetId)
      if(!source||!target)return
      if(isDescendant(sourceId,targetId))return
      editor.transact(()=>{
        editor.removeBlocks([sourceId])
        editor.insertBlocks([source],targetId,placement)
      })
      editor.setTextCursorPosition(sourceId,'start')
    }
    function drawLine(target:Row,placement:'before'|'after'){
      const b=fullRect(target)
      return placement==='before'?b.top:b.bottom
    }
    function setLevelDrop(parentId:string|undefined,y:number,excludeId?:string){
      const candidates=levelRows(parentId).filter(row=>row.id!==excludeId)
      const index=candidates.findIndex(row=>{
        const b=fullRect(row)
        return y<(b.top+b.bottom)/2
      })
      if(index<0&&candidates.length){
        const target=candidates.at(-1)!
        return {targetId:target.id,placement:'after' as const,line:drawLine(target,'after')}
      }
      if(index>=0){
        const target=candidates[index]
        return {targetId:target.id,placement:'before' as const,line:drawLine(target,'before')}
      }
      return {targetId:undefined,placement:undefined,line:undefined}
    }
    function move(target:number){
      const list=rows()
      const ids=new Set(selected())
      const selectedIndexes=list.map((r,index)=>ids.has(r.nodes[0].attrs.id)?index:-1).filter(index=>index>=0)
      if(!selectedIndexes.length)return
      const a=Math.min(...selectedIndexes)
      const b=Math.max(...selectedIndexes)+1
      if(target<0||target>list.length||(target>=a&&target<=b))return
      const start=list[Math.min(a,target)].pos
      const end=list[Math.max(b,target)]?.pos??view.state.doc.content.size-1
      const chunk=list.slice(a,b)
      const order=target<a?[...chunk,...list.slice(target,a)]:[...list.slice(b,target),...chunk]
      const tr=closeHistory(view.state.tr).replaceWith(start,end,Fragment.fromArray(order.flatMap(r=>r.nodes)))
      tr.setSelection(Selection.near(tr.doc.resolve(start+1)))
      view.dispatch(tr.setMeta(key,[...ids]))
      view.dispatch(closeHistory(view.state.tr))
      rows().find(r=>ids.has(r.nodes[0].attrs.id))?.el.scrollIntoView({block:'nearest'})
    }
    const blocks=()=>{
      const ids=new Set(selected())
      return editor.document.filter(b=>ids.has(b.id))
    }
    action.current=cmd=>{
      const items=blocks()
      if(!items.length)return
      if(cmd==='cancel'){mark([]);editor.focus();return}
      if(cmd==='copy'){
        const md=editor.blocksToMarkdownLossy(items)
        const clipboard=navigator.clipboard
        if(!clipboard){tell('请按 Ctrl+C');return}
        const write=typeof ClipboardItem==='undefined'?clipboard.writeText(md):clipboard.write([new ClipboardItem({
          'text/plain':new Blob([md],{type:'text/plain'}),
          'text/html':new Blob([editor.blocksToFullHTML(items)],{type:'text/html'})
        })])
        write.then(()=>tell('已复制'),()=>tell('请按 Ctrl+C'))
        return
      }
      if(cmd==='up'||cmd==='down'){
        const list=rows()
        const picked=(r:typeof list[number])=>selected().includes(r.nodes[0].attrs.id)
        move(cmd==='up'?list.findIndex(picked)-1:list.length-[...list].reverse().findIndex(picked)+1)
        return
      }
      view.dispatch(closeHistory(view.state.tr))
      if(cmd==='duplicate')editor.insertBlocks(items.map(cloneBlock),items[items.length-1],'after')
      else editor.removeBlocks(items)
      view.dispatch(closeHistory(view.state.tr))
      mark([])
      editor.focus()
    }
    function copy(e:ClipboardEvent){
      if(!selected().length||!e.clipboardData)return
      const items=blocks()
      e.preventDefault()
      e.stopPropagation()
      e.clipboardData.setData('text/plain',editor.blocksToMarkdownLossy(items))
      e.clipboardData.setData('text/html',editor.blocksToFullHTML(items))
      if(e.type==='cut')action.current('delete')
    }
    let drag:{x:number,y:number,moving:boolean,target:number,sourceId?:string,targetId?:string,placement?:'before'|'after'|'first-child'|'last-child'}|undefined
    let x=0,y=0,frame=0
    let desktopDragging=false
    function stop(){
      drag=undefined
      if(desktopDragging){
        desktopDragging=false
        document.body.classList.remove('desktop-block-dragging')
      }
      rect.hidden=true
      cancelAnimationFrame(frame)
      frame=0
    }
    function draw(){
      if(!drag)return
      const bounds=scroller.getBoundingClientRect()
      const start=drag.y-scroller.scrollTop
      const top=Math.max(bounds.top,Math.min(start,y))
      const bottom=Math.min(bounds.bottom,Math.max(start,y))
      const list=rows()
      const area=view.dom.getBoundingClientRect()
      if(drag.moving){
        let line:number|undefined
        const sourceId=drag.sourceId
        if(sourceId){
          const parent=editor.getParentBlock(sourceId)
          const nested=siblings(sourceId).filter(row=>row.id!==sourceId)
          const sameLevelContent=nested.find(row=>contains(ownRect(row),x,y))
          if(sameLevelContent){
            const b=ownRect(sameLevelContent)
            drag.targetId=sameLevelContent.id
            drag.placement=y<b.top+b.height/2?'before':'after'
            line=drag.placement==='before'?b.top:b.bottom
          }else{
            const target=[...nestedRows()].reverse().find(row=>{
              if(row.id===sourceId||isDescendant(sourceId,row.id))return false
              const full=fullRect(row)
              const own=ownRect(row)
              const group=[...row.el.children].find(el=>el instanceof HTMLElement&&el.classList.contains('bn-block-group')) as HTMLElement|undefined
              const groupRect=group?.getBoundingClientRect()
              const interior=groupRect?{
                left:groupRect.left,right:groupRect.right,top:groupRect.top,bottom:groupRect.bottom
              }:{left:full.left,right:full.right,top:own.bottom+2,bottom:full.bottom}
              return interior.bottom>interior.top&&contains(interior,x,y)
            })
            if(target){
              const b=fullRect(target)
              drag.targetId=target.id
              drag.placement='last-child'
              rect.style.cssText='left:'+(b.left-4)+'px;top:'+(b.top-2)+'px;width:'+(b.right-b.left+8)+'px;height:'+(b.bottom-b.top+4)+'px;background:#5499ee12;border:2px solid #5499ee;box-sizing:border-box'
              rect.hidden=false
              return
            }
            const parentRow=parent&&nestedRows().find(row=>row.id===parent.id)
            const outsideParent=parentRow&&!contains(fullRect(parentRow),x,y)
            const slot=outsideParent
              ?setLevelDrop(editor.getParentBlock(parent!.id)?.id,y)
              :setLevelDrop(parent?.id,y,sourceId)
            drag.targetId=slot.targetId
            drag.placement=slot.placement
            line=slot.line
          }
        }else{
          const index=list.findIndex(r=>{const b=r.el.getBoundingClientRect();return y<b.top+b.height/2})
          drag.target=index<0?list.length:index
          line=list[index]?.el.getBoundingClientRect().top??list.at(-1)?.el.getBoundingClientRect().bottom
        }
        line??=area.bottom
        rect.style.cssText='left:'+area.left+'px;top:'+line+'px;width:'+area.width+'px;height:3px;background:#5499ee'
      }else{
        const left=Math.min(x,drag.x),right=Math.max(x,drag.x)
        rect.style.cssText='left:'+left+'px;top:'+top+'px;width:'+(right-left)+'px;height:'+Math.max(0,bottom-top)+'px'
        const hits=list.filter(r=>{
          const b=r.el.getBoundingClientRect()
          return b.bottom>Math.min(start,y)&&b.top<Math.max(start,y)&&right>b.left&&left<b.right
        })
        mark(hits.flatMap(r=>r.nodes.map(n=>n.attrs.id)))
      }
      rect.hidden=false
    }
    function tick(){
      frame=0
      if(!drag)return
      const b=scroller.getBoundingClientRect()
      const delta=Math.max(-20,Math.min(20,y<b.top+32?y-b.top-32:Math.max(0,y-b.bottom+32)))
      const before=scroller.scrollTop
      scroller.scrollTop+=delta
      draw()
      if(before!==scroller.scrollTop)frame=requestAnimationFrame(tick)
    }
    function down(e:PointerEvent){
      if(!(e.target instanceof Element))return
      const el=e.target
      const handle=el.closest('.bn-side-menu-button')?.querySelector('[data-test="dragHandle"]')
      const handleId=handle?.getAttribute('data-side-menu-block-id')||undefined
      const handleDrag=!!handleId && !!el.closest('.desktop')
      const pickedDrag=!!el.closest('.picked-grip')&&selected().length===1
      const moving=handleDrag || pickedDrag || (!!el.closest('.picked-grip')&&!!selected().length)
      if(bar.current?.contains(el)&&!moving)return
      stop()
      if(handleDrag){
        if(!selected().includes(handleId))mark([handleId])
      }else if(!moving)mark([])
      if(e.button!==0||!scroller.contains(el)||el.closest('input,textarea,button,a,select,.overlay,.bn-side-menu')&&!moving)return
      // A floating menu can extend below the last block into the marquee start zone.
      if(!handleDrag&&el.closest('.bn-root:not(.bn-editor)')&&!view.dom.contains(el))return
      const b=view.dom.getBoundingClientRect()
      if(!moving&&(e.clientY<b.top-12||(e.clientX>=b.left&&e.clientX<=b.right&&e.clientY<b.bottom)))return
      if(e.clientX>=scroller.getBoundingClientRect().left+scroller.clientLeft+scroller.clientWidth)return
      e.preventDefault()
      e.stopPropagation()
      if(handleDrag){
        desktopDragging=true
        document.body.classList.add('desktop-block-dragging')
      }
      view.dom.blur()
      window.getSelection()?.removeAllRanges()
      x=e.clientX
      y=e.clientY
      drag={x,y:y+scroller.scrollTop,moving,target:-1,sourceId:handleDrag?handleId:pickedDrag?selected()[0]:undefined}
    }
    function pointer(e:PointerEvent){
      if(!drag)return
      x=e.clientX
      y=e.clientY
      if(!frame)frame=requestAnimationFrame(tick)
    }
    function nativeDrag(e:DragEvent){
      if(!(e.target instanceof Element)||!e.target.closest('.desktop'))return
      const handle=e.target.closest('.bn-side-menu-button')?.querySelector('[data-test="dragHandle"]')
      if(handle){
        e.preventDefault()
        e.stopPropagation()
      }
    }
    function up(e:PointerEvent){
      if(!drag)return
      x=e.clientX
      y=e.clientY
      if(Math.hypot(x-drag.x,y+scroller.scrollTop-drag.y)>3)draw()
      else {
        drag.target=-1
        drag.targetId=undefined
        drag.placement=undefined
      }
      const current=drag
      stop()
      if(current.sourceId){
        if(current.targetId&&current.placement)moveNested(current.sourceId,current.targetId,current.placement)
      }else if(current.target>=0)move(current.target)
    }
    function keydown(e:KeyboardEvent){
      if((e.target as Element)?.closest?.('.overlay, .preferences'))return
      if(selected().length&&(e.ctrlKey||e.metaKey)&&[',','k'].includes(e.key))mark([])
      if(view.hasFocus()&&!e.isComposing&&(e.metaKey||e.ctrlKey)&&!e.altKey&&e.code==='KeyE'&&view.state.selection.$from.parent.type.name!=='codeBlock'){
        e.preventDefault()
        e.stopPropagation()
        editor.toggleStyles({code:true})
        return
      }
      if(e.key==='Escape')stop()
      if(!selected().length||e.isComposing)return
      const mod=e.ctrlKey||e.metaKey
      const cmd=e.key==='Escape'?'cancel':e.key==='Delete'||e.key==='Backspace'?'delete':
        mod&&e.code==='KeyD'?'duplicate':e.altKey&&e.key==='ArrowUp'?'up':e.altKey&&e.key==='ArrowDown'?'down':null
      if(cmd){
        stop()
        e.preventDefault()
        e.stopPropagation()
        action.current(cmd)
      }else if(mod&&e.code==='KeyZ'){
        mark([])
        e.preventDefault()
        e.shiftKey?editor.redo():editor.undo()
      }else if(e.key==='Tab')mark([])
    }
    const events={pointerdown:down,pointermove:pointer,pointerup:up,pointercancel:stop,dragstart:nativeDrag,keydown,copy,cut:copy}
    for(const [name,fn] of Object.entries(events))window.addEventListener(name,fn as EventListener,true)
    window.addEventListener('blur',stop)
    return ()=>{
      window.removeEventListener('blur',stop)
      stop()
      for(const [name,fn] of Object.entries(events))window.removeEventListener(name,fn as EventListener,true)
      if(!editor._tiptapEditor.isDestroyed)editor._tiptapEditor.unregisterPlugin(key)
    }
  },[editor])
  return <>
    <div hidden ref={box} className="pick-box"/>
    <div hidden={!count} ref={bar} className="picked-tools" role="toolbar" aria-label="批量操作" onMouseDown={e=>e.preventDefault()}>
      <button className="picked-grip" title="拖动所选区块"><GripVertical/>{notice||'已选 '+count+' 块'}</button>
      <button title="上移 (Alt+↑)" onClick={()=>action.current('up')}><ArrowUp/></button>
      <button title="下移 (Alt+↓)" onClick={()=>action.current('down')}><ArrowDown/></button>
      <button title="复制到剪贴板" onClick={()=>action.current('copy')}><Copy/>复制</button>
      <button title="创建副本 (Ctrl+D)" onClick={()=>action.current('duplicate')}><CopyPlus/>创建副本</button>
      <button title="删除所选区块" onClick={()=>action.current('delete')}><Trash2/>删除</button>
      <button title="取消框选" onClick={()=>action.current('cancel')}><X/></button>
    </div>
  </>
}
