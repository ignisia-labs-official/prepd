import Dexie from 'https://cdn.jsdelivr.net/npm/dexie@4.0.8/+esm';
import {TABLES,LOCAL_SETTING,TOMB_KEY,normalize,mergePayloads,canon} from './sync.js';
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
let quiet=0,timer,onBackup=null,tomb={},tombTimer=0,tombLoaded=false;
// Runs f without a cloud push and without re-stamping rows: used when applying
// data already written on another device, so the two copies can't fight.
export const quietly=async f=>{quiet++;try{return await f()}finally{quiet--}};
export const setOnBackup=f=>{onBackup=f};
const now=Date.now;
// Deletions are remembered for a while. Without this an older snapshot (or a
// fresh device) would silently bring deleted plans and list items back.
const saveTomb=()=>{clearTimeout(tombTimer);tombTimer=setTimeout(()=>{db.appSettings.put({key:TOMB_KEY,value:tomb}).catch(()=>{})},300)};
const markGone=(table,id)=>{(tomb[table]||(tomb[table]={}))[String(id)]=now();saveTomb()};
export async function loadTombstones(){
  if(!tombLoaded){tomb=(await db.appSettings.get(TOMB_KEY))?.value||{};tombLoaded=true}
  return tomb
}
for(const t of TABLES){
  db[t].hook('creating',(pk,o)=>{if(!quiet&&o)o._u=now()});
  db[t].hook('updating',m=>{if(!quiet)m._u=now()});
  db[t].hook('deleting',pk=>{if(!quiet)markGone(t,pk)});
  for(const h of ['creating','updating','deleting'])db[t].hook(h,()=>{if(!quiet)scheduleAutoBackup()});
}
// Backup slots and the tombstone map are bookkeeping: writing them must not
// schedule another backup, or the app would back up in a loop forever.
const bookkeeping=o=>/^(backup_|backupCursor|sync_tomb$)/.test(String(o?.key||''));
db.appSettings.hook('creating',(pk,o)=>{if(quiet||!o)return;o._u=o._u||now();if(!bookkeeping(o))scheduleAutoBackup()});
db.appSettings.hook('updating',m=>{if(quiet)return;if(m._u===undefined)m._u=now();if(!bookkeeping(m))scheduleAutoBackup()});
// Canonical snapshot used for the cloud, backups and comparisons.
export async function exportUserData(){
  await loadTombstones();
  const d={app:'SmartKitchen',version:2,exported:new Date().toISOString()};
  for(const t of TABLES)d[t]=await db[t].toArray();
  d.settings=(await db.appSettings.toArray()).filter(x=>!LOCAL_SETTING.test(x.key));
  d.tombstones=tomb;
  return JSON.stringify(normalize(d));
}
// Explicit restore of a backup, or the first load of an account on this device.
export async function importUserData(json){
  const d=typeof json==='string'?JSON.parse(json):json;
  if(d?.app!=='SmartKitchen')throw new Error('Not a SmartKitchen backup.');
  await db.transaction('rw',TABLES.map(t=>db[t]),async()=>{
    for(const t of TABLES){await db[t].clear();if(d[t]?.length)await db[t].bulkPut(d[t])}
  });
  if(d.settings?.length)await db.appSettings.bulkPut(d.settings);
  tomb={};tombLoaded=true;await db.appSettings.delete(TOMB_KEY).catch(()=>{});
}
// Signing into a different account starts from that account's data; never mix
// one person's pantry and plans into another account.
export async function clearUserData(){
  await db.transaction('rw',TABLES.map(t=>db[t]),async()=>{for(const t of TABLES)await db[t].clear()});
  const keep=/^(backup_|backupCursor$|device_|sync_)/;
  const drop=(await db.appSettings.toArray()).filter(s=>!keep.test(s.key)).map(s=>s.key);
  if(drop.length)await db.appSettings.bulkDelete(drop);
  tomb={};tombLoaded=true;await db.appSettings.delete(TOMB_KEY).catch(()=>{});
}
// Merge a snapshot pulled from the cloud into the device without deleting
// anything the snapshot lacks. Returns how many rows changed.
export async function mergeUserData(json){
  const remote=typeof json==='string'?JSON.parse(json):json;
  if(remote?.app!=='SmartKitchen')throw new Error('Not a SmartKitchen backup.');
  const local=JSON.parse(await exportUserData());
  const merged=mergePayloads(local,remote);
  let changed=0;
  await quietly(async()=>{
    for(const t of TABLES){
      const old=new Map(local[t].map(r=>[String(r.id),r])),next=new Map(merged[t].map(r=>[String(r.id),r]));
      const puts=[],dels=[];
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
    if(canon(local.tombstones)!==canon(merged.tombstones)){
      tomb=merged.tombstones;tombLoaded=true;await db.appSettings.put({key:TOMB_KEY,value:tomb});
    }
  });
  return changed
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
  const counts=await Promise.all(TABLES.map(t=>db[t].count()));
  if(counts.some(c=>c))return false;
  const slots=(await db.appSettings.toArray()).filter(s=>s.key.startsWith('backup_')).sort((a,b)=>b.ts-a.ts);
  if(!slots.length)return false;
  await importUserData(slots[0].value);return true;
}
