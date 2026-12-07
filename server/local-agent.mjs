import {execFile, spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {reply,readBody,sameOrigin} from './vision-http.mjs';

// Mac Foundation Models agent turn for the local dev server only (never deployed).
let compiled, active = 0;
async function executable() {
  if (process.platform !== 'darwin') return null;
  compiled ??= (async () => {
    const folder=await mkdtemp(join(tmpdir(),'bello-agent-'));
    const binary=join(folder,'agent');
    await promisify(execFile)('xcrun',['swiftc','-parse-as-library','-module-cache-path',join(folder,'cache'),fileURLToPath(new URL('../native/StylingAgent.swift',import.meta.url)),'-o',binary],{timeout:120000});
    return binary;
  })().catch(()=>null);
  return compiled;
}

export async function localAgent(req,res,local) {
  if(!local || !['GET','POST'].includes(req.method) || (req.method==='POST'&&!sameOrigin(req)))return reply(res,403,{available:false});
  const binary=await executable();
  if(!binary)return reply(res,200,{available:false});
  if(req.method==='GET') {
    try {const {stdout}=await promisify(execFile)(binary,['--status'],{timeout:5000});return reply(res,200,JSON.parse(stdout));}
    catch {return reply(res,200,{available:false});}
  }
  if(active>=1)return reply(res,429,{available:false});
  let body;
  try {body=await readBody(req,65536);}
  catch {return reply(res,400,{available:false});}
  if(typeof body?.system!=='string'||!Array.isArray(body.messages)||!Array.isArray(body.tools)||body.messages.length>24||body.tools.length>12)return reply(res,400,{available:false});
  if(res.destroyed)return;
  active++;
  const child=spawn(binary,[],{stdio:['pipe','pipe','ignore']});
  const stop=()=>child.kill();
  const timer=setTimeout(stop,25000);
  res.on('close',stop);
  child.stdin.on('error',()=>{});
  child.stdin.end(JSON.stringify({system:body.system,messages:body.messages,tools:body.tools}));
  res.setHeader('Content-Type','application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control','no-store');
  let bytes=0;
  child.stdout.on('data',b=>{bytes+=b.length;if(bytes>128*1024){stop();return;}if(!res.destroyed)res.write(b);});
  child.on('error',()=>{});
  child.once('close',()=>{active--;clearTimeout(timer);res.off('close',stop);if(!res.destroyed)res.end();});
}
