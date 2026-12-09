// Local stand-in for API Gateway HTTP API + Cognito JWT authorizer + Lambda + DynamoDB.
// Differences from AWS (documented in docs/infra/architecture.md): HS256 tokens signed with a secret made at start
// instead of Cognito RS256/JWKS; memory store instead of DynamoDB; no throttling; plain HTTP on 127.0.0.1.
// Usage: node scripts/sync-dev-server.mjs [port]  → prints two dev tokens. Not for any network but loopback.
import http from 'node:http';
import crypto from 'node:crypto';
import {createServer} from 'vite';
export async function start(port=0){
  const v=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'});
  const {makeHandler}=await v.ssrLoadModule('/infra/lambda/sync/handler.ts');const {memoryStore}=await v.ssrLoadModule('/core/sync/server.ts');
  const store=memoryStore(),logs=[],handler=makeHandler(store,l=>logs.push(l));
  const secret=crypto.randomBytes(32);
  const b64=x=>Buffer.from(x).toString('base64url');
  const token=(sub,ttl=3600)=>{const h=b64(JSON.stringify({alg:'HS256',typ:'JWT'})),p=b64(JSON.stringify({sub,exp:Math.floor(Date.now()/1000)+ttl,token_use:'access'}));return h+'.'+p+'.'+crypto.createHmac('sha256',secret).update(h+'.'+p).digest('base64url');};
  const verify=t=>{const [h,p,s]=(t??'').split('.');if(!s)return null;const exp=crypto.createHmac('sha256',secret).update(h+'.'+p).digest();const got=Buffer.from(s,'base64url');
    if(got.length!==exp.length||!crypto.timingSafeEqual(got,exp))return null;const c=JSON.parse(Buffer.from(p,'base64url').toString());return c.exp>Date.now()/1000?c:null;};
  const srv=http.createServer(async(req,res)=>{
    const url=new URL(req.url,'http://x');let body='';for await(const ch of req)body+=ch;
    const claims=verify((req.headers.authorization??'').replace(/^Bearer /,''));
    const out=await handler({rawPath:url.pathname,requestContext:{http:{method:req.method},requestId:crypto.randomUUID(),...(claims?{authorizer:{jwt:{claims}}}:{})},queryStringParameters:Object.fromEntries(url.searchParams),body});
    res.writeHead(out.statusCode,out.headers);res.end(out.body);
  });
  await new Promise(r=>srv.listen(port,'127.0.0.1',r));
  return {port:srv.address().port,token,store,logs,close:async()=>{srv.close();await v.close();}};
}
if(import.meta.url===`file://${process.argv[1]}`){const s=await start(Number(process.argv[2]??8787));console.log(`sync dev server http://127.0.0.1:${s.port}\nuser-a token: ${s.token('user-a')}\nuser-b token: ${s.token('user-b')}`);}
