import {useRef,useState} from 'react'
import {FileSpreadsheet} from 'lucide-react'
import {parseCSV,decodeCSV,csvBody} from './csv'
import {createNote,type Note} from './storage'

export function ImportCSV({folder,save}:{folder:string,save:(note:Note)=>Promise<void>}){
  const file=useRef<HTMLInputElement>(null)
  const [preview,setPreview]=useState<{name:string,rows:string[][]}>()
  const [header,setHeader]=useState(true)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  async function read(f:File){
    setBusy(true)
    setError('')
    setPreview(undefined)
    try{
      if(f.size>5*1024*1024)throw Error('文件超过 5 MB，请拆分后再导入。')
      const rows=parseCSV(decodeCSV(await f.arrayBuffer()))
      setPreview({name:f.name.replace(/\.csv$/i,'')||'导入的表格',rows})
      setHeader(rows.length>1)
    }catch(e){setError(e instanceof TypeError?'无法识别编码，请另存为 UTF-8 CSV。':(e as Error).message)}
    finally{setBusy(false)}
  }
  return <div className="csv-import">
    <button disabled={busy} onClick={()=>file.current?.click()}><FileSpreadsheet/>{preview?'重新选择 CSV':'导入 CSV'}</button>
    <input type="file" aria-label="选择 CSV 文件" hidden ref={file} accept=".csv,text/csv" onChange={e=>{
      const f=e.target.files?.[0]
      e.target.value=''
      if(f)void read(f)
    }}/>
    {preview&&<>
      <p>{preview.name} · {preview.rows.length} 行 × {preview.rows[0].length} 列</p>
      <div className="csv-preview"><table><tbody>{preview.rows.slice(0,5).map((row,i)=>
        <tr key={i}>{row.map((cell,j)=>header&&i===0?<th key={j}>{cell}</th>:<td key={j}>{cell}</td>)}</tr>
      )}</tbody></table></div>
      <label><input type="checkbox" checked={header} onChange={e=>setHeader(e.target.checked)}/> 首行作为表头</label>
      <p>将在「{folder}」中新建一篇表格笔记。预览最多显示 5 行。</p>
      <button className="new" disabled={busy} onClick={async()=>{
        setBusy(true)
        try{await save(createNote(folder,preview.name,csvBody(preview.rows,header)))}
        catch{setError('导入失败，请检查浏览器剩余空间。');setBusy(false)}
      }}>确认导入</button>
    </>}
    {error&&<p role="alert">{error}</p>}
  </div>
}
