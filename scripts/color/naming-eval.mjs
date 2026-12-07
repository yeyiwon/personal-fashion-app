// Color naming methods vs reference colors with known families (scripts/vision-bench/make_color_dataset.py SOLIDS).
// Old palette + CIE76 (shipped before STEP 05) vs new palette with CIE76, CIEDE2000, OKLab, and BELLO fabric distance.
import {createServer} from 'vite';
import {readFileSync} from 'node:fs';
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'});
try{
  const {lab,deltaE2000}=await vite.ssrLoadModule('/colorScience.ts');
  const C=await vite.ssrLoadModule('/colorAnalysis.ts');
  const {swatches,VIVID_SWATCHES}=await vite.ssrLoadModule('/fashionColors.ts');
  const src=readFileSync(new URL('../vision-bench/make_color_dataset.py',import.meta.url),'utf8');
  const refs=[...src.slice(src.indexOf('SOLIDS = ['),src.indexOf(']\nPAIRS')).matchAll(/\('([^']+)', '(#[0-9a-f]{6})', '([^']+)'\)/g)].map(m=>({name:m[1],hex:m[2],family:m[3]}));
  const oldPalette=swatches.filter(s=>!VIVID_SWATCHES.includes(s.name)),newPalette=swatches;
  const d76=(a,b)=>{const x=lab(a),y=lab(b);return Math.hypot(x.light-y.light,x.a-y.a,x.b-y.b);};
  const dok=(a,b)=>{const x=C.hexToOklab(a),y=C.hexToOklab(b);return Math.hypot(x.L-y.L,x.a-y.a,x.b-y.b);};
  const nearest=(p,d)=>hex=>p.reduce((b,s)=>d(hex,s.hex)<d(hex,b.hex)?s:b);
  const methods={
    'old palette · CIE76 (기존)':nearest(oldPalette,d76),
    'new palette · CIE76':nearest(newPalette,d76),
    'new palette · CIEDE2000':nearest(newPalette,deltaE2000),
    'new palette · OKLab':nearest(newPalette,dok),
    'new palette · fabric distance (채택 후보)':hex=>C.classifyColor(hex,newPalette).swatch,
  };
  const out={};
  for(const [m,f] of Object.entries(methods)){
    const wrong=refs.filter(r=>f(r.hex).group!==r.family).map(r=>`${r.name}→${f(r.hex).name}`);
    out[m]={familyAccuracy:+((refs.length-wrong.length)/refs.length).toFixed(3),wrong};
  }
  console.log(JSON.stringify({references:refs.length,...out},null,1));
}finally{await vite.close();}
