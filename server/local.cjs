const fs=require('node:fs/promises')
const {statSync}=require('node:fs')
const path=require('node:path')
const os=require('node:os')
const {execFile}=require('node:child_process')
const {randomUUID}=require('node:crypto')

const execute=require('node:util').promisify(execFile)
// Keep paths out of PowerShell source, including quotes and special characters.
async function windowsFolder(folder){
  const script=[
    "$ErrorActionPreference='Stop'",
    '[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)',
    '$shell=New-Object -ComObject Shell.Application',
    '$target=$env:NOTE_ONE_FOLDER',
    'if(!$target){',
    "  $choice=$shell.BrowseForFolder(0,'选择 Sailpad 工作区',0x51,17)",
    '  if($choice){[Console]::Write($choice.Self.Path)}',
    '  exit 0',
    '}',
    '$shell.Open($target)',
    'for($i=0;$i -lt 30;$i++){',
    '  Start-Sleep -Milliseconds 150',
    '  foreach($window in $shell.Windows()){',
    '    try { $location=$window.Document.Folder.Self.Path } catch {continue}',
    '    if($location -and $location.TrimEnd([char]92) -eq $target.TrimEnd([char]92)){',
    '      $window.Visible=$true',
    '      exit 0',
    '    }',
    '  }',
    '}',
    'exit 2'
  ].join('\n')
  const exe=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe')
  const {stdout}=await execute(exe,['-NoProfile','-NonInteractive','-STA','-Command',script],
    {windowsHide:true,env:{...process.env,NOTE_ONE_FOLDER:folder||''},timeout:folder?10000:180000})
  return stdout.trim()
}

async function launch(folder){
  if(process.platform==='win32')return windowsFolder(folder)
  await execute(process.platform==='darwin'?'open':'xdg-open',[folder],{timeout:10000})
}

function defaultBackupDirectory(home=os.homedir()){
  const legacy=path.join(home,'Note One','Backups')
  try{if(statSync(legacy).isDirectory())return legacy}
  catch(error){if(error.code!=='ENOENT'&&error.code!=='ENOTDIR')return legacy}
  const previous=path.join(home,'页舟','Backups')
  try{if(statSync(previous).isDirectory())return previous}
  catch(error){if(error.code!=='ENOENT'&&error.code!=='ENOTDIR')return previous}
  const previousBrand=path.join(home,'PageSail','Backups')
  try{if(statSync(previousBrand).isDirectory())return previousBrand}
  catch(error){if(error.code!=='ENOENT'&&error.code!=='ENOTDIR')return previousBrand}
  return path.join(home,'Sailpad','Backups')
}

function localAPI({address,directory=defaultBackupDirectory(),open=launch,
  pick=process.platform==='win32'?()=>windowsFolder():null}={}){
  let mcpState=null
  const mcpCommands=[]
  function isLocalAbsolute(value){
    return typeof value==='string'&&path.isAbsolute(value)&&!/^[\\/]{2}|[\x00-\x1f"]/.test(value)&&
      (process.platform!=='win32'||/^[a-z]:[\\/]/i.test(value))
  }
  async function backupDirectory(value){
    const target=value===undefined||value===''?directory:value
    if(!isLocalAbsolute(target)){const error=Error('invalid backup path');error.code='EINVAL';throw error}
    if(target===directory)await fs.mkdir(target,{recursive:true})
    const real=await fs.realpath(target)
    if(!(await fs.stat(real)).isDirectory()){const error=Error('backup path is not a directory');error.code='ENOTDIR';throw error}
    return real
  }
  return async (req,res,next)=>{
    if(!req.url.startsWith('/local/'))return next()
    const reply=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value))}
    const port=address?new URL(address).port:req.socket.localPort
    const host=req.headers.host
    if(req.method!=='POST'||!['127.0.0.1:'+port,'localhost:'+port].includes(host)||req.headers.origin!=='http://'+host||
      req.headers['content-type']?.split(';')[0].trim()!=='application/json'||req.headers['x-note-one']!=='desktop')return reply(403,{})
    const backup=req.url==='/local/backup'
    if(req.url==='/local/backup-directory')return reply(200,{path:directory})
    const mcp=req.url==='/local/mcp'
    if(!backup&&!mcp&&req.url!=='/local/open')return reply(404,{})
    try{
      const chunks=[]
      let size=0
      for await(const chunk of req){
        size+=chunk.length
        if(size>((backup||mcp)?128*1024*1024:8192))return reply(413,{})
        chunks.push(chunk)
      }
      const bytes=Buffer.concat(chunks)
      const input=JSON.parse(bytes.toString())
      if(mcp){
        if(input?.kind==='state'){
          if(input.format!=='note-one/1'||!Array.isArray(input.notes))return reply(400,{})
          mcpState={format:'note-one/1',notes:input.notes}
          return reply(200,{ok:true})
        }
        if(input?.kind==='read'){
          if(!mcpState)return reply(404,{error:'no-state'})
          return reply(200,mcpState)
        }
        if(input?.kind==='command'){
          if(typeof input.op!=='string'||!input.op||!input.args||typeof input.args!=='object'||Array.isArray(input.args))return reply(400,{})
          const id=randomUUID()
          mcpCommands.push({id,op:input.op,args:input.args})
          return reply(202,{id})
        }
        if(input?.kind==='poll')return reply(200,{commands:mcpCommands.splice(0)})
        return reply(400,{})
      }
      if(backup){
        if(input?.format!=='note-one/1'||!Array.isArray(input.notes))return reply(400,{})
        const target=await backupDirectory(input.directory)
        const backupBytes=Buffer.from(JSON.stringify({format:'note-one/1',notes:input.notes}))
        const name='Sailpad-'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomUUID().slice(0,8)+'.json'
        await fs.writeFile(path.join(target,name),backupBytes,{flag:'wx',mode:0o600})
        return reply(201,{name})
      }
      let target=directory
      if(input.kind==='project')target=path.resolve(__dirname,'..')
      else if(input.kind==='custom'||input.kind==='pick'){
        if(input.kind==='pick'){
          if(!pick)return reply(501,{})
          target=await pick()
          if(!target)return reply(200,{cancelled:true})
        }else target=input.path
        if(typeof target!=='string'||!path.isAbsolute(target)||/^[\\/]{2}|[\x00-\x1f"]/.test(target)||
          (process.platform==='win32'&&!/^[a-z]:[\\/]/i.test(target)))return reply(400,{})
        target=await fs.realpath(target)
        if(process.platform==='win32'&&!/^[a-z]:[\\/]/i.test(target))return reply(400,{})
      }else if(input.kind==='backups')target=await backupDirectory(input.directory)
      else return reply(400,{})
      if(!(await fs.stat(target)).isDirectory())return reply(400,{})
      try{await open(target)}
      catch{return reply(502,{error:'open',path:target})}
      return reply(200,{ok:true,path:target})
    }catch(e){return reply(400,{error:e.code==='ENOENT'?'missing':e.code==='EACCES'?'denied':'invalid'})}
  }
}
module.exports={localAPI,defaultBackupDirectory}
