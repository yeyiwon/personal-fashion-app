// Phase 2: model choice on a local server, light-corrected colors, and the answers people edit in place.
import assert from 'node:assert/strict';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'});
try{
  const load=p=>vite.ssrLoadModule(p),signal=new AbortController().signal;
  const {openAICompatibleAdapter}=await load('/agent/llm/adapters.ts');
  const server=ids=>async()=>new Response(JSON.stringify({data:ids.map(id=>({id}))}));
  const local=(ids,o={})=>openAICompatibleAdapter({base:'http://127.0.0.1:11434/v1',model:'a',alternatives:['b'],fetch:server(ids),...o});
  // The phase 1 defect: a running server without the model counted as available, then every request got 404.
  assert.equal(await local(['z']).available(signal),false);
  const fallback=local(['z','b']);assert.equal(await fallback.available(signal),true);assert.match(fallback.label,/· b$/);
  const first=local(['b','a']);await first.available(signal);assert.match(first.label,/· a$/);

  const {sceneLight,relight}=await load('/inference/sceneLight.ts');
  const photo=(bg,g)=>{const d=new Uint8ClampedArray(4*4000);for(let i=0;i<4000;i++)d.set([...(i%4===3?g:bg),255],i*4);return d;};
  assert.equal(sceneLight(photo([235,235,232],[30,40,80])),null,'an ordinary photo keeps its color');
  const dark=sceneLight(photo([88,88,87],[12,16,31]));assert.equal(dark.kind,'dark');
  const lifted=parseInt(relight('#0c101f',dark).slice(5),16);assert.ok(lifted>60&&lifted<110,'navy in the dark reads as navy');
  assert.equal(sceneLight(photo([245,205,130],[120,90,40])).kind,'warm');
  assert.equal(sceneLight(photo([170,110,60],[60,62,64])),null,'a wooden table is not yellow light');
  assert.equal(sceneLight(photo([0,0,0],[2,2,2])),null);

  const {paletteMatches}=await load('/paletteHarmony.ts');
  const g=(id,category,color)=>({id,category,color,name:id,condition:'착용 중'});
  const base=g('knit','상의','#28304a');
  const items=[base,g('dress','원피스','#28304a'),g('jean','하의','#4a5a80'),g('olive','아우터','#6f7a4c'),g('shoe','신발','#3a4468')];
  for(const method of ['톤온톤','보색','유사색']){
    const got=paletteMatches(base,method,items).flatMap(p=>p.item?[p.item]:[]);
    assert.equal(new Set(got.map(x=>x.category)).size,got.length,'one piece per category');
    assert.ok(!got.some(x=>x.category==='상의'||x.category==='원피스'));
  }
  assert.ok(!paletteMatches(base,'톤온톤',items).some(p=>p.item?.id==='olive'),'another hue is not tone on tone');

  const {wardrobeUsage}=await load('/agent/wardrobeUsage.ts');
  const wear=[{date:'2026-12-01',garmentIds:['knit','jean']},{date:'2026-12-02',garmentIds:['knit','shoe']}];
  const ask=q=>wardrobeUsage(q,items,wear,'2026-12-10',[],{occasion:'일상',weather:'선선함'},{},true);
  for(const q of ['착용 기록 보여줘','내 착장 기록','요즘 자주 입은 옷 보여줘','가장 많이 입는 옷 알려줘'])assert.equal(ask(q).blocks[0].type,'wear-summary',q);
  for(const q of ['옷장 분석해줘','내 옷장 활용도 보여줘','옷장 활용률'])assert.equal(ask(q).blocks[0].type,'wardrobe-map',q);
  for(const q of ['옷장 보여줘','옷장 정리해줘','오늘 코디 추천해줘','자주 입은 옷으로 코디해줘'])assert.equal(ask(q),undefined,q);
  assert.equal(ask('착용 기록 보여줘').blocks[0].counts.knit,2);

  const {wardrobeLinks}=await load('/agent/wardrobeLinks.ts');
  const {days,links}=wardrobeLinks([...wear,{date:'2027-01-01',garmentIds:['knit','olive']}],[{garmentIds:['knit','jean']}],'2026-12-02','2026-12-10');
  assert.equal(links.get('knit').get('jean'),2);assert.equal(links.get('knit').get('olive'),undefined);assert.equal(days.get('knit').size,1);
  const {validateBlock}=await load('/agent/uiBlocks.ts');
  assert.equal(validateBlock({type:'wardrobe-map'},[]),null);
  assert.equal(validateBlock({type:'palette',baseId:'nope',base:'#28304a',method:'톤온톤',colors:['#111111','#222222'],matches:[]},items).baseId,undefined);
  console.log('insight blocks, local model choice and light correction OK');
}finally{await vite.close();}
