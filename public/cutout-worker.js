/* BELLO on-device inference. Only the pinned runtime and model are fetched. */
let session;
async function loadModel(){
  if(!session){
    importScripts('/matting/ort.wasm.min.js');
    ort.env.wasm.wasmPaths='/matting/';
    ort.env.wasm.numThreads=1;
    session=ort.InferenceSession.create('/matting/u2netp.onnx',{executionProviders:['wasm']});
  }
  return session;
}
self.onmessage=async ({data:{rgb}})=>{
  try{
    const model=await loadModel(),n=320*320,channels=new Float32Array(3*n);
    let max=1;
    for(let i=0;i<n;i++)max=Math.max(max,rgb[i*4],rgb[i*4+1],rgb[i*4+2]);
    const mean=[.485,.456,.406],sd=[.229,.224,.225];
    for(let c=0;c<3;c++)for(let i=0;i<n;i++)channels[c*n+i]=(rgb[i*4+c]/max-mean[c])/sd[c];
    const input=new ort.Tensor('float32',channels,[1,3,320,320]);
    const result=await model.run({[model.inputNames[0]]:input},[model.outputNames[0]]);
    const scores=result[model.outputNames[0]].data;
    let low=Infinity,high=-Infinity;
    for(const x of scores){low=Math.min(low,x);high=Math.max(high,x);}
    if(!(high-low>.1))throw Error('empty mask');
    const mask=Uint8ClampedArray.from(scores,x=>255*(x-low)/(high-low));
    self.postMessage({mask},[mask.buffer]);
  }catch{self.postMessage({error:true});}
};
