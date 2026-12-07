// Old greedy engine (origin/main lookEngine.ts copied to .style-eval-old.ts) vs the beam engine on
// generated wardrobes. Counts outfit-level problems; not part of npm test.
// usage: git show origin/main:lookEngine.ts > .style-eval-old.ts && node scripts/style-engine-eval.mjs
import {createServer} from 'vite';
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
try{
  const now=await vite.ssrLoadModule('/lookEngine.ts');
  const old=await vite.ssrLoadModule('/.style-eval-old.ts');
  const {neutral,styleTags,seasonMismatch}=await vite.ssrLoadModule('/outfitHarmony.ts');
  const {lab}=await vite.ssrLoadModule('/colorScience.ts');
  let seed=11;const rnd=()=>((seed=(seed*1103515245+12345)%2147483648)/2147483648);
  const pick=a=>a[Math.floor(rnd()*a.length)];
  const colors=['#202020','#f4f4f2','#838489','#f1ead7','#c7b49b','#293347','#536a83','#b68e61','#616942','#773e4c','#bb3238','#1f8a3a','#e6d18a','#bd8795','#2f6fd6','#e2711d'];
  const names={상의:['니트','셔츠','티셔츠','블라우스','후드','맨투맨','리넨 반팔 셔츠'],하의:['데님','슬랙스','와이드 팬츠','스커트','조거 팬츠','트라우저'],아우터:['울 코트','트렌치','블레이저','패딩','윈드브레이커','데님 재킷'],원피스:['원피스','니트 원피스'],신발:['스니커','로퍼','부츠','러닝화','슬링백'],가방:['토트','숄더백','백팩']};
  const seasons=['','','','사계절','여름','겨울','봄/가을'];
  const wardrobe=()=>Object.entries({상의:6,하의:5,아우터:3,원피스:1,신발:3,가방:2}).flatMap(([c,n])=>Array.from({length:n},(_,i)=>{
    const name=pick(names[c]),season=/리넨|반팔/.test(name)?'여름':/패딩|울/.test(name)?'겨울':pick(seasons);
    return {id:c+i,category:c,name,color:pick(colors),season,condition:'착용 중',price:null,createdAt:'',updatedAt:'',ownership:rnd()<.12?'candidate':'owned'};}));
  const problems=(look,ctx)=>{
    const p={clash:0,formalSporty:0,season:0,loud:0,avoided:0,recent:0,wishlist:0};
    for(let i=0;i<look.length;i++)for(let j=i+1;j<look.length;j++){
      const a=look[i],b=look[j],x=lab(a.color),y=lab(b.color);
      const gap=Math.abs(Math.atan2(Math.sin(x.hue-y.hue),Math.cos(x.hue-y.hue)))*180/Math.PI;
      if(!neutral(a.color)&&!neutral(b.color)&&gap>=60&&x.chroma>32&&y.chroma>32)p.clash++;
      const s=[styleTags(a),styleTags(b)];if((s[0].includes('formal')&&s[1].includes('sporty'))||(s[1].includes('formal')&&s[0].includes('sporty')))p.formalSporty++;
    }
    p.season=look.filter(g=>seasonMismatch(g,ctx.weather)).length;
    p.loud=Math.max(0,look.filter(g=>!neutral(g.color)&&lab(g.color).chroma>42).length-2);
    p.avoided=look.filter(g=>g.color===ctx.avoid).length;
    // Avoidable: another owned piece of the same category without that problem existed.
    const alt=(g,bad)=>ctx.items.some(o=>o.category===g.category&&o.id!==g.id&&(!o.ownership||o.ownership==='owned')&&!bad(o));
    p.avoidedAvoidable=look.filter(g=>g.color===ctx.avoid&&alt(g,o=>o.color===ctx.avoid)).length;
    p.seasonAvoidable=look.filter(g=>seasonMismatch(g,ctx.weather)&&alt(g,o=>seasonMismatch(o,ctx.weather))).length;
    p.recent=look.filter(g=>ctx.yesterday.includes(g.id)).length;
    p.wishlist=look.filter(g=>g.ownership==='candidate'&&ctx.items.some(o=>o.category===g.category&&o.ownership==='owned')).length;
    return p;
  };
  const sum={old:{},now:{}},distinct={old:0,now:0};let looks=0,ms={old:0,now:0};
  for(let n=0;n<300;n++){
    const items=wardrobe(),weather=pick(['선선함','따뜻함','추움','비·눈']),occasion=pick(['일상','출근','데이트','여행']);
    const avoid=pick(colors),yesterday=items.filter(()=>rnd()<.2).map(g=>g.id);
    // The old engine got stated taste as signals (TripWorkspace merged them: -18 per avoided match).
    const oldSignals=Object.fromEntries(items.filter(g=>g.color===avoid).map(g=>[g.id,-18]));
    const memory={explicit:[{terms:['AVOID'],avoid:true}],wear:[{date:'2026-12-06',garmentIds:yesterday}],today:'2026-12-07',colorName:g=>g.color===avoid?'AVOID':''};
    const ctx={weather,avoid,yesterday,items};
    let t=performance.now();const a=old.suggestions(items,{occasion,weather},{signals:oldSignals});ms.old+=performance.now()-t;
    t=performance.now();const b=now.suggestions(items,{occasion,weather},{memory});ms.now+=performance.now()-t;
    distinct.old+=new Set(a.map(l=>l.map(g=>g.id).sort().join())).size;distinct.now+=new Set(b.map(l=>l.map(g=>g.id).sort().join())).size;
    for(const [k,ls] of [['old',a],['now',b]])for(const l of ls){const p=problems(l,ctx);for(const key in p)sum[k][key]=(sum[k][key]??0)+p[key];}
    looks+=3;
  }
  console.log(JSON.stringify({wardrobes:300,looksEach:looks,old:{...sum.old,distinctLooks:distinct.old,msPerCall:+(ms.old/300).toFixed(2)},now:{...sum.now,distinctLooks:distinct.now,msPerCall:+(ms.now/300).toFixed(2)}},null,1));
}finally{await vite.close();}
