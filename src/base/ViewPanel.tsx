import {useState} from 'react'
import {Table2,Columns3,List,LayoutGrid,CalendarDays,ChartGantt,ChartColumn,History,MapPin,PanelsTopLeft,Check,X,Copy,Trash2,Database} from 'lucide-react'
import {layouts,type View} from './model'
export const icons={表格:Table2,看板:Columns3,列表:List,画廊:LayoutGrid,卡片:LayoutGrid,日历:CalendarDays,时间轴:ChartGantt,图表:ChartColumn,动态:History,地图:MapPin,管理面板:PanelsTopLeft}
const descriptions={
  表格:'按行编辑页面和属性',看板:'按分组横向排列卡片',列表:'紧凑浏览页面和属性',画廊:'用卡片预览正文',日历:'按修改日期查看页面',时间轴:'按修改时间从近到远排列',图表:'对比分组数量',动态:'查看近期更新和摘要',地图:'根据标签中的纬度、经度定位',管理面板:'查看数量、收藏和最近更新'
}
type Props={initial:View,adding:boolean,folders:string[],close:()=>void,commit:(v:View,asNew:boolean)=>void,remove?:()=>void}
export function ViewPanel({initial,adding,folders,close,commit,remove}:Props){
  const [draft,set]=useState(initial)
  const [confirm,ask]=useState(false)
  const mode=draft.mode==='卡片'?'画廊':draft.mode
  const patch=(p:Partial<View>)=>set({...draft,...p})
  function apply(){
    commit({...draft,mode,name:draft.name.trim()||mode},adding)
  }
  return <div className="view-shade" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}>
    <div className="view-panel" role="dialog" aria-label={adding?'新建视图':'视图设置'} aria-modal="true">
      <div className="panel-head">{adding?'新建视图':'视图设置'}<button title="关闭视图设置" onClick={close}><X/></button></div>
      <input autoFocus aria-label="视图名称" placeholder="视图名称" value={draft.name} onChange={e=>patch({name:e.target.value})} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing)apply()}}/>
      <div className="layout-choices">{layouts.map(m=>{
        const Icon=icons[m]
        return <button key={m} aria-pressed={mode===m} title={descriptions[m]} onClick={()=>patch({mode:m,
          name:draft.name===mode?m:draft.name})}>
          <Icon/>{m}{m===mode&&<Check/>}
        </button>
      })}</div>
      <small>{descriptions[mode]}</small>
      <div className="view-options">
        <label>显示页面图标<input type="checkbox" role="switch" checked={draft.icons} onChange={e=>patch({icons:e.target.checked})}/></label>
        <label>直接编辑名称<input type="checkbox" role="switch" checked={draft.editable} onChange={e=>patch({editable:e.target.checked})}/></label>
        <label>页面打开方式<select value={draft.opening} onChange={e=>patch({opening:e.target.value as View['opening']})}>
          {['整页','侧边预览','居中预览'].map(x=><option key={x}>{x}</option>)}</select></label>
        {['看板','图表'].includes(mode)&&<label>分组依据<select value={draft.group==='无'?(mode==='看板'?'笔记本':'类型'):draft.group} onChange={e=>patch({group:e.target.value as View['group']})}>
          {['类型','笔记本','收藏'].map(x=><option key={x} value={x}>{x==='笔记本'?'项目':x}</option>)}</select></label>}
      </div>
      <div className="view-options">
        <label><span><Database/> 数据来源</span><select value={draft.source} onChange={e=>patch({source:e.target.value as View['source']})}>
          {['全部内容','仅页面','仅附件'].map(x=><option key={x}>{x}</option>)}</select></label>
        <label>所在项目<select value={draft.folder} onChange={e=>patch({folder:e.target.value})}><option value="">全部项目</option>
          {folders.map(x=><option key={x}>{x}</option>)}</select></label>
      </div>
      {!adding&&<div className="panel-actions">
        <button onClick={()=>commit({...draft,id:crypto.randomUUID(),name:(draft.name||mode)+' 副本'},true)}><Copy/>复制视图</button>
        {remove&&<button className="error" onClick={()=>confirm?remove():ask(true)}><Trash2/>{confirm?'确认删除视图':'删除视图'}</button>}
      </div>}
      <button className="new finish" onClick={apply}>完成</button>
    </div>
  </div>
}
