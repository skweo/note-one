import type { BlockNoteEditor } from '@blocknote/core'
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import type { Node } from '@tiptap/pm/model'
import { useLayoutEffect, useRef } from 'react'

const key=new PluginKey<DecorationSet>('outlineFold')

export function useFolding(editor:BlockNoteEditor,initial:string[],save:(ids:string[])=>void){
  const closed=useRef(new Set(initial))
  const persist=useRef(save)
  persist.current=save
  useLayoutEffect(()=>{
    function decorations(doc:Node){
      const marks:Decoration[]=[]
      function group(parent:Node,base:number){
        let hiddenUntil=Infinity
        parent.forEach((block,offset)=>{
          const pos=base+offset
          const first=block.firstChild
          if(!first)return
          const heading=first.type.name==='heading'
          const level=heading?Number(first.attrs.level):Infinity
          if(heading&&level<=hiddenUntil)hiddenUntil=Infinity
          if(hiddenUntil!==Infinity){
            marks.push(Decoration.node(pos,pos+block.nodeSize,{class:'fold-hidden'}))
            return
          }
          const id=block.attrs.id
          const collapsed=closed.current.has(id)
          if(heading&&!first.attrs.isToggleable){
            marks.push(Decoration.widget(pos+2,(view,getPos)=>{
              const button=document.createElement('button')
              button.type='button'
              button.className='fold-switch'
              button.setAttribute('aria-expanded',String(!collapsed))
              button.title=collapsed?'展开章节':'折叠章节'
              button.setAttribute('aria-label',button.title)
              button.onmousedown=e=>e.preventDefault()
              button.onclick=e=>{
                e.stopPropagation()
                const at=getPos()
                if(at==null)return
                if(collapsed) closed.current.delete(id)
                else closed.current.add(id)
                const tr=view.state.tr.setMeta(key,true).setMeta('addToHistory',false)
                tr.setSelection(TextSelection.create(tr.doc,at+tr.doc.resolve(at).parent.content.size))
                view.dispatch(tr)
                view.focus()
                persist.current([...closed.current])
              }
              return button
            },{key:id+':'+collapsed,side:-1,stopEvent:()=>true,ignoreSelection:true}))
            if(collapsed)hiddenUntil=level
          }
          if(block.childCount>1){
            const start=pos+1+first.nodeSize
            if(hiddenUntil!==Infinity)marks.push(Decoration.node(start,start+block.child(1).nodeSize,{class:'fold-hidden'}))
            else group(block.child(1),start+1)
          }
        })
      }
      if(doc.firstChild)group(doc.firstChild,1)
      return DecorationSet.create(doc,marks)
    }
    // Expand before BlockNote's Enter keymap splits the heading. Otherwise
    // the new paragraph is hidden and the browser restores the old caret.
    const view=editor.prosemirrorView
    function expandOnEnter(event:KeyboardEvent){
      if(event.key!=='Enter'||event.defaultPrevented||event.isComposing||event.keyCode===229||
        view.composing||event.ctrlKey||event.altKey||event.metaKey)return
      const {$from,empty}=view.state.selection
      if($from.parent.type.name!=='heading'||!closed.current.delete($from.node(-1).attrs.id))return
      const tr=view.state.tr.setMeta(key,true)
      if(empty&&!event.shiftKey&&$from.parentOffset===$from.parent.content.size){
        const {schema}=view.state
        const pos=$from.after($from.depth-1)
        tr.insert(pos,schema.nodes.blockContainer.create({id:crypto.randomUUID()},schema.nodes.paragraph.create()))
        tr.setSelection(TextSelection.create(tr.doc,pos+2))
        event.preventDefault()
        event.stopImmediatePropagation()
      }else tr.setMeta('addToHistory',false)
      view.dispatch(tr.scrollIntoView())
      persist.current([...closed.current])
    }
    const plugin=new Plugin<DecorationSet>({
      key,
      state:{
        init:(_,state)=>decorations(state.doc),
        apply:(tr,prev)=>tr.docChanged||tr.getMeta(key)?decorations(tr.doc):prev
      },
      props:{
        decorations:state=>key.getState(state),
        handleKeyDown(view,event){
          if(event.isComposing||!['Delete','ArrowDown','ArrowRight'].includes(event.key))return false
          const { $from }=view.state.selection
          if($from.parent.type.name!=='heading')return false
          const id=$from.node(-1).attrs.id
          if(!closed.current.delete(id))return false
          view.dispatch(view.state.tr.setMeta(key,true).setMeta('addToHistory',false))
          persist.current([...closed.current])
          return event.key==='Delete'
        }
      }
    })
    editor._tiptapEditor.registerPlugin(plugin)
    view.dom.addEventListener('keydown',expandOnEnter,true)
    return ()=>{
      view.dom.removeEventListener('keydown',expandOnEnter,true)
      if(!editor._tiptapEditor.isDestroyed)editor._tiptapEditor.unregisterPlugin(key)
    }
  },[editor])
}
