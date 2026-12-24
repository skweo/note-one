import {createPortal} from 'react-dom'
import {useLayoutEffect,useRef,useState} from 'react'
import type {BlockNoteEditor} from '@blocknote/core'
import {Plugin,PluginKey,TextSelection} from '@tiptap/pm/state'
import {Decoration,DecorationSet} from '@tiptap/pm/view'
import {prefix,type Page} from '../knowledge'

const key=new PluginKey('wiki')
type Suggestion={x:number,y:number,query:string,start:number,end:number}
type Props={editor:BlockNoteEditor,pages:Page[],open:(page:Page)=>void,create:(title:string)=>Page}
export function Wiki(props:Props){
  const {editor,pages}=props
  const live=useRef(props)
  live.current=props
  const [menu,show]=useState<Suggestion>()
  const [index,choose]=useState(0)
  const query=menu?.query.trim()||''
  const matches=pages.filter(p=>p.title.toLowerCase().includes(query.toLowerCase()))
    .sort((a,b)=>Number(b.title===query)-Number(a.title===query)).slice(0,7)
  const canCreate=query&&!matches.some(p=>p.title===query)
  const count=matches.length+Number(!!canCreate)
  function pick(i:number){
    if(!menu)return
    const page=matches[i]||(canCreate?props.create(query):null)
    if(!page)return
    const view=editor.prosemirrorView
    const {schema,tr}=view.state
    const label='[['+page.title+']]'
    const link=schema.marks.link.create({href:prefix+page.note.id})
    tr.replaceWith(menu.start,menu.end,schema.text(label,[link]))
    tr.setSelection(TextSelection.create(tr.doc,menu.start+label.length)).setStoredMarks([])
    show(undefined)
    view.dispatch(tr.scrollIntoView())
    view.focus()
  }
  useLayoutEffect(()=>{
    const view=editor.prosemirrorView
    function suggest(){
      const {selection}=view.state
      const {$from,from}=selection
      const text=$from.parent.textBetween(0,$from.parentOffset,'',' ')
      const m=/\[\[([^\[\]\n]{0,150})$/.exec(text)
      if(!selection.empty||!m||$from.parent.type.name==='codeBlock'||$from.marks().some(mark=>['code','link'].includes(mark.type.name))){
        show(undefined);return
      }
      const rect=view.coordsAtPos(from)
      choose(0)
      show({x:Math.min(innerWidth-320,rect.left),y:rect.bottom+300>innerHeight?Math.max(6,rect.top-300):rect.bottom+6,
        query:m[1],start:from-m[0].length,end:from})
    }
    const plugin=new Plugin({
      key,
      appendTransaction(transactions,_,state){
        if(!transactions.some(t=>t.docChanged)||view.composing)return
        const tr=state.tr
        state.doc.descendants((node,pos,parent)=>{
          if(!node.isText||parent?.type.name==='codeBlock'||node.marks.some(m=>['link','code'].includes(m.type.name)))return
          for(const m of node.text!.matchAll(/\[\[([^\[\]\n]+)\]\]/g)){
            const targets=live.current.pages.filter(p=>p.title===m[1].trim())
            if(targets.length!==1)continue
            const start=pos+m.index!
            tr.addMark(start,start+m[0].length,state.schema.marks.link.create({href:prefix+targets[0].note.id}))
          }
        })
        if(tr.docChanged)return tr.setStoredMarks([])
      },
      props:{decorations(state){
        const marks:Decoration[]=[]
        state.doc.descendants((node,pos)=>{
          if(!node.isText)return
          const href=node.marks.find(m=>m.type.name==='link')?.attrs.href
          if(!href?.startsWith(prefix))return
          const page=live.current.pages.find(p=>p.note.id===href.slice(prefix.length))
          const label=page?'[['+page.title+']]':'已移入回收站或缺失'
          marks.push(Decoration.inline(pos,pos+node.nodeSize,{class:'wiki'+(page?'':' missing')+(label===node.text?'':' renamed'),'data-label':label}))
        })
        return DecorationSet.create(state.doc,marks)
      }}
    })
    editor._tiptapEditor.registerPlugin(plugin)
    function follow(e:MouseEvent){
      const href=(e.target as Element).closest('a')?.getAttribute('href')
      if(!href?.startsWith(prefix))return
      e.preventDefault()
      e.stopImmediatePropagation()
      const page=live.current.pages.find(p=>p.note.id===href.slice(prefix.length))
      if(page)live.current.open(page)
    }
    const dismiss=()=>show(undefined)
    view.dom.addEventListener('click',follow,true)
    view.dom.addEventListener('blur',dismiss)
    const scroll=view.dom.closest('.scroll')
    scroll?.addEventListener('scroll',dismiss)
    const stop=editor.onChange(suggest)
    const unselect=editor.onSelectionChange(suggest)
    return ()=>{
      stop();unselect()
      view.dom.removeEventListener('click',follow,true)
      view.dom.removeEventListener('blur',dismiss)
      scroll?.removeEventListener('scroll',dismiss)
      if(!editor._tiptapEditor.isDestroyed)editor._tiptapEditor.unregisterPlugin(key)
    }
  },[editor])
  useLayoutEffect(()=>{
    if(!menu)return
    function keys(e:KeyboardEvent){
      if(e.isComposing||e.keyCode===229||!['ArrowDown','ArrowUp','Enter','Escape'].includes(e.key))return
      if(e.key==='Escape')show(undefined)
      else if(!count)return
      else if(e.key==='Enter')pick(index%count)
      else choose((index+(e.key==='ArrowDown'?1:-1)+count)%count)
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    window.addEventListener('keydown',keys,true)
    return ()=>window.removeEventListener('keydown',keys,true)
  })
  if(!menu||!count)return null
  return createPortal(<div className="wiki-menu" style={{left:menu.x,top:menu.y}} onMouseDown={e=>e.preventDefault()}>
    {matches.map((p,i)=><button key={p.note.id} aria-pressed={i===index%count} onClick={()=>pick(i)}><span>{p.title}</span><small>{p.note.folder}</small></button>)}
    {canCreate&&<button aria-pressed={matches.length===index%count} onClick={()=>pick(matches.length)}>＋ 新建「{query}」</button>}
  </div>,document.querySelector('.app')!)
}
