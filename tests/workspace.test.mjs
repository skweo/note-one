import test from 'node:test'
import assert from 'node:assert/strict'
import {mergeNote} from '../src/merge.ts'
import {passages,search,remapLinks,wikiLinkBlock} from '../src/knowledge.ts'
import {relationIndex} from '../src/base/model.ts'
import {addBranch,arrangeGrid,autoGroupAdjacent,layoutTopics,linkGraph,card,normaliseEmojiCards,readBoard,refreshGroupBounds} from '../src/graph.ts'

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

test('legacy emoji cards are normalised to one stable size when loaded',()=>{
  const emoji=card('😀',12,24,40,40)
  emoji.data={...emoji.data,shape:'emoji',emoji:'😀',fontSize:24}
  const board=readBoard({nodes:[emoji],edges:[]},new Map())
  assert.equal(board.nodes[0].width,64)
  assert.equal(board.nodes[0].height,64)
  assert.equal(board.nodes[0].data.fontSize,42)
  assert.equal(board.nodes[0].data.text,'😀')
})

test('stale differently sized emoji copies are removed while intentional duplicates remain',()=>{
  const current=card('😀',0,0,64,64)
  current.data={...current.data,shape:'emoji',emoji:'😀',fontSize:42}
  const stale=card('😀',120,0,40,40)
  stale.data={...stale.data,shape:'emoji',emoji:'😀',fontSize:24}
  const intentional=card('😀',240,0,64,64)
  intentional.data={...intentional.data,shape:'emoji',emoji:'😀',fontSize:42}
  const result=normaliseEmojiCards([current,stale,intentional])
  assert.equal(result.length,2)
  assert.ok(result.every(item=>item.width===64&&item.height===64&&item.data.fontSize===42))
})

test('canvas grid arrangement keeps card sizes and leaves decorative nodes alone',()=>{
  const first=card('A',17,19,120,50)
  const second=card('B',310,21,180,90)
  const emoji=card('😀',600,20,64,64)
  emoji.data={...emoji.data,shape:'emoji',emoji:'😀'}
  const part=card('R',640,160,120,64)
  part.data={...part.data,part:'电阻'}
  const result=arrangeGrid({nodes:[first,second,emoji,part],edges:[]},undefined,24)
  assert.deepEqual(result.nodes.slice(0,2).map(node=>node.position),[{x:0,y:0},{x:168,y:0}])
  assert.deepEqual(result.nodes[1].width,180)
  assert.deepEqual(result.nodes[2].position,{x:600,y:20})
  assert.deepEqual(result.nodes[3].position,{x:640,y:160})
})

test('selected grid arrangement can include an explicitly selected decorative node',()=>{
  const emoji=card('😀',100,100,64,64)
  emoji.data={...emoji.data,shape:'emoji',emoji:'😀'}
  const text=card('A',300,100,120,50)
  const result=arrangeGrid({nodes:[emoji,text],edges:[]},new Set([emoji.id,text.id]),12)
  assert.deepEqual(result.nodes.map(node=>node.position),[{x:96,y:96},{x:184,y:96}])
})

test('group container metadata survives board round trips',()=>{
  const group=card('临时笔记组',0,0,300,200)
  group.data={...group.data,group:true,collapsed:true}
  group.zIndex=-1
  const child=card('草稿',24,58,120,50)
  child.data={...child.data,groupId:group.id}
  const board=readBoard({nodes:[group,child],edges:[]},new Map())
  assert.equal(board.nodes[0].data.group,true)
  assert.equal(board.nodes[0].data.collapsed,true)
  assert.equal(board.nodes[1].data.groupId,group.id)
  assert.equal(board.nodes[0].zIndex,-1)
})

test('vertically adjacent ordinary cards are automatically grouped',()=>{
  const first=card('A',0,0,180,80)
  const second=card('B',0,112,180,80)
  const result=autoGroupAdjacent({nodes:[first,second],edges:[]},24)
  assert.equal(result.nodes.length,3)
  const group=result.nodes.find(node=>node.data.group)
  assert.ok(group)
  assert.equal(group.data.autoGroup,true)
  assert.ok(result.nodes.some(node=>node.id===first.id))
  assert.equal(result.nodes.find(node=>node.id===first.id)?.data.groupId,group.id)
  assert.equal(result.nodes.find(node=>node.id===second.id)?.data.groupId,group.id)
})

test('a continuous vertical stack joins one group with more than two cards',()=>{
  const cards=[card('A',0,0,180,80),card('B',0,112,180,80),card('C',0,224,180,80)]
  const result=autoGroupAdjacent({nodes:cards,edges:[]},24)
  assert.equal(result.nodes.filter(node=>node.data.group).length,1)
  assert.equal(result.nodes.length,4)
  const group=result.nodes.find(node=>node.data.group)
  assert.ok(group)
  assert.ok(cards.every(item=>result.nodes.find(node=>node.id===item.id)?.data.groupId===group.id))
})

test('automatic grouping ignores horizontal cards, distant cards, decorative cards, and locked cards',()=>{
  const horizontalA=card('A',0,0,180,80)
  const horizontalB=card('B',220,0,180,80)
  const distantA=card('C',0,0,180,80)
  const distantB=card('D',0,200,180,80)
  const emoji=card('😀',0,112,64,64)
  emoji.data={...emoji.data,shape:'emoji',emoji:'😀'}
  const part=card('电阻',220,112,120,64)
  part.data={...part.data,part:'电阻'}
  const locked=card('锁定',440,112,180,80)
  locked.data={...locked.data,autoGroupLocked:true}
  const result=autoGroupAdjacent({nodes:[horizontalA,horizontalB,distantA,distantB,emoji,part,locked],edges:[]},24)
  assert.equal(result.nodes.filter(node=>node.data.group).length,0)
})

test('cards already in a group are not grouped again',()=>{
  const first=card('A',0,0,180,80)
  const second=card('B',0,112,180,80)
  first.data={...first.data,groupId:'existing'}
  second.data={...second.data,groupId:'existing'}
  const result=autoGroupAdjacent({nodes:[first,second],edges:[]},24)
  assert.equal(result.nodes.length,2)
  assert.equal(result.nodes.filter(node=>node.data.group).length,0)
})

test('group frames follow members after a member is moved',()=>{
  const group=card('临时笔记组',-24,-58,228,250)
  group.data={...group.data,group:true}
  group.zIndex=-1
  const first=card('A',0,0,180,80)
  const second=card('B',0,112,180,80)
  first.data={...first.data,groupId:group.id}
  second.data={...second.data,groupId:group.id}
  const moved={...second,position:{x:240,y:112}}
  const result=refreshGroupBounds({nodes:[group,first,moved],edges:[]},24)
  const updated=result.nodes.find(node=>node.id===group.id)
  assert.deepEqual(updated?.position,{x:-24,y:-72})
  assert.equal(updated?.width,468)
})
