// STEP 05 color checks: naming (vivid green/blue no longer become pale swatches), palette extraction
// from garment pixels only (shading merged, stripes split, accents found, background ignored),
// palette validation, and the engine's use of secondary colors.
import assert from 'node:assert/strict';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'});
let passed=0;const ok=async(name,fn)=>{await fn();passed++;console.log('✓ '+name);};
try{
  const {fashionColor}=await vite.ssrLoadModule('/fashionColors.ts');
  const C=await vite.ssrLoadModule('/colorAnalysis.ts');
  const {garmentFields}=await vite.ssrLoadModule('/domain.ts');
  const {paletteEcho,patternLoad}=await vite.ssrLoadModule('/outfitHarmony.ts');
  const {recommendLooks}=await vite.ssrLoadModule('/lookEngine.ts');
  const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
  // A garment image: w×h, `paint(x,y)` gives [r,g,b] inside the garment; outside is opaque red background with alpha 0.
  const image=(w,h,paint,inside=()=>true)=>{const d=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;const on=inside(x,y);const [r,g,b]=on?paint(x,y):[230,20,20];d[i]=r;d[i+1]=g;d[i+2]=b;d[i+3]=on?255:0;}return d;};
  const shade=(hex,k)=>rgb(hex).map(v=>Math.max(0,Math.min(255,Math.round(v*k))));

  await ok('naming: vivid and deep colors keep their family (the STEP 04 bug)',async()=>{
    const cases=[['#4cbb17','그린'],['#00c040','그린'],['#1e5cff','블루'],['#0047ab','블루'],['#4169e1','블루'],['#007c80','블루'],['#d4a017','옐로'],['#6a2c91','퍼플'],['#e0457b','핑크'],['#b7410e','오렌지'],['#f6f6f4','무채색'],['#1b1b1d','무채색']];
    for(const [hex,family] of cases)assert.equal(fashionColor(hex).group,family,hex+' → '+fashionColor(hex).name);
    assert.notEqual(fashionColor('#4cbb17').name,'버터 옐로');assert.notEqual(fashionColor('#1e5cff').name,'라일락');
  });
  await ok('palette: one shaded fabric stays one color; background pixels are ignored',async()=>{
    const d=image(120,160,(x,y)=>shade('#4cbb17',0.62+0.5*((x+y)%40)/40),(x,y)=>x>10&&x<110&&y>8&&y<150);
    const p=C.garmentPalette(d,120,160);
    assert.equal(p.colors.length,1,JSON.stringify(p.colors));assert.equal(fashionColor(p.colors[0].hex).group,'그린');
    assert.ok(!p.colors.some(c=>fashionColor(c.hex).group==='레드'),'red background must not appear');
  });
  await ok('palette: stripes give two colors with their area ratios; tiny print gives an accent',async()=>{
    const stripes=C.garmentPalette(image(100,100,(x,y)=>(Math.floor(y/10)%5<3?rgb('#f6f6f4'):rgb('#1f2a44')).map(v=>v)),100,100);
    assert.equal(stripes.colors.length,2);assert.ok(Math.abs(stripes.colors[0].ratio-0.6)<0.05&&Math.abs(stripes.colors[1].ratio-0.4)<0.05,JSON.stringify(stripes.colors));
    assert.equal(stripes.colors[1].role,'secondary');assert.equal(stripes.multicolor,true);
    const print=C.garmentPalette(image(100,100,(x,y)=>((x*7+y*13)%100<8?rgb('#f4e04d'):rgb('#1b1b1d'))),100,100);
    assert.equal(fashionColor(print.colors[0].hex).group,'무채색');assert.ok(print.colors.some(c=>c.role==='accent'&&fashionColor(c.hex).group==='옐로'),JSON.stringify(print.colors));
    const empty=C.garmentPalette(new Uint8ClampedArray(400),10,10);assert.deepEqual(empty.colors,[]);
  });
  await ok('palette: navy and sky blue are two tones, not one shaded fabric',async()=>{
    assert.equal(C.sameFabric(C.hexToOklab('#1f2a44'),C.hexToOklab('#87ceeb')),false);
    assert.equal(C.sameFabric(C.hexToOklab('#4cbb17'),C.hexToOklab('#2f7a0e')),true);
    assert.equal(C.sameFabric(C.hexToOklab('#f6f6f4'),C.hexToOklab('#8a8b8e')),false);
  });
  await ok('storage: palette is validated and kept with the garment',async()=>{
    const f=garmentFields({name:'스트라이프 셔츠',category:'상의',palette:[{hex:'#F6F6F4',ratio:.6,role:'primary'},{hex:'#1f2a44',ratio:.4,role:'secondary'}]},'#f6f6f4');
    assert.equal(f.palette.length,2);assert.equal(f.palette[0].hex,'#f6f6f4');
    assert.throws(()=>garmentFields({name:'x',category:'상의',palette:[{hex:'red',ratio:2,role:'x'}]},'#000000'));
  });
  await ok('engine: a repeated secondary color ties the look; a clashing one costs; two patterns are busy',async()=>{
    const stripe={id:'s',name:'스트라이프 셔츠',category:'상의',color:'#f6f6f4',palette:[{hex:'#f6f6f4',ratio:.6,role:'primary'},{hex:'#1f2a44',ratio:.4,role:'secondary'}]};
    const navyPants={id:'p',name:'네이비 팬츠',category:'하의',color:'#1f2a44'};
    assert.ok(paletteEcho(stripe,navyPants).points>0);
    const redBlock={id:'r',name:'배색 니트',category:'상의',color:'#1b1b1d',palette:[{hex:'#1b1b1d',ratio:.55,role:'primary'},{hex:'#c8102e',ratio:.45,role:'secondary'}]};
    const greenPants={id:'g',name:'초록 팬츠',category:'하의',color:'#2f9a45'};
    assert.ok(paletteEcho(redBlock,greenPants).points<0);
    assert.equal(paletteEcho({id:'a',name:'a',category:'상의',color:'#f6f6f4'},navyPants),null,'no palette, no opinion');
    assert.ok(patternLoad([stripe,{...redBlock,category:'하의'}]).points<0);
    const items=[stripe,navyPants,greenPants,{id:'k',name:'블랙 슬랙스',category:'하의',color:'#1b1b1d'}];
    const look=recommendLooks(items,{occasion:'일상',weather:'선선함'},{locked:['s']},1)[0];
    assert.ok(look.ids.includes('p'),'navy pants should be chosen to echo the stripe: '+look.ids);
  });
  console.log(`\n${passed} color checks passed`);
}finally{await vite.close();}
