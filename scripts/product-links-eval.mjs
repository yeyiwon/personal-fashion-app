// Real product links (docs/ai/fixtures/product-links-*.json, recorded from the Preview api/product):
// extraction coverage/accuracy after normalization, image choice, same-product/colourway judgement.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
const v=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'});
try{
  const E=await v.ssrLoadModule('/core/product/entity.ts');const M=await v.ssrLoadModule('/core/product/match.ts');
  const fx=JSON.parse(readFileSync(new URL('../docs/ai/fixtures/product-links-2026-12-08.json',import.meta.url)));
  const byShop={},acc={title:[0,0],brand:[0,0],list:[0,0],material:[0,0],style:[0,0],image:[0,0]};const ents=[];
  for(const r of fx.rows){
    const shop=new URL(r.url).hostname;byShop[shop]??={tried:0,ok:0};byShop[shop].tried++;
    if(r.status!==200)continue;byShop[shop].ok++;
    const e=E.normalizeProduct({...r.response,brand:r.response.brand??r.response.vendor},'page',r.response.checkedAt);ents.push(e);
    const t=fx.truth[r.url]??{};
    const tick=(k,ok)=>{acc[k][1]++;if(ok)acc[k][0]++;};
    if(t.title)tick('title',e.title.value===t.title);
    if(t.brand)tick('brand',e.brand.value===t.brand);
    if(t.list)tick('list',e.listPrice.value?.amount===t.list);
    if('material' in t)tick('material',t.material?e.material.status!=='unverified':e.material.status==='unverified');
    if(t.style)tick('style',e.sku.value===t.style);
    // image choice: the first image should be a product-only shot when one is labelled (flatlay)
    const flat=r.response.images.findIndex(i=>/flat.?lay/i.test(i.alt));if(flat>=0)tick('image',flat===0);
    assert.ok(e.checkedAt&&e.url.value,'every entity keeps its source url and check time');
  }
  const find=u=>ents.find(e=>e.url.value===u);
  const sig=e=>({url:e.url.value,brand:e.brand.value,sku:e.sku.value,title:e.title.value,category:'아우터'});
  const pairs=[['https://www.29cm.co.kr/products/4277306','https://www.29cm.co.kr/products/4277347','same_other_color'],
    ['https://www.29cm.co.kr/products/4277306','https://www.29cm.co.kr/products/4344725','same_category'],
    ['https://www.taylorstitch.com/products/workhorse-jacket-in-navy-chipped-canvas-2311','https://www.taylorstitch.com/products/workhorse-jacket-in-navy-chipped-canvas-2311','same'],
    ['https://www.taylorstitch.com/products/shifter-jacket-in-dark-grey-pigment-canvas-2602','https://www.taylorstitch.com/products/station-jacket-in-petrol-blue-broken-twill-2603','same_category']];
  const matching=pairs.map(([a,b,expect])=>{const r=M.matchProducts(sig(find(a)),sig(find(b)));return {a:a.split('/').pop(),b:b.split('/').pop(),expect,got:r.kind,reasons:r.reasons};});
  const pct=([a,b])=>b?`${a}/${b}`:'-';
  const summary={date:new Date().toISOString(),source:fx.note,shops:byShop,accuracy:Object.fromEntries(Object.entries(acc).map(([k,v])=>[k,pct(v)])),matching};
  console.log(JSON.stringify(summary,null,1));
  writeFileSync(new URL('../docs/ai/eval-product-links.json',import.meta.url),JSON.stringify(summary,null,1));
}finally{await v.close();}
