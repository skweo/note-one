import {useState} from 'react'
import {FolderOpen,FolderPlus,Archive,CodeXml,X} from 'lucide-react'
import type { Note } from './storage'

async function local(action:string,payload:unknown){
  const res=await fetch('/local/'+action,{method:'POST',headers:{'Content-Type':'application/json','X-Note-One':'desktop'},body:JSON.stringify(payload)})
  if(res.status===413)throw Error('备份超过 128 MB，请使用「备份与导入」下载。')
  if(!res.ok)throw Error(res.status===400?'请检查文件夹路径和读写权限。':'请重新启动 Note One 本地服务。')
  return res.json()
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
        await local('open',{kind,path})
        if(path&&!paths.includes(path)){pin([...paths,path]);setInput('')}
        setMessage('已请求系统打开文件夹')
      }
    }catch(e){setMessage(e instanceof Error?e.message:'打开失败')}
    finally{setBusy(false)}
  }
  return <div className="places">
    <button disabled={busy} onClick={()=>perform('backups')}><FolderOpen/>打开备份文件夹</button>
    <button disabled={busy} onClick={()=>perform('save')}><Archive/>将全部笔记备份到此文件夹</button>
    <button disabled={busy} onClick={()=>perform('project')}><CodeXml/>打开项目文件夹</button>
    <p>笔记自动保存在浏览器中。手动备份会在用户主目录下的 Note One / Backups 中新建 JSON 文件。</p>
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
