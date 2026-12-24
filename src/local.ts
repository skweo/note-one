import { invoke } from '@tauri-apps/api/core'

const unavailable='请双击 Note One.cmd 启动本地服务，再从打开的页面重试。'
const isTauri=typeof window!=='undefined' && '__TAURI_INTERNALS__' in window

export async function local(action:string,payload:unknown){
  if(isTauri){
    try{return await invoke('local_action',{action,payload})}
    catch(error){throw Error(error instanceof Error?error.message:String(error))}
  }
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

export async function mcp(payload:unknown){
  if(isTauri)return invoke('mcp_bridge',{payload})
  const res=await fetch('/local/mcp',{method:'POST',headers:{'Content-Type':'application/json','X-Note-One':'desktop'},body:JSON.stringify(payload)})
  if(!res.ok)throw Error('local MCP bridge unavailable')
  return res.json()
}
