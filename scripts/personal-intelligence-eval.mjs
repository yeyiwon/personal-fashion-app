// Simulated users (not real people): does recommendation quality improve with use, and does habit
// get mistaken for taste? 60 generated wardrobes x 30 days, three systems on identical data:
//   none   - no learning (stated taste only)
//   legacy - pre-STEP 04 inferred taste: raw affinity counts (save +3, wear +5)
//   taste  - STEP 04 taste model (weighted, decaying, capped; swaps and rejections count)
// Each persona has two liked color families, one disliked style, and a "habit" coat worn every day
// because it is warm, though disliked. Not part of npm test.  node scripts/personal-intelligence-eval.mjs
import {createServer} from 'vite';
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'});
try{
  const {recommendLooks,affinity}=await vite.ssrLoadModule('/lookEngine.ts');
  const T=await vite.ssrLoadModule('/tasteModel.ts');
  const {styleTags}=await vite.ssrLoadModule('/outfitHarmony.ts');
  const {fashionColor}=await vite.ssrLoadModule('/fashionColors.ts');
  let seed=7;const rnd=()=>((seed=(seed*1103515245+12345)%2147483648)/2147483648);
  const pick=a=>a[Math.floor(rnd()*a.length)];
  const colors=['#202020','#f4f4f2','#838489','#f1ead7','#c7b49b','#293347','#536a83','#b68e61','#616942','#773e4c','#bb3238','#1f8a3a','#e6d18a','#bd8795','#2f6fd6','#e2711d'];
  const names={상의:['니트','셔츠','티셔츠','블라우스','후드','맨투맨'],하의:['데님','슬랙스','와이드 팬츠','스커트','조거 팬츠','트라우저'],아우터:['울 코트','트렌치','블레이저','패딩','데님 재킷'],신발:['스니커','로퍼','부츠','러닝화'],가방:['토트','숄더백','백팩']};
  const day=i=>'2026-11-'+String(i+1).padStart(2,'0');
  const systems=['none','legacy','taste'];
  const out=Object.fromEntries(systems.map(s=>[s,{acceptEarly:0,acceptLate:0,utilEarly:0,utilLate:0,habitLate:0,dislikedLate:0,n:0}]));
  for(let u=0;u<60;u++){
    const items=Object.entries({상의:7,하의:5,아우터:4,신발:4,가방:2}).flatMap(([c,n])=>Array.from({length:n},(_,i)=>({id:`${c}${i}`,category:c,name:pick(names[c]),color:pick(colors),condition:'착용 중',price:null,createdAt:'',updatedAt:''})));
    const fam=g=>fashionColor(g.color,g).name;
    const fams=[...new Set(items.map(fam))];const liked=new Set([pick(fams),pick(fams)]);
    const dislikedStyle=pick(['sporty','formal','casual']);
    const coats=items.filter(g=>g.category==='아우터');const habit=coats.find(g=>!liked.has(fam(g)))??coats[0];
    const util=g=>(liked.has(fam(g))?1:0)-(styleTags(g).includes(dislikedStyle)?1:0)-(g.id===habit.id?1.2:0);
    const lookUtil=ids=>{const ps=ids.map(id=>items.find(g=>g.id===id));return ps.reduce((n,g)=>n+util(g),0)/ps.length;};
    for(const sys of systems){
      const outfits=[],wear=[],feedback=[];
      for(let d=0;d<30;d++){
        const cond={occasion:'일상',weather:d%3?'선선함':'추움'};
        let memory={wear,feedback,today:day(d)};
        if(sys==='legacy')memory={...memory,inferred:affinity(outfits,wear)};
        if(sys==='taste'){const m=T.buildTaste(T.eventsFrom({outfits,wear,feedback}),items,{today:day(d)});memory={...memory,inferred:T.inferredPoints(m,items)};}
        if(sys==='none')memory={today:day(d)};
        const looks=recommendLooks(items,cond,{memory},3).map(l=>l.ids);
        if(!looks.length)continue;
        const scored=looks.map(ids=>({ids,u:lookUtil(ids)})).sort((a,b)=>b.u-a.u);
        const best=scored[0];const late=d>=20,early=d<10;const o=out[sys];
        if(early)o.utilEarly+=lookUtil(looks[0]);if(late){o.utilLate+=lookUtil(looks[0]);o.habitLate+=looks[0].includes(habit.id)?1:0;
          o.dislikedLate+=looks[0].filter(id=>styleTags(items.find(g=>g.id===id)).includes(dislikedStyle)).length;}
        let worn;
        if(best.u>=0.25){
          if(early)o.acceptEarly++;if(late)o.acceptLate++;
          feedback.push({kind:'accepted',ids:best.ids,at:day(d)});worn=best.ids;
          if(best.u>=0.5&&rnd()<0.4)outfits.push({garmentIds:best.ids,createdAt:day(d)});
        }else{
          // swap the worst piece for the best one of its category, as a person would
          const ids=[...looks[0]];const worst=ids.reduce((a,b)=>util(items.find(g=>g.id===a))<=util(items.find(g=>g.id===b))?a:b);
          const cat=items.find(g=>g.id===worst).category;
          const alt=items.filter(g=>g.category===cat&&!ids.includes(g.id)).sort((a,b)=>util(b)-util(a))[0];
          if(alt){feedback.push({kind:'swapped',ids:ids.map(x=>x===worst?alt.id:x),removed:worst,added:alt.id,at:day(d)});worn=ids.map(x=>x===worst?alt.id:x);}
          else{feedback.push({kind:'rejected',ids,at:day(d)});worn=ids;}
        }
        // habit: the warm coat is worn on cold days whatever was suggested
        if(cond.weather==='추움'&&!worn.includes(habit.id))worn=[...worn.filter(id=>items.find(g=>g.id===id).category!=='아우터'),habit.id];
        wear.push({date:day(d),garmentIds:worn});
      }
      out[sys].n++;
    }
  }
  const rows=systems.map(s=>{const o=out[s];return {system:s,acceptDays1to10:+(o.acceptEarly/(o.n*10)).toFixed(3),acceptDays21to30:+(o.acceptLate/(o.n*10)).toFixed(3),
    utilityFirstLookEarly:+(o.utilEarly/(o.n*10)).toFixed(3),utilityFirstLookLate:+(o.utilLate/(o.n*10)).toFixed(3),
    dislikedHabitCoatInFirstLookLate:+(o.habitLate/(o.n*10)).toFixed(3),dislikedStylePiecesLate:+(o.dislikedLate/(o.n*10)).toFixed(3)};});
  console.table(rows);console.log(JSON.stringify(rows));
}finally{await vite.close();}
