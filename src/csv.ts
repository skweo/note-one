import type {PartialBlock} from '@blocknote/core'

export function decodeCSV(bytes:ArrayBuffer){
  const start=new Uint8Array(bytes,0,Math.min(bytes.byteLength,2))
  if(start[0]===255&&start[1]===254)return new TextDecoder('utf-16le').decode(bytes)
  if(start[0]===254&&start[1]===255)return new TextDecoder('utf-16be').decode(bytes)
  try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
  catch{return new TextDecoder('gb18030',{fatal:true}).decode(bytes)}
}

export function parseCSV(input:string){
  let text=input.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')
  const hint=/^sep=([,;\t])\n/i.exec(text)
  if(hint)text=text.slice(hint[0].length)
  if(text.includes('\0'))throw Error('请选择文本格式的 CSV 文件。')
  const counts=new Map([[',',0],[';',0],['\t',0]])
  let quoted=false
  for(const c of text){
    if(c==='"')quoted=!quoted
    if(quoted)continue
    if(c==='\n')break
    if(counts.has(c))counts.set(c,counts.get(c)!+1)
  }
  const delimiter=hint?.[1]??[...counts].sort((a,b)=>b[1]-a[1])[0][0]
  const rows:string[][]=[]
  let row:string[]=[],field='',closed=false,width=0
  quoted=false
  for(let i=0;i<=text.length;i++){
    const c=text[i]??'\n'
    if(quoted){
      if(c!=='"')field+=c
      else if(text[i+1]==='"'){field+='"';i++}
      else{quoted=false;closed=true}
    }else if(c===delimiter||c==='\n'){
      if(c==='\n'&&!row.length&&!field&&!closed)continue
      row.push(field)
      if(row.length>100)throw Error('每张表最多支持 100 列，请拆分文件后再导入。')
      field=''
      closed=false
      if(c==='\n'){
        width=Math.max(width,row.length)
        rows.push(row)
        row=[]
        if(rows.length>3000||rows.length*width>20000)throw Error('每张表最多支持 3000 行、2 万个单元格，请拆分文件后再导入。')
      }
    }else if(closed){
      if(c!==' '&&c!=='\t')throw Error('第 '+(rows.length+1)+' 行的引号后有多余字符。')
    }else if(c==='"'&&!field)quoted=true
    else field+=c
  }
  if(quoted)throw Error('文件中有未闭合的双引号，请修正后重新导入。')
  if(!rows.length)throw Error('CSV 文件里没有可导入的数据。')
  return rows.map(cells=>cells.concat(Array(width-cells.length).fill('')))
}

export function csvBody(rows:string[][],header:boolean):PartialBlock[]{
  return [{type:'table',content:{type:'tableContent',headerRows:header?1:0,rows:rows.map(cells=>({cells}))}},{type:'paragraph'}]
}
