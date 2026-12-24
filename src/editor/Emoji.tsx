import {useEffect,useMemo,useRef,useState} from 'react'
import {GenericPopover,useBlockNoteEditor,useExtension,useExtensionState} from '@blocknote/react'
import {SuggestionMenu} from '@blocknote/core/extensions'
import type {FrimousseEmoji} from '@blocknote/core/emoji-data'
import {autoPlacement,offset,shift,size} from '@floating-ui/react'
import {Clock3,Smile,Hand,Leaf,Carrot,Volleyball,Plane,Lightbulb,CircleCheck,Flag} from 'lucide-react'

const categories=[
  {id:-1,label:'最近使用',icon:Clock3},{id:0,label:'笑脸与情感',icon:Smile},
  {id:1,label:'人物与手势',icon:Hand},{id:3,label:'动物与自然',icon:Leaf},
  {id:4,label:'食物与饮料',icon:Carrot},{id:6,label:'运动与活动',icon:Volleyball},
  {id:5,label:'旅行与地点',icon:Plane},{id:7,label:'物品',icon:Lightbulb},
  {id:8,label:'符号',icon:CircleCheck},{id:9,label:'旗帜',icon:Flag}
]
const tones=['none','light','medium-light','medium','medium-dark','dark'] as const
const columns=10
const middleware=[offset(8),autoPlacement({allowedPlacements:['bottom-start','top-start'],padding:10}),shift({padding:10}),
  size({padding:10,apply({elements,availableHeight}){
    elements.floating.style.maxHeight=Math.max(0,availableHeight)+'px'
  }})]

function recent():string[]{
  try{
    const values=JSON.parse(localStorage.getItem('emoji-recent')||'[]')
    return Array.isArray(values)?values.filter(v=>typeof v==='string').slice(0,40):[]
  }catch{return []}
}

// Some desktop emoji fonts do not yet contain the latest Unicode additions.
function supported(items:FrimousseEmoji[]){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=24
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  if(!ctx)return items
  ctx.font='18px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'
  const versions=new Map<number,boolean>()
  return items.filter(item=>{
    if(item.version<=12)return true
    if(!versions.has(item.version)){
      ctx.clearRect(0,0,24,24)
      ctx.fillText(item.emoji,0,19)
      const pixels=ctx.getImageData(0,0,24,24).data
      versions.set(item.version,pixels.some((v,i)=>i%4===0&&v!==pixels[i+1]))
    }
    return versions.get(item.version)
  })
}

function Grid({query}:{query:string}){
  const editor=useBlockNoteEditor()
  const menu=useExtension(SuggestionMenu)
  const [data,setData]=useState<FrimousseEmoji[]>()
  const [failed,setFailed]=useState(false)
  const [history]=useState(recent)
  const [tone,setTone]=useState(()=>Math.max(0,tones.findIndex(t=>t===localStorage.getItem('emoji-tone'))))
  const [category,setCategory]=useState(0)
  const [browsingQuery,setBrowsingQuery]=useState<string>()
  const [index,setIndex]=useState(0)
  const list=useRef<HTMLDivElement>(null)
  const search=query===browsingQuery?'':query.trim().toLowerCase()
  useEffect(()=>{setBrowsingQuery(undefined)},[query])
  useEffect(()=>{
    let alive=true
    import('@blocknote/core/emoji-data').then(m=>m.loadFrimousseData('zh')).then(d=>{
      if(alive)setData(supported(d.emojis))
    }).catch(()=>{if(alive)setFailed(true)})
    return ()=>{alive=false}
  },[])
  const showing=useMemo(()=>{
    if(!data)return []
    if(search)return data.filter(item=>[item.emoji,item.label,...item.tags].some(t=>t.toLowerCase().includes(search)))
    if(category===-1)return history.flatMap(char=>data.find(e=>e.emoji===char)??[])
    return data.filter(item=>item.category===category)
  },[category,data,history,search])
  const skin=tones[tone]
  function glyph(item:FrimousseEmoji){
    return skin==='none'?item.emoji:item.skins?.[skin]??item.emoji
  }
  function insert(item:FrimousseEmoji){
    menu.clearQuery()
    menu.closeMenu()
    editor.insertInlineContent(glyph(item)+' ')
    editor.focus()
    localStorage.setItem('emoji-recent',JSON.stringify([item.emoji,...history.filter(c=>c!==item.emoji)].slice(0,40)))
  }
  useEffect(()=>{
    setIndex(0)
    if(list.current)list.current.scrollTop=0
  },[showing])
  useEffect(()=>{
    list.current?.children[index]?.scrollIntoView({block:'nearest'})
  },[index])
  useEffect(()=>{
    const dom=editor.prosemirrorView.dom
    const keys:Record<string,number>={ArrowLeft:-1,ArrowRight:1,ArrowUp:-columns,ArrowDown:columns}
    function handle(e:KeyboardEvent){
      if(e.isComposing||e.keyCode===229)return
      if(e.key==='Escape'){menu.closeMenu();return}
      if(e.key==='Enter'&&showing[index])insert(showing[index])
      else if(Object.hasOwn(keys,e.key)&&showing.length)setIndex(i=>Math.max(0,Math.min(showing.length-1,i+keys[e.key])))
      else return
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    dom.addEventListener('keydown',handle,true)
    return ()=>dom.removeEventListener('keydown',handle,true)
  })
  useEffect(()=>{
    if(data&&search&&!showing.length)menu.closeMenu()
  },[data,search,showing,menu])
  return <div className="emoji-panel" role="dialog" aria-label="插入表情">
    <div className="emoji-caption">
      <strong>{search?'搜索结果':categories.find(c=>c.id===category)?.label}</strong>
      <span>{showing[index]?.label}</span>
      <button title="切换肤色" aria-label="切换肤色" onClick={()=>{
        const next=(tone+1)%tones.length
        setTone(next)
        localStorage.setItem('emoji-tone',tones[next])
      }}>{['👋','👋🏻','👋🏼','👋🏽','👋🏾','👋🏿'][tone]}</button>
    </div>
    <div className="emoji-list" ref={list} style={{gridTemplateColumns:'repeat('+columns+',1fr)'}}>
      {showing.map((item,i)=><button key={item.emoji} title={item.label} aria-label={item.label}
        className={i===index?'selected':''} onClick={()=>insert(item)}>{glyph(item)}</button>)}
      {!showing.length&&<div>{failed?'表情加载失败':!data?'加载中…':category===-1?'使用过的表情会出现在这里':'未找到表情'}</div>}
    </div>
    <div className="emoji-quick" role="toolbar" aria-label="表情分类">
      {categories.map(({id,label,icon:Icon})=><button key={id} title={label} aria-label={label}
        aria-pressed={!search&&id===category} onClick={()=>{
          setBrowsingQuery(query)
          setCategory(id)
          setIndex(0)
          if(list.current)list.current.scrollTop=0
        }}><Icon size={18}/></button>)}
    </div>
  </div>
}

export function EmojiMenu(){
  const editor=useBlockNoteEditor()
  const menu=useExtension(SuggestionMenu)
  const state=useExtensionState(SuggestionMenu)
  useEffect(()=>{
    menu.addSuggestionMenu({triggerCharacter:':',shouldOpen:tr=>tr.selection.$from.parent.type.name!=='codeBlock'})
    return ()=>menu.removeSuggestionMenu(':')
  },[menu])
  const pos=state?.referencePos
  const reference=useMemo(()=>({
    element:editor.domElement?.firstElementChild??undefined,
    getBoundingClientRect:()=>editor.domElement?.querySelector('.bn-suggestion-decorator')?.getBoundingClientRect()??pos??new DOMRect()
  }),[editor,pos])
  if(!state?.show||state.triggerCharacter!==':'||
    (!state.ignoreQueryLength&&(state.query.length<2||state.query.startsWith(' '))))return null
  return <GenericPopover reference={reference}
    useFloatingOptions={{open:true,placement:'bottom-start',middleware,onOpenChange:open=>{if(!open)menu.closeMenu()}}}
    focusManagerProps={{disabled:true}} elementProps={{style:{zIndex:80},onMouseDownCapture:e=>e.preventDefault()}}>
    <Grid query={state.query}/>
  </GenericPopover>
}
