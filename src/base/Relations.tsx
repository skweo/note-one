import {useState} from 'react'
import {ArrowUpRight,Link2,X} from 'lucide-react'
import type {Note} from '../storage'
import {indexEntries,project,titleOf,viewsOf} from './model'

type Props={owner:Note,source:Note,notes:Note[],open:(n:Note)=>void,update:(n:Note)=>void,close:()=>void}
export function Relations({owner,source,notes,open,update,close}:Props){
  const bases=notes.filter(n=>n.base&&n.id!==owner.id)
  const [id,select]=useState(bases[0]?.id)
  const [query,search]=useState('')
  const target=bases.find(n=>n.id===id)
  const views=target?.base?viewsOf(target.base):[]
  const view=views.find(v=>v.id===target?.base?.active)??views[0]
  const rows=view?[...project(indexEntries(notes),view).groups.values()].flat().filter(r=>!r.attachment&&r.id!==source.id):[]
  const links=owner.relations||[]
  function toggle(note:Note){
    const same=(r:typeof links[number])=>r.source===source.id&&r.base===id&&r.target===note.id
    const relations=links.some(same)?links.filter(r=>!same(r)):[...links,{source:source.id,base:id,target:note.id}]
    update({...owner,relations,updated:Date.now()})
  }
  const visible=rows.filter(r=>[r.name,r.note.folder,r.note.tags].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  return <div className="view-shade" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}>
    <div className="view-panel relations" role="dialog" aria-label="关联数据库">
      <div className="panel-head"><Link2/>关联数据库<button title="关闭关联" onClick={close}><X/></button></div>
      <h3>{titleOf(source)}</h3>
      {bases.length?<><label>目标 Base<select aria-label="目标 Base" value={id} onChange={e=>{select(e.target.value);search('')}}>
        {bases.map(n=><option key={n.id} value={n.id}>{titleOf(n)} · {n.folder}</option>)}
      </select></label>
      <p>从「{view?.name}」视图勾选页面，对方可查看反向关联。</p>
      <input type="search" autoFocus aria-label="筛选关联记录" placeholder="名称、标签或笔记本" value={query} onChange={e=>search(e.target.value)}/>
      {visible.map(r=><div className="relation-row" key={r.id}>
        <label><input type="checkbox" checked={links.some(item=>item.source===source.id&&item.base===id&&item.target===r.id)} onChange={()=>toggle(r.note)}/>{r.name}</label>
        <button title={'打开 '+r.name} onClick={()=>open(r.note)}><ArrowUpRight/></button>
      </div>)}
      {!visible.length&&<p>未找到页面，请检查搜索内容及目标视图的筛选条件。</p>}
      </>:<p>请先在侧栏新建另一个 Base，再选择要关联的记录。</p>}
    </div>
  </div>
}
