import type { Note } from '../storage'
export const columns=['类型','笔记本','修改时间','收藏','标签'] as const
export type Column=typeof columns[number]
export type BaseConfig={
  mode:'表格'|'卡片'
  sort:'名称'|Column
  reverse:boolean
  group:'无'|'笔记本'|'类型'|'收藏'
  kind:string
  folder:string
  favorite:boolean
  search:string
  visible:Column[]
}
export const defaults:BaseConfig={mode:'表格',sort:'名称',reverse:false,group:'无',kind:'',folder:'',favorite:false,search:'',visible:[...columns]}
export const kindOf=(n:Note)=>n.base?'Base':n.board?'画布':'笔记'
export const titleOf=(n:Note)=>n.title.trim()||(n.board?'未命名画布':n.base?'未命名 Base':'无标题笔记')
export type Entry={id:string,name:string,note:Note,kind:string,attachment:boolean}
export function indexEntries(notes:Note[]){
  const result:Entry[]=[]
  for(const note of notes){
    if(note.trash)continue
    result.push({id:note.id,note,kind:kindOf(note),name:titleOf(note),attachment:false})
    let count=0
    const attachment=(name:string,kind:string)=>result.push({id:note.id+'-'+(++count),name:name||kind+' '+count,note,kind,attachment:true})
    for(const node of note.board?.nodes||[])if(node.data.image)attachment(node.data.text,'图片')
    function visit(blocks:Note['body']){
      for(const b of blocks){
        if(b.type==='image'||b.type==='file'||b.type==='audio'||b.type==='video'){
          if(b.props?.url)attachment(b.props.name||b.props.caption||'',b.type==='image'?'图片':'附件')
        }
        if(b.children)visit(b.children)
      }
    }
    visit(note.body)
  }
  return result
}
export function value(r:Entry,key:Column|'名称'){
  switch(key){
    case '类型':return r.kind
    case '笔记本':return r.note.folder
    case '修改时间':return r.note.updated
    case '收藏':return r.note.favorite?'已收藏':'未收藏'
    case '标签':return r.note.tags||''
    default:return r.name
  }
}
export function project(rows:Entry[],config:BaseConfig){
  const q=config.search.trim().toLowerCase()
  const result=rows.filter(r=>(!config.kind||config.kind===r.kind)&&(!config.folder||config.folder===r.note.folder)&&
    (!config.favorite||r.note.favorite)&&[r.name,r.note.folder,r.note.tags,r.kind].join(' ').toLowerCase().includes(q))
  const collator=new Intl.Collator('zh-CN',{numeric:true})
  result.sort((a,b)=>{
    const x=value(a,config.sort),y=value(b,config.sort)
    return (config.reverse?-1:1)*(typeof x==='number'&&typeof y==='number'?x-y:collator.compare(String(x),String(y)))
  })
  const groups=new Map<string,Entry[]>()
  for(const row of result){
    const key=config.group==='无'?'':String(value(row,config.group))
    if(!groups.has(key))groups.set(key,[])
    groups.get(key)!.push(row)
  }
  return {count:result.length,groups}
}
