// cloud.js
import * as cfg from './config.js';
import {collectDelta,applyRemote,clearUserData} from './db.js';
export const enabled=!!cfg.API_URL;
const OV=5e6;
let user=null,lastError='',busy=null,again=false,touched=0;
const ls=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);v===null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch{}return null};
export const isReady=()=>!!user;
export const signedIn=()=>!!user;
export const username=()=>user?.username||'';
export const getError=()=>lastError;
export const token=async()=>ls('prepd_tok');
const keyOf=n=>String(n||'').toLowerCase().replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim().split(' ').map(w=>w.replace(/([bdgkjp])h/g,'$1').replace(/oo/g,'u').replace(/ee/g,'i').replace(/aa/g,'a').replace(/(.)\1+/g,'$1')).join(' ');
const drop=()=>{ls('prepd_tok',null);ls('prepd_username',null);user=null};
async function api(path,body,tok=ls('prepd_tok')){
  let r;
  try{r=await fetch(cfg.API_URL+path,{method:'POST',headers:{'Content-Type':'application/json',...(tok?{Authorization:'Bearer '+tok}:{})},body:JSON.stringify(body||{}),signal:AbortSignal.timeout(20000)})}
  catch{throw new Error('Can’t reach the server. Check your connection.')}
  let j={};try{j=await r.json()}catch{}
  if(r.status===401&&tok)drop();
  if(!r.ok)throw new Error(j.error||'Something went wrong. Please try again.');
  return j;
}
const sk=()=>'prepd_sync_'+String(user?.username||ls('prepd_owner')||'').toLowerCase();
const st=()=>{try{const s=JSON.parse(ls(sk()));if(s&&s.dev)return s}catch{}return {dev:crypto.randomUUID(),pull:0,push:0}};
export const resetSync=()=>ls(sk(),null);
async function adopt(r){
  const name=r.username,prev=ls('prepd_owner');
  if(prev&&prev.toLowerCase()!==name.toLowerCase()){ls('prepd_sync_'+prev.toLowerCase(),null);await clearUserData()}
  ls('prepd_tok',r.token);ls('prepd_username',name);ls('prepd_owner',name);user={username:name};
  return name;
}
export async function init(){
  if(!enabled)return false;
  const t=ls('prepd_tok'),n=ls('prepd_username');
  if(t&&n&&!user)user={username:n};
  return true;
}
const checkName=u=>{if(!/^[A-Za-z0-9_]{3,20}$/.test(u))throw new Error('Usernames use 3–20 letters, numbers or underscores.')};
export async function usernameFree(name){
  if(!enabled)return null;
  const u=String(name).trim();if(!/^[A-Za-z0-9_]{3,20}$/.test(u))return null;
  try{return (await api('/auth/available',{u},null)).free}catch{return null}
}
export async function signUp(name,password,c){
  if(!enabled)throw new Error('Accounts need the cloud backend, which isn’t set up.');
  const u=String(name).trim();checkName(u);
  if(String(password).length<8)throw new Error('Use a password with at least 8 characters.');
  return adopt(await api('/auth/signup',{u,p:password,age13:!!c?.age13,agree:!!c?.agree,v:c?.v||''},null));
}
export async function signIn(name,password){
  if(!enabled)throw new Error('Sign-in needs the cloud backend, which isn’t set up.');
  const u=String(name).trim();checkName(u);
  return adopt(await api('/auth/signin',{u,p:String(password)},null));
}
export const signInWithToken=r=>{if(!r?.token)throw new Error('Passkey sign-in failed. Use your password.');return adopt(r)};
export async function signOut(){
  if(user)try{await api('/auth/signout')}catch{}
  drop();
}
export const verifyPassword=async p=>{if(!user)throw new Error('You’re not signed in.');await api('/auth/verify',{p:String(p)})};
export async function sharedCounts(){
  if(!user)return {total:0,unused:0};
  try{return await api('/shared/counts')}catch{return {total:0,unused:0}}
}
export async function deleteAccount(password,deleteShared){
  await api('/auth/delete',{p:String(password),shared:!!deleteShared});
  resetSync();drop();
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
export async function shareRecipe(name,ingredients,servings,sourceUrl,steps=[]){
  if(!user||!name||ingredients.length<2||ingredients.length>60)return null;
  const slim=ingredients.map(i=>({name:i.name,qty:i.qty,unit:i.unit,macros:i.macros,taste:!!i.taste,d:i.d??null,pc:i.pc??null}));
  try{return (await api('/recipes/share',{name,key:keyOf(name),ingredients:slim,servings:servings||1,url:sourceUrl||null,steps:(steps||[]).slice(0,60)})).id||null}catch{return null}
}
export async function getSharedRecipe(id){
  if(!enabled||!id)return null;
  try{return (await api('/recipes/get',{id},null)).r||null}catch{return null}
}
export async function findCommunity(name){
  if(!user)return null;
  try{
    const {r}=await api('/recipes/find',{key:keyOf(name)});
    return r?{id:r.id,title:r.name,yield:r.servings||1,steps:Array.isArray(r.steps)?r.steps:[],items:r.ingredients.map(i=>({...i,staple:false,display:`${i.qty} ${i.unit} ${i.name}`}))}:null;
  }catch{return null}
}
export async function useRecipe(id){if(user&&id)try{await api('/recipes/use',{id})}catch{}}
export async function contributeCorrection(line,result){if(user)try{await api('/corrections/put',{line,result})}catch{}}
export async function getCorrections(keys){
  if(!user||!keys.length)return {};
  try{return (await api('/corrections/get',{keys:keys.slice(0,60)})).map||{}}catch{return {}}
}
export async function getProfile(key){
  if(!user)return null;
  try{const {p}=await api('/profile/get',{key});return p&&(p.pc||p.d)?{pc:p.pc?+p.pc:null,d:p.d?+p.d:null,src:'community'}:null}catch{return null}
}
export async function contributeProfile(key,pc,d){if(user)try{await api('/profile/put',{key,pc:pc||null,d:d||null})}catch{}}
export async function ingredientKnown(name){
  if(!user)return null;
  const base=String(name).trim().toLowerCase(),sing=base.replace(/ies$/,'y').replace(/(es|s)$/,'');
  try{return (await api('/ingredient/known',{names:[...new Set([base,sing])]})).known}catch{return null}
}
export async function savePushSub(sub,tz){if(!user)return false;try{await api('/push/save',{sub,tz:tz||null});return true}catch{return false}}
export async function deletePushSub(endpoint){if(user)try{await api('/push/delete',{endpoint})}catch{}}
export async function touchOpen(){if(!user||Date.now()-touched<36e5)return;touched=Date.now();api('/touch').catch(()=>{})}
export async function sendRecipeToUser(to,recipe){
  if(!user)throw new Error('Sign in to send recipes to other users.');
  return api('/inbox/send',{to,name:recipe.name,servings:recipe.servings||1,ingredients:recipe.ingredients||[],steps:recipe.steps||[],sourceUrl:recipe.sourceUrl||''});
}
export async function listInbox(){
  if(!user)return [];
  try{return (await api('/inbox/list')).items||[]}catch{return []}
}
export async function deleteInbox(id){
  if(!user||!id)return;
  try{await api('/inbox/delete',{id})}catch{}
}
export async function familyStatus(){
  if(!user)return {family:null,members:[],invites:[]};
  try{return await api('/family/status')}catch{return {family:null,members:[],invites:[]}}
}
export const createFamily=name=>api('/family/create',{name});
export const inviteToFamily=to=>api('/family/invite',{to});
export const respondFamilyInvite=(id,accept)=>api('/family/respond',{id,accept:!!accept});
export const leaveFamily=()=>api('/family/leave');
