import {useState,type ReactNode} from 'react'
import {ChevronLeft,ChevronRight} from 'lucide-react'
import type {Entry,View} from './model'
import {extractText} from '../storage'

type Props={rows:Entry[],link:(r:Entry)=>ReactNode,groups:Map<string,Entry[]>,mode:View['mode']}
const date=(r:Entry)=>new Date(r.note.updated)
const day=(d:Date)=>d.toLocaleDateString('zh-CN')
export function summary(r:Entry){
  if(r.attachment)return '所属页面 · '+r.note.title
  if(r.note.board)return r.note.board.nodes.map(n=>n.data.text).join(' · ').slice(0,160)
  return r.note.base?'数据库 · '+(r.note.base.views?.length||1)+' 个视图':extractText(r.note.body).slice(0,160)
}
export function MoreViews({rows,link,groups,mode}:Props){
  const [month,setMonth]=useState(()=>new Date())
  const [group,select]=useState<string>()
  const recent=rows.slice().sort((a,b)=>b.note.updated-a.note.updated)
  if(mode==='地图'){
    const places=rows.flatMap(r=>{
      const m=r.note.tags?.match(/@(-?\d+(?:\.\d+)?)\s*[,，]\s*(-?\d+(?:\.\d+)?)/)
      return m&&Math.abs(+m[1])<=90&&Math.abs(+m[2])<=180?[{r,lat:+m[1],lon:+m[2]}]:[]
    })
    return <>
      <p>离线经纬度图 · 在表格的标签中填写 @纬度,经度，例如 @31.23,121.47。已定位 {places.length} 项。</p>
      <div className="geo-grid"><small>90°N</small><small>0°</small><small>90°S</small>
        {places.map(({r,lat,lon})=><button key={r.id} title={r.name} className={group===r.id?'active':''} onClick={()=>select(r.id)}
          style={{top:(90-lat)/1.8+'%',left:(180+lon)/3.6+'%'}}/>)}
      </div>
      {places.map(({r,lat,lon})=><div className="list-line" key={r.id}>{link(r)}<button className={group===r.id?'on':''} onClick={()=>select(r.id)}>{lat}°, {lon}°</button></div>)}
    </>
  }
  if(mode==='日历'){
    const year=month.getFullYear(),m=month.getMonth()
    const offset=(new Date(year,m,1).getDay()+6)%7
    const cells=Math.ceil((offset+new Date(year,m+1,0).getDate())/7)*7
    const byDay=new Map<string,Entry[]>()
    for(const r of rows){
      const k=day(date(r))
      if(!byDay.has(k))byDay.set(k,[])
      byDay.get(k)!.push(r)
    }
    return <>
      <div className="cal-head"><strong>{year} 年 {m+1} 月</strong> · 修改日期
        <button title="上月" onClick={()=>setMonth(new Date(year,m-1,1))}><ChevronLeft/></button>
        <button onClick={()=>setMonth(new Date())}>今天</button>
        <button title="下月" onClick={()=>setMonth(new Date(year,m+1,1))}><ChevronRight/></button>
      </div>
      <div className="cal-grid">{Array.from('一二三四五六日',d=><small key={d}>{d}</small>)}
        {Array.from({length:cells},(_,i)=>{
          const d=new Date(year,m,i+1-offset)
          return <div className={d.getMonth()!==m?'outside':day(d)===day(new Date())?'today':''} key={i}>
            <small>{d.getDate()}</small>{byDay.get(day(d))?.map(r=><div key={r.id}>{link(r)}</div>)}
          </div>
        })}
      </div>
    </>
  }
  if(mode==='图表'){
    const max=Math.max(1,...Array.from(groups.values(),v=>v.length))
    return <div className="base-chart"><h3>分组统计</h3>
      {[...groups].map(([k,items])=><button key={k} aria-pressed={group===k} onClick={()=>select(group===k?undefined:k)}>
        <span>{k}</span><i style={{width:items.length/max*100+'%'}}/>{items.length}
      </button>)}
      {group&&groups.get(group)?.map(r=><div key={r.id}>{link(r)}</div>)}
    </div>
  }
  if(mode==='管理面板')return <>
    <div className="stats">{[['页面',rows.filter(r=>!r.attachment).length],['收藏页面',rows.filter(r=>!r.attachment&&r.note.favorite).length],['附件',rows.filter(r=>r.attachment).length]].map(([k,n])=><div key={k}><small>{k}</small><strong>{n}</strong></div>)}</div>
    <h3>最近更新</h3>{recent.slice(0,10).map(r=><div className="list-line" key={r.id}>{link(r)}<small>{date(r).toLocaleString('zh-CN')}</small></div>)}
  </>
  return <div className={mode==='动态'?'feed':'timeline'}>{recent.map((r,i)=><div key={r.id}>
    {(!i||day(date(recent[i-1]))!==day(date(r)))&&<h3>{day(date(r))}</h3>}
    <div className="event"><small>{date(r).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})} · {r.note.folder}</small>
      {link(r)}{mode==='动态'&&<p>{summary(r)}</p>}
    </div>
  </div>)}</div>
}
