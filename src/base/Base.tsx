import {Relations} from './Relations'
import {relationIndex,titleOf} from './model'
import {useState,useMemo} from 'react'
import {Table2,Settings2,ArrowUpRight,X,Pencil,ArrowUpDown,Layers,Filter,List,Search,Plus,FileText,Star,Workflow,Paperclip,Check} from 'lucide-react'
import {icons,ViewPanel} from './ViewPanel'
import {MoreViews,summary} from './MoreViews'
import {extractText} from '../storage'
import type {Note} from '../storage'
import {columns,defaults,viewsOf,makeView,saveViews,type View,indexEntries,project,value,type BaseConfig,type Entry,type Column} from './model'

type Props={owner:Note,notes:Note[],config:BaseConfig,save:(c:BaseConfig)=>void,update:(n:Note)=>void,open:(n:Note)=>void,create:(folder?:string,board?:boolean,base?:boolean,favorite?:boolean)=>void}
export function Base({owner,notes,config,save,update,open,create}:Props){
  const [relating,relate]=useState<string>()
  const source=notes.find(n=>n.id===relating)
  const relations=useMemo(()=>relationIndex(notes,owner.id),[notes,owner.id])
  const [panel,set]=useState('')
  const [preview,peek]=useState<string>()
  const [rename,edit]=useState<string>()
  const [lane,setLane]=useState<string>()
  const [drag,setDrag]=useState<string>()
  const views=viewsOf(config)
  const c=views.find(v=>v.id===config.active)??views[0]
  const folders=[...new Set(notes.map(n=>n.folder))]
  const opened=notes.find(n=>n.id===preview)
  function commit(view:View,asNew=false){
    save(saveViews(asNew?[...views,view]:views.map(v=>v.id===view.id?view:v),view.id))
  }
  const setConfig=(p:Partial<View>)=>commit({...c,...p})
  const rows=useMemo(()=>indexEntries(notes),[notes])
  const group=c.group!=='无'?c.group:c.mode==='看板'?'笔记本':c.mode==='图表'?'类型':'无'
  const {groups:matches,count}=project(rows,{...c,group})
  let groups=matches
  const cards=c.mode==='看板'
  if(cards&&group==='笔记本'&&!c.folder)groups=new Map(Array.from(new Set([...folders,...c.lanes]),name=>[name,matches.get(name)??[]]))
  if(cards&&group==='收藏'&&!c.favorite)for(const name of ['已收藏','未收藏'])if(!groups.has(name))groups.set(name,[])
  function clear(){
    setConfig({search:'',folder:'',favorite:false,kind:'',source:'全部内容'})
    set('')
  }
  function close(){
    set('')
    setLane(undefined)
    peek(undefined)
    relate(undefined)
  }
  const options=(label:string,key:keyof View,items:readonly string[],all?:string)=><label>{label}
    <select aria-label={label} value={String(key==='group'?group:c[key])} onChange={e=>setConfig({[key]:e.target.value})}>
      {all&&<option value="">{all}</option>}
      {items.map(i=><option key={i} value={i}>{i==='笔记本'?'项目':i}</option>)}
    </select></label>
  const tool=(name:string,icon:React.ReactNode,active=false)=><button aria-expanded={panel===name} className={active?'on':''} onClick={()=>set(panel===name?'':name)}>{icon}{name}</button>
  function updateRow(r:Entry,p:Partial<Note>){update({...r.note,...p,updated:Date.now()})}
  function related(r:Entry){
    if(r.attachment||c.relationsVisible===false)return null
    return <div className="related">
      {relations.get(r.id)?.map(({note,via,reverse,removeFrom,relation},i)=><span key={i}>
        <button title={(reverse?'来自 ':'关联到 ')+titleOf(via)} onClick={()=>open(note)}>{reverse?'↙ ':'↗ '}{titleOf(note)}</button>
        <button title={'移除关联 '+titleOf(note)} onClick={()=>update({...removeFrom,relations:removeFrom.relations!.filter(item=>item!==relation),updated:Date.now()})}><X/></button>
      </span>)}
      <button title={'关联记录 '+r.name} onClick={()=>relate(r.id)}><Plus/>关联</button>
    </div>
  }
  function field(r:Entry,k:Column){
    if(k==='收藏')return <button title={r.note.favorite?'移除星标':'添加星标'} onClick={()=>updateRow(r,{favorite:!r.note.favorite})}><Star className={r.note.favorite?'star':''}/></button>
    if(k==='修改时间')return new Date(r.note.updated).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})
    if(k==='标签')return <input aria-label={'标签 '+r.name} value={r.note.tags||''} placeholder="添加标签" onChange={e=>updateRow(r,{tags:e.target.value})}/>
    if(k==='类型')return <span className={'badge kind-'+r.kind}>{r.kind}</span>
    return value(r,k)
  }
  function link(r:Entry){
    const Icon=r.attachment?Paperclip:r.note.base?Table2:r.note.board?Workflow:FileText
    if(c.editable&&!r.attachment&&rename===r.id)return <input key={r.id} className="rename" aria-label="编辑页面名称" autoFocus defaultValue={r.note.title}
      onFocus={e=>e.target.select()} onBlur={e=>{
        if(e.target.dataset.cancel!=='yes'&&r.note.title!==e.target.value)updateRow(r,{title:e.target.value})
        edit(undefined)
      }} onKeyDown={e=>{
        if(e.nativeEvent.isComposing)return
        if(e.key==='Escape')e.currentTarget.dataset.cancel='yes'
        if(e.key==='Enter'||e.key==='Escape')e.currentTarget.blur()
      }}/>
    return <div className="title-link">
      <button className="itemLink" title={r.attachment?'打开所属页面 · '+r.note.title:r.name}
        onClick={()=>c.opening==='整页'?open(r.note):peek(r.note.id)}>
        {c.icons&&<Icon/>}<span>{r.name}</span>
      </button>
      {c.editable&&!r.attachment&&<button title={'重命名 '+r.name} onClick={()=>edit(r.id)}><Pencil/></button>}
    </div>
  }
  function tile(r:Entry){
    const movable=cards&&!r.attachment&&group!=='类型'
    return <div key={r.id} className="base-card" draggable={movable}
      onDragStart={e=>{e.dataTransfer.setData('text/plain',r.name);setDrag(r.id)}} onDragEnd={()=>setDrag(undefined)}>
      {!cards&&<p>{summary(r)}</p>}
      {link(r)}{related(r)}{c.visible.filter(k=>!cards||k!==group).map(k=><div className="prop" key={k}><small>{k}</small>{field(r,k)}</div>)}
    </div>
  }
  function drop(name:string){
    const r=rows.find(r=>r.id===drag)
    if(r&&!r.attachment&&group!=='类型')updateRow(r,group==='笔记本'?{folder:name}:{favorite:name==='已收藏'})
    setDrag(undefined)
  }
  const limited=c.source==='仅附件'||['图片','附件'].includes(c.kind)
  const grouped=['表格','列表','画廊','卡片','看板'].includes(c.mode)
  return <div className="base" onKeyDown={e=>{if(e.key==='Escape')close()}}>
    <div className="view-tabs" role="tablist" aria-label="数据库视图">
      {views.map(v=>{
        const Icon=icons[v.mode]
        return <button key={v.id} role="tab" aria-selected={c.id===v.id} onClick={()=>{
          close()
          if(c.id===v.id)set('视图设置')
          else save(saveViews(views,v.id))
        }}><Icon/><span>{v.name}</span></button>
      })}
      <button title="新建视图" onClick={()=>set('新建视图')}><Plus/></button>
    </div>
    <div className="tools">
      <span>{count} 个结果</span>
      <div className="spacer"/>
      {['表格','画廊','卡片','列表','看板','日历'].includes(c.mode)&&tool('排序',<ArrowUpDown/>,c.reverse||c.sort!=='名称')}
      {(grouped||c.mode==='图表')&&tool('分组',<Layers/>,group!=='无')}
      {tool('筛选',<Filter/>,!!c.kind||!!c.folder||c.favorite)}
      {grouped&&tool('属性',<List/>)}{tool('搜索',<Search/>,!!c.search)}
      {tool('视图设置',<Settings2/>)}{tool('新建',<Plus/>)}
    </div>
    {panel==='视图设置'||panel==='新建视图'?<ViewPanel key={panel} adding={panel==='新建视图'} folders={folders}
      initial={panel==='视图设置'?c:{...makeView(),name:'',folder:c.folder,source:c.source}}
      close={close} commit={(v,asNew)=>{commit(v,asNew);close()}}
      remove={views.length>1?()=>{save(saveViews(views.filter(v=>v.id!==c.id),''));close()}:undefined}/>:
    panel&&<div className="settings">
      {panel==='排序'&&<>{options('排序依据','sort',['名称',...columns])}<button onClick={()=>setConfig({reverse:!c.reverse})}>{c.reverse?'降序':'升序'}<ArrowUpDown/></button></>}
      {panel==='分组'&&options('分组依据','group',cards||c.mode==='图表'?['类型','笔记本','收藏']:['无','类型','笔记本','收藏'])}
      {panel==='筛选'&&<>
        {options('文件类型','kind',['笔记','画布','Base','图片','附件'],'全部类型')}
        {options('所在项目','folder',folders,'全部项目')}
        <label><input type="checkbox" checked={c.favorite} onChange={e=>setConfig({favorite:e.target.checked})}/>仅收藏</label>
      </>}
      {panel==='属性'&&<label><input type="checkbox" checked={c.relationsVisible!==false} onChange={e=>setConfig({relationsVisible:e.target.checked})}/>关联数据库</label>}
      {panel==='属性'&&columns.map(k=><label key={k}><input type="checkbox" checked={c.visible.includes(k)} onChange={e=>setConfig({visible:e.target.checked?[...c.visible,k]:c.visible.filter(x=>x!==k)})}/>{k==='笔记本'?'项目':k}</label>)}
      {panel==='搜索'&&<input type="search" autoFocus aria-label="搜索当前视图" placeholder="名称、类型、标签或项目" value={c.search} onChange={e=>setConfig({search:e.target.value})}/>}
      {panel==='新建'&&['笔记','画布','Base'].map(k=><button key={k} onClick={()=>create(c.folder||undefined,k==='画布',k==='Base',c.favorite)}><Plus/>{k}</button>)}
      <button className="reset" onClick={()=>{setConfig({...defaults,mode:c.mode,source:'全部内容'});set('')}}>重置视图</button>
    </div>}
    {c.search&&panel!=='搜索'&&<button onClick={()=>setConfig({search:''})}>清除搜索「{c.search}」 ×</button>}
    {!count&&<div className="empty">没有匹配的结果<button className="reset" onClick={clear}>清除所有条件</button></div>}
    {cards?<div className="kanban">{[...groups].map(([title,items])=><div className="lane" key={title} title={group==='笔记本'?'将卡片拖至此列会更改所属项目':undefined}
      onDragOver={e=>{if(drag)e.preventDefault()}} onDrop={e=>{e.preventDefault();drop(title)}}>
      <div className="lane-head"><strong>{title}</strong><small>{items.length}</small></div>
      {items.map(tile)}
      {!limited&&!(group==='类型'&&['附件','图片'].includes(title))&&<button onClick={()=>{
        const kind=group==='类型'?title:c.kind
        create(group==='笔记本'?title:c.folder||undefined,kind==='画布',kind==='Base',group==='收藏'?title==='已收藏':c.favorite)
      }}><Plus/>新建页面</button>}
    </div>)}
    {group==='笔记本'&&!c.folder&&(lane===undefined?<button onClick={()=>setLane('')}><Plus/>新建群组</button>:
      <form onSubmit={e=>{
        e.preventDefault()
        if(lane.trim()&&!groups.has(lane.trim())){setConfig({lanes:[...c.lanes,lane.trim()]});setLane(undefined)}
      }}>
        <input autoFocus placeholder="项目名称" value={lane} onChange={e=>setLane(e.target.value)}/>
        <button disabled={!lane.trim()||groups.has(lane.trim())}>添加</button>
        <button type="button" title="取消" onClick={()=>setLane(undefined)}><X/></button>
      </form>)}
    </div>:!grouped?<MoreViews key={c.id+c.mode} mode={c.mode} groups={groups} rows={[...groups.values()].flat()} link={link}/>:
    [...groups].map(([title,items])=><div key={title}>
      {title&&<h3>{title} <small>{items.length}</small></h3>}
      {c.mode==='表格'?<div className="tableWrap"><table><thead><tr>
        {['名称',...c.visible].map(k=><th key={k}><button onClick={()=>setConfig({sort:k as BaseConfig['sort'],reverse:c.sort===k?!c.reverse:false})}>{k==='笔记本'?'项目':k}{c.sort===k?(c.reverse?' ↓':' ↑'):''}</button></th>)}{c.relationsVisible!==false&&<th>关联数据库</th>}
      </tr></thead>
      <tbody>{items.map(r=><tr key={r.id}><td>{link(r)}</td>{c.visible.map(k=><td key={k}>{field(r,k)}</td>)}{c.relationsVisible!==false&&<td>{related(r)}</td>}</tr>)}</tbody></table></div>:
      c.mode==='列表'?items.map(r=><div className="list-line" key={r.id}>{link(r)}{related(r)}{c.visible.map(k=><div key={k}>{field(r,k)}</div>)}</div>):
      <div className="tiles">{items.map(tile)}</div>}
    </div>)}
    {source&&<Relations owner={owner} notes={notes} source={source} update={update} open={open} close={close}/>}
    {opened&&<div className={'view-shade '+(c.opening==='居中预览'?'center':'')} onMouseDown={e=>{if(e.currentTarget===e.target)close()}}>
      <div className="view-panel preview-page" role="dialog" aria-label="页面预览">
        <div className="panel-head"><button onClick={()=>open(opened)}><ArrowUpRight/>整页打开</button><button autoFocus title="关闭预览" onClick={close}><X/></button></div>
        <small>{opened.folder} · {new Date(opened.updated).toLocaleString('zh-CN')}</small>
        <h2>{opened.title||'无标题'}</h2>
        {opened.base?viewsOf(opened.base).map(v=><p key={v.id}>{v.name} · {v.mode}</p>):
          opened.board?opened.board.nodes.map(n=><p key={n.id}>{n.data.text}</p>):opened.body.map((b,i)=><p key={i}>{extractText(b)}</p>)}
      </div>
    </div>}
  </div>
}
