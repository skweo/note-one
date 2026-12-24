import type { Note } from '../storage'
export const columns=['类型','笔记本','修改时间','收藏','标签'] as const
export type Column=typeof columns[number]
export type BaseConfig=Options & {views?:View[],active?:string}
type Options={
  mode:Layout|'卡片'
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
export const layouts=['表格','看板','列表','画廊','日历','时间轴','图表','动态','地图','管理面板'] as const
export type Layout=typeof layouts[number]
export type View=Options & {
  id:string
  name:string
  icons:boolean
  editable:boolean
  opening:'整页'|'侧边预览'|'居中预览'
  source:'全部内容'|'仅页面'|'仅附件'
  relationsVisible?:boolean
  lanes:string[]
}


export function makeView(config:BaseConfig=defaults,id:string=crypto.randomUUID()):View{
  const {views,active,...settings}=config
  return {...settings,id,name:config.mode==='卡片'?'画廊':config.mode,icons:true,editable:false,opening:'整页',source:'全部内容',lanes:[]}
}

export function viewsOf(config:BaseConfig):View[]{
  return config.views?.length?config.views:[makeView(config,'original')]
}

export function saveViews(views:View[],active:string):BaseConfig{
  const current=views.find(v=>v.id===active)??views[0]
  const {mode,sort,reverse,group,kind,folder,favorite,search,visible}=current
  return {mode,sort,reverse,group,kind,folder,favorite,search,visible,views,active:current.id}
}

function validOptions(v:BaseConfig){
  return !!v&&Array.isArray(v.visible)&&v.visible.every(c=>columns.includes(c))&&
    (Object.keys(defaults) as (keyof BaseConfig)[]).every(k=>typeof defaults[k]===typeof v[k])&&
    (v.mode==='卡片'||layouts.includes(v.mode))&&['无','笔记本','类型','收藏'].includes(v.group)&&['名称',...columns].includes(v.sort)
}
export function validBase(c:BaseConfig){
  if(!validOptions(c))return false
  const list=c.views
  if(list===undefined)return c.active===undefined
  return Array.isArray(list)&&list.length>0&&list.every(v=>validOptions(v)&&typeof v.id==='string'&&!!v.id&&
    typeof v.name==='string'&&typeof v.icons==='boolean'&&typeof v.editable==='boolean'&&
    ['整页','侧边预览','居中预览'].includes(v.opening)&&['全部内容','仅页面','仅附件'].includes(v.source)&&
    Array.isArray(v.lanes)&&v.lanes.every((s:unknown)=>typeof s==='string'))&&
    new Set(list.map(v=>v.id)).size===list.length&&list.some(v=>v.id===c.active)
}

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
export function project(rows:Entry[],config:Options & Partial<Pick<View,'source'>>){
  const q=config.search.trim().toLowerCase()
  const result=rows.filter(r=>(config.source!=='仅页面'||!r.attachment)&&(config.source!=='仅附件'||r.attachment)&&(!config.kind||config.kind===r.kind)&&(!config.folder||config.folder===r.note.folder)&&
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

export function relationIndex(notes:Note[],owner:string){
  const byId=new Map(notes.map(n=>[n.id,n]))
  type Link={note:Note,via:Note,reverse:boolean,removeFrom:Note,relation:NonNullable<Note['relations']>[number]}
  const index=new Map<string,Link[]>()
  function append(id:string,link:Link){
    const row=index.get(id)??[]
    row.push(link)
    index.set(id,row)
  }
  for(const from of notes){
    for(const relation of from.relations||[]){
      const source=byId.get(relation.source),target=byId.get(relation.target),base=byId.get(relation.base)
      if(!source||!target||!base?.base||!from.base)continue
      if(from.id===owner)append(source.id,{note:target,via:base,reverse:false,removeFrom:from,relation})
      if(base.id===owner)append(target.id,{note:source,via:from,reverse:true,removeFrom:from,relation})
    }
  }
  return index
}
