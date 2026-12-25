import type {Note} from './storage'

export const prefix='#note-'
export type Anchor={block?:number,node?:string}
export type Passage=Anchor & {text:string,level?:number,links:string[]}
export type Page={note:Note,title:string,kind:string,parts:Passage[]}
export type Hit={page:Page,part?:Passage,score:number}

export function wikiLinkBlock(noteId:string,title:string){
  return {type:'paragraph',content:[{type:'link',href:prefix+noteId,content:[{type:'text',text:'[['+title+']]'}]}]}
}

export function remapLinks(value:unknown,ids:Map<string,string>){
  if(!value||typeof value!=='object')return
  const obj=value as Record<string,unknown>
  if(obj.type==='link'&&typeof obj.href==='string'&&obj.href.startsWith(prefix)){
    const id=ids.get(obj.href.slice(prefix.length))
    if(id)obj.href=prefix+id
  }
  for(const item of Object.values(obj))remapLinks(item,ids)
}

function inline(value:unknown,links:string[]):string{
  if(typeof value==='string')return value
  if(Array.isArray(value))return value.map(item=>inline(item,links)).join('')
  if(!value||typeof value!=='object')return ''
  const {type,text,href,content,rows,cells}=value as Record<string,unknown>
  if(type==='link'&&typeof href==='string'&&href.startsWith(prefix))links.push(href.slice(prefix.length))
  if(Array.isArray(rows)||Array.isArray(cells))return ((rows||cells) as unknown[]).map(item=>inline(item,links)).join(' ')
  return inline(text??content,links)
}

const cache=new WeakMap<Note,Passage[]>()
export function passages(note:Note){
  const cached=cache.get(note)
  if(cached)return cached
  const parts:Passage[]=[]
  function visit(blocks:Note['body']){
    for(const b of blocks){
      const links:string[]=[]
      const media=b.props as {name?:string,caption?:string}|undefined
      const text=inline(b.content,links)||[media?.name,media?.caption].filter(Boolean).join(' ')
      parts.push({text,links,block:parts.length,level:b.type==='heading'?Number(b.props?.level||1):undefined})
      if(b.children)visit(b.children)
    }
  }
  if(note.board){
    for(const {id,data} of note.board.nodes)parts.push({node:id,text:data.text,links:data.noteId?[data.noteId]:[]})
  }else if(note.base){
    for(const v of note.base.views||[])parts.push({text:v.name+' '+v.mode,links:[]})
  }else visit(note.body)
  cache.set(note,parts)
  return parts
}

export function search(pages:Page[],query:string,kind=''):Hit[]{
  const words=query.toLowerCase().trim().split(/\s+/).filter(Boolean)
  const hits:Hit[]=[]
  const titles=new Map(pages.map(p=>[p.note.id,p.title]))
  for(const page of pages){
    if(kind&&kind!==page.kind)continue
    const {title,note,parts}=page
    const meta=[title,note.folder,note.tags,page.kind].join(' ').toLowerCase()
    const missing=words.filter(w=>!meta.includes(w))
    if(!words.length){hits.push({page,score:0});continue}
    const texts=parts.map(p=>[p.text,...p.links.map(id=>titles.get(id))].join(' ').toLowerCase())
    const across=missing.filter(w=>!texts.some(t=>t.includes(w)))
    let boundary=-1
    if(across.length){
      const combined=parts.map(p=>p.text.toLowerCase()).join('')
      if(!across.every(w=>combined.includes(w)))continue
      let offset=combined.indexOf(across[0])
      boundary=parts.findIndex(p=>(offset-=p.text.length)<0)
    }
    const score=words.length?words.filter(w=>title.toLowerCase().includes(w)).length*4+
      Number(title.toLowerCase()===query.trim().toLowerCase())*8:0
    const matching=parts.filter((_,i)=>i===boundary||(missing.length?missing:words).some(w=>texts[i].includes(w)))
    if(!matching.length)hits.push({page,score})
    else for(const part of matching)hits.push({page,part,score:score+1})
  }
  return hits.sort((a,b)=>b.score-a.score||b.page.note.updated-a.page.note.updated)
}
