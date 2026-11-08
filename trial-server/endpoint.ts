import {createHmac} from 'node:crypto';

/** Only the gateway port of a personal GitHub Codespace is selectable. */
export function codespaceOrigin(value:string):string|null {
 try{const u=new URL(value);return u.protocol==='https:'&&/^[a-z0-9]+(?:-[a-z0-9]+)*-3002\.app\.github\.dev$/.test(u.hostname)&&!u.port&&!u.username&&!u.password&&u.pathname==='/'&&!u.search&&!u.hash?u.origin:null;}catch{return null;}
}
export const proofMessage=(frontend:string,gateway:string,nonce:string)=>`temple-endpoint-proof:v1\n${frontend}\n${gateway}\n${nonce}`;
export function endpointProof(key:string,frontend:string,gateway:string,nonce:string){
 return createHmac('sha256',key).update(proofMessage(frontend,gateway,nonce)).digest('hex');
}
