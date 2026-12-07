import {createServer} from 'vite';
const v=await createServer({root:'/home/claude/bello',configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'});
const {lab,oklch,deltaE2000}=await v.ssrLoadModule('/colorScience.ts');
const {swatches}=await v.ssrLoadModule('/fashionColors.ts');
const {sampleGarments}=await v.ssrLoadModule('/sample.ts');
// Known reference pairs (Sharma 2005 test data, first rows): dE00 expected
const sharma=[[[50,2.6772,-79.7751],[50,0,-82.7485],2.0425],[[50,3.1571,-77.2803],[50,0,-82.7485],2.8615],[[50,2.8361,-74.02],[50,0,-82.7485],3.4412]];
const cols=[...swatches.map(s=>({n:s.name,h:s.hex})),...sampleGarments.map(g=>({n:g.name,h:g.color}))];
const gap=(f,a,b)=>{const x=f(a),y=f(b);return Math.abs(Math.atan2(Math.sin(x.hue-y.hue),Math.cos(x.hue-y.hue)))*180/Math.PI;};
const cls=(f,a,b,lim)=>{const x=f(a),y=f(b);if(x.chroma<lim||y.chroma<lim)return 'neutral';const g=gap(f,a,b);return g<35?'similar':g>=60?'apart':'mid';};
let n=0,diff=[];
for(let i=0;i<cols.length;i++)for(let j=i+1;j<cols.length;j++){n++;const a=cols[i].h,b=cols[j].h;
 const c1=cls(lab,a,b,12),c2=cls(oklch,a,b,3.2);if(c1!==c2)diff.push([cols[i].n,cols[j].n,c1,c2,Math.round(gap(lab,a,b)),Math.round(gap(oklch,a,b)),deltaE2000(a,b).toFixed(1)]);}
console.log('pairs',n,'different class',diff.length);
for(const d of diff.slice(0,40))console.log(d.join(' | '));
await v.close();
