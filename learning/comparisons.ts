import type {Dataset} from './store'

type Comparison={
  offers:Set<string>; seen:boolean; selected:boolean; worn:boolean; swaps:number
  promoted:boolean; first:string; pickedFirst:boolean
}

// Count each viewed comparison once. Later shuffles can append candidates
// to the session, but those were never offered in the comparison sheet.
export function comparisonStats(data:Pick<Dataset,'sessions'|'events'>){
  const rows=new Map<string,Comparison>()
  for(const s of data.sessions){
    const ids=s.comparison?.ids
    if(!Array.isArray(ids)||!ids.length)continue
    rows.set(s.sessionId,{offers:new Set(ids),seen:false,selected:false,worn:false,swaps:0,
      promoted:(s.comparison?.promotedFrom??1)>1,first:ids[0],pickedFirst:false})
  }
  for(const e of data.events){
    const row=rows.get(e.sessionId)
    if(!row)continue
    if(e.type==='swapped')row.swaps++
    if(!e.candidateId||!row.offers.has(e.candidateId))continue
    if(e.type==='selected'){
      row.selected=true
      if(e.candidateId===row.first)row.pickedFirst=true
    }
    if(e.type==='worn')row.worn=true
    if(e.type==='exposed'||e.type==='selected')row.seen=true
  }
  const viewed=[...rows.values()].filter(r=>r.seen)
  const moved=viewed.filter(r=>r.promoted)
  return {viewed:viewed.length,selected:viewed.filter(r=>r.selected).length,
    worn:viewed.filter(r=>r.worn).length,swaps:viewed.reduce((n,r)=>n+r.swaps,0),
    promoted:moved.length,pickedFirst:moved.filter(r=>r.pickedFirst).length}
}
