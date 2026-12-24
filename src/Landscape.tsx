import { memo } from 'react'

// Deterministic ridgelines keep the same view on every visit.
export const Landscape = memo(function Landscape(){
  let seed=313
  function rand(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
  function ridge(ys:number[],color:string,trees=0) {
    const step=1000/(ys.length-1)
    let d='M0 194', noise=0
    for(let i=0;i<1000;i+=2){
      const j=Math.floor(i/step)
      noise=noise*.88+(rand()-.5)*3
      const y=ys[j]+(ys[j+1]-ys[j])*(i/step-j)+noise
      d+='L'+i+' '+y.toFixed(1)
      if(trees && rand()>.32){
        const h=trees*(.1+rand()**3)
        d+='l1 -'+h.toFixed(1)+' 1 '+h.toFixed(1)
      }
    }
    return <path d={d+'L1000 194Z'} fill={color}/>
  }
  return <svg className="landscape" viewBox="0 0 1000 194" preserveAspectRatio="xMidYMid slice" aria-hidden>
    <defs>
      <linearGradient id="sky" x2=".75" y2=".4">
        <stop stopColor="#c9dfd8"/><stop offset="1" stopColor="#f8edd3"/>
      </linearGradient>
      <linearGradient id="water" x2=".15" y2="1">
        <stop stopColor="#e7ecdb"/><stop offset="1" stopColor="#91bcb1"/>
      </linearGradient>
      <filter id="paper"><feTurbulence baseFrequency=".58" numOctaves="3" stitchTiles="stitch"/></filter>
    </defs>
    <rect width="1000" height="194" fill="url(#sky)"/>
    <circle cx="691" cy="59" r="31" fill="#efae71"/>
    {ridge([75,51,63,45,68,50,66,74,63,81,54,74,65,101,88,71,74,49,70,33,44],'#c7d7c9')}
    {ridge([36,25,53,65,57,90,82,101,85,80,101,96,110,109,85,87,67,76,53,59,34],'#a2bfb3')}
    {ridge([45,60,78,91,72,85,100,105,121,117,112,125,118,106,111,97,92,79,85,56,51],'#719e94',5)}
    <rect y="124" width="1000" height="70" fill="url(#water)"/>
    {Array.from({length:104},(_,i)=><rect key={i} x={rand()*1000} y={125+rand()*70} width={rand()*64} height=".9" fill="#fffceb" opacity={rand()*.6}/>)}
    {ridge([66,83,104,114,150,215,240,250,141,125,85],'#44796e',12)}
    {ridge([93,122,144,180,201,265,260,236,207,165,136],'#27584e',23)}
    <g fill="#173f39">{[12,29,48,63,78,92,108,118,140,165,184,217,836,876,910,921,947,965,989].map(x=>{
      const h=(1-Math.min(x,1000-x)/260)*(60+rand()*72)
      return <path key={x} transform={`translate(${x} 194) scale(${h/100})`} d="M0 -100L-5 -77L-2 -79L-9 -62L-5 -65L-12 -48L-7 -50L-16 -32L-10 -34L-20 -11L-2 -15V0H2V-15L19 -10L10 -34L16 -31L7 -51L12 -47L5 -66L9 -63L2 -79L5 -77Z"/>
    })}</g>
    <path d="M570 48q5 -2 9 3q4 -6 10 -5m-53 17q4 -2 7 2q3 -5 8 -4m55 -28q4 -1 7 2q3 -4 7 -3" stroke="#37554a" fill="none" strokeWidth="1.6"/>
    <path fill="#fff9e7" d="M627 120v34h-17zM630 128v26h10z"/>
    <path fill="#305750" d="M606 156h38l-6 4h-27z"/>
    <rect width="1000" height="194" filter="url(#paper)" opacity=".105" style={{mixBlendMode:'multiply'}}/>
  </svg>
})
