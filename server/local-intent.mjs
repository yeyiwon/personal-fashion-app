import {execFile, spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {reply,readBody,sameOrigin} from './vision-http.mjs';

let compiled, active = 0;
async function executable() {
  if (process.platform !== 'darwin') return null;
  compiled ??= (async () => {
    const folder=await mkdtemp(join(tmpdir(),'bello-language-'));
    const binary=join(folder,'intent');
    await promisify(execFile)('xcrun',['swiftc','-parse-as-library','-module-cache-path',join(folder,'cache'),fileURLToPath(new URL('../native/StylingIntent.swift',import.meta.url)),'-o',binary],{timeout:90000});
    return binary;
  })().catch(()=>null);
  return compiled;
}

export async function localIntent(req,res,local) {
  if(!local || !['GET','POST'].includes(req.method) || (req.method==='POST'&&!sameOrigin(req)))return reply(res,403,{available:false});
  const binary=await executable();
  if(!binary)return reply(res,200,{available:false});
  if(req.method==='GET') {
    try {const {stdout}=await promisify(execFile)(binary,['--status'],{timeout:5000});return reply(res,200,JSON.parse(stdout));}
    catch {return reply(res,200,{available:false});}
  }
  if(active>=2)return reply(res,429,{available:false});
  let body;
  try {body=await readBody(req,12288);}
  catch {return reply(res,400,{available:false});}
  const text=body?.text;
  if(typeof text!=='string'||!text.trim()||text.length>280)return reply(res,400,{available:false});
  const summary=body.sentences!==undefined;
  if(summary && (!Array.isArray(body.sentences)||body.sentences.length<1||body.sentences.length>4||
      body.sentences.some(s=>typeof s!=='string'||!s.trim()||s.length>160)))return reply(res,400,{available:false});
  if(body.context!==undefined&&(typeof body.context!=='string'||body.context.length>6000))return reply(res,400,{available:false});
  if(res.destroyed)return;
  active++;
  const child=spawn(binary,summary?['--summary']:[],{stdio:['pipe','pipe','ignore']});
  const stop=()=>child.kill();
  const timer=setTimeout(stop,20000);
  res.on('close',stop);child.stdin.on('error',()=>{});child.stdin.end(summary?JSON.stringify({request:text,sentences:body.sentences,context:body.context}):body.context?JSON.stringify({request:text,context:body.context}):text);
  if(summary){
    res.setHeader('Content-Type','application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control','no-store');
  }
  let out='';
  let bytes=0;
  child.stdout.on('data',b=>{
    bytes+=b.length;
    if(bytes>(summary?96*1024:8192)){stop();return;}
    if(summary){if(!res.destroyed)res.write(b);}else out+=b;
  });
  child.on('error',()=>{});
  child.once('close',code=>{active--;clearTimeout(timer);res.off('close',stop);
    if(res.destroyed)return;
    if(summary){res.end();return;}
    try {if(code!==0)throw new Error();return reply(res,200,JSON.parse(out));}
    catch {return reply(res,503,{available:false});}
  });
}
