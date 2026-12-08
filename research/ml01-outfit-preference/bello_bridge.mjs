// Bridge from the Python experiment to BELLO's real code (no copy of the rules):
//   node bello_bridge.mjs garments          → sample wardrobe with the attributes the app derives
//   node bello_bridge.mjs score < jobs.json → rule-engine score of each outfit, with and without the
//                                             production taste model built from a user's events
// The rule score of an outfit is recommendLooks() with every piece pinned, so the engine scores exactly
// that outfit (pinning adds 0 points).
import {createServer} from 'vite';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const vite=await createServer({root,configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'});
const read=async()=>{let s='';for await(const c of process.stdin)s+=c;return JSON.parse(s);};
try{
  const {sampleGarments}=await vite.ssrLoadModule('/sample.ts');
  const L=await vite.ssrLoadModule('/lookEngine.ts');
  const H=await vite.ssrLoadModule('/outfitHarmony.ts');
  const C=await vite.ssrLoadModule('/colorScience.ts');
  const T=await vite.ssrLoadModule('/tasteModel.ts');
  const mode=process.argv[2];
  if(mode==='garments'){
    const cond={occasion:'일상',weather:'선선함'};
    const out=sampleGarments.map(g=>({id:g.id,name:g.name,category:g.category,color:g.color,material:g.material,
      lab:C.lab(g.color),styles:H.styleTags(g),occasion:Object.fromEntries(L.occasions.map(o=>[o,L.matchesOccasion(g,o)])),
      seasonMismatch:Object.fromEntries(L.climates.map(w=>[w,H.seasonMismatch(g,w)])),cond}));
    process.stdout.write(JSON.stringify(out));
  }else if(mode==='score'){
    const jobs=await read();const byId=new Map(sampleGarments.map(g=>[g.id,g]));
    const results=jobs.map(job=>{
      const options={};
      if(job.events){
        const model=T.buildTaste(job.events,sampleGarments,{today:job.today});
        options.signals=T.inferredPoints(model,sampleGarments);
      }
      return job.outfits.map(ids=>{
        const items=ids.map(id=>byId.get(id));
        const [look]=L.recommendLooks(items,job.conditions,{...options,locked:ids},1);
        // A look the engine cannot form from these pieces (should not happen for valid outfits) scores -inf.
        return look&&look.ids.length===ids.length?look.score:null;
      });
    });
    process.stdout.write(JSON.stringify(results));
  }else throw Error('mode: garments | score');
}finally{await vite.close();}
