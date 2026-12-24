import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import type {PointerEvent as ReactPointerEvent} from 'react'
import './sidebar.css'

const storageKey='note-one.sidebar.width'
const minimum=220
const maximum=()=>Math.max(minimum,Math.min(560,Math.floor(window.innerWidth*0.45)))
const clamp=(width:number)=>Math.max(minimum,Math.min(maximum(),Math.round(width)))

type Drag={id:number,x:number,y:number,start:number,moved:boolean}

export function SidebarResize({collapse}:{collapse:()=>void}){
  const handle=useRef<HTMLDivElement>(null)
  const drag=useRef<Drag|null>(null)
  const [width,setWidth]=useState(0)
  const [max,setMax]=useState(maximum)
  const [hintY,setHintY]=useState(60)
  useLayoutEffect(()=>{
    const app=handle.current!.closest<HTMLElement>('.app')!
    const sidebar=app.querySelector<HTMLElement>('.sidebar')!
    try{
      const saved=Number(localStorage.getItem(storageKey))
      if(Number.isFinite(saved)&&saved>=minimum)app.style.setProperty('--preferred-side',saved+'px')
    }catch{}
    const sync=()=>{
      setWidth(Math.round(sidebar.getBoundingClientRect().width))
      setMax(maximum())
    }
    sync()
    const observer=new ResizeObserver(sync)
    observer.observe(sidebar)
    window.addEventListener('resize',sync)
    return ()=>{
      observer.disconnect()
      window.removeEventListener('resize',sync)
      app.classList.remove('resizing-side')
    }
  },[])
  function resize(value:number,save=false){
    const px=clamp(value)
    handle.current!.closest<HTMLElement>('.app')!.style.setProperty('--preferred-side',px+'px')
    if(save)try{localStorage.setItem(storageKey,String(px))}catch{}
  }
  function cancel(){
    const d=drag.current
    if(!d)return
    drag.current=null
    if(d.moved)resize(d.start)
    handle.current?.closest('.app')?.classList.remove('resizing-side')
    if(handle.current?.hasPointerCapture(d.id))handle.current.releasePointerCapture(d.id)
  }
  useEffect(()=>{
    window.addEventListener('blur',cancel)
    return ()=>window.removeEventListener('blur',cancel)
  },[])
  function move(e:ReactPointerEvent<HTMLDivElement>){
    const d=drag.current
    if(!d){
      setHintY(Math.max(40,Math.min(window.innerHeight-40,e.clientY)))
      return
    }
    if(d.id!==e.pointerId)return
    if(!d.moved&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<4)return
    d.moved=true
    e.currentTarget.closest('.app')!.classList.add('resizing-side')
    resize(d.start+e.clientX-d.x)
  }
  return <div ref={handle} role="separator" aria-orientation="vertical" aria-label="调整左侧栏宽度"
    aria-valuemin={minimum} aria-valuemax={max} aria-valuenow={Math.min(max,Math.max(minimum,width))}
    aria-valuetext={width+' 像素'} tabIndex={0} className="side-resize"
    onPointerDown={e=>{
      if(!e.isPrimary||e.button!==0||drag.current)return
      e.preventDefault()
      e.currentTarget.setPointerCapture(e.pointerId)
      const start=e.currentTarget.previousElementSibling!.getBoundingClientRect().width
      drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,start,moved:false}
    }}
    onPointerMove={move}
    onPointerUp={e=>{
      const d=drag.current
      if(!d||d.id!==e.pointerId)return
      move(e)
      drag.current=null
      if(d.moved)resize(d.start+e.clientX-d.x,true)
      e.currentTarget.closest('.app')!.classList.remove('resizing-side')
      if(!d.moved)collapse()
    }}
    onLostPointerCapture={cancel} onPointerCancel={cancel}
    onKeyDown={e=>{
      const step=e.shiftKey?32:8
      if(e.key==='Enter'||e.key===' '){e.preventDefault();collapse();return}
      if(e.key==='Home')resize(minimum,true)
      else if(e.key==='End')resize(max,true)
      else if(e.key==='ArrowLeft')resize(width-step,true)
      else if(e.key==='ArrowRight')resize(width+step,true)
      else return
      e.preventDefault()
    }}>
    <div className="side-hint" aria-hidden="true" style={{top:hintY}}>
      <div><b>关闭</b> 点击或 Ctrl+\</div>
      <div><b>调整大小</b> 拖动</div>
    </div>
  </div>
}
