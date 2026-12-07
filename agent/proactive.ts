import type {Garment, Outfit} from '../domain';
import type {Journey} from '../journeys';
import type {Reading} from '../homeWeatherData';
import type {OutfitPlan, WearEntry} from '../styleJournal';
import type {ShoppingAttachment} from '../shoppingAttachment';

export type Delivery = {limit:number; start:string; end:string};
export const defaultDelivery:Delivery = {limit:0, start:'22:00', end:'08:00'};
export type Impression = {key:string; at:number; day:string};
export type Suggestion = {key:string; text:string; action:'plan'|'trip'|'weather'|'garment'|'price'; id:string; date:string};
export type Quote = {url:string; option:string; currency:string; amount:number; previous?:number; at:number; changedAt?:number; variant?:string; sku?:string};
export type Quotes = Record<string,Quote>;

export function mayDeliver(settings:Delivery, date:Date, day:string, seen:Impression[], key:string) {
  if (![1,3].includes(settings.limit) || seen.some(row=>row.key===key) || seen.filter(row=>row.day===day).length>=settings.limit) return false;
  const clock = [date.getHours(),date.getMinutes()].map(n=>String(n).padStart(2,'0')).join(':');
  const {start,end}=settings;
  if (![start,end].every(v=>/^([01]\d|2[0-3]):[0-5]\d$/.test(v))) return false;
  return start===end || !(start<end ? start<=clock && clock<end : clock>=start || clock<end);
}

function productIdentity(url:string|undefined) {
  if(!url) return '';
  try {
    const canonical=new URL(url);
    if(canonical.protocol!=='https:') return '';
    canonical.searchParams.delete('variant');
    canonical.hash='';
    return canonical.href;
  } catch { return ''; }
}

export function currentQuote(g:Garment, quote:Quote|undefined, now:number) {
  const p=g.product;
  if(g.ownership!=='candidate'||p?.match!=='confirmed'||!quote||!p.url) return;
  if(!productIdentity(p.url)||productIdentity(p.url)!==productIdentity(quote.url)) return;
  if(!(p.variant||p.sku)||p.variant!==quote.variant||p.sku!==quote.sku||p.currency!==quote.currency) return;
  if(now<quote.at||now-quote.at>86400000||!Number.isFinite(quote.amount)||quote.amount<0) return;
  return quote;
}

export function verifiedQuote(g:Garment, page:ShoppingAttachment, prior:Quote|undefined, now:number):Quote|undefined {
  const p=g.product;
  if(g.ownership!=='candidate'||p?.match!=='confirmed'||!p.url||!page.url||!p.currency)return;
  if(!productIdentity(p.url)||productIdentity(p.url)!==productIdentity(page.url))return;
  const rows=page.options?.filter(o=>p.sku?o.sku===p.sku && (!p.variant||o.label===p.variant):!!p.variant&&o.label===p.variant);
  if(rows?.length!==1)return;
  const o=rows[0];
  if(o.currency!==p.currency||o.price===null||!Number.isFinite(o.price)||o.price<0)return;
  const same=prior && productIdentity(prior.url)===productIdentity(page.url) && prior.option===o.id && prior.currency===o.currency;
  const base=same?prior.amount:p.listedPrice;
  const changed=typeof base==='number' && Number.isFinite(base) && base>=0 && base!==o.price;
  return {url:page.url,option:o.id,variant:p.variant,sku:p.sku,currency:o.currency,amount:o.price,at:now,
    previous:changed?base:same?prior.previous:undefined,changedAt:changed?now:same?prior.changedAt:undefined};
}

interface Signals {
  now:number; today:string; horizon:string; garments:Garment[]; outfits:Outfit[]; plans:OutfitPlan[];
  trips:Journey[]; wear:WearEntry[]; weather:Reading|null; prior:Reading|null; quotes:Quotes;
}

// Local particle helper: this module is loaded by node-native tests, so it avoids app imports.
const josa=(w:string,pair:'를을'|'가이')=>{const c=w.trim().slice(-1).charCodeAt(0)-0xac00;return w+(c>=0&&c<=11171&&c%28?pair[1]:pair[0]);};
export function fashionSuggestions(s:Signals):Suggestion[] {
  const rows:Suggestion[]=[];
  const owned=s.garments.filter(g=>(g.ownership??'owned')==='owned'&&g.condition==='착용 중');
  const available=new Set(owned.map(g=>g.id));
  for(const t of s.trips.filter(t=>t.start>=s.today&&t.start<=s.horizon).sort((a,b)=>a.start.localeCompare(b.start))) {
    const f=t.forecast?.[t.start], age=s.now-(t.forecastAt??0);
    if(!f||age<0||age>86400000||!Number.isFinite(f.high)||!Number.isFinite(f.low))continue;
    rows.push({key:'trip/'+t.id+'/'+t.start,text:t.destination+' 출발일 예보가 '+f.low+'~'+f.high+'°예요. 첫날 코디를 확인할까요?',action:'trip',id:t.id,date:t.start});
  }
  for(const p of s.plans.filter(p=>p.date===s.today)){
    const o=s.outfits.find(o=>o.id===p.outfitId);
    if(o?.garmentIds.length&&o.garmentIds.every(id=>available.has(id)))rows.push({key:'plan/'+o.id+'/'+p.date,text:'오늘 입기로 한 ‘'+o.name+'’ 코디를 확인할까요?',action:'plan',id:o.id,date:p.date});
  }
  const w=s.weather,prev=s.prior;
  if(w&&owned.length&&s.now>=w.at&&s.now-w.at<90*60000){
    const samePlace=prev?.label===w.label&&JSON.stringify(prev.source)===JSON.stringify(w.source)&&w.source!=='device';
    const change=prev&&samePlace&&prev.at<w.at&&w.at-prev.at<=12*3600000 && Math.abs(w.degrees-prev.degrees)>=5;
    const wet=['rain','snow','storm'].includes(w.sky);
    if(change||wet)rows.push({key:'weather/'+w.label+'/'+s.today+'/'+(change?'shift':w.sky),text:change?w.label+' 기온이 '+prev!.degrees+'°에서 '+w.degrees+'°로 바뀌었어요. 코디를 조정할까요?':w.label+'의 현재 날씨는 '+w.condition+'예요. 내 옷으로 코디할까요?',action:'weather',id:'',date:s.today});
  }
  for(const g of s.garments){
    const q=currentQuote(g,s.quotes[g.id],s.now);
    if(!q||!q.changedAt||s.now-q.changedAt>86400000||typeof q.previous!=='number'||!Number.isFinite(q.previous)||q.previous===q.amount)continue;
    rows.push({key:['price',g.id,q.option,q.currency,q.previous,q.amount,q.changedAt].join('/'),text:g.name+' 가격이 '+q.previous.toLocaleString()+' → '+q.amount.toLocaleString()+' '+q.currency+'로 바뀌었어요.',action:'price',id:g.id,date:s.today});
  }
  const worn=new Set(s.wear.flatMap(row=>row.garmentIds));
  const base=owned.find(g=>!worn.has(g.id)&&((g.category==='상의'&&owned.some(v=>v.category==='하의'))||(g.category==='하의'&&owned.some(v=>v.category==='상의'))));
  if(base)rows.push({key:'garment/'+base.id,text:'착장 기록이 없는 '+base.name+'로 코디해 볼까요?',action:'garment',id:base.id,date:s.today});
  // STEP 04: a piece worn before but not for 45 days or more (only one, the longest gap).
  const day=(d:string)=>Date.parse(d+'T12:00:00Z')/86400000;
  const last=new Map<string,string>();
  for(const row of s.wear)for(const id of row.garmentIds)if(!last.has(id)||last.get(id)!<row.date)last.set(id,row.date);
  const resting=owned.filter(g=>last.has(g.id)&&day(s.today)-day(last.get(g.id)!)>=45).sort((a,b)=>last.get(a.id)!.localeCompare(last.get(b.id)!))[0];
  if(resting&&!base)rows.push({key:'resting/'+resting.id+'/'+last.get(resting.id),text:josa(resting.name,'를을')+' '+Math.round(day(s.today)-day(last.get(resting.id)!))+'일 동안 입지 않았어요. 오늘 코디에 넣어 볼까요?',action:'garment',id:resting.id,date:s.today});
  // A wishlist piece added in the last three days: offer to check it against owned clothes (no purchase prompt).
  const fresh=s.garments.filter(g=>g.ownership==='candidate'&&g.createdAt&&day(s.today)-day(g.createdAt.slice(0,10))<=3&&day(s.today)>=day(g.createdAt.slice(0,10))).at(-1);
  if(fresh&&owned.length)rows.push({key:'wish/'+fresh.id,text:'위시리스트의 '+josa(fresh.name,'가이')+' 내 옷과 어울리는지 볼까요?',action:'garment',id:fresh.id,date:s.today});
  return rows;
}
