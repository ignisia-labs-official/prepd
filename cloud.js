// cloud.js
import * as cfg from './config.js';
import {collectDelta,applyRemote,clearUserData} from './db.js';
export const enabled=!!cfg.API_URL;
const OV=5e6;
let user=null,lastError='',busy=null,again=false,touched=0;
const ls=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);v===null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch{}return null};
const lsClear=p=>{try{for(const k of Object.keys(localStorage))if(k.startsWith(p))localStorage.removeItem(k)}catch{}};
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
const drop=()=>{ls('prepd_tok',null);ls('prepd_username',null);user=null};
export const sessionLost=()=>{if(user)drop()};
async function api(path,body){
  let r;
  try{r=await fetch(cfg.API_URL+path,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body||{}),signal:AbortSignal.timeout(20000)})}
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
const syncOwner=()=>{try{for(const k of Object.keys(localStorage))if(k.startsWith('prepd_sync_')&&k.length>11)return k.slice(11)}catch{}return ''};
async function adopt(r){
  const name=String(r?.username||'').trim();
  if(!NAME.test(name))throw new Error('Sign-in failed. Try again.');
  const prev=ls('prepd_owner')||syncOwner();
  if(prev&&prev.toLowerCase()!==name.toLowerCase()){
    await clearUserData();
    clearSyncKeys();
  }
  ls('prepd_username',name);ls('prepd_owner',name);user={username:name};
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
  if(n&&NAME.test(n)){
    if(!ls('prepd_owner'))ls('prepd_owner',n);
    if(!user)user={username:n};
  }
  return true;
}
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
export const signInWithToken=r=>{if(!r?.username)throw new Error('Passkey sign-in failed. Use your password.');return adopt(r)};
export async function signOut(){
  let revoked=false;
  try{if(user||ls('prepd_username')){await api('/auth/signout');revoked=true}}catch{}
  clearSyncKeys();drop();
  await clearUserData();
  ls('prepd_owner',null);
  return revoked;
}
export const verifyPassword=async p=>{if(!user)throw new Error('You’re not signed in.');await api('/auth/verify',{p:String(p)})};
export async function deleteAccount(password){
  await api('/auth/delete',{p:String(password)});
  clearSyncKeys();drop();
  await clearUserData();
  ls('prepd_owner',null);
}
async function run(){
  const s=st(),t0=Date.now(),{rows,commit}=await collectDelta(s.push),q=[];
  let cur=[],sz=0;
  for(const r of rows){const n=JSON.stringify(r).length;if(cur.length&&(cur.length>=300||sz+n>4e5)){q.push(cur);cur=[];sz=0}cur.push(r);sz+=n}
  if(cur.length)q.push(cur);
  let since=Math.max(0,s.pull-OV),top=s.pull,pulled=0;
  for(let i=0;;i++){
    const r=await api('/sync',{dev:s.dev,since,rows:q[i]||[]});
    if(r.rows.length){pulled+=await applyRemote(r.rows);since=r.cursor;top=Math.max(top,r.cursor)}
    if(i>=q.length-1&&!r.more)break;
  }
  commit();s.pull=top;s.push=t0-1;ls(sk(),JSON.stringify(s));
  lastError='';return pulled?'pulled':rows.length?'dirty':'same';
}
export function sync(){
  if(!user)return Promise.resolve('off');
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
export async function touchOpen(){if(!user||Date.now()-touched<36e5)return;touched=Date.now();api('/touch').catch(()=>{})}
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
