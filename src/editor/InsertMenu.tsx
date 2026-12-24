import {useCallback,useEffect} from 'react'
import {getDefaultReactSlashMenuItems,SuggestionMenuController,useBlockNoteEditor,useExtension,useExtensionState,useEditorState,useComponentsContext,SideMenu,SideMenuController,DragHandleButton} from '@blocknote/react'
import {filterSuggestionItems,SuggestionMenu,SideMenuExtension} from '@blocknote/core/extensions'
import {Decoration,DecorationSet} from '@tiptap/pm/view'
import {Plugin,PluginKey,TextSelection} from '@tiptap/pm/state'
import {Plus} from 'lucide-react'

function AddBelow({expand}:{expand:(id:string)=>void}){
  const editor=useBlockNoteEditor()
  const Components=useComponentsContext()!
  const menu=useExtension(SuggestionMenu)
  const id=useExtensionState(SideMenuExtension,{editor,selector:state=>state?.blockId})
  const editable=useEditorState({editor,selector:({editor})=>editor.isEditable})
  if(!editable||id===undefined)return null
  return <Components.SideMenu.Button className="bn-side-menu-button" label="添加块"
    icon={<Plus size={22}/>} onClick={()=>{
      const target=editor.getBlock(id)
      if(!target)return
      expand(id)
      const [next]=editor.insertBlocks([{type:'paragraph'}],target,'after')
      editor.setTextCursorPosition(next,'start')
      editor.focus()
      menu.openSuggestionMenu('/')
    }}/>
}

export function BlockControls({expand}:{expand:(id:string)=>void}){
  const Controls=useCallback(()=>(
    <SideMenu><AddBelow expand={expand}/><DragHandleButton/></SideMenu>
  ),[expand])
  return <SideMenuController sideMenu={Controls}/>
}

const hintKey=new PluginKey('activeEmptyLine')
export function InsertMenu({expand}:{expand:(id:string)=>void}){
  const editor=useBlockNoteEditor()
  const menu=useExtension(SuggestionMenu)
  const items=useCallback(async(query:string)=>{
    // BlockNote hides `key` from the React helper type, but keeps it on the runtime item.
    const choices=getDefaultReactSlashMenuItems(editor) as Array<ReturnType<typeof getDefaultReactSlashMenuItems>[number]&{key:string}>
    const commonKeys=['paragraph','heading','bullet_list']
    const common=commonKeys.flatMap(key=>choices.filter(item=>item.key===key))
    const remaining=choices.filter(item=>!commonKeys.includes(item.key))
    const divider=remaining.findIndex(item=>item.title==='分割线')
    const insert=divider<0?[]:remaining.splice(divider,1).map(item=>({...item,group:'插入'}))
    return filterSuggestionItems([
      ...common,
      ...insert,
      ...remaining
    ],query)
  },[editor])

  useEffect(()=>{
    const view=editor.prosemirrorView
    const hint=new Plugin({key:hintKey,props:{
      decorations(state){
        const {selection}=state
        const {$from}=selection
        if(!(selection instanceof TextSelection)||!selection.empty||$from.parent.content.size||
          $from.parent.type.name!=='paragraph'||$from.node(-1).type.name!=='blockContainer')return null
        return DecorationSet.create(state.doc,[Decoration.node($from.before(),$from.after(),{class:'active-blank'})])
      }
    }})
    editor._tiptapEditor.registerPlugin(hint)
    function enter(event:KeyboardEvent){
      if(event.key!=='Enter'||event.isComposing||event.keyCode===229||view.composing||event.defaultPrevented||
        event.ctrlKey||event.metaKey||event.altKey||menu.store.state?.show)return
      const start=view.state.selection.$from
      if(start.parent.type.name==='heading')expand(start.node(-1).attrs.id)
      const {selection,schema,tr}=view.state
      if(!(selection instanceof TextSelection)||!selection.$from.sameParent(selection.$to))return
      const {$from}=selection
      const parent=$from.parent
      if(event.shiftKey){
        if(parent.type.name==='codeBlock'){
          tr.insertText('\n')
        }else{
          const br=schema.nodes.hardBreak
          if(!br||!parent.canReplaceWith($from.index(),$from.index(),br))return
          const marks=view.state.storedMarks??$from.marks()
          tr.replaceSelectionWith(br.create()).ensureMarks(marks)
        }
      }else{
        // Lists and table cells have their own structural Enter commands.
        if($from.depth<2||$from.node(-1).type.name!=='blockContainer'||
          !['paragraph','heading','quote','codeBlock'].includes(parent.type.name))return
        if(!selection.empty)tr.deleteSelection()
        const at=tr.selection.$from
        // Keep multi-line source intact when exiting a code block.
        const split=parent.type.name!=='codeBlock'&&at.parentOffset<at.parent.content.size
        const tail=split?at.parent.content.cut(at.parentOffset):undefined
        if(split)tr.delete(at.pos,at.end())
        const pos=tr.selection.$from.after(at.depth-1)
        const next=schema.nodes.blockContainer.create({id:crypto.randomUUID()},schema.nodes.paragraph.create(null,tail))
        tr.insert(pos,next)
        tr.setSelection(TextSelection.create(tr.doc,pos+2))
        tr.setStoredMarks([])
      }
      event.preventDefault()
      event.stopImmediatePropagation()
      view.dispatch(tr.scrollIntoView())
    }

    view.dom.addEventListener('keydown',enter,true)
    return ()=>{
      if(!editor._tiptapEditor.isDestroyed)editor._tiptapEditor.unregisterPlugin(hintKey)
      view.dom.removeEventListener('keydown',enter,true)
    }
  },[editor,menu,expand])
  return <SuggestionMenuController triggerCharacter="/" getItems={items}/>
}
