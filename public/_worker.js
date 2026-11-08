// @ts-check
/** @param {string} error @param {number} status */
const failure=(error,status)=>Response.json({error},{status,headers:{'Cache-Control':'no-store'}});
const encoder=new TextEncoder();
/** @param {string} key */
const signingKey=key=>crypto.subtle.importKey('raw',encoder.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
/** @param {string} key @param {string} message */
async function sign(key,message){return [...new Uint8Array(await crypto.subtle.sign('HMAC',await signingKey(key),encoder.encode(message)))].map(b=>b.toString(16).padStart(2,'0')).join('');}
/** @param {string} key @param {string} message @param {string} signature */
async function verify(key,message,signature){
 if(!/^[a-f0-9]{64}$/.test(signature))return false;
 return crypto.subtle.verify('HMAC',await signingKey(key),Uint8Array.from(signature.match(/../g)??[],b=>parseInt(b,16)),encoder.encode(message));
}
/** @param {string} value */
function codespaceOrigin(value){try{const u=new URL(value);return u.protocol==='https:'&&/^[a-z0-9]+(?:-[a-z0-9]+)*-3002\.app\.github\.dev$/.test(u.hostname)&&!u.port&&!u.username&&!u.password&&u.pathname==='/'&&!u.search&&!u.hash?u.origin:null;}catch{return null;}}
/** @param {{body:ReadableStream<Uint8Array>|null}} request */
async function limitedBody(request){
 const reader=request.body?.getReader();if(!reader)return '';let text='',bytes=0;
 try{while(true){const part=await reader.read();if(part.done)break;bytes+=part.value.length;if(bytes>2048)throw Error('large');text+=new TextDecoder().decode(part.value);}return text;}finally{await reader.cancel();}
}
/** @param {Request} request @param {string} key @param {string} frontend */
async function selectEndpoint(request,key,frontend){
 if(request.method==='GET')return new Response(`<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Gateway phiên LIVE</title><style>body{max-width:38rem;margin:3rem auto;padding:1rem;background:#21140d;color:#f3dbab;font:18px system-ui}input,button{box-sizing:border-box;width:100%;padding:1rem;margin:.5rem 0}a{color:#f3dbab}</style><h1>Gateway phiên LIVE</h1><p>Dán URL HTTPS cổng 3002 từ Codespaces của bạn. Chỉ chấp nhận Gateway có khóa máy chủ khớp; sau đó vẫn phải đăng nhập quản trị.</p><form method="post"><label>URL Gateway Codespaces<input name="endpoint" type="url" required maxlength="256" placeholder="https://ten-codespace-3002.app.github.dev"></label><button>Lưu Gateway</button></form><p>Không nhập token hoặc mật khẩu vào URL. Giữ Codespace chạy trong buổi LIVE.</p><a href="/admin/tiktok">Về quản trị</a></html>`,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"}});
 if(request.method!=='POST')return failure('invalid',405);
 if(request.headers.get('Origin')!==frontend)return failure('auth',403);
 if(!request.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded'))return failure('invalid',400);
 let backend;
 try{backend=codespaceOrigin(new URLSearchParams(await limitedBody(request)).get('endpoint')??'');}catch{return failure('invalid',400);}
 if(!backend)return failure('invalid',400);
 const nonce=[...crypto.getRandomValues(new Uint8Array(32))].map(b=>b.toString(16).padStart(2,'0')).join('');
 // No secret/cookie is sent to an unverified, user-supplied host. No redirects.
 try{
  const response=await fetch(backend+'/api/temple/endpoint-proof',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({frontend,gateway:backend,nonce}),redirect:'manual',signal:AbortSignal.timeout(8000)});
  if(!response.ok||Number(response.headers.get('Content-Length')??0)>1024)return failure('auth',403);
  const proof=JSON.parse(await limitedBody(response));
  if(typeof proof.proof!=='string'||!await verify(key,`temple-endpoint-proof:v1\n${frontend}\n${backend}\n${nonce}`,proof.proof))return failure('auth',403);
 }catch{return failure('network',502);}
 const payload=btoa(JSON.stringify({backend,expires:Date.now()+7*86400000})).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
 const signature=await sign(key,'temple-endpoint-cookie:v1\n'+payload);
 const headers=new Headers({Location:'/admin/tiktok','Cache-Control':'no-store'});
 headers.append('Set-Cookie',`temple_endpoint=${payload}.${signature}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=604800`);
 headers.append('Set-Cookie','temple_trial=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0');
 return new Response(null,{status:303,headers});
}
export default {
 /**
  * @param {Request} request
  * @param {{LIVE_BACKEND_ORIGIN?:string,LIVE_GATEWAY_KEY?:string,FRONTEND_ORIGIN?:string,ASSETS:{fetch(request:Request):Promise<Response>}}} env
  */
 async fetch(request,env){
  const url=new URL(request.url),path=url.pathname;
  const api=path.startsWith('/api/temple'),socket=path==='/socket.io'||path==='/socket.io/';
  if(!api&&!socket)return env.ASSETS.fetch(request);
  if(api&&!['/api/temple/state','/api/temple/connect','/api/temple/disconnect','/api/temple/login','/api/temple/endpoint'].includes(path))return failure('invalid',404);
  if(typeof env.FRONTEND_ORIGIN!=='string'||!env.FRONTEND_ORIGIN||url.origin!==env.FRONTEND_ORIGIN||typeof env.LIVE_GATEWAY_KEY!=='string'||env.LIVE_GATEWAY_KEY.length<32)return failure('unconfigured',503);
  if(path==='/api/temple/endpoint')return selectEndpoint(request,env.LIVE_GATEWAY_KEY,env.FRONTEND_ORIGIN);
  let backendValue=env.LIVE_BACKEND_ORIGIN??'';
  const selected=/(?:^|;\s*)temple_endpoint=([^;]*)(?:;|$)/.exec(request.headers.get('Cookie')??'');
  if(selected){
   try{
    if(selected[1].length>1024)throw Error('large');
    const [payload,signature,...extra]=selected[1].split('.');
    if(extra.length||!await verify(env.LIVE_GATEWAY_KEY,'temple-endpoint-cookie:v1\n'+payload,signature??''))throw Error('signature');
    const saved=JSON.parse(atob(payload.replaceAll('-','+').replaceAll('_','/')));
    if(!Number.isFinite(saved.expires)||saved.expires<=Date.now()||saved.expires>Date.now()+7*86400000||typeof saved.backend!=='string'||!codespaceOrigin(saved.backend))throw Error('expired');
    backendValue=saved.backend;
   }catch{return failure('auth',403);}
  }
  let backend;
  try{backend=new URL(backendValue);}catch{return failure('unconfigured',503);}
  if(backend.protocol!=='https:'||backend.username||backend.password||backend.pathname!=='/'||backend.search||backend.hash)return failure('unconfigured',503);
  const origin=request.headers.get('Origin');
  if(origin&&origin!==env.FRONTEND_ORIGIN)return failure('auth',403);
  if(socket&&(request.method!=='GET'||request.headers.get('Upgrade')?.toLowerCase()!=='websocket'||origin!==env.FRONTEND_ORIGIN))return failure('auth',403);
  const expected=path==='/api/temple/login'?['GET','POST']:path==='/api/temple/state'?['GET']:['POST'];
  if(api&&!expected.includes(request.method))return failure('invalid',405);
  if(request.method==='POST'&&origin!==env.FRONTEND_ORIGIN)return failure('auth',403);
  const headers=new Headers();
  for(const key of ['Content-Type','Origin','Upgrade','Sec-WebSocket-Key','Sec-WebSocket-Version','Sec-WebSocket-Protocol','Sec-WebSocket-Extensions']){
   const value=request.headers.get(key);if(value)headers.set(key,value);
  }
  const cookie=/(?:^|;\s*)(temple_trial=[a-f0-9]{64})(?:;|$)/.exec(request.headers.get('Cookie')??'');
  if(cookie)headers.set('Cookie',cookie[1]);
  headers.set('X-Temple-Gateway',env.LIVE_GATEWAY_KEY);
  const target=new URL(path+url.search,backend);
  try{
   const response=await fetch(new Request(new Request(target,request),{headers,redirect:'manual'}));
   if(response.status===101)return response;
   const result=new Response(response.body,response);result.headers.set('Cache-Control','no-store');return result;
  }catch{return failure('network',502);}
 }
};
