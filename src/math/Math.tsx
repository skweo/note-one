import {useLayoutEffect,useState} from 'react'
import {Plugin, PluginKey,TextSelection} from '@tiptap/pm/state'
import {Decoration,DecorationSet} from '@tiptap/pm/view'
import type {BlockNoteEditor} from '@blocknote/core'
import {Sigma,X} from 'lucide-react'
import {tokens,formula} from './latex'
import {insertMath} from './insert'
import 'katex/dist/katex.min.css'

const key=new PluginKey('math-render')
export function useMath(editor:BlockNoteEditor){
  useLayoutEffect(()=>{
    const plugin=new Plugin({
      key,props:{decorations(state){
        const marks:Decoration[]=[]
        const {from,to}=state.selection
        state.doc.descendants((node,pos,parent)=>{
          if(!node.isText||!node.text||parent?.type.name==='codeBlock'||node.marks.some(m=>m.type.name==='code'||m.type.name==='link'))return
          for(const m of tokens(node.text)){
            const start=pos+m.index!,end=start+m[0].length
            if(from>start&&to<end)continue
            const html=formula(m)
            if(!html)continue
            marks.push(Decoration.inline(start,end,{class:'latex-source'}))
            marks.push(Decoration.widget(start,(view,getPos)=>{
              const el=document.createElement('span')
              el.className='latex-result'
              el.title='编辑公式'
              el.innerHTML=html
              el.onmousedown=e=>{
                e.preventDefault()
                const at=getPos()
                if(at!==undefined){
                  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc,at+1)))
                  view.focus()
                }
              }
              return el
            },{key:m[0],side:-1,stopEvent:()=>true}))
          }
        })
        return DecorationSet.create(state.doc,marks)
      }}
    })
    editor._tiptapEditor.registerPlugin(plugin)
    return ()=>{if(!editor._tiptapEditor.isDestroyed)editor._tiptapEditor.unregisterPlugin(key)}
  },[editor])
}
export function FormulaButton({editor}:{editor:BlockNoteEditor}){
  const [open,setOpen]=useState(false)
  const [error,setError]=useState(false)
  const [display,setDisplay]=useState(true)
  const [tex,setTex]=useState(String.raw`\frac{-b\pm\sqrt{b^2-4ac}}{2a}`)
  const delimiter=display?'$$':'$'
  const source=delimiter+tex.trim().replace(/\r?\n/g,' ')+delimiter
  const m=[...tokens(source)][0]
  const html=m&&m[0]===source?formula(m):null
  return <>
    <button className="equation" title="插入 LaTeX 公式" onMouseDown={e=>e.preventDefault()} onClick={()=>{setError(false);setOpen(true)}}><Sigma size={16}/>公式</button>
    {open&&<div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setOpen(false)}} onKeyDown={e=>{if(e.key==='Escape')setOpen(false)}}>
      <section role="dialog" aria-label="插入公式">
        <div className="modalHead">LaTeX 公式<button title="取消" onClick={()=>setOpen(false)}><X/></button></div>
        <div className="formula-modes">{['行内公式','段落公式'].map((label,i)=><button key={label} aria-pressed={display===!!i} onClick={()=>{setDisplay(!!i);setError(false)}}>{label}</button>)}</div>
        <textarea aria-label="LaTeX 源码" autoFocus value={tex} onChange={e=>setTex(e.target.value)} onFocus={e=>e.target.select()}/>
        {error&&<p role="alert">请将光标放在同一段正文中。</p>}
        {html?<div className="preview" dangerouslySetInnerHTML={{__html:html}}/>:<p>请检查语法，输入时无需添加美元符号。</p>}
        <button className="new" disabled={!html} onClick={()=>{
          if(insertMath(editor,source,display))setOpen(false)
          else setError(true)
        }}>插入公式</button>
      </section>
    </div>}
  </>
}
export function MathText({text}:{text:string}){
  const pieces:React.ReactNode[]=[]
  let i=0
  for(const m of tokens(text)){
    const html=formula(m)
    if(!html)continue
    pieces.push(text.slice(i,m.index),<span key={m.index} dangerouslySetInnerHTML={{__html:html}}/>)
    i=m.index!+m[0].length
  }
  return <>{pieces}{text.slice(i)}</>
}
