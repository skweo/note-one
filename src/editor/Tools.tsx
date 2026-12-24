import {FormattingToolbar, getFormattingToolbarItems, useBlockNoteEditor, useComponentsContext, useEditorState} from '@blocknote/react'
import {TextSelection} from '@tiptap/pm/state'
import {insertMath} from '../math/insert'
import type {EditorState} from '@tiptap/pm/state'
import {Minus,Sigma,SquareSigma,CodeXml} from 'lucide-react'
import type {BlockNoteEditor} from '@blocknote/core'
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
  const label=display?'转为段落公式':'转为行内公式'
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

export function SelectionToolbar(){
  const items=getFormattingToolbarItems()
  const code=items.findIndex(item=>item.key==='codeStyleButton')
  items.splice(code<0?items.length:code,code<0?0:1,<InlineCode key="code"/>,<SelectedFormula key="formula"/>,<SelectedFormula key="display" display/>)
  return <FormattingToolbar>{items}</FormattingToolbar>
}

export function DividerButton({editor}:{editor:BlockNoteEditor}){
  return <button className="equation divider-action" title="插入分割线" onMouseDown={e=>e.preventDefault()} onClick={()=>{
    const {block}=editor.getTextCursorPosition()
    editor.transact(()=>{
      if(block.type==='paragraph'&&!block.content.length&&!block.children.length){
        editor.insertBlocks([{type:'divider'}],block,'before')
        editor.setTextCursorPosition(block,'start')
      }else{
        const [,next]=editor.insertBlocks([{type:'divider'},{type:'paragraph'}],block,'after')
        editor.setTextCursorPosition(next,'start')
      }
    })
    editor.focus()
  }}><Minus/>分割线</button>
}
