import type {ComponentName} from './graph'

const symbols:Record<ComponentName,React.ReactNode>={
  电阻:<path d="M0 32H27l6 -12 10 24 10 -24 10 24 10 -24 10 24 7 -12H120"/>,
  电容:<path d="M0 32H54M54 12V52M66 12V52M66 32H120"/>,
  电感:<path d="M0 32H20a10 13 0 0 1 20 0a10 13 0 0 1 20 0a10 13 0 0 1 20 0a10 13 0 0 1 20 0H120"/>,
  二极管:<path d="M0 32H46M46 15L74 32 46 49ZM74 15V49M74 32H120"/>,
  LED:<path d="M0 32H46M46 15L74 32 46 49ZM74 15V49M74 32H120M59 16L73 2h-6m6 0v6M76 17L90 3h-6m6 0v6"/>,
  开关:<><path d="M0 32H38M82 32H120M44 30L77 10"/><circle cx="41" cy="32" r="3"/><circle cx="79" cy="32" r="3"/></>,
  电池:<path d="M0 32H54M54 10V54M66 21V43M66 32H120M36 15H46M41 10V20M74 15H84"/>,
  电压源:<><circle cx="60" cy="32" r="22"/><path d="M0 32H38M82 32H120M45 32H55M50 27V37M65 32H75"/></>,
  接地:<path d="M60 0V30M38 30H82M46 38H74M54 46H66"/>,
  接点:<><path d="M0 32H120M60 0V64"/><circle cx="60" cy="32" r="12" fill="currentColor"/></>
}

export function Circuit({part,vertical}:{part:ComponentName,vertical?:boolean}){
  return <svg className="symbol" viewBox={vertical?'0 0 64 120':'0 0 120 64'} preserveAspectRatio="none" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinejoin="round" aria-label={part}>
    <g transform={vertical?'translate(64 0) rotate(90)':undefined}>{symbols[part]}</g>
  </svg>
}
