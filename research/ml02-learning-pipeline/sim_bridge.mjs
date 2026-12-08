// The simulator asks BELLO's real code for recommendation sessions, so simulated data has exactly the
// app's format and features (learning/snapshot.ts). Input: {days:[{conditions, now, wear, feedback, tastePoints, k}]}.
// Output: one session per day with the policy's top-k candidates (recommendLooks, production options).
import {createServer} from 'vite';import path from 'node:path';import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
globalThis.localStorage={getItem:()=>null,setItem(){},removeItem(){}};globalThis.window??=globalThis;
globalThis.location??={search:'',hash:'',hostname:'localhost',pathname:'/'};
const vite=await createServer({root,configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'});
let s='';for await(const c of process.stdin)s+=c;const job=JSON.parse(s);
try{
  const {sampleGarments}=await vite.ssrLoadModule('/sample.ts');
  const S=await vite.ssrLoadModule('/learning/snapshot.ts');
  const L=await vite.ssrLoadModule('/lookEngine.ts');
  const F=await vite.ssrLoadModule('/learning/features.ts');
  const out=job.days.map(d=>{
    const options={memory:{inferred:d.tastePoints??{}}};
    const looks=L.recommendLooks(sampleGarments,d.conditions,{...options,variation:0},d.k??8).map(l=>l.ids);
    return S.buildSession({surface:'home-strip',garments:sampleGarments,candidates:looks,conditions:d.conditions,weatherSource:'forecast',options,
      wear:d.wear??[],feedback:d.feedback??[],tastePoints:d.tastePoints??{},personalize:true,now:new Date(d.now)});
  });
  process.stdout.write(JSON.stringify({featureNames:F.FEATURE_NAMES,sessions:out}));
}finally{await vite.close();}
