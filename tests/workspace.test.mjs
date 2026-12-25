import test from 'node:test'
import assert from 'node:assert/strict'
import {mergeNote} from '../src/merge.ts'
import {passages,search,remapLinks,wikiLinkBlock} from '../src/knowledge.ts'
import {relationIndex} from '../src/base/model.ts'
import {addBranch,layoutTopics,linkGraph,card,readBoard} from '../src/graph.ts'

const original={id:'a',title:'原文',body:[{type:'paragraph',content:'起点'}],updated:1,folder:'工作',trash:false}
const edited={...original,body:[{type:'paragraph',content:'保存的文字'}],updated:2}

test('cross-tab edits merge independent fields, preserving newer content and timestamps',()=>{
  const {note,copy}=mergeNote(edited,original,{...original,title:'改名'})
  assert.deepEqual(note,{...edited,title:'改名'})
  assert.equal(copy,undefined)
  assert.equal(mergeNote({...edited,pinnedAt:5},{...edited,pinnedAt:5},{...edited,pinnedAt:undefined}).note.pinnedAt,undefined)
})
test('concurrent changes to one field and edits after deletion preserve both versions',()=>{
  const incoming={...original,body:[{type:'paragraph',content:'另一种修改'}]}
  const result=mergeNote(edited,original,incoming)
  assert.deepEqual(result.note.body,incoming.body)
  assert.deepEqual(result.copy.body,edited.body)
  assert.notEqual(result.copy.id,original.id)
  const deleted=mergeNote({...edited,trash:true},original,incoming)
  assert.ok(deleted.note.trash)
  assert.ok(!deleted.copy.trash)
  assert.deepEqual(deleted.copy.body,incoming.body)
})

test('links and nested blocks survive remapping and multi-keyword search',()=>{
  const note={...original,body:[{type:'heading',props:{level:2},content:'实验',children:[
    {type:'paragraph',content:['测量',{type:'link',href:'#note-old',content:[{text:'[[传感器]]'}]}]},
    {type:'paragraph',content:'示波器'}]}]}
  remapLinks(note.body,new Map([['old','new']]))
  const parts=passages(note)
  assert.equal(parts[0].level,2)
  assert.deepEqual(parts[1].links,['new'])
  const page={note,title:'电路',kind:'笔记',parts}
  assert.deepEqual(search([page],'测量 示波器').map(h=>h.part.block),[1,2])
  assert.equal(search([page],'电路 传感器')[0].part.block,1)
  assert.equal(search([page],'电路','画布').length,0)
})

test('wiki link blocks are recognised as outgoing links',()=>{
  const note={...original,body:[wikiLinkBlock('target','目标')]}
  assert.deepEqual(passages(note)[0].links,['target'])
})
test('relations are bidirectional and scoped to their source and target Base',()=>{
  const a={id:'a',base:{},relations:[{source:'1',base:'b',target:'2'}]}
  const notes=[a,{id:'b',base:{}},{id:'1'},{id:'2'}]
  assert.equal(relationIndex(notes,'a').get('1')[0].note.id,'2')
  assert.equal(relationIndex(notes,'b').get('2')[0].reverse,true)
  assert.equal(relationIndex(notes,'c').size,0)
  assert.equal(relationIndex(notes.slice(0,3),'a').size,0)
})
test('mind map layout separates branches, graph updates deduplicate links and preserve wires',()=>{
  const root=addBranch({nodes:[],edges:[]})
  const a=addBranch(root,root.nodes[0])
  const tree=layoutTopics(addBranch(a,root.nodes[0]))
  assert.notEqual(tree.nodes[1].position.y,tree.nodes[2].position.y)
  const items=[{id:'a',title:'A',links:['b','b']},{id:'b',title:'B',links:[]}]
  const graph=linkGraph(linkGraph(tree,items),items)
  assert.equal(graph.nodes.length,5)
  assert.equal(graph.edges.length,3)
  const r=card('1 kΩ',0,0)
  r.data.part='电阻'
  const board=readBoard({nodes:[r,...graph.nodes],edges:[...graph.edges,{id:'w',source:r.id,target:tree.nodes[0].id,type:'step',label:'VCC'}]},new Map([['a','copy-a'],['b','copy-b']]))
  assert.equal(board.nodes[0].data.part,'电阻')
  assert.equal(board.nodes.at(-1).data.noteId,'copy-b')
  assert.equal(board.edges.at(-1).type,'step')
  assert.equal(board.edges.at(-1).label,'VCC')
})
