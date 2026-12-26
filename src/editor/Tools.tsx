import {useEffect,useRef,useState} from 'react'
import {FormattingToolbar, getFormattingToolbarItems, useBlockNoteEditor, useComponentsContext, useEditorState} from '@blocknote/react'
import {TextSelection} from '@tiptap/pm/state'
import {insertMath} from '../math/insert'
import type {EditorState} from '@tiptap/pm/state'
import {Sigma,SquareSigma,CodeXml,Palette} from 'lucide-react'
import {selectionFormula,tokens} from '../math/latex'

function conversion({selection}:EditorState){
  const {$from,$to,from}=selection
  if(!(selection instanceof TextSelection)||selection.empty||!$from.sameParent($to)||$from.parent.type.name==='codeBlock')return null
  const fragment=$from.parent.content.cut($from.parentOffset,$to.parentOffset)
  let plain=true
  fragment.forEach(node=>{if(!node.isText||node.marks.some(m=>['code','link'].includes(m.type.name)))plain=false})
  if(!plain)return null
  const line=$from.parent.textBetween(0,$from.parent.content.size,'','\uFFFC')
  for(const token of tokens(line)){
    if(token.index!<$to.parentOffset&&token.index!+token[0].length>$from.parentOffset)return null
  }
  const converted=selectionFormula(line.slice($from.parentOffset,$to.parentOffset))
  if(!converted)return null
  const start=from+converted.offset
  return {start,end:start+converted.length,source:converted.source}
}

function SelectedFormula({display=false}:{display?:boolean}){
  const editor=useBlockNoteEditor()
  const Components=useComponentsContext()!
  const enabled=useEditorState({editor,selector:({editor})=>!!conversion(editor.prosemirrorState)})
  const label=display?'标记为段落公式':'标记为行内公式'
  return <Components.FormattingToolbar.Button className="bn-toolbar-button" label={label}
    mainTooltip={label} secondaryTooltip={enabled?'LaTeX':'请选择同一段内的有效 LaTeX 文本'}
    icon={display?<SquareSigma size={18}/>:<Sigma size={18}/>} isDisabled={!enabled} onClick={()=>{
      const view=editor.prosemirrorView
      const current=conversion(view.state)
      if(!current)return
      const {start,end,source}=current
      insertMath(editor,display?'$'+source+'$':source,display,start,end)
    }}/>
}

function InlineCode(){
  const editor=useBlockNoteEditor()
  const Components=useComponentsContext()!
  const active=useEditorState({editor,selector:({editor})=>!!editor.getActiveStyles().code})
  return <Components.FormattingToolbar.Button className="bn-toolbar-button" label="行内代码" mainTooltip="行内代码"
    secondaryTooltip="Ctrl+E" icon={<CodeXml size={18}/>} isSelected={active}
    onClick={()=>{editor.toggleStyles({code:true});editor.focus()}}/>
}

const colors=['default','gray','brown','red','orange','yellow','green','blue','purple','pink'] as const
const colorLabels:Record<(typeof colors)[number],string>={default:'自动',gray:'灰色',brown:'棕色',red:'红色',orange:'橙色',yellow:'黄色',green:'绿色',blue:'蓝色',purple:'紫色',pink:'粉色'}

function ColorPalette(){
  const editor=useBlockNoteEditor()
  const Components=useComponentsContext()!
  const [open,setOpen]=useState(false)
  const [position,setPosition]=useState<{left:number;top:number}>({left:0,top:0})
  const anchor=useRef<HTMLSpanElement>(null)
  const panel=useRef<HTMLDivElement>(null)
  const active=useEditorState({editor,selector:({editor})=>({
    text:editor.getActiveStyles().textColor||'default',
    background:editor.getActiveStyles().backgroundColor||'default'
  })})
  useEffect(()=>{
    if(!open)return
    function outside(event:PointerEvent){
      if(!anchor.current?.contains(event.target as Node)&&!panel.current?.contains(event.target as Node))setOpen(false)
    }
    function escape(event:KeyboardEvent){if(event.key==='Escape'){event.preventDefault();setOpen(false)}}
    document.addEventListener('pointerdown',outside,true)
    document.addEventListener('keydown',escape,true)
    return ()=>{document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',escape,true)}
  },[open])
  function show(){
    const rect=anchor.current?.getBoundingClientRect()
    if(!rect)return
    const width=272,height=112,gap=8
    setPosition({left:Math.max(8,Math.min(rect.left,window.innerWidth-width-8)),top:rect.bottom+height+gap<=window.innerHeight?rect.bottom+gap:Math.max(8,rect.top-height-gap)})
    setOpen(value=>!value)
  }
  function apply(kind:'text'|'background',color:(typeof colors)[number]){
    const key=kind==='text'?'textColor':'backgroundColor'
    if(color==='default')editor.removeStyles({[key]:color})
    else editor.addStyles({[key]:color})
    editor.focus()
    setOpen(false)
  }
  return <span className="color-palette-anchor" ref={anchor}>
    <Components.FormattingToolbar.Button className="bn-toolbar-button" label="颜色" mainTooltip="颜色"
      icon={<Palette size={18}/>} isSelected={open} onClick={show}/>
    {open&&<div className="color-palette" ref={panel} role="dialog" aria-label="文字与背景颜色"
      style={{left:position.left,top:position.top}} onMouseDown={event=>event.preventDefault()}>
      {(['text','background'] as const).map(kind=><section className="color-palette-row" key={kind}>
        <span className="color-palette-label">{kind==='text'?'字体颜色':'背景颜色'}</span>
        <div className="color-palette-grid">
          {colors.map(color=><button key={color} type="button" title={colorLabels[color]}
            aria-label={`${kind==='text'?'字体颜色':'背景颜色'}：${colorLabels[color]}`}
            aria-pressed={active?.[kind]===color} className={`color-swatch ${color==='default'?'is-default':''} ${kind==='text'?'text-swatch':'background-swatch'}`}
            style={color==='default'?undefined:{'--swatch-color':`var(--bn-highlight-${color}-${kind==='text'?'text':'background'})`} as React.CSSProperties}
            onClick={()=>apply(kind,color)}>{kind==='text'?'A':''}</button>)}
        </div>
      </section>)}
    </div>}
  </span>
}

export function SelectionToolbar(){
  const items=getFormattingToolbarItems()
  const code=items.findIndex(item=>item.key==='codeStyleButton')
  items.splice(code<0?items.length:code,code<0?0:1,<InlineCode key="code"/>,<SelectedFormula key="formula"/>,<SelectedFormula key="display" display/>)
  const color=items.findIndex(item=>item.key==='colorStyleButton')
  if(color>=0)items.splice(color,1,<ColorPalette key="colorPalette"/>)
  return <FormattingToolbar>{items}</FormattingToolbar>
}
