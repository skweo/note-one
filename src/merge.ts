import type {Note} from './storage'

// Each IDB transaction starts from the stored version. A stale title edit
// must never write the tab's unmodified (and possibly stale) body.
export function mergeNote(disk:Note|undefined, before:Note|undefined, next:Note){
  if(!disk||!before)return {note:next}
  const note={...disk}
  let conflict=false
  for(const key of new Set([...Object.keys(before),...Object.keys(next)] as (keyof Note)[])){
    if(key==='updated'||key==='id'||before[key]===next[key])continue
    const saved=JSON.stringify(disk[key])
    if(saved!==JSON.stringify(before[key])&&saved!==JSON.stringify(next[key]))conflict=true
    Object.assign(note,{[key]:next[key]})
  }
  note.updated=Math.max(next.updated,disk.updated)
  if(disk.trash&&!before.trash&&next.trash===before.trash){
    return {note:disk,copy:{...next,id:crypto.randomUUID(),title:(next.title||'无标题')+'（恢复副本）',trash:false}}
  }
  const copy=conflict?{...disk,id:crypto.randomUUID(),title:(disk.title||'无标题')+'（冲突副本）',trash:false}:undefined
  return {note,copy}
}
