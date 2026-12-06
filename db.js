// db.js
import Dexie from 'https://cdn.jsdelivr.net/npm/dexie@4.0.8/+esm';
export const TABLES=['pantryItems','recipes','mealPlans','nutritionLogs','groceryList'],TOMB_KEY='sync_tomb',KEEP=120*864e5,LOCAL_SETTING=/^(backup|cloud_|device_|sync_)/;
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
let quiet=0,tBk=0,tCh=0,onChange=null,tomb={},tombTimer=0,tombLoaded=false,lastId=0,fullScan=true,bkDirty=0,lastBk=0,backingUp=false;
const dirty=new Map(),now=Date.now,nid=()=>lastId=Math.max(now()*1000+Math.floor(Math.random()*1000),lastId+1);
export const quietly=async f=>{quiet++;try{return await f()}finally{quiet--}};
export const setOnChange=f=>{onChange=f};
export async function loadTombstones(){
  if(!tombLoaded){
    const s=(await db.appSettings.get(TOMB_KEY))?.value||{},min=now()-KEEP;
    for(const t of TABLES){const o={};for(const [id,v] of Object.entries(s[t]||{}))if(v>=min)o[id]=v;for(const [id,v] of Object.entries(tomb[t]||{}))o[id]=Math.max(o[id]||0,v);s[t]=o}
    tomb=s;tombLoaded=true;
  }
  return tomb;
}
const saveTomb=()=>{clearTimeout(tombTimer);tombTimer=setTimeout(async()=>{try{await loadTombstones();await db.appSettings.put({key:TOMB_KEY,value:tomb})}catch{}},300)};
const mark=(t,id)=>dirty.set(t+'|'+id,now());
const markGone=(t,id)=>{(tomb[t]||(tomb[t]={}))[String(id)]=now();mark(t,id);saveTomb()};
for(const t of TABLES){
  db[t].hook('creating',(pk,o)=>{if(quiet)return;if(o)o._u=now();const k=pk===undefined?nid():pk;mark(t,k);scheduleAutoBackup();if(pk===undefined)return k});
  db[t].hook('updating',(m,pk)=>{if(quiet)return;mark(t,pk);scheduleAutoBackup();return {_u:now()}});
  db[t].hook('deleting',pk=>{if(quiet)return;markGone(t,pk);scheduleAutoBackup()});
}
const bk=k=>/^(backup_|backupCursor|sync_tomb$)/.test(String(k||''));
db.appSettings.hook('creating',(pk,o)=>{if(quiet||!o)return;o._u=o._u||now();if(!bk(o.key)){if(!LOCAL_SETTING.test(o.key))mark('settings',o.key);scheduleAutoBackup()}});
db.appSettings.hook('updating',(m,pk)=>{if(quiet)return;if(!bk(pk)){if(!LOCAL_SETTING.test(pk))mark('settings',pk);scheduleAutoBackup()}return {_u:now()}});
export async function collectDelta(since){
  await loadTombstones();
  const t0=now(),full=fullScan||!since,out=[],keys=[...dirty.keys()];
  if(full){
    const [rows,st]=await Promise.all([Promise.all(TABLES.map(t=>db[t].toArray())),db.appSettings.toArray()]),all=!since;
    TABLES.forEach((t,i)=>{for(const r of rows[i]){const u=r._u||0;if(all||u>since)out.push({t,id:String(r.id),u,d:0,v:r})}});
    for(const s of st){if(LOCAL_SETTING.test(s.key))continue;const u=s._u||0;if(all||u>since)out.push({t:'settings',id:s.key,u,d:0,v:s})}
    for(const t of TABLES)for(const [id,ts] of Object.entries(tomb[t]||{}))if(all||ts>since)out.push({t,id,u:ts,d:1,v:null});
  }else{
    const by={};
    for(const k of keys){const i=k.indexOf('|');(by[k.slice(0,i)]||(by[k.slice(0,i)]=[])).push(k.slice(i+1))}
    for(const t of [...TABLES,'settings']){
      const ids=by[t];if(!ids)continue;
      const s=t==='settings',rs=await (s?db.appSettings:db[t]).bulkGet(s?ids:ids.map(Number));
      rs.forEach((r,i)=>{
        if(r){if(s&&LOCAL_SETTING.test(r.key))return;out.push({t,id:ids[i],u:r._u||0,d:0,v:r})}
        else{const ts=tomb[t]?.[ids[i]];if(ts)out.push({t,id:ids[i],u:ts,d:1,v:null})}
      });
    }
  }
  return {rows:out,commit:()=>{for(const k of keys)if(dirty.get(k)<=t0)dirty.delete(k);if(full)fullScan=false}};
}
export async function applyRemote(rows){
  if(!rows.length)return 0;
  await loadTombstones();
  let n=0,tc=0;const by={};
  for(const r of rows)(by[r.t]||(by[r.t]=[])).push(r);
  await quietly(async()=>{
    for(const [t,rs] of Object.entries(by)){
      const s=t==='settings';if(!s&&!TABLES.includes(t))continue;
      const tb=s?db.appSettings:db[t],ids=rs.map(r=>s?r.id:+r.id),cur=await tb.bulkGet(ids),puts=[],dels=[];
      rs.forEach((r,i)=>{
        const c=cur[i],cu=c?._u||0,tm=tomb[t]?.[r.id]||0;
        if(r.d){
          if(r.u>tm){(tomb[t]||(tomb[t]={}))[r.id]=r.u;tc=1}
          if(c&&cu<=r.u)dels.push(ids[i]);
        }else{
          if(tm>=r.u)return;
          if(!c||cu<r.u){let v;try{v=JSON.parse(r.v)}catch{return}puts.push(v);if(tm){delete tomb[t][r.id];tc=1}}
        }
      });
      if(puts.length)await tb.bulkPut(puts);
      if(dels.length)await tb.bulkDelete(dels);
      n+=puts.length+dels.length;
    }
  });
  if(tc)saveTomb();
  return n;
}
export async function exportUserData(){
  await loadTombstones();
  const [rows,st]=await Promise.all([Promise.all(TABLES.map(t=>db[t].toArray())),db.appSettings.toArray()]);
  const d={app:'SmartKitchen',version:3,settings:st.filter(x=>!LOCAL_SETTING.test(x.key)),tombstones:tomb};
  TABLES.forEach((t,i)=>d[t]=rows[i]);
  return JSON.stringify(d);
}
export const importUserData=json=>quietly(async()=>{
  const d=typeof json==='string'?JSON.parse(json):json;
  if(d?.app!=='SmartKitchen')throw new Error('Not a SmartKitchen backup.');
  await db.transaction('rw',TABLES.map(t=>db[t]),async()=>{for(const t of TABLES){await db[t].clear();if(d[t]?.length)await db[t].bulkPut(d[t])}});
  if(d.settings?.length)await db.appSettings.bulkPut(d.settings);
  tomb=d.tombstones&&typeof d.tombstones==='object'?d.tombstones:{};tombLoaded=true;fullScan=true;dirty.clear();
  await db.appSettings.put({key:TOMB_KEY,value:tomb}).catch(()=>{});
});
export const clearUserData=()=>quietly(async()=>{
  await db.transaction('rw',TABLES.map(t=>db[t]),async()=>{for(const t of TABLES)await db[t].clear()});
  const drop=(await db.appSettings.toArray()).filter(s=>!/^(backup_|backupCursor$|device_|sync_)/.test(s.key)).map(s=>s.key);
  if(drop.length)await db.appSettings.bulkDelete(drop);
  tomb={};tombLoaded=true;fullScan=true;dirty.clear();await db.appSettings.delete(TOMB_KEY).catch(()=>{});
});
async function runBackup(){
  if(backingUp||!bkDirty)return;
  backingUp=true;
  try{
    await new Promise(r=>typeof requestIdleCallback==='function'?requestIdleCallback(r,{timeout:3000}):setTimeout(r,50));
    bkDirty=0;
    const cur=(await db.appSettings.get('backupCursor'))?.value??-1,n=(cur+1)%3,snap=await exportUserData();
    await db.transaction('rw',db.appSettings,async()=>{await db.appSettings.put({key:'backup_'+n,value:snap,ts:now()});await db.appSettings.put({key:'backupCursor',value:n})});
    lastBk=now();
  }finally{backingUp=false}
}
export function scheduleAutoBackup(){
  if(quiet||backingUp)return;
  bkDirty=1;
  clearTimeout(tBk);tBk=setTimeout(()=>runBackup().catch(()=>{}),Math.max(4000,lastBk+6e4-now()));
  clearTimeout(tCh);tCh=setTimeout(()=>{try{onChange?.()}catch{}},3000);
}
export async function autoRestore(){
  await loadTombstones();
  const counts=await Promise.all(TABLES.map(t=>db[t].count()));
  if(counts.some(c=>c))return false;
  const slots=(await db.appSettings.toArray()).filter(s=>s.key.startsWith('backup_')).sort((a,b)=>b.ts-a.ts);
  if(!slots.length)return 'empty';
  await importUserData(slots[0].value);return true;
}
