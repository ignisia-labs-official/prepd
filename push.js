import * as cfg from './config.js';
import * as cloud from './cloud.js';
import { curLang } from './i18n.js';
import { db } from './db.js';

export const configured=()=>!!cfg.VAPID_PUBLIC_KEY;
export const supported=()=>configured()&&typeof window!=='undefined'&&'serviceWorker'in navigator&&'PushManager'in window&&typeof Notification!=='undefined';
const key=s=>{const raw=atob((s+'='.repeat((4-s.length%4)%4)).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(raw,c=>c.charCodeAt(0))};
// 'unconfigured' | 'unsupported' | 'blocked' | 'off' | 'on'
// Wait briefly for the service worker so Settings renders fast even on a first visit.
const swReady=ms=>Promise.race([navigator.serviceWorker.ready,new Promise(res=>setTimeout(()=>res(null),ms))]);
const TOKEN_KEY='prepd_push_token',TIME_KEY='prepd_push_time',DEF_TIME='18:00';
const ls=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);v===null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch{}return null};
const tzNow=()=>{try{return Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'}catch{return 'UTC'}};
export const time=()=>{const v=ls(TIME_KEY);return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(v||''))?v:DEF_TIME};
const minuteOf=t=>{const m=/^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(t||''));if(!m)return 1080;return (Math.round(((+m[1]*60)+(+m[2]))/5)*5)%1440};
async function post(path,body){
  let r;
  try{
    r=await fetch((cfg.API_URL||'')+path,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body||{}),signal:AbortSignal.timeout(20000)});
  }catch{throw new Error('Can’t reach the server. Check your connection.')}
  let j={};try{j=await r.json()}catch{}
  if(!r.ok)throw new Error(j.error||'Couldn’t save the reminder setting. Please try again.');
  return j;
}
// Small summary for guest reminders. No names, no recipe text: counts and timestamps only.
export async function summary(){
  const [pantry,meals,recipes,habitsRow]=await Promise.all([db.pantryItems.toArray(),db.mealPlans.toArray(),db.recipes.count(),db.appSettings.get('habits')]);
  const day=n=>{const d=new Date();d.setDate(d.getDate()+n);return d.toLocaleDateString('sv')};
  const today=day(0),end=day(3);
  const useFirst=pantry.filter(p=>+p.qty>0&&p.expiry&&String(p.expiry)<=end).length;
  const upcoming3=meals.filter(m=>!m.logged&&m.date>=today&&m.date<=end).length;
  const ev=habitsRow&&habitsRow.value&&habitsRow.value.ev&&typeof habitsRow.value.ev==='object'?habitsRow.value.ev:{};
  let lastPlanAt=0;
  for(const v of Object.values(ev)){const n=Number(v);if(Number.isFinite(n)&&n>lastPlanAt)lastPlanAt=n}
  return {useFirst,upcoming3,hasData:pantry.some(p=>+p.qty>0)||meals.length>0||recipes>0||lastPlanAt>0,recipes:recipes>0,lastPlanAt};
}
export async function status(){
  if(!configured())return 'unconfigured';
  if(!supported())return 'unsupported';
  if(Notification.permission==='denied')return 'blocked';
  try{
    const reg=await swReady(80);if(!reg)return 'off';
    const sub=await reg.pushManager.getSubscription();if(!sub)return 'off';
    return (cloud.signedIn()||ls(TOKEN_KEY))?'on':'off';
  }catch{return 'off'}
}
export async function enable(){
  if(!supported())throw new Error('This browser can’t show reminders. On iPhone, add Prepd to your Home Screen first.');
  if(await Notification.requestPermission()!=='granted')throw new Error('Notifications are blocked. Allow them in your browser or phone settings.');
  const reg=await navigator.serviceWorker.ready;
  const sub=(await reg.pushManager.getSubscription())||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key(cfg.VAPID_PUBLIC_KEY)});
  const tz=tzNow(),lang=curLang(),localMinute=minuteOf(time());
  if(cloud.signedIn()){
    const old=ls(TOKEN_KEY);
    if(old){try{await cloud.claimPush(old);ls(TOKEN_KEY,null)}catch{}}
    if(!await cloud.savePushSub(sub.toJSON(),tz,{lang,localMinute}))throw new Error('Couldn’t save the reminder setting. Please try again.');
  }else{
    const sum=await summary();
    const r=await post('/push/guest/register',{sub:sub.toJSON(),tz,lang,localMinute,summary:sum});
    if(!r||typeof r.token!=='string')throw new Error('Couldn’t save the reminder setting. Please try again.');
    ls(TOKEN_KEY,r.token);
  }
}
export async function disable(){
  const token=ls(TOKEN_KEY);
  try{
    const reg=await navigator.serviceWorker.ready,sub=await reg.pushManager.getSubscription();
    if(sub){
      if(cloud.signedIn())await cloud.deletePushSub(sub.endpoint);
      else if(token){try{await post('/push/guest/delete',{token})}catch{}}
      await sub.unsubscribe();
    }
    if(token&&cloud.signedIn()){try{await post('/push/guest/delete',{token})}catch{}}
  }catch{}
  ls(TOKEN_KEY,null);
}
export async function setTime(v){
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(v||'')))return false;
  ls(TIME_KEY,v);
  await sync(true);
  return true;
}
// Carry a guest device over when the user signs in. The server moves the row to the account.
export async function claim(){
  const token=ls(TOKEN_KEY);
  if(!token||!cloud.signedIn())return false;
  try{
    const r=await cloud.claimPush(token);
    if(r&&r.ok)ls(TOKEN_KEY,null);
    return !!(r&&r.ok);
  }catch{return false}
}
let busy=null,lastAt=0,lastMeta='';
// Refresh the registration: guest summary and language/time on app open and after data changes,
// or the account's last-open time and language. Safe to call often; network calls are throttled.
export async function sync(force=false){
  if(!configured()||!supported()||Notification.permission==='denied')return;
  if(busy)return busy;
  busy=(async()=>{
    try{
      const token=ls(TOKEN_KEY);
      if(cloud.signedIn()&&token)await claim();
      if(!cloud.signedIn()){
        if(!token)return;
        const now=Date.now(),sum=await summary(),tz=tzNow(),lang=curLang(),localMinute=minuteOf(time());
        const meta=JSON.stringify(sum)+'|'+tz+'|'+lang+'|'+localMinute;
        if(!force&&(now-lastAt<15000||meta===lastMeta))return;
        lastAt=now;
        await post('/push/guest/update',{token,summary:sum,tz,lang,localMinute});
        lastMeta=meta;
      }else{
        const now=Date.now();if(!force&&now-lastAt<60000)return;
        const reg=await swReady(80);if(!reg)return;
        const sub=await reg.pushManager.getSubscription();if(!sub)return;
        lastAt=now;
        await cloud.savePushSub(sub.toJSON(),tzNow(),{lang:curLang(),localMinute:minuteOf(time())});
      }
    }catch{}
  })().finally(()=>{busy=null});
  return busy;
}
