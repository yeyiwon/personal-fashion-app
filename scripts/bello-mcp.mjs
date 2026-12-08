#!/usr/bin/env node
// BELLO MCP server (stdio, local only, read-only).
//   BELLO_DATA=~/bello-backup.json BELLO_MCP_TOKEN=<24+ chars> node scripts/bello-mcp.mjs
// Auth: by default the client must send the token in initialize params._meta.authorization.
// With BELLO_MCP_STDIO=trusted the process boundary is the authentication (standard MCP clients such
// as desktop apps launch the server themselves from the person's own config and cannot add _meta);
// the token is still required to start, and scopes stay read-only. Every request is
// written to the audit log (default ./bello-mcp-audit.jsonl) with tool names and argument KEYS only.
// No network listener is opened; nothing here reaches the internet.
import {readFileSync,appendFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {timingSafeEqual} from 'node:crypto';
import {createServer as vite} from 'vite';
const token=process.env.BELLO_MCP_TOKEN??'',data=process.env.BELLO_DATA,auditPath=process.env.BELLO_MCP_AUDIT??'bello-mcp-audit.jsonl';
if(token.length<24||!data){process.stderr.write('BELLO_MCP_TOKEN(24자 이상)과 BELLO_DATA(백업 JSON 경로)가 필요합니다.\n');process.exit(2);}
const v=await vite({root:new URL('..',import.meta.url).pathname,configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'silent'});
const {createServer}=await v.ssrLoadModule('/core/mcp/server.ts');
const {belloServerTools,loadExport}=await v.ssrLoadModule('/agent/mcpTools.ts');
const store=loadExport(JSON.parse(readFileSync(data,'utf8')));
const same=(a,b)=>{const x=Buffer.from(String(a)),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);};
const server=createServer({name:'bello',version:'0.1.0',tools:belloServerTools(),context:()=>store,
  authenticate:c=>process.env.BELLO_MCP_STDIO==='trusted'||same(c,token)?{id:process.env.BELLO_MCP_STDIO==='trusted'?'stdio-launcher':'local',scopes:['read']}:null,
  audit:e=>{try{appendFileSync(auditPath,JSON.stringify(e)+'\n');}catch{}}});
const rl=createInterface({input:process.stdin});
rl.on('line',async line=>{let msg;try{msg=JSON.parse(line);}catch{process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}})+'\n');return;}
  const res=await server.handle(msg);if(res)process.stdout.write(JSON.stringify(res)+'\n');});
rl.on('close',()=>v.close());
