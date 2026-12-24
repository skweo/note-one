#!/usr/bin/env node
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js'
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js'
import * as z from 'zod/v4'

const appUrl=(process.env.NOTE_ONE_URL||'http://127.0.0.1:5186').replace(/\/$/,'')

async function bridge(payload){
  let response
  try{
    response=await fetch(appUrl+'/local/mcp',{method:'POST',headers:{
      'content-type':'application/json',
      'x-note-one':'desktop',
      origin:appUrl
    },body:JSON.stringify(payload)})
  }catch{
    throw Error('无法连接 Note One。请先启动电脑端应用。')
  }
  const data=await response.json().catch(()=>null)
  if(!response.ok){
    if(data?.error==='no-state')throw Error('Note One 尚未发布当前笔记状态，请先打开应用并等待片刻。')
    throw Error(data?.error||'Note One MCP 桥接请求失败')
  }
  return data
}

const textOf=value=>{
  if(Array.isArray(value))return value.map(textOf).join('')
  if(typeof value==='string')return value
  if(!value||typeof value!=='object')return ''
  const item=value
  return [item.text,item.content,item.children,item.rows,item.cells].filter(Boolean).map(textOf).join(' ')
}
const titleOf=note=>note.title||'无标题笔记'
const noteSummary=note=>({id:note.id,title:titleOf(note),folder:note.folder,updated:note.updated,trash:!!note.trash,tags:note.tags||''})
async function state(){return bridge({kind:'read'})}
async function queue(op,args){return bridge({kind:'command',op,args})}
function result(value){return {content:[{type:'text',text:typeof value==='string'?value:JSON.stringify(value,null,2)}]}}
function errorResult(error){return {content:[{type:'text',text:error instanceof Error?error.message:String(error)}],isError:true}}
async function run(fn){try{return await fn()}catch(error){return errorResult(error)}}

const server=new McpServer({name:'note-one',version:'1.0.0'})

server.registerTool('search_notes',{
  title:'搜索 Note One 笔记',
  description:'按标题、笔记本、标签和正文搜索 Note One 中的笔记。',
  inputSchema:{query:z.string().min(1),includeTrash:z.boolean().optional(),limit:z.number().int().min(1).max(100).optional()},
  annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false}
},async({query,includeTrash=false,limit=20})=>run(async()=>{
  const {notes=[]}=await state()
  const terms=query.toLowerCase().split(/\s+/).filter(Boolean)
  const matches=notes.filter(note=>{
    if(note.trash&&!includeTrash)return false
    const haystack=[titleOf(note),note.folder,note.tags||'',textOf(note.body)].join('\n').toLowerCase()
    return terms.every(term=>haystack.includes(term))
  }).sort((a,b)=>(b.updated||0)-(a.updated||0)).slice(0,limit).map(noteSummary)
  return result(matches)
}))

server.registerTool('read_note',{
  title:'读取 Note One 笔记',
  description:'按笔记 ID 或标题读取一篇笔记的完整数据。',
  inputSchema:{id:z.string().optional(),title:z.string().optional()},
  annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false}
},async({id,title})=>run(async()=>{
  const {notes=[]}=await state()
  const note=notes.find(item=>id&&item.id===id)||notes.find(item=>title&&titleOf(item)===title)
  if(!note)throw Error('找不到指定笔记')
  return result(note)
}))

server.registerTool('create_note',{
  title:'创建 Note One 笔记',
  description:'创建一篇新笔记。创建后会出现在当前 Note One 应用中。',
  inputSchema:{title:z.string().min(1),folder:z.string().optional(),content:z.string().optional(),type:z.enum(['paragraph','heading','codeBlock','checkListItem','bulletListItem']).optional(),language:z.string().optional(),level:z.number().int().min(1).max(3).optional()},
  annotations:{readOnlyHint:false,destructiveHint:false,openWorldHint:false}
},async(args)=>run(async()=>{
  const command=await queue('create_note',args)
  return result({queued:true,commandId:command.id,title:args.title})
}))

server.registerTool('update_note',{
  title:'更新 Note One 笔记',
  description:'更新笔记标题或正文。正文参数会替换整篇正文。',
  inputSchema:{id:z.string(),title:z.string().optional(),content:z.string().optional(),type:z.enum(['paragraph','heading','codeBlock','checkListItem','bulletListItem']).optional(),language:z.string().optional(),level:z.number().int().min(1).max(3).optional()},
  annotations:{readOnlyHint:false,destructiveHint:false,openWorldHint:false}
},async(args)=>run(async()=>{
  const command=await queue('update_note',args)
  return result({queued:true,commandId:command.id,id:args.id})
}))

server.registerTool('append_block',{
  title:'追加 Note One 区块',
  description:'在笔记末尾追加一个段落、标题、代码块、待办或项目符号区块。',
  inputSchema:{id:z.string(),content:z.string(),type:z.enum(['paragraph','heading','codeBlock','checkListItem','bulletListItem']).optional(),language:z.string().optional(),level:z.number().int().min(1).max(3).optional(),checked:z.boolean().optional()},
  annotations:{readOnlyHint:false,destructiveHint:false,openWorldHint:false}
},async(args)=>run(async()=>{
  const command=await queue('append_block',args)
  return result({queued:true,commandId:command.id,id:args.id})
}))

server.registerTool('move_block',{
  title:'移动 Note One 区块',
  description:'按正文中的顶层区块索引移动区块。索引从 0 开始。',
  inputSchema:{id:z.string(),fromIndex:z.number().int().min(0),toIndex:z.number().int().min(0)},
  annotations:{readOnlyHint:false,destructiveHint:false,openWorldHint:false}
},async(args)=>run(async()=>{
  const command=await queue('move_block',args)
  return result({queued:true,commandId:command.id,id:args.id,fromIndex:args.fromIndex,toIndex:args.toIndex})
}))

server.registerTool('link_notes',{
  title:'建立 Note One 双向链接',
  description:'在来源笔记末尾插入指向目标笔记的 Wiki 链接。',
  inputSchema:{sourceId:z.string(),targetId:z.string()},
  annotations:{readOnlyHint:false,destructiveHint:false,openWorldHint:false}
},async({sourceId,targetId})=>run(async()=>{
  const command=await queue('link_notes',{id:sourceId,targetId})
  return result({queued:true,commandId:command.id,sourceId,targetId})
}))

server.registerTool('list_backlinks',{
  title:'查看 Note One 反向链接',
  description:'列出正文中引用指定笔记标题的页面。',
  inputSchema:{id:z.string().optional(),title:z.string().optional()},
  annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false}
},async({id,title})=>run(async()=>{
  const {notes=[]}=await state()
  const target=notes.find(item=>id&&item.id===id)||notes.find(item=>title&&titleOf(item)===title)
  if(!target)throw Error('找不到指定笔记')
  const marker='[['+titleOf(target)+']]'.toLowerCase()
  const links=notes.filter(note=>note.id!==target.id&&!note.trash&&textOf(note.body).toLowerCase().includes(marker)).map(noteSummary)
  return result(links)
}))

server.registerTool('delete_note',{
  title:'移入 Note One 回收站',
  description:'把指定笔记移入回收站。',
  inputSchema:{id:z.string()},
  annotations:{readOnlyHint:false,destructiveHint:true,openWorldHint:false}
},async({id})=>run(async()=>{
  const command=await queue('delete_note',{id})
  return result({queued:true,commandId:command.id,id})
}))

server.registerTool('restore_note',{
  title:'恢复 Note One 笔记',
  description:'从回收站恢复指定笔记。',
  inputSchema:{id:z.string()},
  annotations:{readOnlyHint:false,destructiveHint:false,openWorldHint:false}
},async({id})=>run(async()=>{
  const command=await queue('restore_note',{id})
  return result({queued:true,commandId:command.id,id})
}))

async function main(){
  const transport=new StdioServerTransport()
  await server.connect(transport)
  console.error('Note One MCP server connected to '+appUrl)
}
main().catch(error=>{console.error(error);process.exit(1)})
