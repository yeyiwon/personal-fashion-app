import type {Reading} from './homeWeatherData';
import type {Garment,Outfit} from './domain';
export type WearEntry = {comfort?:import("./wearComfort").Comfort;id:string;date:string;name:string;note:string;garmentIds:string[];weather?:Reading;wornColor?:string};
type WornPiece = Pick<Garment,'id'|'category'|'color'>;
const colorPriority:string[] = ['원피스','아우터','상의','하의'];
const validColor = (color?:string) => !!color && /^#[0-9a-f]{6}$/i.test(color);

// Choose an actual garment color, with full-length pieces and outer layers first.
export function outfitLensColor(items:readonly WornPiece[]) {
  const colored = items.filter(item=>validColor(item.color));
  for (const category of colorPriority) {
    const piece = colored.find(item=>item.category===category);
    if (piece) return piece.color;
  }
  return colored[0]?.color;
}

export function wornDays(entries:readonly WearEntry[], garments:readonly WornPiece[]) {
  const byId = new Map(garments.map(g=>[g.id,g]));
  const days = new Map<string,{count:number;color?:string}>();
  for (const row of entries) {
    const previous = days.get(row.date);
    const color = validColor(row.wornColor) ? row.wornColor :
      outfitLensColor(row.garmentIds.flatMap(id=>byId.get(id)??[]));
    // When several looks were worn, the latest recorded look with a color represents the day.
    days.set(row.date,{count:(previous?.count??0)+1,color:color??previous?.color});
  }
  return days;
}
export type OutfitPlan = {date:string;outfitId:string};
export function plansForDate(day:string,plans:OutfitPlan[],outfits:Outfit[]) {
  const ids=new Set(plans.filter(p=>p.date===day).map(p=>p.outfitId));
  return outfits.filter(outfit=>ids.has(outfit.id));
}

export function lookTitle(look:Pick<Outfit,'name'|'createdAt'>){
  const iso=/^(\d{4})-(\d{2})-(\d{2})(?: 코디)?$/.exec(look.name);
  if(iso)return Number(iso[2])+'월 '+Number(iso[3])+'일';
  const generated=/^(\d+)월 (\d+)일 코디$/.exec(look.name);
  if(generated)return Number(generated[1])+'월 '+Number(generated[2])+'일';
  return look.name || new Date(look.createdAt).toLocaleDateString('ko-KR',{month:'long',day:'numeric'});
}
