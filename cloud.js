// cloud.js
import * as cfg from './config.js';
import {collectDelta,applyRemote,clearUserData} from './db.js';
import {clearAll as clearTimers} from './timers.js';
import {forgetDynamic} from './i18n.js';
export const enabled=!!cfg.API_URL;
const OV=5e6,GZ_MIN=16384,GZ_MAX=6e5;
// These match the Worker /sync limits: 128 KiB of JSON per stored item, 500 rows per request,
// and 600000 chars for the base64 gzip envelope (worker/sync-gzip.js MAX_COMPRESSED_CHARS).
export const ROW_LIMIT=131072,CHUNK_ROWS=500,CHUNK_CHARS=4e5;
// Tables that live in the family space when the user belongs to a family.
export const SHARED_TABLES=['recipes','pantryItems','mealPlans','groceryList'];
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
// A chunk of poorly compressible multibyte text can gzip to an envelope over the Worker cap;
// the plain JSON for a compliant chunk is always under the body cap, so fall back to it instead
// of failing the same chunk on every sync.
export async function encodeSyncBody(body){
  const raw=JSON.stringify(body||{});
  if(raw.length<=GZ_MIN||typeof CompressionStream==='undefined'||typeof Blob==='undefined'||typeof Response==='undefined')return raw;
  try{
    const gz=await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
    const env=JSON.stringify({__sync_gz:b64(new Uint8Array(gz))});
    return env.length>GZ_MAX?raw:env;
  }catch{return raw}
}
async function api(path,body,timeoutMs=20000){
  let r,t=null;
  try{
    const raw=path==='/sync'?await encodeSyncBody(body):JSON.stringify(body||{});
    let signal;
    if(typeof AbortSignal!=='undefined'&&typeof AbortSignal.timeout==='function')signal=AbortSignal.timeout(timeoutMs);
    else if(typeof AbortController==='function'){const c=new AbortController();signal=c.signal;t=setTimeout(()=>c.abort(),timeoutMs)}
    r=await fetch(cfg.API_URL+path,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:raw,signal});
  }
  catch{throw new Error('Can’t reach the server. Check your connection.')}
  finally{if(t)clearTimeout(t)}
  let j={};try{j=await r.json()}catch{}
  if(r.status===401&&user&&path!=='/auth/verify'&&path!=='/auth/delete'&&path!=='/auth/signin'&&path!=='/auth/recover'&&path!=='/auth/recovery-new'){
    const ended=path!=='/auth/signout';
    drop();
    const e=new Error(j.error||'Sign in first.');e.sessionEnded=ended;throw e;
  }
  if(!r.ok)throw new Error(j.error||'Something went wrong. Please try again.');
  return j;
}
const sk=()=>'prepd_sync_'+String(user?.username||ls('prepd_owner')||'').toLowerCase();
// pullFix: one-time full re-pull for devices whose saved cursor passed rows the old id check dropped.
const st=()=>{try{const s=JSON.parse(ls(sk()));if(s&&s.dev){if(!s.pullFix){s.pull=0;s.pullFix=1}return s}}catch{}return {dev:crypto.randomUUID(),pull:0,push:0,pullFix:1}};
export const resetSync=()=>ls(sk(),null);
const readState=()=>{try{const s=JSON.parse(ls(sk()));return s&&typeof s==='object'?s:null}catch{return null}};
const cleanConf=v=>Array.isArray(v)?v.filter(c=>c&&typeof c.name==='string'&&c.name).map(c=>({name:c.name.slice(0,60),del:c.del?1:0})).slice(-10):[];
const cleanBig=v=>Array.isArray(v)?v.filter(x=>typeof x==='string'&&x).map(x=>x.slice(0,60)).slice(0,10):[];
// What the Settings screen shows: last good sync, error text, unseen conflicts and items too big to back up.
export function getStatus(){
  const s=readState()||{};
  return {signedIn:!!user,error:lastError,lastSync:Number(s.lastOk)||0,conflicts:cleanConf(s.conf),big:cleanBig(s.big)};
}
export function clearConflicts(){
  try{const s=readState();if(s&&s.dev&&s.conf){delete s.conf;ls(sk(),JSON.stringify(s))}}catch{}
}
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
async function clearAccountData(){
  // Local unsubscribe only. Server push rows are removed on explicit sign-out or account delete, after auth.
  await clearPush(false);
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
async function adopt(r){
  const name=String(r?.username||'').trim();
  if(!NAME.test(name))throw new Error('Sign-in failed. Try again.');
  const prev=ls('prepd_owner')||syncOwner();
  // Only clear the old account after the server accepts the new sign-in. A failed sign-in keeps the
  // current push subscription and local data intact.
  if(prev&&prev.toLowerCase()!==name.toLowerCase())await clearAccountData();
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
  return adopt(await api('/auth/signin',{u,p:String(password)}));
}
export async function signInWithToken(r){
  if(!r?.username)throw new Error('Passkey sign-in failed. Use your password.');
  return adopt(r);
}
export async function signOut(){
  let revoked=false;
  const had=!!(user||ls('prepd_username'));
  try{if(had){await clearPush(true);await api('/auth/signout');revoked=true}}catch{}
  await clearAccountData();
  return revoked;
}
export const verifyPassword=async p=>{if(!user)throw new Error('You’re not signed in.');await api('/auth/verify',{p:String(p)})};
export async function deleteAccount(password){
  if(!user)throw new Error('You’re not signed in.');
  // The Worker deletes server-side push rows atomically with the account; only unsubscribe locally after it succeeds.
  await api('/auth/delete',{p:String(password)});
  await clearAccountData();
}
const TBL_LABEL={recipes:'Recipe',pantryItems:'Pantry item',mealPlans:'Meal plan',nutritionLogs:'Nutrition log',groceryList:'Grocery item'};
const pushName=r=>{if(r.t==='settings')return String(r.id);const n=r.v&&typeof r.v.name==='string'?r.v.name.trim().slice(0,60):'';return n||TBL_LABEL[r.t]||'Item'};
// Splits rows for upload. Rows over the Worker's 128 KiB item cap are left out: the Worker answers a whole
// request with 413 when one item is too large, which used to stop every later sync for that device.
// Rows go out oldest first so the saved push cursor moves forward and a rate limit can resume later.
export function planPush(rows){
  const send=[],big=[];
  for(const r of rows||[]){
    if(!r)continue;
    if(r.d||JSON.stringify(r.v??null).length<=ROW_LIMIT)send.push(r);
    else big.push({t:r.t,id:String(r.id),name:pushName(r)});
  }
  send.sort((a,b)=>(a.u||0)-(b.u||0)||(a.t<b.t?-1:a.t>b.t?1:0)||(a.id<b.id?-1:a.id>b.id?1:0));
  const chunks=[];let cur=[],sz=0;
  for(const r of send){const n=JSON.stringify(r).length;if(cur.length&&(cur.length>=CHUNK_ROWS||sz+n>CHUNK_CHARS)){chunks.push(cur);cur=[];sz=0}cur.push(r);sz+=n}
  if(cur.length)chunks.push(cur);
  return {chunks,big};
}
// True when the server kept a remote copy instead of the row this device just pushed: a newer edit
// timestamp, the same timestamp with different data, or a delete that beat this device's edit.
export function losesTo(p,raw){
  if(!p||!raw)return false;
  const pu=+p.u||0,ru=+raw.u||0;
  if(raw.d||p.d)return pu<=ru;
  if(ru!==pu)return ru>pu;
  const mine=JSON.stringify(p.v??null),theirs=typeof raw.v==='string'?raw.v:JSON.stringify(raw.v??null);
  if(mine===theirs)return false;
  try{return JSON.stringify(JSON.parse(theirs))!==mine}catch{return true}
}
const conflictName=(raw,p)=>{
  if(raw.t==='settings')return String(raw.id);
  if(raw.d){const n=p&&p.v&&typeof p.v.name==='string'?p.v.name.trim().slice(0,60):'';return n||TBL_LABEL[raw.t]||'Item'}
  try{const v=typeof raw.v==='string'?JSON.parse(raw.v):raw.v;const n=v&&typeof v.name==='string'?v.name.trim().slice(0,60):'';if(n)return n}catch{}
  return TBL_LABEL[raw.t]||'Item';
};
const dedupeConf=list=>{const seen=new Set(),out=[];for(const c of list){const k=c.del+'|'+c.name;if(seen.has(k))continue;seen.add(k);out.push(c)}return out};
// Per-run notes. Conflicts stay until the user acknowledges them; the too-big list reflects the last run.
export function applyNotes(s,big,conflicts){
  if(Array.isArray(big)&&big.length)s.big=cleanBig(big);else delete s.big;
  if(Array.isArray(conflicts)&&conflicts.length)s.conf=cleanConf([...(Array.isArray(s.conf)?s.conf:[]),...conflicts]);
}
// One sync pass: push chunks, pull pages, save state after each chunk and page. A 429 or a dropped
// connection then resumes at the next unsent chunk instead of starting again from the first row.
export async function syncLoop({state,chunks,commit,send,apply,save,check,stamp}){
  const s=state,start=Number.isFinite(stamp)?stamp:Date.now();
  let since=Math.max(0,(+s.pull||0)-OV),top=+s.pull||0,pulled=0,pushed=0;
  const mine=new Map(),conflicts=[];
  try{
    for(let i=0;;i++){
      if(check&&!check())throw new Error('Your account changed in another tab. Sign in again.');
      const chunk=chunks[i]||[];
      const r=await send({dev:s.dev,since,rows:chunk})||{};
      const rows=Array.isArray(r.rows)?r.rows:[];
      if(chunk.length){
        for(const b of chunk)mine.set(b.t+'|'+b.id,b);
        commit(chunk);
        pushed+=chunk.length;
        // Save the exact position (edit time, then table|id) of the last row delivered. Rows sharing the same
        // millisecond are not skipped, and a device clock that is ahead cannot hide later edits.
        const tail=chunk[chunk.length-1],lastU=+tail.u||0,lastKey=tail.t+'|'+tail.id;
        if(lastU<=start&&(lastU>(+s.push||0)||(lastU===(+s.push||0)&&lastKey>String(s.pushAt||'')))){s.push=lastU;s.pushAt=lastKey}
        if(save)save(s);
      }
      if(rows.length){
        for(const raw of rows){const p=raw&&mine.get(raw.t+'|'+raw.id);if(p&&losesTo(p,raw))conflicts.push({name:conflictName(raw,p),del:raw.d?1:0})}
        pulled+=await apply(rows);
        const cur=+r.cursor;
        if(Number.isFinite(cur)&&cur>=since){since=cur;top=Math.max(top,cur);if(top>(+s.pull||0)){s.pull=top;if(save)save(s)}}
      }
      if(i>=chunks.length-1&&!r.more)break;
    }
  }catch(e){e.conflicts=dedupeConf(conflicts);throw e}
  return {pushed,pulled,top,conflicts:dedupeConf(conflicts)};
}
// State change for a shared-table resync: restart the pull cursor and mark the next run to send
// every shared row and tombstone again under the current space (own account or family).
export function resyncState(s){s.pull=0;s.push=0;delete s.pushAt;s.reshare=1;return s}
// Call after a family is created, joined or left (before/around cloud.sync()). Rows edited while
// in a family live under the family id on the server; this copies every local shared row and
// tombstone into the new space and pulls what the new space holds. Never throws: offline or
// signed out it returns 'off'.
export async function resyncShared(){
  if(!enabled||!user||!storedAccountMatches())return 'off';
  if(busy){try{await busy}catch{}}
  if(!user||!storedAccountMatches())return 'off';
  ls(sk(),JSON.stringify(resyncState(st())));
  return sync();
}
async function run(){
  if(!user||!storedAccountMatches())return 'off';
  const s=st(),t0=Date.now(),reshare=s.reshare===1,{rows,commit}=await collectDelta(reshare?0:s.push,reshare?undefined:s.pushAt,reshare?SHARED_TABLES:undefined);
  const {chunks,big}=planPush(rows),bigNames=big.map(b=>b.name).filter(Boolean).slice(0,10);
  let res;
  try{
    res=await syncLoop({state:s,chunks,commit,stamp:t0,check:storedAccountMatches,save:v=>ls(sk(),JSON.stringify(v)),send:body=>api('/sync',body),apply:rows=>applyRemote(rows)});
  }catch(e){
    applyNotes(s,bigNames,e&&e.conflicts&&e.conflicts.length?e.conflicts:null);ls(sk(),JSON.stringify(s));
    throw e;
  }
  commit(undefined,new Set(big.map(b=>b.t+'|'+b.id)));
  if(reshare)delete s.reshare;
  s.pull=res.top;s.push=Math.max(+s.push||0,t0-1);delete s.pushAt;s.lastOk=Date.now();
  applyNotes(s,bigNames,res.conflicts.length?res.conflicts:null);ls(sk(),JSON.stringify(s));
  lastError='';return res.pulled?'pulled':res.pushed?'dirty':'same';
}
export function sync(){
  if(!user)return Promise.resolve('off');
  if(!storedAccountMatches())return Promise.resolve('off');
  if(busy){again=true;return busy}
  busy=run().catch(e=>{lastError=e&&e.sessionEnded?'Your session ended. Sign in again to keep syncing.':String(e&&e.message||e);return 'err'}).finally(()=>{busy=null;if(again){again=false;setTimeout(sync,0)}});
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
// Returns the stored profile, null when the server confirms none exists, or undefined when the lookup
// failed (network, HTTP error, timeout or bad reply). Callers must not cache a failure as permanent.
export async function getProfile(key){
  if(!user)return undefined;
  try{
    const r=await api('/profile/get',{key});
    if(!r||typeof r!=='object'||Array.isArray(r))return undefined;
    const p=r.p;
    if(p==null)return null;
    if(typeof p!=='object'||Array.isArray(p))return undefined;
    const pc=numOf(p.pc,0,5000,null),d=numOf(p.d,0,20,null);return pc||d?{pc:pc||null,d:d||null,src:'cloud'}:null;
  }catch{return undefined}
}
export async function contributeProfile(key,pc,d){if(user)try{await api('/profile/put',{key,pc:pc||null,d:d||null})}catch{}}
export async function savePushSub(sub,tz,extra={}){if(!user)return false;await api('/push/save',{sub,tz:tz||null,...extra});return true}
export async function deletePushSub(endpoint){if(user)try{await api('/push/delete',{endpoint})}catch{}}
export async function claimPush(token){if(!user||!token)return {ok:0};return api('/push/claim',{token})}
export async function touchOpen(){if(!user||!storedAccountMatches()||Date.now()-touched<36e5)return;touched=Date.now();api('/touch').catch(()=>{})}
export async function familyStatus(){
  if(!user)return {family:null,members:[]};
  try{
    const r=await api('/family/status');
    const f=r.family&&typeof r.family==='object'&&!Array.isArray(r.family)?{id:idOf(r.family.id),name:nameOf(r.family.name,60),role:nameOf(r.family.role,20)}:null;
    const members=Array.isArray(r.members)?r.members.slice(0,200).map(m=>m&&typeof m==='object'&&!Array.isArray(m)?{id:idOf(m.id),username:nameOf(m.username,20),role:nameOf(m.role,20),joined:numOf(m.joined,0,8.64e15,0)}:null).filter(m=>m&&m.username):[];
    return {family:f&&f.id?f:null,members};
  }catch{return {family:null,members:[]}}
}
export const createFamily=name=>api('/family/create',{name});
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
    const r=await api('/feedback/save',{action:payload?.action,rating:payload?.rating,comment:payload?.comment},10000);
    if(!r||typeof r!=='object'||Array.isArray(r))return {ok:false,recorded:false};
    return {ok:r.ok===true,recorded:r.recorded===true};
  }catch{return {ok:false,recorded:false}}
}
