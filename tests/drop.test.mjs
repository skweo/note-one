import test from 'node:test'
import assert from 'node:assert/strict'
import {orderBlockIds,resolveBlockDrop} from '../src/editor/drop.ts'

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
