import type {Outfit} from './domain';
import {fashionColor} from './fashionColors';
import type {StudioGarment} from './studio';
import {lookTitle,type WearEntry} from './styleJournal';

export type StyleSource = 'worn' | 'saved' | 'owned' | 'swapped';
export interface StyleEvidence {
  id:string;
  title:string;
  items:StudioGarment[];
  colors: {name:string;hex:string}[];
  date?:string;
}

export function styleSources(garments:StudioGarment[], wear:WearEntry[], saved:Outfit[],
  swaps:Record<string,number>, today:string):Record<StyleSource,StyleEvidence[]> {
  const byId = new Map(garments.map(item => [item.id,item]));
  function record(id:string,title:string,ids:string[],date?:string,snapshot?:string):StyleEvidence {
    const items = [...new Set(ids)].flatMap(key => byId.get(key) ?? []);
    const colors = new Map<string,string>();
    for (const item of items) {
      if (/^#[a-f\d]{6}$/i.test(item.color)) colors.set(fashionColor(item.color,item).name,item.color);
    }
    if (snapshot && /^#[a-f\d]{6}$/i.test(snapshot) && ![...colors.values()].includes(snapshot)) {
      const name = fashionColor(snapshot).name;
      if (!colors.has(name)) colors.set(name,snapshot);
    }
    return {id,title,date,items,colors:Array.from(colors,([name,hex]) => ({name,hex}))};
  }
  const owned = garments.filter(g => !g.ownership || g.ownership==='owned').map(g => record(g.id,g.name,[g.id]));
  return {
    worn:wear.filter(e => e.date && e.date <= today).sort((a,b) => b.date.localeCompare(a.date))
      .map(e => record(e.id,e.name || '착장 기록',e.garmentIds,e.date,e.wornColor)),
    saved:[...saved].sort((a,b) => b.createdAt.localeCompare(a.createdAt))
      .map(o => record(o.id,lookTitle(o),o.garmentIds)),
    owned,
    swapped:owned.filter(row => swaps[row.id] > 0).sort((a,b) => swaps[b.id]-swaps[a.id]),
  };
}

// Count each color once per look. Multiple garments of the same color are one wear observation.
export function evidenceColors(rows:StyleEvidence[]) {
  const bins = new Map<string,{name:string;hex:string;count:number}>();
  for (const row of rows) {
    for (const color of row.colors) {
      const bin = bins.get(color.name);
      if (bin) bin.count++;
      else bins.set(color.name,{...color,count:1});
    }
  }
  return [...bins.values()].sort((a,b) => b.count-a.count || a.name.localeCompare(b.name,'ko'));
}

/** Only distinct dated wears provide evidence of a repeated combination. */
export function recurringFormula(worn:StyleEvidence[]) {
  const patterns=new Map<string,{label:string;days:Set<string>;colors:string[];materials:string[]}>();
  for(const row of worn){
    if(!row.date||row.items.length<2)continue;
    const colors=[...new Set(row.items.filter(g=>/^#[a-f\d]{6}$/i.test(g.color)).map(g=>fashionColor(g.color,g).name))].sort();
    const track=(label:string,tones:string[],materials:string[]=[])=>{
      const entry=patterns.get(label)??{label,days:new Set<string>(),colors:tones,materials};
      entry.days.add(row.date!);
      patterns.set(label,entry);
    };
    for(const [i,tone] of colors.entries()){
      for(const other of colors.slice(i+1))track(tone+' · '+other+' 배색',[tone,other]);
    }
    const materials=[...new Set(row.items.map(g=>g.material?.trim()).filter((m):m is string=>!!m))].sort();
    for(const [i,material] of materials.entries()){
      for(const other of materials.slice(i+1))track(material+' · '+other+' 소재 조합',[],[material,other]);
    }
  }
  const best=[...patterns.values()].filter(p=>p.days.size>=2)
    .sort((a,b)=>b.days.size-a.days.size||b.colors.length-a.colors.length||a.label.localeCompare(b.label,'ko'))[0];
  return best?{label:best.label,colors:best.colors,materials:best.materials,days:best.days.size}:undefined;
}
