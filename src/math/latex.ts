import katex from 'katex'
export const tokens=(source:string)=>source.matchAll(/(?<!\\)\$\$([\s\S]+?)(?<!\\)\$\$|(?<![\\$])\$(?![\s$])([^\n$]*?\S)(?<!\\)\$(?!\$)|\\\((.+?)\\\)|\\\[([\s\S]+?)\\\]/g)
export function formula(match:RegExpMatchArray){
  const tex=(match[1]??match[2]??match[3]??match[4]).trim()
  const displayMode=!!(match[1]||match[4])
  try{
    if(!tex||tex.length>10000)return null
    return katex.renderToString(tex,{displayMode,trust:false,throwOnError:true,maxSize:20,maxExpand:800,strict:'ignore'})
  }catch{return null}
}
