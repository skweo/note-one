import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {mkdir, mkdtemp, readFile, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {defaults,indexEntries,project,viewsOf,validBase,makeView,saveViews} from '../src/base/model.ts'
import {tokens,formula,selectionFormula} from '../src/math/latex.ts'
import {defaultBackupDirectory,localAPI} from '../server/local.cjs'
import {parseCSV,decodeCSV,csvBody} from '../src/csv.ts'

test('CSV import preserves quoted cells, line breaks and leading zeros',()=>{
  const rows=parseCSV('\uFEFF编号,标题,备注\r\n001,"文本, A","一\r\n二"\r\n002,"双""引号"\r\n')
  assert.deepEqual(rows,[['编号','标题','备注'],['001','文本, A','一\n二'],['002','双"引号','']])
  assert.equal(csvBody(rows,false)[0].content.headerRows,0)
  assert.deepEqual(parseCSV('sep=;\na;b\n1;2'),[['a','b'],['1','2']])
  assert.equal(decodeCSV(Uint8Array.from([0xd6,0xd0,0xce,0xc4]).buffer),'中文')
  assert.throws(()=>parseCSV('a,b\n"broken'),/未闭合/)
  assert.throws(()=>parseCSV('a,b\n'.repeat(3001)),/3000/)
})

test('Base indexes nested media, groups and filters, excluding trash',()=>{
  const note={id:'n',title:'测试',tags:'力学',folder:'课程',body:[{children:[{type:'image',props:{name:'X',url:'data:image/png;base64,abc'}}]}]}
  const rows=indexEntries([note,{...note,id:'z',trash:true}])
  assert.equal(rows.length,2)
  const {groups}=project(rows,{...defaults,search:'力学',group:'类型'})
  assert.equal(groups.get('图片')[0].note,note)
  assert.equal(project(rows,{...defaults,kind:'笔记',favorite:true}).count,0)
})

test('LaTeX parses inline, display and escaped delimiters and keeps invalid source',()=>{
  const m=[...tokens(String.raw`价格 \$3 与 $x^2$ 和 $$\int_0^1 t\,dt$$，\(\pi\) 与 \[\sqrt{x}\]`)]
  assert.equal(m.length,4)
  assert.ok(m.every(t=>formula(t).includes('katex')))
  assert.match(formula(m[1]),/katex-display/)
  assert.equal(formula([...tokens('$\\notARealCommand$')][0]),null)
})

test('selection conversion keeps outer spaces, rejects invalid, multiline and already delimited input',()=>{
  const value=String.raw`\frac{a}{b}`
  const result=selectionFormula('  '+value+' ')
  assert.deepEqual(result,{offset:2,length:value.length,source:'$'+value+'$'})
  for(const bad of [' ','$x$','$$x$$','x\ny',String.raw`\(a+b\)`,String.raw`\frac{1}`]){
    assert.equal(selectionFormula(bad),null)
  }
})

test('new installations use Sailpad while existing backup folders stay in place',async t=>{
  const home=await mkdtemp(join(tmpdir(),'yezhou-'))
  t.after(()=>rm(home,{recursive:true,force:true}))
  assert.equal(defaultBackupDirectory(home),join(home,'Sailpad','Backups'))
  const previousBrand=join(home,'PageSail','Backups')
  await mkdir(previousBrand,{recursive:true})
  assert.equal(defaultBackupDirectory(home),previousBrand)
  const previous=join(home,'页舟','Backups')
  await mkdir(previous,{recursive:true})
  assert.equal(defaultBackupDirectory(home),previous)
  const legacy=join(home,'Note One','Backups')
  await mkdir(legacy,{recursive:true})
  assert.equal(defaultBackupDirectory(home),legacy)
})

test('local service opens the chosen directory and keeps backup files distinct',async t=>{
  const directory=await mkdtemp(join(tmpdir(),'note-one-'))
  const custom=await mkdtemp(join(tmpdir(),'note-one-custom-'))
  const opened=[]
  const server=createServer((req,res)=>api(req,res,()=>res.end()))
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(async()=>{server.close();await rm(directory,{recursive:true,force:true});await rm(custom,{recursive:true,force:true})})
  const address='http://127.0.0.1:'+server.address().port
  let picked=directory
  const api=localAPI({address,directory,pick:()=>picked,open:p=>opened.push(p)})
  const post=(action,payload,origin=address)=>fetch(address+'/local/'+action,{method:'POST',headers:{'content-type':'application/json','x-note-one':'desktop',origin},body:JSON.stringify(payload)})
  const backup={format:'note-one/1',notes:[{title:'测试'}]}
  assert.deepEqual(await (await post('backup-directory',{})).json(),{path:directory})
  const files=await Promise.all([1,2].map(async()=> (await (await post('backup',backup)).json()).name))
  assert.match(files[0],/^Sailpad-.*\.json$/)
  assert.notEqual(files[0],files[1])
  assert.deepEqual(JSON.parse(await readFile(join(directory,files[0]),'utf8')),backup)
  const customFile=await (await post('backup',{...backup,directory:custom})).json()
  assert.deepEqual(JSON.parse(await readFile(join(custom,customFile.name),'utf8')),backup)
  assert.equal((await post('backup',{...backup,directory:'\\\\server\\share'})).status,400)
  assert.equal((await post('open',{kind:'backups'})).status,200)
  assert.deepEqual(opened,[directory])
  assert.equal((await post('open',{kind:'backups',directory:custom})).status,200)
  assert.deepEqual(opened,[directory,custom])
  assert.equal((await post('open',{kind:'custom',path:join(directory,files[0])})).status,400)
  assert.equal((await post('open',{kind:'backups'},'https://example.org')).status,403)
  assert.equal(opened.length,2)
  const chosen=await post('open',{kind:'pick'})
  assert.equal((await chosen.json()).path,opened[2])
  picked=''
  assert.deepEqual(await (await post('open',{kind:'pick'})).json(),{cancelled:true})
  assert.equal(opened.length,3)
  assert.equal((await post('mcp',{kind:'state',format:'note-one/1',notes:backup.notes})).status,200)
  assert.deepEqual(await (await post('mcp',{kind:'read'})).json(),{format:'note-one/1',notes:backup.notes})
  const command=await (await post('mcp',{kind:'command',op:'append_block',args:{id:'n',content:'x'}})).json()
  assert.equal(typeof command.id,'string')
  assert.deepEqual((await (await post('mcp',{kind:'poll'})).json()).commands[0],{id:command.id,op:'append_block',args:{id:'n',content:'x'}})
  assert.deepEqual((await (await post('mcp',{kind:'poll'})).json()).commands,[])
})

test('Base preserves legacy filters and independent views through a JSON round trip',()=>{
  const old={...defaults,mode:'卡片',search:'课程',visible:['标签']}
  assert.ok(validBase(old))
  const [first]=viewsOf(old)
  const second={...makeView(),mode:'看板',source:'仅附件',lanes:['待整理']}
  const c=JSON.parse(JSON.stringify(saveViews([first,second],second.id)))
  assert.ok(validBase(c))
  assert.equal(c.active,second.id)
  assert.deepEqual(viewsOf(c)[0].visible,['标签'])
  assert.equal(saveViews(viewsOf(c),first.id).search,'课程')
  const rows=indexEntries([{title:'课程',id:'a',body:[{type:'file',props:{url:'file'}}]}])
  assert.equal(project(rows,second).count,1)
  assert.equal(project(rows,second).groups.get('')[0].kind,'附件')
  assert.equal(validBase({...c,active:'missing'}),false)
  assert.equal(validBase({...c,views:[second,second]}),false)
  assert.equal(validBase({...c,views:[{...second,lanes:[1]}]}),false)
})
