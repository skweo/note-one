import { createStore, set, setMany, values } from 'idb-keyval'
import type { PartialBlock } from '@blocknote/core'
import { readBoard, type Board } from './graph'

import { defaults, columns, type BaseConfig } from './base/model'
export type Note = {
  base?:BaseConfig
  tags?:string
  id: string
  folder: string
  title: string
  updated: number
  favorite: boolean
  trash: boolean
  cover: boolean
  body: PartialBlock[]
  folded?:string[]
  board?:Board
}

export function createNote(folder:string, title='', body:PartialBlock[]=[{type:'paragraph'}]):Note {
  return {id:crypto.randomUUID(), folder, title, updated:Date.now(), favorite:false, trash:false, cover:false, body}
}

function samples() {
  const main = createNote('嵌入式学习','GPIO 输入与输出',[
    {type:'paragraph', content:'GPIO 是通用输入输出端口。理解一个引脚，可以从两个问题开始。'},
    {type:'heading', props:{level:2}, content:'输入和输出有什么区别？'},
    {type:'bulletListItem',content:[{type:'text',text:'输入模式',styles:{bold:true}},'　读取引脚电平，例如检测按键是否按下。']},
    {type:'bulletListItem',content:[{type:'text',text:'输出模式',styles:{bold:true}},'　控制引脚电平，例如点亮一颗 LED。']},
    {type:'heading',props:{level:2},content:'为什么需要上拉电阻？'},
    {type:'paragraph',content:'按键松开时，引脚可能处于悬空状态。上拉电阻为它提供稳定的默认高电平。'},
    {type:'toggleListItem',content:'按键接地时，按下和松开分别读到什么？',children:[
      {type:'paragraph',content:'按下时读到低电平，松开时由上拉电阻把引脚拉回高电平。'},
      {type:'codeBlock',props:{language:'c'},content:'if (HAL_GPIO_ReadPin(GPIOA, GPIO_PIN_0) == GPIO_PIN_RESET) {\n  // 按键按下\n}'}
    ]},
    {type:'checkListItem',props:{checked:false},content:'用万用表测量按键按下前后的电压'}
  ])
  main.cover=true
  main.favorite=true
  const others = [
    createNote('嵌入式学习','中断与优先级',[{type:'toggleListItem',content:'中断是什么？',children:[{type:'paragraph',content:'处理器暂停当前任务，执行中断服务程序，随后继续原来的任务。'}]}]),
    createNote('嵌入式学习','TCP 和 UDP 的区别',[{type:'paragraph',content:'TCP 提供可靠有序的字节流，UDP 按数据报发送。'}]),
    createNote('灵感随记','想做的小项目',[{type:'checkListItem',content:'做一盏可以调节亮度的桌灯'}]),
    createNote('阅读笔记','我的阅读清单',[{type:'checkListItem',content:'选一本书，记下最想弄明白的三个问题。'}]),
    createNote('使用指南','试试拖动区块',[{type:'paragraph',content:'鼠标移到正文左边，按住六点手柄拖动。看到插入线后松开鼠标。'},
      {type:'toggleListItem',content:'把这组内容拖到下面试试',children:[{type:'paragraph',content:'子区块会跟着父区块一起移动。'}]},
      {type:'paragraph',content:'把上面的折叠块拖到这一行下面。按 Ctrl + Z 可以撤销。'},
      {type:'paragraph',content:'在空行输入 / 选择区块类型。选中文字可以设置格式。Ctrl + K 搜索笔记，Ctrl + Alt + N 新建笔记。'},
      {type:'paragraph',content:'笔记仅保存在本浏览器。请定期从左下角导出备份，清理浏览器数据前尤其要记得备份。'}])
  ]
  others.forEach((n,i)=>n.updated=main.updated-i-1)
  return [main,...others]
}

const db=createStore('note-one-v1','notes')
export async function loadNotes(){
  const all=await values<Note>(db)
  if(all.length) return all.sort((a,b)=>b.updated-a.updated)
  const initial=samples()
  await saveBatch(initial)
  return initial
}
export const save=(n:Note)=>set(n.id,n,db)
export const saveBatch=(notes:Note[])=>setMany(notes.map(n=>[n.id,n]),db)

export function download(name:string, body:string){
  const url=URL.createObjectURL(new Blob([body],{type:'text/plain;charset=utf-8'}))
  const a=document.createElement('a')
  a.href=url
  a.download=name.replace(/[\\/:*?"<>|]/g,'_')
  a.click()
  setTimeout(()=>URL.revokeObjectURL(url),5000)
}

export function extractText(obj:unknown):string {
  if(Array.isArray(obj)) return obj.map(extractText).join('')
  if(typeof obj==='string') return obj
  if(!obj || typeof obj!=='object') return ''
  const {text,content,children,rows,cells}=obj as Record<string,unknown>
  return [text,content,children,rows,cells].filter(Boolean).map(extractText).join(' ')
}

export function parseBackup(json:string):Note[]{
  const backup=JSON.parse(json)
  if(backup.format!=='note-one/1'||!Array.isArray(backup.notes)||!backup.notes.length) throw Error()
  const ids=new Map<string,string>(backup.notes.map((n:Note)=>[n.id,crypto.randomUUID()]))
  return backup.notes.map((n:Note)=>{
    if(typeof n?.title!=='string'||typeof n.folder!=='string'||!Array.isArray(n.body)||!n.body.length
      ||!n.body.every(b=>b && typeof b.type==='string')||!Number.isFinite(n.updated)) throw Error()
    if(typeof n.id!=='string'||ids.size!==backup.notes.length)throw Error()
    if(n.tags!==undefined&&typeof n.tags!=='string')throw Error()
    if(n.base){
      if(n.board||!Array.isArray(n.base.visible)||!n.base.visible.every(c=>columns.includes(c)))throw Error()
      for(const k of Object.keys(defaults) as (keyof BaseConfig)[])if(typeof defaults[k]!==typeof n.base[k])throw Error()
      if(!['表格','卡片'].includes(n.base.mode)||!['无','笔记本','类型','收藏'].includes(n.base.group)||!['名称',...columns].includes(n.base.sort))throw Error()
    }
    return {...n,id:ids.get(n.id)!,folded:Array.isArray(n.folded)?n.folded:[],board:n.board?readBoard(n.board,ids):undefined}
  })
}
