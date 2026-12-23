// passkey.js
import * as cfg from './config.js';
import * as cloud from './cloud.js';
export const supported=()=>!!(window.PublicKeyCredential&&navigator.credentials);
export const deviceLabel=()=>{const u=navigator.userAgent;return /iphone/i.test(u)?'iPhone':/ipad/i.test(u)?'iPad':/android/i.test(u)?'Android phone':/mac/i.test(u)?'Mac':/windows/i.test(u)?'Windows PC':/linux/i.test(u)?'Linux PC':'This device'};
const b2u=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const u2b=s=>{s=s.replace(/-/g,'+').replace(/_/g,'/');s+='='.repeat((4-s.length%4)%4);return Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer};
async function call(body){
  let r;
  try{r=await fetch(cfg.API_URL+'/passkey',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)})}
  catch{throw new Error('Can’t reach the server. Check your connection.')}
  let j={};try{j=await r.json()}catch{}
  if(r.status===401&&cloud.signedIn()&&['status','remove'].includes(body.a))cloud.sessionLost();
  if(!r.ok)throw new Error(j.error||'Something went wrong. Please try again.');
  return j;
}
export async function register(label=deviceLabel(),password=''){
  if(!cloud.signedIn())throw new Error('Sign in first.');
  const {options,token}=await call({a:'reg-options',password});
  const o={...options,challenge:u2b(options.challenge),user:{...options.user,id:u2b(options.user.id)},excludeCredentials:(options.excludeCredentials||[]).map(c=>({...c,id:u2b(c.id)}))};
  let c;
  try{c=await navigator.credentials.create({publicKey:o})}
  catch(e){throw new Error(e.name==='InvalidStateError'?'This device already has a passkey saved. Add one from another device.':e.name==='NotAllowedError'?'Cancelled.':'Couldn’t create the passkey.')}
  const r=c.response;
  await call({a:'reg-verify',token,label,password,response:{id:c.id,rawId:b2u(c.rawId),type:c.type,clientExtensionResults:c.getClientExtensionResults?.()||{},response:{clientDataJSON:b2u(r.clientDataJSON),attestationObject:b2u(r.attestationObject),transports:r.getTransports?.()||[]}}});
}
const assertion=c=>{const r=c.response;return {id:c.id,rawId:b2u(c.rawId),type:c.type,clientExtensionResults:c.getClientExtensionResults?.()||{},response:{clientDataJSON:b2u(r.clientDataJSON),authenticatorData:b2u(r.authenticatorData),signature:b2u(r.signature),userHandle:r.userHandle?b2u(r.userHandle):undefined}}};
async function ask(options){
  const o={...options,challenge:u2b(options.challenge),...(options.allowCredentials?{allowCredentials:options.allowCredentials.map(c=>({...c,id:u2b(c.id)}))}:{})};
  try{return await navigator.credentials.get({publicKey:o})}
  catch(e){throw new Error(e.name==='NotAllowedError'?'Cancelled.':'Couldn’t use your passkey.')}
}
export async function reset(username,password){
  const {options,token}=await call({a:'auth-options',username,password});
  const c=await ask(options);
  await call({a:'auth-verify',token,username,password,response:assertion(c)});
}
export async function login(username){
  const {options,token}=await call({a:'login-options',username:username||''});
  const c=await ask(options);
  return call({a:'login-verify',token,response:assertion(c)});
}
export async function status(){
  if(!cloud.signedIn())return [];
  try{return (await call({a:'status'})).list||[]}catch{return []}
}
export async function remove(id){
  if(!cloud.signedIn())throw new Error('Sign in first.');
  await call({a:'remove',id});
}
