const fs=require('node:fs/promises')
const path=require('node:path')
const os=require('node:os')
const {execFile}=require('node:child_process')
const {randomUUID}=require('node:crypto')

function launch(folder){
  const command=process.platform==='win32'?'explorer.exe':process.platform==='darwin'?'open':'xdg-open'
  return new Promise((resolve,reject)=>{
    const child=execFile(command,[folder],{windowsHide:true},err=>{
      // Explorer also returns 1 after delegating to an existing window.
      if(err&&!(process.platform==='win32'&&err.code===1))reject(err)
      else resolve()
    })
    child.once('error',reject)
  })
}

function localAPI({address='http://127.0.0.1:5186',directory=path.join(os.homedir(),'Note One','Backups'),open=launch}={}){
  return async (req,res,next)=>{
    if(!req.url.startsWith('/local/'))return next()
    const reply=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value))}
    if(req.method!=='POST'||req.headers.host!==new URL(address).host||req.headers.origin!==address||
      req.headers['content-type']!=='application/json'||req.headers['x-note-one']!=='desktop')return reply(403,{})
    const backup=req.url==='/local/backup'
    if(!backup&&req.url!=='/local/open')return reply(404,{})
    try{
      const chunks=[]
      let size=0
      for await(const chunk of req){
        size+=chunk.length
        if(size>(backup?128*1024*1024:8192))return reply(413,{})
        chunks.push(chunk)
      }
      const bytes=Buffer.concat(chunks)
      const input=JSON.parse(bytes.toString())
      if(backup){
        if(input?.format!=='note-one/1'||!Array.isArray(input.notes))return reply(400,{})
        await fs.mkdir(directory,{recursive:true})
        const name='Note-One-'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomUUID().slice(0,8)+'.json'
        await fs.writeFile(path.join(directory,name),bytes,{flag:'wx',mode:0o600})
        return reply(201,{name})
      }
      let target=directory
      if(input.kind==='project')target=path.resolve(__dirname,'..')
      else if(input.kind==='custom'){
        target=input.path
        if(typeof target!=='string'||!path.isAbsolute(target)||/^[\\/]{2}|[\x00-\x1f"]/.test(target)||
          (process.platform==='win32'&&!/^[a-z]:[\\/]/i.test(target)))return reply(400,{})
        target=await fs.realpath(target)
        if(process.platform==='win32'&&!/^[a-z]:[\\/]/i.test(target))return reply(400,{})
      }else if(input.kind==='backups')await fs.mkdir(directory,{recursive:true})
      else return reply(400,{})
      if(!(await fs.stat(target)).isDirectory())return reply(400,{})
      await open(target)
      return reply(200,{ok:true})
    }catch{return reply(400,{})}
  }
}
module.exports={localAPI}
