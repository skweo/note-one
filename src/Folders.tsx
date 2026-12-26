import {useEffect,useState} from 'react'
import {FolderOpen,FolderPlus,Archive,CodeXml,X} from 'lucide-react'
import type { Note } from './storage'
import {local} from './local'

function readPinnedPaths(){
  try{
    const value=JSON.parse(localStorage.getItem('pinnedPaths')||'[]')
    return Array.isArray(value)?[...new Set(value.filter((item):item is string=>typeof item==='string'&&Boolean(item.trim())))]:[]
  }catch{return []}
}

export function Folders({notes}:{notes:Note[]}){
  const [paths,setPaths]=useState<string[]>(readPinnedPaths)
  const [autoBackupEnabled,setAutoBackupEnabled]=useState(()=>localStorage.getItem('autoBackupEnabled')!=='false')
  const [autoBackupPath,setAutoBackupPath]=useState(()=>localStorage.getItem('autoBackupPath')||'')
  const [defaultPath,setDefaultPath]=useState('')
  useEffect(()=>{
    if(!autoBackupPath)local('backup-directory',{}).then(data=>setDefaultPath(data.path)).catch(()=>setDefaultPath(''))
  },[autoBackupPath])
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
        const data=await local('backup',{format:'note-one/1',notes,directory:autoBackupPath||undefined})
        setMessage('已写入备份目录 · '+data.name)
      }else{
        if(kind==='pick')setMessage('请在系统窗口中选择文件夹…')
        const result=await local('open',kind==='backups'?{kind,directory:path}:{kind,path})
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
  async function chooseAutoBackup(){
    setBusy(true)
    setMessage('请在系统窗口中选择自动备份文件夹…')
    try{
      const result=await local('open',{kind:'pick'})
      if(result.cancelled){setMessage('已取消选择');return}
      const folder=result.path||''
      if(!folder)return
      localStorage.setItem('autoBackupPath',folder)
      setAutoBackupPath(folder)
      setMessage('自动备份目录已设为 '+folder)
    }catch(e){setMessage(e instanceof Error?e.message:'选择失败')}
    finally{setBusy(false)}
  }
  function resetAutoBackup(){
    localStorage.removeItem('autoBackupPath')
    setAutoBackupPath('')
    setMessage('已恢复默认备份目录')
  }
  return <div className="places">
    <div className="pref-row"><div>自动备份<p>修改停止约 1.8 秒后保存一份 JSON 副本</p></div>
      <button role="switch" aria-label="自动备份" aria-checked={autoBackupEnabled} onClick={()=>{
        const next=!autoBackupEnabled
        localStorage.setItem('autoBackupEnabled',String(next))
        setAutoBackupEnabled(next)
      }}><i/></button>
    </div>
    <p>当前目录：{autoBackupPath||defaultPath||'默认备份目录'}</p>
    <button disabled={busy} onClick={chooseAutoBackup}><FolderPlus/>选择自动备份文件夹</button>
    <button disabled={busy||!autoBackupPath} onClick={resetAutoBackup}><FolderOpen/>恢复默认目录</button>
    <button disabled={busy} onClick={()=>perform('backups',autoBackupPath||undefined)}><FolderOpen/>打开备份文件夹</button>
    <button disabled={busy} onClick={()=>perform('save')}><Archive/>将全部笔记备份到此文件夹</button>
    <button disabled={busy} onClick={()=>perform('project')}><CodeXml/>打开项目文件夹</button>
    <p>笔记自动保存在浏览器中。自动备份和手动备份都会使用当前目录，备份失败不会阻塞编辑。</p>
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
