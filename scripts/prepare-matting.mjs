// Keep inference and personal photos on the device. Serve versioned assets from BELLO's origin.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdir,mkdtemp,readFile,writeFile,copyFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../public/matting/',import.meta.url));
await mkdir(root,{recursive:true});
const files=['ort.wasm.min.js','ort-wasm-simd.wasm','ort-wasm.wasm'];
async function download(url){
  const response=await fetch(url,{signal:AbortSignal.timeout(120000)});
  if(!response.ok)throw Error(response.status+' '+url);
  return Buffer.from(await response.arrayBuffer());
}
const hash=(data,algo,encoding='hex')=>createHash(algo).update(data).digest(encoding);
const read=name=>readFile(join(root,name)).catch(()=>Buffer.alloc(0));
const runtime=await Promise.all(files.map(read));
if(!runtime[0].length || runtime.slice(1).some(b=>b.length<8||b.readUInt32BE(0)!==0x0061736d)){
  const version='1.17.3';
  const meta=JSON.parse((await download('https://registry.npmjs.org/onnxruntime-web/'+version)).toString());
  const archive=await download('https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-'+version+'.tgz');
  if(meta.dist.integrity!=='sha512-'+hash(archive,'sha512','base64'))throw Error('ONNX Runtime package integrity failed');
  const tmp=await mkdtemp(join(tmpdir(),'bello-ort-'));
  try{
    const tgz=join(tmp,'runtime.tgz');await writeFile(tgz,archive);
    execFileSync('tar',['-xzf',tgz,'-C',tmp,...files.map(name=>'package/dist/'+name)]);
    for(const name of files)await copyFile(join(tmp,'package','dist',name),join(root,name));
  }finally{await rm(tmp,{recursive:true,force:true});}
}
const model='u2netp.onnx',digest='8e83ca70e441ab06c318d82300c84806';
if(hash(await read(model),'md5')!==digest){
  const bytes=await download('https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx');
  if(hash(bytes,'md5')!==digest)throw Error('U2NETP model integrity failed');
  await writeFile(join(root,model),bytes);
}
const expected={
  'u2netp.onnx':'309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8',
  'ort.wasm.min.js':'654435ead2d823e56d5893ec53be49f6ddb7e827096561aae63501071470cf23',
  'ort-wasm-simd.wasm':'6783fcd6647ce1b426a527c31412a9c40894552faa609e9c931b3239a3438071',
  'ort-wasm.wasm':'969afd00c79afead28a90b6acd01bd64abe4b5ac8bc9650c3dee3aefc6e0cea6',
};
for(const [name,digest] of Object.entries(expected)){
  if(hash(await read(name),'sha256')!==digest)throw Error('Asset verification failed: '+name);
}
console.log('U2NETP and ONNX Runtime Web ready');
