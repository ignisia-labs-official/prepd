// db.js
import Dexie from 'https://cdn.jsdelivr.net/npm/dexie@4.0.8/+esm';
export const TABLES=['pantryItems','recipes','mealPlans','nutritionLogs','groceryList'],TOMB_KEY='sync_tomb',KEEP=120*864e5,LOCAL_SETTING=/^(backup|cloud_|device_|sync_)/;
const uOf=r=>+r?._u||0,ik=String;
const cv=v=>Array.isArray(v)?v.map(cv):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,cv(v[k])])):v;
export const canon=v=>JSON.stringify(cv(v));
const pick=(a,b)=>{const x=uOf(a),y=uOf(b);return x!==y?(x>y?a:b):canon(a)>=canon(b)?a:b};
const byId=(a,b)=>ik(a.id).localeCompare(ik(b.id),'en',{numeric:true}),byKey=(a,b)=>a.key<b.key?-1:a.key>b.key?1:0;
function cleanTombs(src){
  const out={},min=Date.now()-KEEP;
  for(const t of TABLES){const s=src?.[t];if(!s||typeof s!=='object')continue;const m={};for(const [id,v] of Object.entries(s)){const n=+v;if(n>0&&n>=min)m[ik(id)]=n}out[t]=m}
  return out;
}
export function normalize(p){
  const out={app:'SmartKitchen',version:2};
  for(const t of TABLES){const seen=new Set(),rows=[];for(const r of Array.isArray(p?.[t])?p[t]:[]){if(!r||r.id==null||seen.has(ik(r.id)))continue;seen.add(ik(r.id));rows.push(r)}out[t]=rows.sort(byId)}
  const keys=new Set();
  out.settings=(Array.isArray(p?.settings)?p.settings:[]).filter(s=>s&&typeof s.key==='string'&&!LOCAL_SETTING.test(s.key)&&!keys.has(s.key)&&keys.add(s.key)).sort(byKey);
  out.tombstones=cleanTombs(p?.tombstones);
  return out;
}
export function mergePayloads(a,b){
  const A=normalize(a),B=normalize(b),out={app:'SmartKitchen',version:2,tombstones:{}};
  for(const t of TABLES){
    const dead={...(A.tombstones[t]||{})};
    for(const [id,ts] of Object.entries(B.tombstones[t]||{}))dead[id]=Math.max(dead[id]||0,ts);
    const by=new Map();
    for(const r of A[t])by.set(ik(r.id),r);
    for(const r of B[t]){const k=ik(r.id),ex=by.get(k);by.set(k,ex?pick(ex,r):r)}
    const rows=[],live=new Set();
    for(const [id,r] of by){const d=dead[id];if(d&&d>=uOf(r))continue;rows.push(r);live.add(id)}
    out[t]=rows.sort(byId);out.tombstones[t]={};
    for(const [id,ts] of Object.entries(dead))if(!live.has(id))out.tombstones[t][id]=ts;
  }
  const sm=new Map();
  for(const s of A.settings)sm.set(s.key,s);
  for(const s of B.settings){const ex=sm.get(s.key);sm.set(s.key,ex?pick(ex,s):s)}
  out.settings=[...sm.values()].sort(byKey);
  return out;
}
export const db=new Dexie('SmartKitchenDB');
db.version(1).stores({
  pantryItems:'++id,name,category,expiry',
  recipes:'++id,name',
  mealPlans:'++id,date,recipeId,logged',
  nutritionLogs:'++id,date',
  groceryList:'++id,name,checked',
  appSettings:'key'
});
db.on('close',()=>{setTimeout(()=>{try{db.open()}catch{}},0)});
if(typeof document!=='undefined')document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&!db.isOpen())db.open().catch(()=>{})});
export const today=()=>new Date().toLocaleDateString('sv');
export async function requestPersistence(){
  if(!navigator.storage?.persist)return false;
  return (await navigator.storage.persisted())||navigator.storage.persist();
}
let quiet=0,timer,onBackup=null,tomb={},tombTimer=0,tombLoaded=false,last=0;
const now=Date.now,nid=()=>last=Math.max(now()*1000+Math.floor(Math.random()*1000),last+1);
export const quietly=async f=>{quiet++;try{return await f()}finally{quiet--}};
export const setOnBackup=f=>{onBackup=f};
export async function loadTombstones(){
  if(!tombLoaded){const s=(await db.appSettings.get(TOMB_KEY))?.value||{};for(const t of Object.keys(tomb))s[t]={...(s[t]||{}),...tomb[t]};tomb=s;tombLoaded=true}
  return tomb;
}
const saveTomb=()=>{clearTimeout(tombTimer);tombTimer=setTimeout(async()=>{try{await loadTombstones();await db.appSettings.put({key:TOMB_KEY,value:tomb})}catch{}},300)};
const markGone=(t,id)=>{(tomb[t]||(tomb[t]={}))[ik(id)]=now();saveTomb()};
for(const t of TABLES){
  db[t].hook('creating',(pk,o)=>{if(quiet)return;if(o)o._u=now();scheduleAutoBackup();if(pk===undefined)return nid()});
  db[t].hook('updating',()=>{if(quiet)return;scheduleAutoBackup();return {_u:now()}});
  db[t].hook('deleting',pk=>{if(quiet)return;markGone(t,pk);scheduleAutoBackup()});
}
const bk=k=>/^(backup_|backupCursor|sync_tomb$)/.test(String(k||''));
db.appSettings.hook('creating',(pk,o)=>{if(quiet||!o)return;o._u=o._u||now();if(!bk(o.key))scheduleAutoBackup()});
db.appSettings.hook('updating',(m,pk)=>{if(quiet)return;if(!bk(pk))scheduleAutoBackup();return {_u:now()}});
export async function snapshotUserData(){
  await loadTombstones();
  const [rows,st]=await Promise.all([Promise.all(TABLES.map(t=>db[t].toArray())),db.appSettings.toArray()]);
  const d={app:'SmartKitchen',version:2,settings:st.filter(x=>!LOCAL_SETTING.test(x.key)),tombstones:tomb};
  TABLES.forEach((t,i)=>d[t]=rows[i]);
  return normalize(d);
}
export const exportUserData=async()=>JSON.stringify(await snapshotUserData());
export const importUserData=json=>quietly(async()=>{
  const d=typeof json==='string'?JSON.parse(json):json;
  if(d?.app!=='SmartKitchen')throw new Error('Not a SmartKitchen backup.');
  await db.transaction('rw',TABLES.map(t=>db[t]),async()=>{for(const t of TABLES){await db[t].clear();if(d[t]?.length)await db[t].bulkPut(d[t])}});
  if(d.settings?.length)await db.appSettings.bulkPut(d.settings);
  tomb={};tombLoaded=true;await db.appSettings.delete(TOMB_KEY).catch(()=>{});
});
export const clearUserData=()=>quietly(async()=>{
  await db.transaction('rw',TABLES.map(t=>db[t]),async()=>{for(const t of TABLES)await db[t].clear()});
  const drop=(await db.appSettings.toArray()).filter(s=>!/^(backup_|backupCursor$|device_|sync_)/.test(s.key)).map(s=>s.key);
  if(drop.length)await db.appSettings.bulkDelete(drop);
  tomb={};tombLoaded=true;await db.appSettings.delete(TOMB_KEY).catch(()=>{});
});
export async function mergeUserData(json){
  const remote=typeof json==='string'?JSON.parse(json):json;
  if(remote?.app!=='SmartKitchen')throw new Error('Not a SmartKitchen backup.');
  const local=await snapshotUserData(),merged=mergePayloads(local,remote);
  let changed=0;
  await quietly(async()=>{
    for(const t of TABLES){
      const old=new Map(local[t].map(r=>[ik(r.id),r])),next=new Map(merged[t].map(r=>[ik(r.id),r])),puts=[],dels=[];
      for(const [id,r] of next){const o=old.get(id);if(!o||canon(o)!==canon(r))puts.push(r)}
      for(const id of old.keys())if(!next.has(id))dels.push(+id);
      if(puts.length)await db[t].bulkPut(puts);
      if(dels.length)await db[t].bulkDelete(dels);
      changed+=puts.length+dels.length;
    }
    const oldS=new Map(local.settings.map(s=>[s.key,s])),puts=[];
    for(const s of merged.settings){const o=oldS.get(s.key);if(!o||canon(o)!==canon(s))puts.push(s)}
    if(puts.length)await db.appSettings.bulkPut(puts);
    changed+=puts.length;
    if(canon(local.tombstones)!==canon(merged.tombstones)){tomb=merged.tombstones;tombLoaded=true;await db.appSettings.put({key:TOMB_KEY,value:tomb})}
  });
  return changed;
}
let backingUp=false;
export function scheduleAutoBackup(){
  if(quiet||backingUp)return;
  clearTimeout(timer);
  timer=setTimeout(async()=>{
    if(backingUp)return;
    backingUp=true;let snap;
    try{
      await new Promise(r=>typeof requestIdleCallback==='function'?requestIdleCallback(r,{timeout:3000}):setTimeout(r,50));
      const cur=(await db.appSettings.get('backupCursor'))?.value??-1,n=(cur+1)%3;
      snap=await exportUserData();
      await db.appSettings.put({key:'backup_'+n,value:snap,ts:Date.now()});
      await db.appSettings.put({key:'backupCursor',value:n});
    }finally{backingUp=false}
    if(snap)try{await onBackup?.(snap)}catch{}
  },4000);
}
export async function autoRestore(){
  await loadTombstones();
  const counts=await Promise.all(TABLES.map(t=>db[t].count()));
  if(counts.some(c=>c))return false;
  const slots=(await db.appSettings.toArray()).filter(s=>s.key.startsWith('backup_')).sort((a,b)=>b.ts-a.ts);
  if(!slots.length)return false;
  await importUserData(slots[0].value);return true;
}
