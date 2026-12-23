// Which pieces have actually been together (worn or saved), and on which days each was worn.
type Row={date?:string;garmentIds:string[]};
export function wardrobeLinks(wear:readonly Row[],outfits:readonly {garmentIds:string[]}[],since='',until='9999'){
  const days=new Map<string,Set<string>>(),links=new Map<string,Map<string,number>>();
  const join=(ids:string[])=>{for(const a of new Set(ids))for(const b of new Set(ids))if(a!==b){
    const row=links.get(a)??links.set(a,new Map()).get(a)!;row.set(b,(row.get(b)??0)+1);}};
  for(const w of wear){
    if(!w.date||w.date>until)continue;
    join(w.garmentIds);
    if(w.date>=since)for(const id of w.garmentIds)(days.get(id)??days.set(id,new Set()).get(id)!).add(w.date);
  }
  for(const o of outfits)join(o.garmentIds);
  return {days,links};
}
