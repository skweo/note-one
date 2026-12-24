import {useCallback,useEffect} from 'react'
import {getDefaultReactSlashMenuItems,SuggestionMenuController,useBlockNoteEditor,useExtension} from '@blocknote/react'
import {filterSuggestionItems,SuggestionMenu} from '@blocknote/core/extensions'
import {TextSelection} from '@tiptap/pm/state'
import {Sigma} from 'lucide-react'

export function InsertMenu({openFormula}:{openFormula:()=>void}){
  const editor=useBlockNoteEditor()
  const menu=useExtension(SuggestionMenu)
  const items=useCallback(async(query:string)=>{
    const choices=getDefaultReactSlashMenuItems(editor)
    const divider=choices.findIndex(item=>item.title==='分割线')
    const insert=divider<0?[]:choices.splice(divider,1).map(item=>({...item,group:'插入'}))
    return filterSuggestionItems([
      ...choices.slice(0,3),
      ...insert,
      {title:'公式',group:'插入',subtext:'预览行内公式或段落公式',icon:<Sigma size={18}/>,
        aliases:['公式','行内公式','段落公式','数学','latex','math','equation'],onItemClick:openFormula},
      ...choices.slice(3)
    ],query)
  },[editor,openFormula])

  useEffect(()=>{
    const view=editor.prosemirrorView
    function enter(event:KeyboardEvent){
      if(event.key!=='Enter'||event.isComposing||event.keyCode===229||view.composing||event.defaultPrevented||
        event.ctrlKey||event.metaKey||event.altKey||menu.store.state?.show)return
      const {selection,schema,tr}=view.state
      if(!(selection instanceof TextSelection)||!selection.$from.sameParent(selection.$to))return
      const {$from}=selection
      const parent=$from.parent
      if(parent.type.name==='codeBlock')return
      if(event.shiftKey){
        const br=schema.nodes.hardBreak
        if(!br||!parent.canReplaceWith($from.index(),$from.index(),br))return
        const marks=view.state.storedMarks??$from.marks()
        tr.replaceSelectionWith(br.create()).ensureMarks(marks)
      }else{
        // A fresh empty paragraph must remain in the document on every press.
        if(!selection.empty||parent.type.name!=='paragraph'||parent.content.size||$from.node(-1).type.name!=='blockContainer')return
        const pos=$from.after($from.depth-1)
        const next=schema.nodes.blockContainer.create({id:crypto.randomUUID()},schema.nodes.paragraph.create())
        tr.insert(pos,next)
        tr.setSelection(TextSelection.create(tr.doc,pos+2))
      }
      event.preventDefault()
      event.stopImmediatePropagation()
      view.dispatch(tr.scrollIntoView())
    }

    view.dom.addEventListener('keydown',enter,true)
    return ()=>{

      view.dom.removeEventListener('keydown',enter,true)
    }
  },[editor,menu])
  return <SuggestionMenuController triggerCharacter="/" getItems={items}/>
}
