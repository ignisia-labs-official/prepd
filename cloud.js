// cloud.js
import * as cfg from './config.js';
import {collectDelta,applyRemote,clearUserData} from './db.js';
import {clearAll as clearTimers} from './timers.js';
import {forgetDynamic} from './i18n.js';
export const enabled=!!cfg.API_URL;
const OV=5e6,GZ_MIN=16384;
let user=null,lastError='',busy=null,again=false,touched=0,invalidated=false;
const ls=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);v===null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch{}return null};
const lsClear=p=>{try{for(let i=localStorage.length-1;i>=0;i--){const k=localStorage.key(i);if(k&&k.startsWith(p))localStorage.removeItem(k)}}catch{}};
const clearSyncKeys=()=>lsClear('prepd_sync_');
export const isReady=()=>!!user;
export const signedIn=()=>!!user;
export const username=()=>user?.username||'';
export const getError=()=>lastError;
const NAME=/^[A-Za-z0-9_]{3,20}$/,UNITS=new Set(['g','kg','oz','lb','ml','l','tsp','tbsp','cup','pcs']),SAFE_ID=/^[A-Za-z0-9_-]{1,80}$/;
const txt=(v,max=200)=>typeof v==='string'?v.slice(0,max):'';
const nameOf=(v,max=80)=>txt(v,max).replace(/[<>]/g,'').replace(/\s+/g,' ').trim();
const numOf=(v,lo,hi,def=null)=>{v=+v;return Number.isFinite(v)?Math.min(hi,Math.max(lo,v)):def};
const idOf=v=>{const s=String(v??'');return SAFE_ID.test(s)?s:''};
const detach=()=>{user=null;touched=0};
const drop=()=>{
  ls('prepd_tok',null);
  if(user){const n=ls('prepd_username');if(!n||n.toLowerCase()===user.username.toLowerCase())ls('prepd_username',null)}
  user=null;touched=0;
};
export const sessionLost=()=>{if(user)drop()};
const b64=u=>{let s='';for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode(...u.subarray(i,i+0x8000));return btoa(s)};
// Compress a large sync body before upload. The Worker reads this plain JSON envelope.
export async function encodeSyncBody(body){
  const raw=JSON.stringify(body||{});
  if(raw.length<=GZ_MIN||typeof CompressionStream==='undefined'||typeof Blob==='undefined'||typeof Response==='undefined')return raw;
  try{
    const gz=await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
    return JSON.stringify({__sync_gz:b64(new Uint8Array(gz))});
  }catch{return raw}
}
async function api(path,body){
  let r;
  try{
    const raw=path==='/sync'?await encodeSyncBody(body):JSON.stringify(body||{});
    r=await fetch(cfg.API_URL+path,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:raw,signal:AbortSignal.timeout(20000)});
  }
  catch{throw new Error('Can’t reach the server. Check your connection.')}
  let j={};try{j=await r.json()}catch{}
  if(r.status===401&&user&&path!=='/auth/verify'&&path!=='/auth/delete'&&path!=='/auth/signin'&&path!=='/auth/recover'&&path!=='/auth/recovery-new')drop();
  if(!r.ok)throw new Error(j.error||'Something went wrong. Please try again.');
  return j;
}
const sk=()=>'prepd_sync_'+String(user?.username||ls('prepd_owner')||'').toLowerCase();
// pullFix: one-time full re-pull for devices whose saved cursor passed rows the old id check dropped.
const st=()=>{try{const s=JSON.parse(ls(sk()));if(s&&s.dev){if(!s.pullFix){s.pull=0;s.pullFix=1}return s}}catch{}return {dev:crypto.randomUUID(),pull:0,push:0,pullFix:1}};
export const resetSync=()=>ls(sk(),null);
// Last user known to own the local data; kept across 401 drops so a new account never inherits it.
const syncOwner=()=>{try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&k.startsWith('prepd_sync_')&&k.length>11)return k.slice(11)}}catch{}return ''};
async function pushSubscription(){
  try{
    if(typeof navigator==='undefined'||!navigator.serviceWorker)return null;
    const reg=await Promise.race([navigator.serviceWorker.ready,new Promise(r=>setTimeout(()=>r(null),1500))]);
    return reg?.pushManager?await reg.pushManager.getSubscription():null;
  }catch{return null}
}
async function clearPush(removeServer){
  const sub=await pushSubscription();if(!sub)return;
  if(removeServer){try{await api('/push/delete',{endpoint:sub.endpoint})}catch{}}
  try{await sub.unsubscribe()}catch{}
}
async function clearAccountData(pushAlreadyCleared=false){
  if(!pushAlreadyCleared)await clearPush(false);
  clearSyncKeys();clearTimers();
  forgetDynamic();drop();ls('prepd_username',null);ls('prepd_owner',null);
  await clearUserData();
  touched=0;lastError='';invalidated=false;
}
function storedAccountMatches(){
  if(!user)return false;
  const n=ls('prepd_username'),o=ls('prepd_owner'),me=user.username.toLowerCase();
  if(n&&n.toLowerCase()===me&&(!o||o.toLowerCase()===me))return true;
  // Another tab changed account. Drop this tab's state, but never clear the newer account's shared data.
  try{if(user.username)ls('prepd_sync_'+me,null)}catch{}
  detach();invalidated=true;return false;
}
async function prepareSwitch(target){
  const prev=ls('prepd_owner')||user?.username||syncOwner();
  if(prev&&prev.toLowerCase()!==String(target||'').toLowerCase())await clearPush(true);
}
async function adopt(r){
  const name=String(r?.username||'').trim();
  if(!NAME.test(name))throw new Error('Sign-in failed. Try again.');
  const prev=ls('prepd_owner')||syncOwner();
  if(prev&&prev.toLowerCase()!==name.toLowerCase())await clearAccountData(true);
  ls('prepd_username',name);ls('prepd_owner',name);user={username:name};invalidated=false;
  return name;
}
// One-time migration of a legacy localStorage bearer token to the HttpOnly session cookie.
async function migrateLegacy(old){
  try{await fetch(cfg.API_URL+'/touch',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json',Authorization:'Bearer '+old},body:'{}',signal:AbortSignal.timeout(20000)})}catch{}
}
export async function init(){
  if(!enabled)return false;
  const n=ls('prepd_username');
  const old=ls('prepd_tok');
  if(old){ls('prepd_tok',null);if(n&&NAME.test(n))await migrateLegacy(old)}
  if(user){
    if(storedAccountMatches()&&!ls('prepd_owner'))ls('prepd_owner',user.username);
    return true;
  }
  if(invalidated)return true;
  if(n&&NAME.test(n)){
    if(!ls('prepd_owner'))ls('prepd_owner',n);
    if(!user)user={username:n};
  }
  return true;
}
function onStorage(e){
  if(e&&e.key&&e.key!=='prepd_username'&&e.key!=='prepd_owner')return;
  if(user)storedAccountMatches();
}
try{if(typeof addEventListener==='function')addEventListener('storage',onStorage)}catch{}
const checkName=u=>{if(!NAME.test(u))throw new Error('Usernames use 3–20 letters, numbers or underscores.')};
export async function usernameFree(name){
  if(!enabled)return null;
  const u=String(name).trim();if(!NAME.test(u))return null;
  try{const r=await api('/auth/available',{u});return typeof r.free==='boolean'?r.free:null}catch{return null}
}
let recoveryCodes=[];
export const takeRecoveryCodes=()=>{const c=recoveryCodes;recoveryCodes=[];return c};
const refOf=()=>{try{return String(localStorage.getItem('prepd_ref')||'').toLowerCase().replace(/[^a-z0-9_-]/g,'').slice(0,40)}catch{return ''}};
export async function signUp(name,password,c){
  if(!enabled)throw new Error('Accounts need the cloud backend, which isn’t set up.');
  const u=String(name).trim();checkName(u);
  if(String(password).length<8)throw new Error('Use a password with at least 8 characters.');
  await prepareSwitch(u);
  const r=await api('/auth/signup',{u,p:password,age13:!!c?.age13,agree:!!c?.agree,v:c?.v||'',invite:c?.invite||null,device:c?.device||null,ref:c?.ref||refOf()});
  recoveryCodes=Array.isArray(r?.recoveryCodes)?r.recoveryCodes.filter(x=>typeof x==='string'&&x.length<=20).slice(0,20):[];
  return adopt(r);
}
export async function recoverAccount(name,code,password){
  if(!enabled)throw new Error('Accounts need the cloud backend, which isn’t set up.');
  const u=String(name).trim();checkName(u);
  if(String(password).length<8)throw new Error('Use a password with at least 8 characters.');
  return api('/auth/recover',{u,code:String(code||''),p:String(password)});
}
export async function newRecoveryCodes(password){
  if(!user)throw new Error('You’re not signed in.');
  const r=await api('/auth/recovery-new',{p:String(password)});
  return Array.isArray(r?.codes)?r.codes.filter(x=>typeof x==='string'&&x.length<=20).slice(0,20):[];
}
export async function signIn(name,password){
  if(!enabled)throw new Error('Sign-in needs the cloud backend, which isn’t set up.');
  const u=String(name).trim();checkName(u);
  await prepareSwitch(u);
  return adopt(await api('/auth/signin',{u,p:String(password)}));
}
export async function signInWithToken(r){
  if(!r?.username)throw new Error('Passkey sign-in failed. Use your password.');
  await prepareSwitch(String(r.username).trim());
  return adopt(r);
}
export async function signOut(){
  let revoked=false,pushCleared=false;
  const had=!!(user||ls('prepd_username'));
  try{if(had){await clearPush(true);pushCleared=true;await api('/auth/signout');revoked=true}}catch{}
  await clearAccountData(pushCleared);
  return revoked;
}
export const verifyPassword=async p=>{if(!user)throw new Error('You’re not signed in.');await api('/auth/verify',{p:String(p)})};
export async function deleteAccount(password){
  if(!user)throw new Error('You’re not signed in.');
  // The Worker deletes server-side push rows atomically with the account; only unsubscribe locally after it succeeds.
  await api('/auth/delete',{p:String(password)});
  await clearAccountData();
}
async function run(){
  if(!user||!storedAccountMatches())return 'off';
  const s=st(),t0=Date.now(),{rows,commit}=await collectDelta(s.push),q=[];
  let cur=[],sz=0;
  for(const r of rows){const n=JSON.stringify(r).length;if(cur.length&&(cur.length>=300||sz+n>4e5)){q.push(cur);cur=[];sz=0}cur.push(r);sz+=n}
  if(cur.length)q.push(cur);
  let since=Math.max(0,s.pull-OV),top=s.pull,pulled=0;
  for(let i=0;;i++){
    if(!storedAccountMatches())throw new Error('Your account changed in another tab. Sign in again.');
    const r=await api('/sync',{dev:s.dev,since,rows:q[i]||[]});
    if(r.rows.length){pulled+=await applyRemote(r.rows);since=r.cursor;top=Math.max(top,r.cursor)}
    if(i>=q.length-1&&!r.more)break;
  }
  commit();s.pull=top;s.push=t0-1;ls(sk(),JSON.stringify(s));
  lastError='';return pulled?'pulled':rows.length?'dirty':'same';
}
export function sync(){
  if(!user)return Promise.resolve('off');
  if(!storedAccountMatches())return Promise.resolve('off');
  if(busy){again=true;return busy}
  busy=run().catch(e=>{lastError=String(e&&e.message||e);return 'err'}).finally(()=>{busy=null;if(again){again=false;setTimeout(sync,0)}});
  return busy;
}
export async function contributeCorrection(line,result){if(user)try{await api('/corrections/put',{line,result})}catch{}}
export async function getCorrections(keys){
  if(!user||!keys.length)return {};
  try{
    const raw=(await api('/corrections/get',{keys:keys.slice(0,60)})).map;
    if(!raw||typeof raw!=='object'||Array.isArray(raw))return {};
    const out={};
    for(const [k,v] of Object.entries(raw)){
      if(typeof k!=='string'||!k||k.length>200||!v||typeof v!=='object'||Array.isArray(v))continue;
      const items=(Array.isArray(v.items)?v.items:[]).slice(0,20).map(x=>{
        if(!x||typeof x!=='object'||Array.isArray(x))return null;
        const from=nameOf(x.from,60).toLowerCase(),name=nameOf(x.name,60).toLowerCase(),u=String(x.unit||'');
        if(!from||!name||!UNITS.has(u))return null;
        return {from,name,qty:numOf(x.qty,0,100000,0),unit:u,scale:numOf(x.scale,0,100,1)};
      }).filter(Boolean);
      const drp=(Array.isArray(v.drop)?v.drop:[]).slice(0,20).map(x=>nameOf(x,60).toLowerCase()).filter(Boolean);
      if(items.length||drp.length)out[k]={items,drop:drp};
    }
    return out;
  }catch{return {}}
}
export async function getProfile(key){
  if(!user)return null;
  try{const {p}=await api('/profile/get',{key});if(!p||typeof p!=='object'||Array.isArray(p))return null;const pc=numOf(p.pc,0,5000,null),d=numOf(p.d,0,20,null);return pc||d?{pc:pc||null,d:d||null,src:'cloud'}:null}catch{return null}
}
export async function contributeProfile(key,pc,d){if(user)try{await api('/profile/put',{key,pc:pc||null,d:d||null})}catch{}}
export async function savePushSub(sub,tz){if(!user)return false;await api('/push/save',{sub,tz:tz||null});return true}
export async function deletePushSub(endpoint){if(user)try{await api('/push/delete',{endpoint})}catch{}}
export async function touchOpen(){if(!user||!storedAccountMatches()||Date.now()-touched<36e5)return;touched=Date.now();api('/touch').catch(()=>{})}
export async function familyStatus(){
  if(!user)return {family:null,members:[],invites:[]};
  try{
    const r=await api('/family/status');
    const f=r.family&&typeof r.family==='object'&&!Array.isArray(r.family)?{id:idOf(r.family.id),name:nameOf(r.family.name,60),role:nameOf(r.family.role,20)}:null;
    const members=Array.isArray(r.members)?r.members.slice(0,200).map(m=>m&&typeof m==='object'&&!Array.isArray(m)?{id:idOf(m.id),username:nameOf(m.username,20),role:nameOf(m.role,20),joined:numOf(m.joined,0,8.64e15,0)}:null).filter(m=>m&&m.username):[];
    const invites=Array.isArray(r.invites)?r.invites.slice(0,50).map(v=>v&&typeof v==='object'&&!Array.isArray(v)?{id:idOf(v.id),family_id:idOf(v.family_id),family_name:nameOf(v.family_name,60),from_name:nameOf(v.from_name,20),created:numOf(v.created,0,8.64e15,0)}:null).filter(v=>v&&v.id):[];
    return {family:f&&f.id?f:null,members,invites};
  }catch{return {family:null,members:[],invites:[]}}
}
export const createFamily=name=>api('/family/create',{name});
export const inviteToFamily=to=>api('/family/invite',{to});
export const respondFamilyInvite=(id,accept)=>api('/family/respond',{id,accept:!!accept});
export const leaveFamily=()=>api('/family/leave');
const JOIN_CODE=/^[A-HJ-NP-Z2-9]{8}$/;
export const normalizeJoinCode=v=>{const s=String(v??'').trim().toUpperCase().replace(/[\s-]+/g,'');return JOIN_CODE.test(s)?s:''};
export const familyJoinLink=(code,base)=>{const c=normalizeJoinCode(code);if(!c)return '';const b=String(base||'https://go-prepd.vercel.app/').replace(/[?#].*$/,'');return (b.endsWith('/')||b.endsWith('.html')?b:b+'/')+'?joincode='+c};
export async function familyCodes(){
  if(!user)return {codes:[]};
  try{
    const r=await api('/family/code/list',{});
    const codes=Array.isArray(r?.codes)?r.codes.slice(0,20).map(c=>c&&typeof c==='object'&&!Array.isArray(c)?{code:normalizeJoinCode(c.code),created:numOf(c.created,0,8.64e15,0),expires:numOf(c.expires,0,8.64e15,0)}:null).filter(c=>c&&c.code):[];
    return {codes};
  }catch{return {codes:[]}}
}
export async function createFamilyCode(){
  const r=await api('/family/code/create',{});
  const code=normalizeJoinCode(r?.code),expires=numOf(r?.expires,0,8.64e15,0);
  if(!code||!expires)throw new Error('Could not create a code. Try again.');
  return {code,expires};
}
export const revokeFamilyCode=code=>api('/family/code/revoke',{code:normalizeJoinCode(code)});
export const joinFamilyWithCode=code=>api('/family/code/join',{code:normalizeJoinCode(code)});
export async function referralFlag(){
  try{return (await api('/referral/flag',{})).on===true}catch{return false}
}
const refStatus=r=>({code:txt(r?.code,16),shareId:idOf(r?.shareId),pending:Math.max(0,Math.floor(numOf(r?.pending,0,1e9,0))),confirmed:Math.max(0,Math.floor(numOf(r?.confirmed,0,1e9,0))),joinedAt:numOf(r?.joinedAt,0,8.64e15,0),lastInviteAt:numOf(r?.lastInviteAt,0,8.64e15,0)});
export async function referralStatus(){
  return refStatus(await api('/referral/status'));
}
export async function rotateReferral(){
  return refStatus(await api('/referral/rotate'));
}
export async function lookupInvite(code,device){
  try{
    const r=await api('/referral/code',{code:String(code||''),device:device||''});
    const id=String(r?.shareId||'');
    return /^[A-Za-z0-9_-]{20,64}$/.test(id)?id:null;
  }catch{return null}
}
export async function getSharedPlan(id){
  if(!/^[A-Za-z0-9_-]{20,64}$/.test(String(id||'')))return null;
  try{
    const r=await api('/referral/share',{id});
    if(!r||typeof r!=='object'||Array.isArray(r))return null;
    const weekStart=/^\d{4}-\d{2}-\d{2}$/.test(String(r.weekStart||''))?String(r.weekStart):'';
    if(!weekStart||!Array.isArray(r.days)||!r.days.length)return null;
    const SLOT=new Set(['breakfast','lunch','dinner']),days=[];
    for(const d of r.days.slice(0,7)){
      if(!d||typeof d!=='object'||Array.isArray(d))continue;
      const date=/^\d{4}-\d{2}-\d{2}$/.test(String(d.date||''))?String(d.date):'';
      if(!date)continue;
      const meals=[];
      for(const m of (Array.isArray(d.meals)?d.meals:[]).slice(0,12)){
        if(!m||typeof m!=='object'||Array.isArray(m))continue;
        const slot=String(m.slot||''),name=nameOf(m.name,80);
        if(SLOT.has(slot)&&name)meals.push({slot,name});
      }
      days.push({date,meals});
    }
    if(!days.length)return null;
    return {weekStart,days,style:r.style==='menu'?'menu':'classic'};
  }catch{return null}
}
export async function feedbackStatus(){
  try{
    const r=await api('/feedback/status',{});
    return {available:r?.available===true,asked:r?.asked===true,eligible:r?.eligible===true,joinedAt:numOf(r?.joinedAt,0,8.64e15,0)};
  }catch{return {available:false,asked:false,eligible:false,joinedAt:0}}
}
export async function saveFeedback(payload){
  try{
    const r=await api('/feedback/save',{action:payload?.action,rating:payload?.rating,comment:payload?.comment});
    return {ok:r?.ok===true,recorded:r?.recorded===true};
  }catch{return {ok:false,recorded:false}}
}
