import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from '../public/_worker.js';
const frontend='https://tiktok-academy-live.pages.dev',backend='https://backend.example.test',key='k'.repeat(40);
const assets={fetch:async()=>new Response('static')};
const env={FRONTEND_ORIGIN:frontend,LIVE_BACKEND_ORIGIN:backend,LIVE_GATEWAY_KEY:key,ASSETS:assets};
test('Pages proxy leaves assets untouched and API/socket fail closed without secrets',async()=>{
 assert.equal(await (await worker.fetch(new Request(frontend+'/'),{ASSETS:assets})).text(),'static');
 assert.equal((await worker.fetch(new Request(frontend+'/api/temple/state'),{ASSETS:assets})).status,503);
 for(const url of ['http://backend.example.test','https://user:password@backend.example.test','https://backend.example.test/path'])assert.equal((await worker.fetch(new Request(frontend+'/api/temple/state'),{...env,LIVE_BACKEND_ORIGIN:url})).status,503);
 assert.equal((await worker.fetch(new Request(frontend+'/api/temple/state'),{...env,LIVE_GATEWAY_KEY:'short'})).status,503);
});
test('cross-origin, invalid methods and forged proxy headers cannot reach upstream',async()=>{
 assert.equal((await worker.fetch(new Request(frontend+'/api/temple/connect',{method:'POST',headers:{Origin:'https://evil.test'},body:'{}'}),env)).status,403);
 assert.equal((await worker.fetch(new Request(frontend+'/api/temple/connect',{method:'POST',body:'{}'}),env)).status,403);
 assert.equal((await worker.fetch(new Request(frontend+'/api/temple/state',{method:'DELETE'}),env)).status,405);
 assert.equal((await worker.fetch(new Request(frontend+'/api/temple/events',{method:'POST'}),env)).status,404);
 assert.equal((await worker.fetch(new Request(frontend+'/socket.io/?EIO=4&transport=websocket',{headers:{Upgrade:'websocket',Origin:'https://evil.test'}}),env)).status,403);
});
test('same-origin HTTPS preserves native login/cookie while only server injects gateway key',async()=>{
 const original=globalThis.fetch;let seen:Request|undefined;
 globalThis.fetch=async input=>{seen=input as Request;return new Response(null,{status:303,headers:{Location:'/admin/tiktok','Set-Cookie':'temple_trial='+('a'.repeat(64))+'; HttpOnly; SameSite=Strict; Secure; Path=/'}});};
 try{
  const r=await worker.fetch(new Request(frontend+'/api/temple/login',{method:'POST',headers:{Origin:frontend,'Content-Type':'application/x-www-form-urlencoded',Cookie:'other=private; temple_trial='+('b'.repeat(64)),'X-Temple-Gateway':'forged','Authorization':'Bearer must-not-forward'},body:'password=test-only'}),env);
  assert.equal(r.status,303);assert.equal(r.headers.get('Location'),'/admin/tiktok');assert.match(r.headers.get('Set-Cookie')!,/HttpOnly/);
  assert.equal(seen!.url,backend+'/api/temple/login');assert.equal(seen!.headers.get('X-Temple-Gateway'),key);assert.equal(seen!.headers.get('Authorization'),null);assert.equal(seen!.headers.get('Cookie'),'temple_trial='+('b'.repeat(64)));assert.equal(await seen!.text(),'password=test-only');assert.equal(r.headers.get('Cache-Control'),'no-store');
 }finally{globalThis.fetch=original;}
});
test('WSS upgrade response passes through and upstream failure exposes no secret',async()=>{
 const original=globalThis.fetch;const upgraded={status:101} as Response;let seen:Request|undefined;
 try{
  globalThis.fetch=async input=>{seen=input as Request;return upgraded;};
  const request=new Request(frontend+'/socket.io/?EIO=4&transport=websocket',{headers:{Upgrade:'websocket',Origin:frontend}});
  assert.equal(await worker.fetch(request,env),upgraded);assert.equal(new URL(seen!.url).origin,backend);assert.equal(seen!.headers.get('Origin'),frontend);assert.equal(seen!.headers.get('X-Temple-Gateway'),key);
  globalThis.fetch=async()=>{throw Error(key);};const response=await worker.fetch(new Request(frontend+'/api/temple/state'),env);assert.equal(response.status,502);assert.ok(!(await response.text()).includes(key));
 }finally{globalThis.fetch=original;}
});

test('Codespaces endpoint is allowlisted and proves shared-key ownership before any secret is sent',async()=>{
 const {endpointProof}=await import('../trial-server/endpoint.ts');
 const original=globalThis.fetch,candidate='https://owner-space-test-3002.app.github.dev';let calls=0;
 const select=(endpoint:string,origin=frontend)=>worker.fetch(new Request(frontend+'/api/temple/endpoint',{method:'POST',headers:{Origin:origin,'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({endpoint})}),env);
 try{
  globalThis.fetch=async(input,init)=>{calls++;assert.equal(String(input),candidate+'/api/temple/endpoint-proof');assert.equal(new Headers(init?.headers).get('X-Temple-Gateway'),null);assert.equal(new Headers(init?.headers).get('Cookie'),null);assert.equal(init?.redirect,'manual');const challenge=JSON.parse(String(init?.body));assert.equal(challenge.frontend,frontend);assert.equal(challenge.gateway,candidate);assert.match(challenge.nonce,/^[a-f0-9]{64}$/);return Response.json({proof:endpointProof(key,frontend,candidate,challenge.nonce)});};
  for(const invalid of ['https://evil.test','https://127.0.0.1','http://owner-space-test-3002.app.github.dev','https://owner-space-test-3001.app.github.dev',candidate+'/path',candidate+'?x=1',candidate+':8443','https://password@owner-space-test-3002.app.github.dev'])assert.equal((await select(invalid)).status,400);
  assert.equal((await select(candidate,'https://evil.test')).status,403);assert.equal(calls,0);
  const response=await select(candidate);assert.equal(response.status,303);assert.equal(calls,1);assert.equal(response.headers.get('Location'),'/admin/tiktok');
  const cookies=response.headers.getSetCookie();assert.equal(cookies.length,2);assert.ok(cookies.every(c=>c.includes('HttpOnly')&&c.includes('Secure')&&c.includes('SameSite=Strict')));
  const cookie=cookies.find(c=>c.startsWith('temple_endpoint='))!.split(';')[0];assert.ok(cookies.some(c=>c.startsWith('temple_trial=;')));
  let forwarded:Request|undefined;
  globalThis.fetch=async(input)=>{forwarded=input as Request;return Response.json({ok:true});};
  const selectedEnv={...env,LIVE_BACKEND_ORIGIN:undefined};
  const state=await worker.fetch(new Request(frontend+'/api/temple/state',{headers:{Cookie:cookie+'; temple_trial='+('a'.repeat(64))}}),selectedEnv);
  assert.equal(state.status,200);assert.equal(new URL(forwarded!.url).origin,candidate);assert.equal(forwarded!.headers.get('X-Temple-Gateway'),key);assert.equal(forwarded!.headers.get('Cookie'),'temple_trial='+('a'.repeat(64)));assert.ok(!forwarded!.headers.get('Cookie')!.includes('endpoint'));
  const ws={status:101} as Response;globalThis.fetch=async input=>{forwarded=input as Request;return ws;};
  assert.equal(await worker.fetch(new Request(frontend+'/socket.io/?EIO=4&transport=websocket',{headers:{Cookie:cookie,Origin:frontend,Upgrade:'websocket'}}),selectedEnv),ws);
  assert.equal(new URL(forwarded!.url).origin,candidate);
  const parts=cookie.split('.');parts[parts.length-1]='0'.repeat(64);
  assert.equal((await worker.fetch(new Request(frontend+'/api/temple/state',{headers:{Cookie:parts.join('.')}}),env)).status,403);
  globalThis.fetch=async()=>Response.json({proof:'0'.repeat(64)});assert.equal((await select(candidate)).status,403);
  globalThis.fetch=async()=>new Response(null,{status:302,headers:{Location:'https://evil.test'}});assert.equal((await select(candidate)).status,403);
  globalThis.fetch=async()=>{throw Error('offline');};assert.equal((await select(candidate)).status,502);
 }finally{globalThis.fetch=original;}
});
test('expired or forged endpoint cookies fail closed; picker has native form and no embedded secrets',async()=>{
 const {createHmac}=await import('node:crypto');
 const payload=Buffer.from(JSON.stringify({backend:'https://owner-space-test-3002.app.github.dev',expires:Date.now()-1})).toString('base64url');
 const signature=createHmac('sha256',key).update('temple-endpoint-cookie:v1\n'+payload).digest('hex');
 assert.equal((await worker.fetch(new Request(frontend+'/api/temple/state',{headers:{Cookie:'temple_endpoint='+payload+'.'+signature}}),env)).status,403);
 assert.equal((await worker.fetch(new Request(frontend+'/api/temple/state',{headers:{Cookie:'temple_endpoint='+'x'.repeat(1100)}}),env)).status,403);
 const form=await worker.fetch(new Request(frontend+'/api/temple/endpoint'),{...env,LIVE_BACKEND_ORIGIN:undefined});const html=await form.text();assert.equal(form.status,200);assert.ok(html.includes('method="post"'));assert.ok(!html.includes(key));assert.ok(!html.includes('<script'));assert.ok(form.headers.get('Content-Security-Policy')?.includes("frame-ancestors 'none'"));
 const large=await worker.fetch(new Request(frontend+'/api/temple/endpoint',{method:'POST',headers:{Origin:frontend,'Content-Type':'application/x-www-form-urlencoded'},body:'x'.repeat(2049)}),env);assert.equal(large.status,400);
});
