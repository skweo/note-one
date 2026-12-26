import {useEffect,useRef,useState,type ReactNode} from 'react'
import {SlidersHorizontal,FolderOpen,Database,Keyboard,Search,X,PanelLeft} from 'lucide-react'

const options={
  theme:['跟随系统','浅色','深色'],
  contrast:['跟随系统','开启','关闭'],
  size:['小','标准','大'],
  width:['标准','宽屏'],
  motion:['跟随系统','减少动画'],
  sidebar:['标准','紧凑'],
  stamps:['显示','隐藏']
}
export type Preferences=Record<keyof typeof options,number>
export function usePreferences(){
  const [prefs,set]=useState<Preferences>(()=>{
    const theme=localStorage.getItem('theme')
    let saved
    try{saved=JSON.parse(localStorage.getItem('preferences')||'null')}catch{}
    return {...{size:1,width:0,motion:0,contrast:0,sidebar:0,stamps:0},...saved,theme:theme==='light'?1:theme==='dark'?2:0}
  })
  const [system,setSystem]=useState(()=>matchMedia('(prefers-color-scheme: dark)').matches)
  useEffect(()=>{
    const media=matchMedia('(prefers-color-scheme: dark)')
    const change=()=>setSystem(media.matches)
    media.addEventListener('change',change)
    return ()=>media.removeEventListener('change',change)
  },[])
  function update(key:keyof Preferences,value:number){
    const next={...prefs,[key]:value}
    localStorage.setItem('preferences',JSON.stringify(next))
    if(key==='theme')localStorage.setItem('theme',['system','light','dark'][value])
    set(next)
  }
  const theme=prefs.theme===2||(!prefs.theme&&system)?'dark':'light'
  const classes=[['small-text','','large-text'][prefs.size],prefs.width&&'wide',prefs.motion&&'reduce',
    prefs.sidebar&&'dense',prefs.stamps&&'no-stamps',['auto-contrast','contrast',''][prefs.contrast]].filter(Boolean).join(' ')
  return {prefs,theme,update,classes} as const
}
const pages=[
  {title:'偏好',icon:SlidersHorizontal,description:'调整外观和阅读体验',keywords:'外观 主题 配色 浅色 深色 高对比度 动画 字号 宽度 正文 编辑时间'},
  {title:'侧边栏',icon:PanelLeft,description:'设置笔记列表的显示方式',keywords:'紧凑 间距 列表 密度'},
  {title:'本地文件夹',icon:FolderOpen,description:'在系统文件管理器中打开常用目录',keywords:'路径 固定 本地 磁盘'},
  {title:'备份与导入',icon:Database,description:'保存笔记副本，或从文件中导入内容',keywords:'导出 JSON CSV 表格 恢复'},
  {title:'快捷键',icon:Keyboard,description:'写作和导航时可以使用这些快捷键',keywords:'键盘 搜索 新建 撤销'}
]
type Props={initial:string,close:()=>void,settings:ReturnType<typeof usePreferences>,folders:ReactNode,transfer:ReactNode}
export function PreferencesDialog({initial,settings,close,folders,transfer}:Props){
  const {prefs,update}=settings
  const [selected,select]=useState(initial==='设置'?'偏好':initial)
  const [search,setSearch]=useState('')
  const results=pages.filter(p=>(p.title+p.description+p.keywords).toLowerCase().includes(search.trim().toLowerCase()))
  const page=results.find(p=>p.title===selected)??results[0]
  const dialog=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const node=dialog.current!
    node.showModal()
    return ()=>node.close()
  },[])
  function row(key:keyof Preferences,name:string,info:string){
    return <div className="pref-row"><div>{name}<p>{info}</p></div>
      {key==='stamps'?<button role="switch" aria-label={name} aria-checked={!prefs.stamps} onClick={()=>update(key,1-prefs.stamps)}><i/></button>:
      <select aria-label={name} value={prefs[key]} onChange={e=>update(key,Number(e.target.value))}>
        {options[key].map((value,i)=><option key={value} value={i}>{value}</option>)}</select>}
    </div>
  }
  return <dialog ref={dialog} className="prefs" aria-label="设置" onCancel={close} onMouseDown={e=>{
    if(e.target===e.currentTarget)close()
  }}>
    <div className="pref-nav">
      <div className="pref-product"><img src="/mark.svg" width="26" height="26" alt=""/>Sailpad</div>
      <label><Search size={17}/><input autoFocus type="search" placeholder="搜索设置" aria-label="搜索设置" value={search} onChange={e=>setSearch(e.target.value)}/></label>
      {results.map(({title,icon:Icon},i)=><div key={title}>
        {(!search&&[0,2,4].includes(i))&&<small>{i===0?'个人设置':i===2?'工作空间':'帮助'}</small>}
        <button aria-current={page?.title===title?'page':undefined} onClick={()=>select(title)}><Icon/>{title}</button>
      </div>)}
    </div>
    <div className="pref-pane" key={page?.title}><div className="pref-content">
      <h1>{page?.title||'没有匹配的设置'}</h1>
      <p>{page?.description||'试试搜索「主题」「文件夹」或「CSV」。'}</p>
      {page?.title==='偏好'&&<>
        <h2>外观</h2>
        {row('theme','主题','选择此设备上的界面配色')}
        {row('contrast','高对比度','加深文字和边界的明暗差异')}
        {row('motion','过渡动画','控制菜单、侧边栏和画布的动态效果')}
        <h2>编辑与阅读</h2>
        {row('size','正文字号','调整笔记正文的文字大小')}
        {row('width','页面宽度','宽屏模式为表格和代码留出更多空间')}
        {row('stamps','显示编辑时间','在笔记标题下显示最近编辑时间')}
      </>}
      {page?.title==='侧边栏'&&<><h2>笔记列表</h2>{row('sidebar','列表间距','紧凑模式可以同时显示更多笔记')}</>}
      {page?.title==='本地文件夹'&&<><h2>目录与快捷方式</h2>{folders}</>}
      {page?.title==='备份与导入'&&<><h2>本机数据</h2>{transfer}</>}
      {page?.title==='快捷键'&&<><h2>常用操作</h2>{[['搜索笔记','Ctrl + K'],['新建笔记','Ctrl + Alt + N'],['打开设置','Ctrl + ,'],['撤销编辑','Ctrl + Z'],['插入区块','/'],['关闭设置','Esc']].map(([name,key])=>
        <div key={key} className="pref-row">{name}<kbd>{key}</kbd></div>)}</>}
    </div></div>
    <button className="pref-close" aria-label="关闭设置" onClick={close}><X/></button>
  </dialog>
}
