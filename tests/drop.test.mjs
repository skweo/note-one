import test from 'node:test'
import assert from 'node:assert/strict'
import {edgeSpeed,orderBlockIds,resolveBlockDrop} from '../src/editor/drop.ts'

test('drop over a nested child shows the child insertion line',()=>{
  const rows=[
    {id:'parent',own:{left:40,right:600,top:40,bottom:72},full:{left:40,right:600,top:40,bottom:180},group:{left:70,right:580,top:78,bottom:180}},
    {id:'first',parentId:'parent',own:{left:70,right:580,top:84,bottom:112},full:{left:70,right:580,top:84,bottom:112}},
    {id:'second',parentId:'parent',own:{left:70,right:580,top:120,bottom:148},full:{left:70,right:580,top:120,bottom:148}},
    {id:'external',own:{left:40,right:600,top:210,bottom:242},full:{left:40,right:600,top:210,bottom:242}}
  ]
  const drop=resolveBlockDrop(rows,['external'],120,96,{left:40,right:600,top:40,bottom:260})
  assert.deepEqual(drop,{targetId:'first',placement:'before',line:84,left:70,right:580})
})

test('drop in group whitespace resolves to the nearest child level',()=>{
  const rows=[
    {id:'parent',own:{left:40,right:600,top:40,bottom:72},full:{left:40,right:600,top:40,bottom:180},group:{left:70,right:580,top:78,bottom:180}},
    {id:'first',parentId:'parent',own:{left:70,right:580,top:84,bottom:112},full:{left:70,right:580,top:84,bottom:112}},
    {id:'second',parentId:'parent',own:{left:70,right:580,top:128,bottom:156},full:{left:70,right:580,top:128,bottom:156}},
    {id:'external',own:{left:40,right:600,top:210,bottom:242},full:{left:40,right:600,top:210,bottom:242}}
  ]
  const drop=resolveBlockDrop(rows,['external'],300,172,{left:40,right:600,top:40,bottom:260})
  assert.deepEqual(drop,{targetId:'second',placement:'after',line:156,left:70,right:580})
})

test('a nested block dragged outside its parent resolves at the parent level',()=>{
  const rows=[
    {id:'parent',own:{left:40,right:600,top:40,bottom:72},full:{left:40,right:600,top:40,bottom:140},group:{left:70,right:580,top:78,bottom:140}},
    {id:'inside',parentId:'parent',own:{left:70,right:580,top:84,bottom:112},full:{left:70,right:580,top:84,bottom:112}},
    {id:'outside',own:{left:40,right:600,top:170,bottom:202},full:{left:40,right:600,top:170,bottom:202}}
  ]
  const drop=resolveBlockDrop(rows,['inside'],300,176,{left:40,right:600,top:40,bottom:220})
  assert.deepEqual(drop,{targetId:'outside',placement:'before',line:170,left:40,right:600})
})

test('selected blocks are ordered by document order before moving',()=>{
  const document=[{id:'a',children:[{id:'a1',children:[]}]},{id:'b',children:[]},{id:'c',children:[]}]
  assert.deepEqual(orderBlockIds(['c','a1','a','b'],document),['a','a1','b','c'])
})

const root={left:340,right:1180,top:100,bottom:700}
const line=(top,left=340)=>({left,right:1180,top,bottom:top+34})
const group=[
  {id:'open',own:line(100,364),full:{...line(100),bottom:202},group:{...line(134,364),bottom:202}},
  {id:'a',parentId:'open',own:line(134,364),full:line(134,364)},
  {id:'b',parentId:'open',own:line(168,364),full:line(168,364)},
  {id:'next',own:line(202,364),full:line(202)},
  {id:'source',own:line(236),full:line(236)}
]

test('lower half of an expanded title targets the nearest child, not the end of the section',()=>{
  const drop=resolveBlockDrop(group,['source'],480,130,root)
  assert.deepEqual(drop,{targetId:'a',placement:'before',line:134,left:364,right:1180})
})

test('moving left from the last child exits its group at the same height',()=>{
  const inner=resolveBlockDrop(group,['a'],480,197,root)
  const outer=resolveBlockDrop(group,['a'],350,197,root,inner)
  assert.deepEqual([inner.line,inner.left,inner.targetId],[202,364,'b'])
  assert.deepEqual([outer.line,outer.left,outer.targetId,outer.placement],[202,340,'open','after'])
})

test('jitter at a row midpoint keeps the preview but a deliberate move crosses it',()=>{
  const drop=y=>resolveBlockDrop(group,['source'],450,y,root)
  const before=drop(217)
  assert.deepEqual(resolveBlockDrop(group,['source'],450,221,root,before),before)
  assert.equal(resolveBlockDrop(group,['source'],450,228,root,before).placement,'after')
  assert.equal(resolveBlockDrop(group,['source'],450,210,root,drop(229)).placement,'before')
})

test('dragging over the source tree does not target an unrelated neighbour',()=>{
  assert.equal(resolveBlockDrop(group,['open'],480,175,root).targetId,undefined)
  assert.equal(resolveBlockDrop(group,['a','b'],480,185,root).targetId,undefined)
})

test('a collapsed toggle has separate sibling and indented insertion lines',()=>{
  const toggle={left:340,right:364,top:207,bottom:231}
  const rows=[{...group[3],toggle},group[4]]
  const at=(x,y)=>resolveBlockDrop(rows,['source'],x,y,root)
  assert.deepEqual(at(350,220),{targetId:'next',placement:'first-child',line:236,left:364,right:1180})
  assert.deepEqual(at(500,211),{targetId:'next',placement:'before',line:202,left:340,right:1180})
  assert.deepEqual(at(500,227),{targetId:'next',placement:'after',line:236,left:340,right:1180})
  assert.deepEqual(at(120,220),{})
})

test('edge scrolling ramps symmetrically and stops in the reading area',()=>{
  assert.equal(edgeSpeed(400,root),0)
  assert.equal(edgeSpeed(118,root),-edgeSpeed(682,root))
  assert.ok(edgeSpeed(682,root)>0&&edgeSpeed(682,root)<edgeSpeed(700,root)/2)
  assert.equal(edgeSpeed(700,root),210)
})
