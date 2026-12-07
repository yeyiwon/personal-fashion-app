// Scores run_color.py output against the color ground truth: primary family and name accuracy,
// primary ΔE2000 to the intrinsic fabric color, secondary detection, false secondaries on solids,
// ratio error. For both masks: true mask (color method alone) and the app's own mask.
import {createServer} from 'vite';
import {readFileSync} from 'node:fs';
const file=process.argv[2]??'/tmp/color-run.json';
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'});
try{
  const {lab,deltaE2000}=await vite.ssrLoadModule('/colorScience.ts');
  const C=await vite.ssrLoadModule('/colorAnalysis.ts');
  const {swatches,VIVID_SWATCHES,fashionColor}=await vite.ssrLoadModule('/fashionColors.ts');
  const rows=JSON.parse(readFileSync(file,'utf8'));
  const oldPalette=swatches.filter(s=>!VIVID_SWATCHES.includes(s.name));
  const d76=(a,b)=>{const x=lab(a),y=lab(b);return Math.hypot(x.light-y.light,x.a-y.a,x.b-y.b);};
  const near=(p,d)=>hex=>p.reduce((b,s)=>d(hex,s.hex)<d(hex,b.hex)?s:b);
  const namers={old:near(oldPalette,d76),cie76:near(swatches,d76),ciede2000:near(swatches,deltaE2000),fabric:hex=>C.classifyColor(hex,swatches).swatch,shipped:hex=>fashionColor(hex)};
  const pct=(n,d)=>d?+(n/d).toFixed(3):null;
  const med=a=>{const s=[...a].sort((x,y)=>x-y);return s.length?+s[Math.floor(s.length/2)].toFixed(1):null;};
  const report={};
  for(const mask of ['gt','app']){
    const r=rows.filter(x=>x.palette[mask]&&x.old[mask]);
    const configs={
      '기존 (단일색 추출 + 기존 견본 CIE76)':x=>({hex:x.old[mask],name:namers.old}),
      '단일색 추출 + 새 견본 fabric':x=>({hex:x.old[mask],name:namers.fabric}),
      '팔레트 추출 + 새 견본 CIE76':x=>({hex:x.palette[mask].colors[0]?.hex,name:namers.cie76}),
      '팔레트 추출 + 새 견본 CIEDE2000':x=>({hex:x.palette[mask].colors[0]?.hex,name:namers.ciede2000}),
      '팔레트 추출 + 새 견본 fabric (채택)':x=>({hex:x.palette[mask].colors[0]?.hex,name:namers.fabric}),
    };
    const byConfig={};
    for(const [label,f] of Object.entries(configs)){
      let fam=0,wrong=[];const dE=[];const byCast={};
      for(const x of r){
        const {hex,name}=f(x);const t=x.truth.palette[0];if(!hex)continue;
        const got=name(hex);const ok=got.group===t.family;
        if(ok)fam++;else wrong.push(`${x.id.slice(0,34)}: ${t.name}→${got.name}`);
        dE.push(deltaE2000(hex,t.hex));
        const c=x.truth.cast;byCast[c]=byCast[c]??[0,0];byCast[c][0]+=ok?1:0;byCast[c][1]++;
      }
      byConfig[label]={primaryFamily:pct(fam,r.length),medianPrimaryDE2000:med(dE),byCast:Object.fromEntries(Object.entries(byCast).map(([k,[a,b]])=>[k,pct(a,b)])),wrong:wrong.slice(0,12)};
    }
    // secondary colors (palette only; the old extractor has none)
    const multi=r.filter(x=>x.truth.palette.length>1&&x.truth.palette[1].ratio>=0.12);
    const solids=r.filter(x=>x.truth.palette.length===1);
    const printCases=r.filter(x=>x.truth.pattern==='print');
    let found=0;const ratioErr=[];
    for(const x of multi){
      const t=x.truth.palette[1];const cand=x.palette[mask].colors.slice(1).find(c=>namers.fabric(c.hex).group===t.family);
      if(cand){found++;ratioErr.push(Math.abs(cand.ratio-t.ratio));}
    }
    const falseSecondary=solids.filter(x=>x.palette[mask].colors.some(c=>c.role==='secondary'));
    const accentFound=printCases.filter(x=>x.palette[mask].colors.slice(1).some(c=>namers.fabric(c.hex).group===x.truth.palette[1].family)).length;
    report[mask==='gt'?'정답 마스크':'앱 마스크(모델 우선)']={cases:r.length,configs:byConfig,
      secondary:{multicolorCases:multi.length,recall:pct(found,multi.length),medianRatioError:med(ratioErr.map(e=>e*100)),
        falseSecondaryOnSolids:`${falseSecondary.length}/${solids.length}`,falseList:falseSecondary.map(x=>x.id.slice(0,34)+' '+x.palette[mask].colors.map(c=>c.hex+':'+c.ratio).join(' ')).slice(0,8),
        printAccentRecall:pct(accentFound,printCases.length)},
      timeMs:{palette:med(rows.map(x=>x.paletteMs)),old:med(rows.map(x=>x.oldMs))}};
  }
  console.log(JSON.stringify(report,null,1));
}finally{await vite.close();}
