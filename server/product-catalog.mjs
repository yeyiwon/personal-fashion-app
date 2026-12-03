import {parseDocument, DomUtils} from 'htmlparser2';

const shops = {
  'store.wikimedia.org': {path:/^\/products\/[a-z\d-]+\/?$/, cdn:'/s/files/1/0160/7500/'},
  'www.taylorstitch.com': {path:/^\/products\/[a-z\d-]+\/?$/, cdn:'/s/files/1/0070/1922/'},
  'www.musinsa.com': {path:/^\/products\/\d+\/?$/, images:['image.msscdn.net']},
  'www.29cm.co.kr': {path:/^\/products\/\d+\/?$/, images:['img.29cm.co.kr']},
  'www.wconcept.co.kr': {path:/^\/Product\/\d+\/?$/, images:['product-image.wconcept.co.kr']},
};
export function productURL(value) {
  let u;
  try { u=new URL(value); } catch { return null; }
  const shop=Object.hasOwn(shops,u.hostname) && shops[u.hostname];
  if (!shop || u.protocol!=='https:' || u.port || u.username || u.password || !shop.path.test(u.pathname)) return null;
  return new URL(u.pathname.replace(/\/$/,''),u.origin);
}
function imageURL(value, page) {
  if (typeof value !== 'string' || !value) return '';
  try {
    const u=new URL(value,page), shop=shops[page.hostname];
    if(u.protocol!=='https:' || u.username || u.password || u.port) return '';
    const allowed=(u.origin===page.origin && u.pathname.startsWith('/cdn/shop/')) ||
      (shop.cdn && u.hostname==='cdn.shopify.com' && u.pathname.startsWith(shop.cdn)) ||
      shop.images?.includes(u.hostname);
    return allowed && /\.(jpe?g|webp|png)$/i.test(u.pathname) ? u.href : '';
  } catch { return ''; }
}
function clean(value, max=180) {
  return typeof value==='string'? DomUtils.textContent(parseDocument(value.slice(0,24000))).replace(/\s+/g,' ').trim().slice(0,max):'';
}
const cache=new Map();
const active=new Map();
async function cached(key, read) {
  const found=cache.get(key);
  if(found?.until>Date.now()) return found.value;
  if(active.has(key)) return active.get(key);
  if(active.size>=20) throw Error('busy');
  const work=read().then(value=>{
    if(cache.size>=120) cache.delete(cache.keys().next().value);
    cache.set(key,{until:Date.now()+300000,value});return value;
  }).finally(()=>active.delete(key));
  active.set(key,work);return work;
}
async function bytes(url,type,limit) {
  const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000),headers:{Accept:type==='image'?'image/jpeg,image/png,image/webp':type==='html'?'text/html':'application/json'}});
  const mime=r.headers.get('content-type')?.split(';')[0]?.trim()??'';
  const okay=type==='image'?['image/jpeg','image/png','image/webp'].includes(mime):type==='html'?mime==='text/html':/json|javascript/.test(mime);
  if(!r.ok||!okay||Number(r.headers.get('content-length'))>limit) {await r.body?.cancel();throw Error('unavailable');}
  const chunks=[];let n=0;
  for await(const b of r.body){n+=b.length;if(n>limit)throw Error('too large');chunks.push(b);}
  return {data:Buffer.concat(chunks),mime};
}
async function json(url){return JSON.parse((await bytes(url,'json',1024*1024)).data.toString());}
export async function searchProducts(q) {
  const sources=Object.entries(shops).filter(([,s])=>s.cdn).map(async ([host])=>{
    const url=new URL('https://'+host+'/search/suggest.json');
    url.search=new URLSearchParams({q,'resources[type]':'product','resources[limit]':'8','resources[options][fields]':'title,product_type,variants.sku,vendor,variants.title'}).toString();
    return cached(url.href,async()=>{
      const rows=(await json(url)).resources?.results?.products;
      if(!Array.isArray(rows)) throw Error('unavailable');
      return rows.flatMap(p=>{
        const link=productURL(new URL(p.url,url).href);
        return link?.hostname===host && clean(p.title)?[{url:link.href,title:clean(p.title),type:clean(p.type??p.product_type),brand:clean(p.vendor),sku:clean(p.variants?.find(v=>typeof v.sku==='string'&&v.sku.toLowerCase()===q.toLowerCase())?.sku),image:imageURL(p.featured_image?.url,link),shop:host}]:[];
      });
    });
  });
  if(/^\d{6,9}$/.test(q)){
    const page=productURL('https://www.29cm.co.kr/products/'+q);
    sources.unshift(getProduct(page).then(info=>[{url:info.url,title:info.title,type:info.type,image:info.images[0]?.url??'',shop:page.hostname}]));
  }
  const all=await Promise.allSettled(sources);
  if(all.every(r=>r.status==='rejected')) throw Error('unavailable');
  const items=all.flatMap(r=>r.status==='fulfilled'?r.value:[]);
  if(/^(?=.*\d)[a-z0-9][a-z0-9._-]{4,39}$/i.test(q)){
    // Suggestions can omit variants. Verify the first few against the same bounded detail endpoint.
    await Promise.all(items.slice(0,3).map(async hit=>{
      const page=productURL(hit.url);
      if(!page)return;
      const detail=await getProduct(page).catch(()=>null);
      const option=detail?.options.find(o=>o.sku && o.sku.toLowerCase()===q.toLowerCase());
      if(option)hit.sku=option.sku;
    }));
  }
  return {items,partial:all.some(r=>r.status==='rejected')};
}
function imagesOf(rows,page) {
  const seen=new Set();
  return rows.flatMap(row=>{
    const url=imageURL(row.url,page);
    if(!url||seen.has(url))return [];
    seen.add(url);return [{url,alt:clean(row.alt)}];
  }).sort((a,b)=>score(b.alt)-score(a.alt)).slice(0,12);
}
function score(alt){return /flat.?lay|packshot|product only/i.test(alt)?2:/model|착용/i.test(alt)?-1:0;}
async function storefront(page) {
  const [p,currency]=await Promise.all([json(page.href+'.js'),cached(page.origin+'/currency',async()=>clean((await json(page.origin+'/cart.js')).currency,3)).catch(()=>'')]);
  if(!p.title || p.handle!==page.pathname.split('/').pop())throw Error('missing');
  const images=imagesOf((p.media??[]).filter(m=>m.media_type==='image').map(m=>({url:m.src??m.preview_image?.src,alt:m.alt})).concat((p.images??[]).map(url=>({url}))),page);
  const options=(p.variants??[]).slice(0,250).map(v=>({
    id:String(v.id),label:clean(v.title),sku:clean(v.sku,100),image:imageURL(v.featured_image?.src,page),
    price:Number.isFinite(v.price)&&/^[A-Z]{3}$/.test(currency)?v.price/100:null,currency,
    color:clean(v.options?.[p.options?.findIndex(o=>/^(colou?r|색상)$/i.test(o.name))]),
  }));
  return {url:page.href,title:clean(p.title),vendor:clean(p.vendor),type:clean(p.type),description:clean(p.description,700),material:'',images,options};
}
export function parseProductPage(html,page) {
  const root=parseDocument(html);
  const tags=DomUtils.findAll(el=>el.name==='script'||el.name==='meta',root.children);
  const meta=new Map(tags.filter(x=>x.name==='meta').map(x=>[x.attribs.property??x.attribs.name,x.attribs.content]));
  const nodes=[];
  function scan(n){if(Array.isArray(n)){n.forEach(scan);return;}if(n&&typeof n==='object'){nodes.push(n);if(n['@graph'])scan(n['@graph']);}}
  for(const s of tags.filter(x=>x.attribs.type?.toLowerCase()==='application/ld+json')){
    try{scan(JSON.parse(DomUtils.textContent(s)));}catch{ /* Invalid JSON-LD may coexist with a valid product block. */ }
  }
  const p=nodes.find(n=>[n['@type']].flat().includes('Product'));
  if(!p && !(meta.get('og:type')??'').includes('product'))throw Error('missing product');
  const title=clean(p?.name??meta.get('og:title'));
  if(!title)throw Error('missing name');
  const rows=[p?.image??[],meta.get('og:image')??[]].flat().map(i=>({url:typeof i==='string'?i:i?.contentUrl??i?.url}));
  const options=[p?.offers??[]].flat().filter(o=>o&&o['@type']==='Offer').slice(0,50).map((o,i)=>({
    id:String(i),label:clean(o.name??p?.color)||'상품 페이지 옵션',sku:clean(o.sku??p?.sku),image:'',color:clean(p?.color),
    price:o.price!=null&&/^\d+(\.\d+)?$/.test(String(o.price))?Number(o.price):null,currency:clean(o.priceCurrency,3)
  }));
  if(!options.length && (clean(p?.sku)||clean(p?.color))){
    options.push({id:'0',label:clean(p.color)||'상품 페이지 표기',sku:clean(p.sku),image:'',color:clean(p.color),price:null,currency:''});
  }
  return {url:page.href,title,brand:clean(p?.brand?.name??p?.brand,80),vendor:clean(p?.brand?.name??p?.brand),type:clean(p?.category),material:clean(p?.material),description:clean(p?.description??meta.get('og:description'),700),images:imagesOf(rows,page),options};
}
export async function getProduct(page) {
  return cached(page.href,async()=>shops[page.hostname].cdn?storefront(page):parseProductPage((await bytes(page,'html',2400000)).data.toString(),page));
}
export async function getProductImage(product,index) {
  const url=imageURL(product.images[index]?.url,new URL(product.url));
  if(!url)throw Error('missing image');
  return bytes(url,'image',4*1024*1024);
}
