import type {BlockNoteEditor} from '@blocknote/core'
import {TextSelection} from '@tiptap/pm/state'
import {closeHistory} from '@tiptap/pm/history'

export function insertMath(editor:BlockNoteEditor,source:string,display:boolean,start?:number,end?:number){
  const view=editor.prosemirrorView
  const {selection,schema,doc}=view.state
  const {from,to,$from,$to}=selection
  if(!(selection instanceof TextSelection)||!$from.sameParent($to)||$from.parent.type.name==='codeBlock')return false
  const tr=closeHistory(view.state.tr)
  if(!display){
    const a=start??from
    tr.replaceWith(a,end??to,schema.text(source))
    tr.setSelection(TextSelection.create(tr.doc,a+source.length))
  }else{
    const depth=$from.depth-1
    if(depth<1||$from.node(depth).type.name!=='blockContainer')return false
    const block=$from.node(depth)
    const paragraph=(text:string)=>schema.nodes.blockContainer.create({id:crypto.randomUUID()},
      schema.nodes.paragraph.create(null,text?schema.text(text):null))
    const equation=paragraph(source)
    const a=$from.before(depth),b=$from.after(depth)
    if($from.parent.type.name==='paragraph'&&block.childCount===1){
      const left=$from.parent.cut(0,(start??from)-$from.start())
      const right=$from.parent.cut((end??to)-$from.start())
      const before=left.content.size?[block.copy(block.content.replaceChild(0,left))]:[]
      const after=right.content.size?[block.type.create({...block.attrs,id:before.length?crypto.randomUUID():block.attrs.id},right)]:[]
      const content=before.length||after.length?equation:equation.type.create(block.attrs,equation.content)
      if(!after.length&&b===doc.content.size-1)after.push(paragraph(''))
      tr.replaceWith(a,b,[...before,content,...after])
      const pos=a+(before[0]?.nodeSize??0)
      tr.setSelection(TextSelection.create(tr.doc,after.length?pos+content.nodeSize+2:pos+2+source.length))
    }else{
      if(from!==to)tr.delete(start??from,end??to)
      const pos=tr.mapping.map(b)
      tr.insert(pos,equation)
      tr.setSelection(TextSelection.create(tr.doc,pos+2+source.length))
    }
  }
  view.dispatch(tr.scrollIntoView())
  view.dispatch(closeHistory(view.state.tr))
  view.focus()
  return true
}
