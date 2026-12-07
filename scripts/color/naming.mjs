// Swatch naming: nearest swatch by CIE76 (current) vs CIEDE2000, over sample garments and an sRGB grid.
import {createServer} from 'vite';
const v=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'});
try{
const {lab,deltaE2000,oklch}=await v.ssrLoadModule('/colorScience.ts');
const ok=h=>{const c=oklch(h);return [c.light,c.chroma*Math.cos(c.hue),c.chroma*Math.sin(c.hue)];};const dok=(a,b)=>{const x=ok(a),y=ok(b);return Math.hypot(x[0]-y[0],x[1]-y[1],x[2]-y[2]);};
const nearOk=hex=>swatches.reduce((b,s)=>dok(hex,s.hex)<dok(hex,b.hex)?s:b);
const {swatches,fashionColor}=await v.ssrLoadModule('/fashionColors.ts');
const {sampleGarments}=await v.ssrLoadModule('/sample.ts');
const near00=hex=>swatches.reduce((b,s)=>deltaE2000(hex,s.hex)<deltaE2000(hex,b.hex)?s:b);
for(const g of sampleGarments){const a=fashionColor(g.color,g).name,b=near00(g.color).name;if(a!==b)console.log('sample',g.name,g.color,'CIE76:',a,'CIEDE2000:',b,'OKLab:',nearOk(g.color).name);}
const hex=n=>n.toString(16).padStart(2,'0');let n=0,d=0;const ex=[];
for(let r=0;r<256;r+=32)for(let gg=0;gg<256;gg+=32)for(let b=0;b<256;b+=32){const h='#'+hex(r)+hex(gg)+hex(b);n++;const x=fashionColor(h).name,y=near00(h).name;if(x!==y){d++;if(ex.length<25)ex.push(h+' 76:'+x+' | 2000:'+y+' | OKLab:'+nearOk(h).name);}}
console.log('grid',n,'different',d);console.log(ex.join('\n'));
}finally{await v.close();}

