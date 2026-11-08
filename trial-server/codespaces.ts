import {spawn,spawnSync} from 'node:child_process';
import {createHash,randomBytes} from 'node:crypto';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {codespaceOrigin,endpointProof} from './endpoint.ts';

export function codespacesConfig(env:NodeJS.ProcessEnv){
 if(env.CODESPACES!=='true'||!env.CODESPACE_NAME||env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN!=='app.github.dev')throw Error('Chạy lệnh này bên trong GitHub Codespaces cá nhân (app.github.dev).');
 const gateway=codespaceOrigin(`https://${env.CODESPACE_NAME}-3002.app.github.dev`);
 const frontend=env.TRIAL_ORIGIN??'https://tiktok-academy-live.pages.dev';
 const parsed=new URL(frontend);
 if(!gateway||parsed.protocol!=='https:'||parsed.origin!==frontend)throw Error('URL Gateway hoặc TRIAL_ORIGIN không hợp lệ.');
 if((env.LIVE_GATEWAY_KEY??'').length<32||(env.TRIAL_ADMIN_PASSWORD??'').length<16)throw Error('Thiếu Codespaces Secrets: LIVE_GATEWAY_KEY (ít nhất 32 ký tự), TRIAL_ADMIN_PASSWORD (ít nhất 16 ký tự). Không nhập secrets vào source hoặc chat.');
 return {gateway,frontend};
}

async function main(){
 const {gateway,frontend}=codespacesConfig(process.env);
 const proofReady=async(base:string,timeout=8000)=>{
  const nonce=randomBytes(32).toString('hex');
  const response=await fetch(base+'/api/temple/endpoint-proof',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({frontend,gateway,nonce}),redirect:'manual',signal:AbortSignal.timeout(timeout)});
  return response.ok&&(await response.json()).proof===endpointProof(process.env.LIVE_GATEWAY_KEY!,frontend,gateway,nonce);
 };
 const folder=dirname(fileURLToPath(import.meta.url)),stamp=resolve(folder,'node_modules/.temple-lock');
 const hash=createHash('sha256').update(readFileSync(resolve(folder,'package-lock.json'))).digest('hex');
 if(!existsSync(stamp)||readFileSync(stamp,'utf8')!==hash){
  const install=spawnSync('npm',['ci','--prefix',folder,'--ignore-scripts'],{stdio:'inherit'});
  if(install.status!==0)throw Error('Không cài được dependencies. Gateway chưa được public.');
  writeFileSync(stamp,hash,{mode:0o600});
 }
 const child=spawn(process.execPath,[resolve(folder,'index.ts')],{stdio:'inherit',env:{...process.env,PORT:'3002',LIVE_BIND_HOST:'127.0.0.1',TRIAL_ORIGIN:frontend,LIVE_PUBLIC_GATEWAY_ORIGIN:gateway}});
 let finished=false;child.once('exit',code=>{finished=true;process.exitCode=code??1;});
 const stop=()=>child.kill('SIGTERM');process.once('SIGINT',stop);process.once('SIGTERM',stop);
 let ready=false;
 // Startup readiness only; no TikTok connection or synthetic events.
 for(let attempt=0;attempt<40&&!finished;attempt++){
  try{ready=await proofReady('http://127.0.0.1:3002',500);if(ready&&!finished)break;}catch{}
  await new Promise(resolve=>setTimeout(resolve,250));
 }
 if(!ready||finished){stop();throw Error('Gateway không khởi động được; chưa thay đổi visibility.');}
 const visibility=spawnSync('gh',['codespace','ports','visibility','3002:public','--codespace',process.env.CODESPACE_NAME!],{stdio:'inherit'});
 if(visibility.status!==0)console.warn('Chưa public được cổng. Trong tab Ports: chỉ đổi 3002 → Port Visibility → Public. Giữ các cổng khác Private.');
 else {
  console.info('Đã yêu cầu public duy nhất cổng 3002.');
  try{if(!await proofReady(gateway))throw Error('not ready');console.info('Đã xác minh HTTPS Gateway và khóa máy chủ. Chưa xác minh TikTok LIVE hoặc WSS xuyên Codespaces.');}
  catch{console.warn('Chưa xác minh được HTTPS công khai. Kiểm tra tab Ports/URL Gateway; chưa được coi là kết nối thành công.');}
 }
 console.info(`Gateway HTTPS: ${gateway}\nSocket.IO WSS: ${gateway.replace('https:','wss:')}/socket.io/ (chỉ Pages proxy đã xác thực)\nChọn Gateway: ${frontend}/api/temple/endpoint\nAdmin: ${frontend}/admin/tiktok\nBroadcast: ${frontend}/broadcast/tiktok`);
 console.info('Dán Gateway vào trang chọn endpoint, đăng nhập Admin rồi Connect. Không có kết nối TikTok tự động. Ctrl+C để dừng Listener; Stop Codespace để ngừng tính thời gian máy.');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)main().catch(()=>{console.error('Không thể khởi động. Kiểm tra Codespaces Secrets, Node >=22.19, dependencies và quyền Ports. Không gửi secrets vào chat.');process.exitCode=1;});
