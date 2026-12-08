// Product matching on the real sample photos (public/media/capsule): transformed copies must stay 'same',
// recoloured copies 'same_other_color', other garments never 'same'. Runs the matcher in Chrome canvas.
//   node scripts/product-match-eval.mjs   (needs /usr/bin/google-chrome or CHROME env)
import {createServer} from 'vite';
import {chromium} from 'playwright-core';
const vite=await createServer({root:new URL('..',import.meta.url).pathname,configFile:false,server:{port:5199,host:'127.0.0.1'},logLevel:'error'});await vite.listen();
const b=await chromium.launch({executablePath:process.env.CHROME??'/usr/bin/google-chrome',args:['--no-sandbox']});const p=await b.newPage();
await p.goto('http://127.0.0.1:5199/index.html').catch(()=>{});
const res=await p.evaluate(async()=>{
  const M=await import('/core/product/match.ts');const {sampleGarments}=await import('/sample.ts');
  const load=src=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=src;});
  const feat=(img,{scale=1,pad=0,filter='',quality=0}={})=>{const w=Math.round(img.naturalWidth*scale),h=Math.round(img.naturalHeight*scale),P=Math.round(Math.max(w,h)*pad);
    const c=document.createElement('canvas');c.width=w+2*P;c.height=h+2*P;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.filter=filter||'none';x.drawImage(img,P,P,w,h);
    return {c,f:()=>M.imageFeatures(x.getImageData(0,0,c.width,c.height).data,c.width,c.height)};};
  const jpeg=async(c,q)=>{const i=await load(c.toDataURL('image/jpeg',q));const d=document.createElement('canvas');d.width=i.width;d.height=i.height;const x=d.getContext('2d');x.drawImage(i,0,0);return M.imageFeatures(x.getImageData(0,0,d.width,d.height).data,d.width,d.height);};
  const items=[];for(const g of sampleGarments){try{items.push({g,img:await load(g.image)});}catch{}}
  const rows=[];const t0=performance.now();let n=0;
  const sig=(g,image)=>({category:g.category,image});
  for(const {g,img} of items){
    const base=feat(img).f();n++;
    const cases=[['resize 60%',feat(img,{scale:.6}).f(),'same'],['padding 12%',feat(img,{pad:.12}).f(),'same'],['jpeg q.45',await jpeg(feat(img).c,.45),'same'],
      ['hue +150°',feat(img,{filter:'hue-rotate(150deg) saturate(1.6)'}).f(),'same_other_color'],['invert brightness',feat(img,{filter:'invert(1)'}).f(),'same_other_color']];
    for(const [name,f,expect0] of cases){
      // Ground truth for recolours: did the colour actually change? (neutral garments barely change under a hue rotation)
      const changed=M.histIntersection(base.hist,f.hist)<0.6;
      const expect=expect0==='same_other_color'&&!changed?'same':expect0;
      const r=M.matchProducts(sig(g,base),sig(g,f));rows.push({id:g.id,pair:name,expect,got:r.kind,signals:r.signals});n++;}
  }
  for(let i=0;i<items.length;i++)for(let j=i+1;j<items.length;j++){const a=items[i],c=items[j];
    const r=M.matchProducts(sig(a.g,feat(a.img).f()),sig(c.g,feat(c.img).f()));
    rows.push({id:a.g.id+'~'+c.g.id,pair:a.g.category===c.g.category?'same category':'other category',expect:a.g.category===c.g.category?'similar|same_category':'different',got:r.kind,signals:r.signals});}
  return {rows,ms:(performance.now()-t0)/n,items:items.length};
});
const by={};for(const r of res.rows){const k=r.pair;by[k]??={n:0,ok:0,falseSame:0};by[k].n++;if(r.expect.split('|').includes(r.got))by[k].ok++;if(r.got==='same'&&r.expect!=='same')by[k].falseSame++;}
const summary={date:new Date().toISOString(),method:'exact hash + dHash + colour histogram + occupancy mask + edge-energy hash + aspect, rule fusion (core/product/match.ts)',photos:'public/media/capsule (21 sample product photos)',items:res.items,msPerImage:+res.ms.toFixed(1),by};
console.log(JSON.stringify(summary));
(await import('node:fs')).writeFileSync(new URL('../docs/ai/eval-product-match.json',import.meta.url),JSON.stringify({summary,failures:res.rows.filter(r=>!r.expect.split('|').includes(r.got))},null,1));
for(const r of res.rows.filter(r=>!r.expect.split('|').includes(r.got)).slice(0,14))console.log(r.id,r.pair,'→',r.got,JSON.stringify(r.signals));
await b.close();await vite.close();
