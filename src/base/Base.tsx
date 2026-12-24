import {useState} from 'react'
import {Table2,LayoutGrid,ArrowUpDown,Layers,Filter,List,Search,Plus,FileText,Star,Workflow,Paperclip,Check} from 'lucide-react'
import type {Note} from '../storage'
import {columns,defaults,indexEntries,project,value,type BaseConfig,type Entry,type Column} from './model'

type Props={notes:Note[],config:BaseConfig,save:(c:BaseConfig)=>void,update:(n:Note)=>void,open:(n:Note)=>void,create:(folder?:string,board?:boolean,base?:boolean)=>void}
export function Base({notes,config:c,save,update,open,create}:Props){
  const [panel,set]=useState('')
  const setConfig=(p:Partial<BaseConfig>)=>save({...c,...p})
  const rows=indexEntries(notes)
  const {groups,count}=project(rows,c)
  const options=(label:string,key:keyof BaseConfig,items:readonly string[],all?:string)=><label>{label}
    <select aria-label={label} value={String(c[key])} onChange={e=>setConfig({[key]:e.target.value})}>
      {all&&<option value="">{all}</option>}
      {items.map(i=><option key={i}>{i}</option>)}
    </select></label>
  const tool=(name:string,icon:React.ReactNode,active=false)=><button aria-expanded={panel===name} className={active?'on':''} onClick={()=>set(panel===name?'':name)}>{icon}{name}</button>
  function updateRow(r:Entry,p:Partial<Note>){update({...r.note,...p,updated:Date.now()})}
  function field(r:Entry,k:Column){
    if(k==='收藏')return <button title={r.note.favorite?'移除星标':'添加星标'} onClick={()=>updateRow(r,{favorite:!r.note.favorite})}><Star className={r.note.favorite?'star':''}/></button>
    if(k==='修改时间')return new Date(r.note.updated).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})
    if(k==='标签')return <input aria-label={'标签 '+r.name} value={r.note.tags||''} placeholder="添加标签" onChange={e=>updateRow(r,{tags:e.target.value})}/>
    if(k==='类型')return <span className={'badge kind-'+r.kind}>{r.kind}</span>
    return value(r,k)
  }
  const link=(r:Entry)=><button className="itemLink" title={r.attachment?'打开所属页面 · '+r.note.title:r.name} onClick={()=>open(r.note)}>
    {r.attachment?<Paperclip/>:r.note.base?<Table2/>:r.note.board?<Workflow/>:<FileText/>}
    <span>{r.name}</span></button>
  return <div className="base" onKeyDown={e=>{if(e.key==='Escape')set('')}}>
    <div className="tools">
      {tool('视图',c.mode==='表格'?<Table2/>:<LayoutGrid/>)}<span>{count} 个结果</span>
      <div className="spacer"/>
      {tool('排序',<ArrowUpDown/>,c.reverse||c.sort!=='名称')}
      {tool('分组',<Layers/>,c.group!=='无')}
      {tool('筛选',<Filter/>,!!c.kind||!!c.folder||c.favorite)}
      {tool('属性',<List/>)}{tool('搜索',<Search/>,!!c.search)}{tool('新建',<Plus/>)}
    </div>
    {panel&&<div className="settings">
      {panel==='视图'&&['表格','卡片'].map(m=><button key={m} onClick={()=>{setConfig({mode:m as BaseConfig['mode']});set('')}}>{m}{c.mode===m&&<Check/>}</button>)}
      {panel==='排序'&&<>{options('排序依据','sort',['名称',...columns])}<button onClick={()=>setConfig({reverse:!c.reverse})}>{c.reverse?'降序':'升序'}<ArrowUpDown/></button></>}
      {panel==='分组'&&options('分组依据','group',['无','类型','笔记本','收藏'])}
      {panel==='筛选'&&<>
        {options('文件类型','kind',['笔记','画布','Base','图片','附件'],'全部类型')}
        {options('所在笔记本','folder',[...new Set(notes.map(n=>n.folder))],'全部笔记本')}
        <label><input type="checkbox" checked={c.favorite} onChange={e=>setConfig({favorite:e.target.checked})}/>仅收藏</label>
      </>}
      {panel==='属性'&&columns.map(k=><label key={k}><input type="checkbox" checked={c.visible.includes(k)} onChange={e=>setConfig({visible:e.target.checked?[...c.visible,k]:c.visible.filter(x=>x!==k)})}/>{k}</label>)}
      {panel==='搜索'&&<input type="search" autoFocus aria-label="搜索当前视图" placeholder="名称、类型、标签或笔记本" value={c.search} onChange={e=>setConfig({search:e.target.value})}/>}
      {panel==='新建'&&['笔记','画布','Base'].map(k=><button key={k} onClick={()=>create(c.folder||undefined,k==='画布',k==='Base')}><Plus/>{k}</button>)}
      <button className="reset" onClick={()=>{save(defaults);set('')}}>重置视图</button>
    </div>}
    {c.search&&panel!=='搜索'&&<button onClick={()=>setConfig({search:''})}>清除搜索「{c.search}」 ×</button>}
    {!count&&<div className="empty">没有匹配的结果<button className="reset" onClick={()=>save(defaults)}>清除所有条件</button></div>}
    {[...groups].map(([title,items])=><div key={title}>
      {title&&<h3>{title} <small>{items.length}</small></h3>}
      {c.mode==='表格'?<div className="tableWrap"><table><thead><tr>
        {['名称',...c.visible].map(k=><th key={k}><button onClick={()=>setConfig({sort:k as BaseConfig['sort'],reverse:c.sort===k?!c.reverse:false})}>{k}{c.sort===k?(c.reverse?' ↓':' ↑'):''}</button></th>)}
      </tr></thead>
      <tbody>{items.map(r=><tr key={r.id}><td>{link(r)}</td>{c.visible.map(k=><td key={k}>{field(r,k)}</td>)}</tr>)}</tbody></table></div>:
      <div className="tiles">{items.map(r=><div key={r.id}>{link(r)}{c.visible.map(k=><div className="prop" key={k}><small>{k}</small>{field(r,k)}</div>)}</div>)}</div>}
    </div>)}
  </div>
}
