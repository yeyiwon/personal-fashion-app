import {linkedGarmentChart,embeddedGarmentChart,catalogSize} from './product-size-chart.mjs';
import {parseDocument, DomUtils} from 'htmlparser2';
import {request} from 'node:https';
import {lookup} from 'node:dns';
import {isIP} from 'node:net';

const shops = {
  'store.wikimedia.org': {path:/^\/products\/[a-z\d-]+\/?$/, cdn:'/s/files/1/0160/7500/'},
  'www.taylorstitch.com': {path:/^\/products\/[a-z\d-]+\/?$/, cdn:'/s/files/1/0070/1922/'},
  'www.musinsa.com': {path:/^\/products\/\d+\/?$/, images:['image.msscdn.net']},
  'www.29cm.co.kr': {path:/^\/products\/\d+\/?$/, images:['img.29cm.co.kr']},
  'www.wconcept.co.kr': {path:/^\/Product\/\d+\/?$/, images:['product-image.wconcept.co.kr']},
};
const tracking=/^(utm_|fbclid$|gclid$|igshid$|mc_|ref$|ref_|_ga$|n_media$|n_query$|NaPm$)/i;
/** Product page address. Known shops are normalised to their product path; any other public HTTPS page is read generically (schema.org/OpenGraph). */
export function productURL(value) {
  let u;
  try { u=new URL(value); } catch { return null; }
  if (u.protocol!=='https:' || u.port || u.username || u.password) return null;
  const shop=Object.hasOwn(shops,u.hostname) && shops[u.hostname];
  if (shop) return shop.path.test(u.pathname) ? new URL(u.pathname.replace(/\/$/,''),u.origin) : null;
  if (!publicHost(u.hostname) || u.pathname.length<2) return null;
  const page=new URL(u.pathname,u.origin);
  for (const [k,v] of u.searchParams) if (!tracking.test(k)) page.searchParams.append(k,v);
  return page;
}
export const knownShop=page=>Object.hasOwn(shops,page.hostname);
function publicHost(host){
  return !isIP(host.replace(/^\[|\]$/g,'')) && host.includes('.') && !/(^|\.)(localhost|local|internal|lan|home|corp|vercel\.internal)$/i.test(host) && !/\.(test|example|invalid)$/i.test(host);
}
const twoLevel=/^(co|or|ne|go|ac|re|com|net|org)\.(kr|jp|uk|au|nz|in|id|th|tw|hk|cn|br)$/;
export function siteOf(host){
  const parts=host.toLowerCase().split('.');
  return parts.slice(twoLevel.test(parts.slice(-2).join('.'))?-3:-2).join('.');
}
function imageURL(value, page) {
  if (typeof value !== 'string' || !value) return '';
  try {
    const u=new URL(value,page), shop=shops[page.hostname];
    if(u.protocol!=='https:' || u.username || u.password || u.port) return '';
    if(!shop){
      // Generic pages: only images the page itself declares (JSON-LD/OpenGraph); type is checked again when the bytes arrive.
      return publicHost(u.hostname) && !/\.(svg|gif|ico)$/i.test(u.pathname) ? u.href : '';
    }
    const allowed=(u.origin===page.origin && u.pathname.startsWith('/cdn/shop/')) ||
      (shop.cdn && u.hostname==='cdn.shopify.com' && u.pathname.startsWith(shop.cdn)) ||
      shop.images?.includes(u.hostname) ||
      (page.hostname==='www.musinsa.com' && u.hostname==='shoecreation.hgodo.com' && /^\/IMAGE\/[a-z\d_.-]+$/i.test(u.pathname));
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
/** A lookup failure with a reason the person can act on. */
export class ShopError extends Error {
  constructor(reason,detail=''){super(reason);this.reason=reason;this.detail=detail;}
}
const privateV4=[[0,8],[10,8],[100.64,10],[127,8],[169.254,16],[172.16,12],[192.0,24],[192.168,16],[198.18,15],[224,3]];
export function privateAddress(address,family){
  if(family===6||address.includes(':')){
    const a=address.toLowerCase();
    if(a.startsWith('::ffff:'))return privateAddress(a.slice(7),4);
    return a==='::'||a==='::1'||/^f[cd]/.test(a)||/^fe[89ab]/.test(a);
  }
  const n=address.split('.').reduce((v,o)=>v*256+Number(o),0);
  return privateV4.some(([base,bits])=>{const [a,b=0]=String(base).split('.').map(Number);const start=(a*256+b)*65536;return n>=start&&n<start+2**(32-bits);});
}
// Resolve once and refuse private or reserved addresses, so a pasted link cannot reach internal services.
function guardedLookup(host,options,done){
  lookup(host,{...options,all:true},(error,list)=>{
    if(error)return done(error);
    const safe=list.filter(r=>!privateAddress(r.address,r.family));
    if(!safe.length||safe.length!==list.length)return done(new ShopError('private'));
    if(options.all)done(null,safe);else done(null,safe[0].address,safe[0].family);
  });
}
const agentHeaders={'User-Agent':'Mozilla/5.0 (compatible; BELLO-ProductPreview/1.0; +https://personal-fashion-app.vercel.app)','Accept-Language':'ko-KR,ko;q=0.9,en;q=0.7'};
function get(url,accept,limit,redirects=0){
  return new Promise((resolve,reject)=>{
    const req=request(url,{method:'GET',lookup:guardedLookup,headers:{...agentHeaders,Accept:accept,'Accept-Encoding':'identity'},timeout:12000},res=>{
      const status=res.statusCode??0;
      if(status>=300&&status<400&&res.headers.location){
        res.resume();
        let next;try{next=new URL(res.headers.location,url);}catch{return reject(new ShopError('redirect'));}
        if(next.protocol!=='https:'||redirects>=3)return reject(new ShopError('redirect',next.hostname));
        // Follow only within the same site; a hop to another site is usually a region or login gate.
        if(siteOf(next.hostname)!==siteOf(url.hostname))return reject(new ShopError('redirect',next.hostname));
        return resolve(get(next,accept,limit,redirects+1));
      }
      if(status===401||status===403||status===429||status===451||status===503){res.resume();return reject(new ShopError(status===451?'region':'blocked',String(status)));}
      if(status===404||status===410){res.resume();return reject(new ShopError('missing',String(status)));}
      if(status<200||status>=300){res.resume();return reject(new ShopError('unavailable',String(status)));}
      if(Number(res.headers['content-length'])>limit){res.resume();return reject(new ShopError('too-large'));}
      const chunks=[];let n=0;
      res.on('data',b=>{n+=b.length;if(n>limit){req.destroy(new ShopError('too-large'));return;}chunks.push(b);});
      res.on('end',()=>resolve({data:Buffer.concat(chunks),mime:String(res.headers['content-type']??'').split(';')[0].trim().toLowerCase(),url}));
      res.on('error',reject);
    });
    req.on('timeout',()=>req.destroy(new ShopError('timeout')));
    req.on('error',e=>reject(e instanceof ShopError?e:new ShopError(e?.code==='ENOTFOUND'?'missing':'unavailable',e?.code??'')));
    req.end();
  });
}
async function bytes(url,type,limit) {
  const r=await get(new URL(url),type==='image'?'image/jpeg,image/png,image/webp':type==='html'?'text/html,application/xhtml+xml':'application/json',limit);
  const okay=type==='image'?['image/jpeg','image/png','image/webp'].includes(r.mime):type==='html'?['text/html','application/xhtml+xml'].includes(r.mime):/json|javascript/.test(r.mime);
  if(!okay)throw new ShopError(type==='html'?'not-product':'unavailable',r.mime);
  return r;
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
  const photos=new Map();
  for(const row of rows){
    const url=imageURL(row.url,page);
    if(!url)continue;
    const key=new URL(url);
    let width=0;
    if(key.hostname==='image.msscdn.net'){
      width=Number(key.searchParams.get('w'))||0;
      key.searchParams.delete('w');
    }
    const alt=clean(row.alt),prior=photos.get(key.href);
    if(!prior || width>prior.width || (width===prior.width && score(alt)>score(prior.alt)))
      photos.set(key.href,{url,alt,width});
  }
  return [...photos.values()].sort((a,b)=>score(b.alt)-score(a.alt)).slice(0,80).map(({url,alt})=>({url,alt}));
}
function score(alt){
  if(/close.?up|확대|접사|model|착용/i.test(alt))return -1;
  if(/flat.?lay|packshot|product only|단독|측면|정면/i.test(alt))return 3;
  return /content-img|상품 상세|detail/i.test(alt)?1:0;
}
function pageImages(root,page,title){
  const rows=[];
  for(const img of DomUtils.findAll(el=>el.name==='img',root.children)){
    const a=img.attribs,alt=a.alt??'';
    let context='',otherProduct=false;
    for(let el=img.parent;el && el.attribs;el=el.parent){
      context+=' '+(el.attribs.id??'')+' '+(el.attribs.class??'');
      if(el.name==='a' && el.attribs.href){
        try{const link=productURL(new URL(el.attribs.href,page).href);if(link && link.hostname===page.hostname && link.href!==page.href)otherProduct=true;}catch{}
      }
    }
    if(otherProduct || /recommend|related|review|banner|payment|footer|다른 상품/i.test(context+' '+alt))continue;
    const url=a['data-original']||a['data-src']||a.src;
    if(!url)continue;
    const contextMatch=/goods.?detail|product.?detail|description|gallery|swiper|detail.?content|contents__styledinner/i.test(context);
    if(!(contextMatch || /content-img|상품 상세/i.test(alt) || alt.includes(title)))continue;
    if(page.hostname==='www.musinsa.com' && /\/(prd_img|goods_img)\//.test(url) && !url.includes('/'+page.pathname.split('/').pop()+'/'))continue;
    rows.push({url,alt});
  }
  return rows;
}
async function storefront(page) {
  const [p,currency]=await Promise.all([json(page.href+'.js'),cached(page.origin+'/currency',async()=>clean((await json(page.origin+'/cart.js')).currency,3)).catch(()=>'')]);
  if(!p.title || p.handle!==page.pathname.split('/').pop())throw Error('missing');
  const images=imagesOf((p.media??[]).filter(m=>m.media_type==='image').map(m=>({url:m.src??m.preview_image?.src,alt:m.alt})).concat((p.images??[]).map(url=>({url}))),page);
  const detailed=pageImages(parseDocument('<section class="product-description">'+(p.description??'')+'</section>'),page,p.title);
  const variants=(p.variants??[]).filter(v=>v.featured_image?.src).map(v=>({url:v.featured_image.src,alt:v.title}));
  const sizeChart=linkedGarmentChart(page,p.description)??embeddedGarmentChart(page,p.description);
  const sizeIndex=p.options?.findIndex(o=>/^(size|사이즈)$/i.test(o.name));
  const options=(p.variants??[]).slice(0,250).map(v=>({
    id:String(v.id),label:clean(v.title),size:catalogSize(v.options?.[sizeIndex]),sku:clean(v.sku,100),image:imageURL(v.featured_image?.src,page),
    price:Number.isFinite(v.price)&&/^[A-Z]{3}$/.test(currency)?v.price/100:null,currency,
    color:clean(v.options?.[p.options?.findIndex(o=>/^(colou?r|색상)$/i.test(o.name))]),
  }));
  return {...(sizeChart?{sizeChart}:{}),url:page.href,title:clean(p.title),vendor:clean(p.vendor),type:clean(p.type),description:clean(p.description,700),material:'',images:imagesOf([...images,...detailed,...variants],page),options};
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
  if(!p && !(meta.get('og:type')??'').includes('product'))throw new ShopError('not-product');
  const title=clean(p?.name??meta.get('og:title'));
  if(!title)throw new ShopError('not-product');
  const generic=!shops[page.hostname];
  // Many storefronts publish OpenGraph image addresses as http:// on an https site.
  const secure=u=>generic&&typeof u==='string'&&/^http:\/\//i.test(u)?'https://'+u.slice(7):u;
  const rows=[p?.image??[],meta.get('og:image:secure_url')??[],meta.get('og:image')??[]].flat().map(i=>({url:secure(typeof i==='string'?i:i?.contentUrl??i?.url)}));
  if(shops[page.hostname])rows.push(...pageImages(root,page,title));
  // Offers may be nested in an AggregateOffer; its lowest price stands in when no single offer is listed.
  const offerList=[p?.offers??[]].flat().flatMap(o=>o?.['@type']==='AggregateOffer'?[o.offers??[]].flat().concat(o.offers?[]:[{...o,'@type':'Offer',price:o.lowPrice??o.price}]):[o]);
  const options=offerList.filter(o=>o&&o['@type']==='Offer').slice(0,50).map((o,i)=>({
    id:String(i),label:clean(o.name??p?.color)||'상품 페이지 옵션',sku:clean(o.sku??p?.sku),image:imageURL(typeof o.image==='string'?o.image:o.image?.url,page),color:clean(o.color??p?.color),
    price:o.price!=null&&/^\d+(\.\d+)?$/.test(String(o.price))?Number(o.price):null,currency:clean(o.priceCurrency,3)
  }));
  rows.push(...options.filter(o=>o.image).map(o=>({url:o.image,alt:o.label})));
  const metaPrice=meta.get('product:price:amount')??meta.get('og:price:amount');
  if(!options.length && metaPrice && /^\d+(\.\d+)?$/.test(metaPrice.replace(/,/g,''))){
    options.push({id:'0',label:'상품 페이지 가격',sku:clean(p?.sku),image:'',color:clean(p?.color),price:Number(metaPrice.replace(/,/g,'')),currency:clean(meta.get('product:price:currency')??meta.get('og:price:currency'),3)});
  }
  if(!options.length && (clean(p?.sku)||clean(p?.color))){
    options.push({id:'0',label:clean(p.color)||'상품 페이지 표기',sku:clean(p.sku),image:'',color:clean(p.color),price:null,currency:''});
  }
  const sizeChart=embeddedGarmentChart(page,p?.description);
  return {...(sizeChart?{sizeChart}:{}),url:page.href,title,brand:clean(p?.brand?.name??p?.brand??meta.get('product:brand')??(generic?meta.get('og:site_name'):undefined),80),vendor:clean(p?.brand?.name??p?.brand??meta.get('product:brand')??(generic?meta.get('og:site_name'):undefined)),type:clean(p?.category),material:clean(p?.material),description:clean(p?.description??meta.get('og:description'),700),images:imagesOf(rows,page),options};
}
export async function getProduct(page) {
  return cached(page.href,async()=>shops[page.hostname]?.cdn?storefront(page):parseProductPage((await bytes(page,'html',2400000)).data.toString(),page));
}
export async function getProductImage(product,index) {
  const url=imageURL(product.images[index]?.url,new URL(product.url));
  if(!url)throw Error('missing image');
  return bytes(url,'image',4*1024*1024);
}
