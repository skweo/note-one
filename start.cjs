const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const {execFile} = require('node:child_process')
const host = '127.0.0.1'
const port = 5186
const address = 'http://' + host + ':' + port
const root = path.join(__dirname, 'dist')
const mime = {'.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.html':'text/html; charset=utf-8','.woff2':'font/woff2','.json':'application/json'}
function open(){
  if(!process.argv.includes('--quiet'))execFile('explorer.exe',[address])
}
const local=require('./server/local.cjs').localAPI({address})
const server=http.createServer((req,res)=>local(req,res,()=>{
  function reject(){res.writeHead(404);res.end()}
  if(![host+':'+port,'localhost:'+port].includes(req.headers.host)||req.method!=='GET')return reject()
  if(req.url==='/status'){res.setHeader('Content-Type','text/plain; charset=utf-8');res.end('Sailpad');return}
  const url=req.url.split('?')[0]
  const file=path.resolve(root,url==='/'?'index.html':'.'+url)
  if(!file.startsWith(root+path.sep))return reject()
  fs.readFile(file,(err,data)=>{
    if(err)return reject()
    res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-cache'})
    res.end(data)
  })
}))
server.on('error',error=>{
  if(error.code!=='EADDRINUSE')throw error
  http.get(address+'/status',res=>{
    res.setEncoding('utf8')
    let body=''
    res.on('data',chunk=>body+=chunk)
    res.on('end',()=>{if(body==='Sailpad'||body==='Note One')open();else console.error('Port 5186 is busy.')})
  })
})
server.listen(port,host,()=>{console.log('Sailpad   '+address);open()})
