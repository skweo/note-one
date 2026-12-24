import {useState} from 'react'
import {FolderOpen,FolderPlus,Archive,CodeXml,X} from 'lucide-react'
import type { Note } from './storage'

async function local(action:string,payload:unknown){
  const unavailable='请双击 Note One.cmd 启动本地服务，再从打开的页面重试。'
  const res=await fetch('/local/'+action,{method:'POST',headers:{'Content-Type':'application/json','X-Note-One':'desktop'},body:JSON.stringify(payload)})
    .catch(()=>{throw Error(unavailable)})
  if(res.status===413)throw Error('备份超过 128 MB，请使用「备份与导入」下载。')
  const data=await res.json().catch(()=>null)
  if(res.status===501)throw Error('当前系统请直接粘贴本地文件夹路径。')
  if(res.status===502)throw Error('未能确认文件夹已打开。可复制路径到资源管理器查看。'+(data?.path||''))
  if(data?.error==='missing')throw Error('找不到这个文件夹，请检查路径是否正确。')
  if(data?.error==='denied')throw Error('没有访问权限，请选择其他文件夹。')
  if(!res.ok||!data)throw Error(res.status===400?'请选择本机磁盘上已存在的文件夹。':unavailable)
  return data
}

export function Folders({notes}:{notes:Note[]}){
  const [paths,setPaths]=useState<string[]>(()=>JSON.parse(localStorage.getItem('pinnedPaths')||'[]'))
  const [input,setInput]=useState('')
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  function pin(next:string[]){
    localStorage.setItem('pinnedPaths',JSON.stringify(next))
    setPaths(next)
  }
  async function perform(kind:string,path?:string){
    setBusy(true)
    setMessage('')
    try{
      if(kind==='save'){
        const data=await local('backup',{format:'note-one/1',notes})
        setMessage('已写入备份目录 · '+data.name)
      }else{
        if(kind==='pick')setMessage('请在系统窗口中选择文件夹…')
        const result=await local('open',{kind,path})
        if(result.cancelled){setMessage('已取消选择');return}
        const folder=result.path||path
        if(folder&&(kind==='custom'||kind==='pick')){
          if(!paths.includes(folder))pin([...paths,folder])
          setInput('')
        }
        setMessage('已打开 '+(folder||'文件夹'))
      }
    }catch(e){setMessage(e instanceof Error?e.message:'打开失败')}
    finally{setBusy(false)}
  }
  return <div className="places">
    <button disabled={busy} onClick={()=>perform('backups')}><FolderOpen/>打开备份文件夹</button>
    <button disabled={busy} onClick={()=>perform('save')}><Archive/>将全部笔记备份到此文件夹</button>
    <button disabled={busy} onClick={()=>perform('project')}><CodeXml/>打开项目文件夹</button>
    <p>笔记自动保存在浏览器中。手动备份会在用户主目录下的 Note One / Backups 中新建 JSON 文件。</p>
    {/Win/i.test(navigator.platform)&&<button disabled={busy} onClick={()=>perform('pick')}><FolderPlus/>选择本地文件夹并固定</button>}
    {paths.map(p=><div className="place" key={p}>
      <button disabled={busy} onClick={()=>perform('custom',p)} title={p}><FolderOpen/><span>{p}</span></button>
      <button title="移除快捷方式" onClick={()=>pin(paths.filter(x=>x!==p))}><X/></button>
    </div>)}
    <form onSubmit={e=>{e.preventDefault();if(input.trim())perform('custom',input.trim().replace(/^"|"$/g,''))}}>
      <input aria-label="本地绝对路径" placeholder="粘贴常用文件夹的完整路径" value={input} onChange={e=>setInput(e.target.value)}/>
      <button className="new" disabled={busy||!input.trim()}><FolderPlus/>打开并固定</button>
    </form>
    <div role="status">{message}</div>
  </div>
}
