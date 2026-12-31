// db.js
import Dexie from './vendor/dexie.js';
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

// Validation for data received from other devices, family members, or imported backups.
const UNITS=['g','kg','oz','lb','ml','l','tsp','tbsp','cup','pcs'],UNITS_SET=new Set(UNITS),LOCS=['fridge','freezer','pantry'];
const RESERVED_SETTING=/^(backup_|backupCursor$|sync_tomb$|device_|sync_|cloud_)/,DATE=/^\d{4}-\d{2}-\d{2}$/;
const MAX_ROWS=20000,MAX_SETTINGS=500,MAX_BYTES=131072,IMPORT_BYTES=131072,MAX_FUTURE=86400000;
const isObj=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
const badKey=k=>k==='__proto__'||k==='constructor'||k==='prototype';
function hasBad(v,depth=0){if(depth>24)return true;if(Array.isArray(v))return v.some(x=>hasBad(x,depth+1));if(v&&typeof v==='object')return Object.keys(v).some(k=>badKey(k)||hasBad(v[k],depth+1));return false}
function safeVal(v,maxBytes){if(hasBad(v))return null;let s;try{s=JSON.stringify(v)}catch{return null}if(typeof s!=='string'||s.length>maxBytes)return null;try{return JSON.parse(s)}catch{return null}}
const sstr=v=>typeof v==='string'?v:'';
const cleanName=(v,max=200)=>sstr(v).slice(0,max).replace(/[<>]/g,'').replace(/\s+/g,' ').trim();
const fnum=(v,lo,hi,def=null)=>{const n=typeof v==='number'?v:(typeof v==='string'&&v.trim()!==''?+v:NaN);return Number.isFinite(n)?Math.min(hi,Math.max(lo,n)):def};
const unitOf=v=>UNITS_SET.has(String(v||''))?String(v):'g';
const isoDate=v=>typeof v==='string'&&DATE.test(v)?v:'';
// Client-generated row ids are Date.now()*1000 + n (16 digits today) and arrive from sync as strings.
const intId=v=>{const n=typeof v==='number'?v:(typeof v==='string'&&/^[1-9]\d{0,15}$/.test(v)?+v:NaN);return Number.isSafeInteger(n)&&n>0?n:null};
const urlOk=v=>{const s=sstr(v).trim().slice(0,500);return /^https?:\/\//i.test(s)?s:''};
function cleanIng(v){
  if(!isObj(v))return null;
  const name=cleanName(v.name,200);if(!name)return null;
  const o={...v,name,qty:fnum(v.qty,0,100000,0),unit:unitOf(v.unit)};
  const m=isObj(v.macros)?v.macros:{};
  o.macros={calories:fnum(m.calories,0,100000,0),protein:fnum(m.protein,0,100000,0),carbs:fnum(m.carbs,0,100000,0),fat:fnum(m.fat,0,100000,0)};
  if(v.display!==undefined)o.display=sstr(v.display).slice(0,500);
  if(v.taste!==undefined)o.taste=!!v.taste;
  if(v.staple!==undefined)o.staple=!!v.staple;
  if(v.d!==undefined){const d=fnum(v.d,0,20,null);if(d===null)delete o.d;else o.d=d}
  if(v.pc!==undefined){const p=fnum(v.pc,0,5000,null);if(p===null)delete o.pc;else o.pc=p}
  return o;
}
function cleanRecipe(o){
  const name=cleanName(o.name,200);if(!name)return null;
  const r={...o,name};
  r.text=typeof o.text==='string'?o.text.slice(0,20000):'';
  r.ingredients=Array.isArray(o.ingredients)?o.ingredients.slice(0,300).map(cleanIng).filter(Boolean):[];
  r.steps=Array.isArray(o.steps)?o.steps.filter(x=>typeof x==='string').slice(0,200).map(x=>x.slice(0,2000)):[];
  if(Array.isArray(o.instructions))r.instructions=o.instructions.filter(x=>typeof x==='string').slice(0,200).map(x=>x.slice(0,2000));
  r.servings=fnum(o.servings,1,100,1);
  r.sourceUrl=urlOk(o.sourceUrl);r.source_url=urlOk(o.source_url);
  if(o.source_title!==undefined)r.source_title=cleanName(o.source_title,200);
  if(o.surprise!==undefined)r.surprise=!!o.surprise;
  if(o.basic!==undefined)r.basic=!!o.basic;
  return r;
}
function cleanPantry(o){
  const name=cleanName(o.name,200);if(!name)return null;
  const qty=fnum(o.qty,0,1e9,0),cap=fnum(o.capacity,0,1e9,null);
  const r={...o,name,qty,capacity:cap===null?qty:cap,unit:unitOf(o.unit),loc:LOCS.includes(o.loc)?o.loc:'pantry',expiry:isoDate(o.expiry)};
  if(o.bought!==undefined)r.bought=isoDate(o.bought);
  return r;
}
function cleanGrocery(o){
  const name=cleanName(o.name,200);if(!name)return null;
  const r={...o,name,qty:fnum(o.qty,0,1e6,1),unit:unitOf(o.unit),checked:o.checked?1:0};
  r.listId=typeof o.listId==='string'?o.listId.slice(0,30):'';
  if(o.note!==undefined)r.note=cleanName(o.note,200);
  if(o.doneAt!==undefined){const t=fnum(o.doneAt,0,now()+MAX_FUTURE,null);if(t===null)delete r.doneAt;else r.doneAt=t}
  if(o.food!==undefined)r.food=!!o.food;
  return r;
}
function cleanPlan(o){
  const date=isoDate(o.date);if(!date)return null;
  const rid=o.recipeId;
  if(!((typeof rid==='number'&&Number.isFinite(rid))||(typeof rid==='string'&&rid.length>0&&rid.length<=80)))return null;
  const r={...o,date,slot:typeof o.slot==='string'?o.slot.slice(0,20):'dinner',recipeId:rid};
  if(o.portions!==undefined){const p=fnum(o.portions,0,1000,null);if(p===null)delete r.portions;else r.portions=p}
  if(o.scale!==undefined){const s=fnum(o.scale,0,1000,null);if(s===null)delete r.scale;else r.scale=s}
  if(o.logged!==undefined)r.logged=o.logged?1:0;
  return r;
}
function cleanLog(o){
  const r={...o,date:isoDate(o.date)};
  if(o.name!==undefined)r.name=cleanName(o.name,200);
  for(const k of ['calories','protein','carbs','fat'])if(o[k]!==undefined)r[k]=fnum(o[k],0,1e6,0);
  if(o.recipeId!==undefined&&typeof o.recipeId!=='number'&&typeof o.recipeId!=='string')delete r.recipeId;
  return r;
}
function cleanTableRow(t,v,id,maxBytes=MAX_BYTES){
  if(typeof v==='string'){if(v.length>maxBytes*2)return null;try{v=JSON.parse(v)}catch{return null}}
  const safe=safeVal(v,maxBytes);if(!isObj(safe))return null;
  let r;
  if(t==='recipes')r=cleanRecipe(safe);
  else if(t==='pantryItems')r=cleanPantry(safe);
  else if(t==='mealPlans')r=cleanPlan(safe);
  else if(t==='groceryList')r=cleanGrocery(safe);
  else if(t==='nutritionLogs')r=cleanLog(safe);
  else return null;
  if(!r)return null;
  r.id=id;
  if(safe._u!==undefined){const u=fnum(safe._u,0,now()+MAX_FUTURE,null);if(u===null)delete r._u;else r._u=u}
  return r;
}
function cleanSettingValue(v,key,maxBytes=MAX_BYTES){
  if(typeof key!=='string'||!key||key.length>60||badKey(key)||RESERVED_SETTING.test(key))return null;
  if(typeof v==='string'){if(v.length>maxBytes*2)return null;try{v=JSON.parse(v)}catch{return null}}
  const safe=safeVal(v,maxBytes);if(!isObj(safe))return null;
  if(safe.key!==undefined&&safe.key!==key)return null;
  safe.key=key;
  if(safe._u!==undefined){const u=fnum(safe._u,0,now()+MAX_FUTURE,null);if(u===null)delete safe._u;else safe._u=u}
  return safe;
}
function cleanTombstones(t){
  if(!isObj(t))return {};
  const out={},lim=now()+MAX_FUTURE;
  for(const tbl of Object.keys(t)){
    if(tbl!=='settings'&&!TABLES.includes(tbl))continue;
    const src=t[tbl];if(!isObj(src))continue;
    const o={};let count=0;
    for(const [k,ts] of Object.entries(src)){
      if(count>=MAX_ROWS)break;
      const n=typeof ts==='number'?ts:(typeof ts==='string'&&ts.trim()!==''?+ts:NaN);
      if(!Number.isFinite(n)||n<=0||n>lim)continue;
      const v=n;
      if(tbl==='settings'){
        if(typeof k!=='string'||!k||k.length>60||badKey(k)||RESERVED_SETTING.test(k))continue;
        o[k]=v;count++;
      }else{
        const id=intId(k);if(id===null)continue;
        o[String(id)]=v;count++;
      }
    }
    if(count)out[tbl]=o;
  }
  return out;
}
export function cleanRow(r){
  if(!isObj(r))return null;
  const t=r.t;if(t!=='settings'&&!TABLES.includes(t))return null;
  const rawU=typeof r.u==='number'?r.u:(typeof r.u==='string'&&r.u.trim()!==''?+r.u:NaN);
  if(!Number.isFinite(rawU)||rawU<0)return null;
  const u=Math.min(rawU,now()+MAX_FUTURE);
  const d=r.d?1:0;
  if(t==='settings'){
    const key=typeof r.id==='string'?r.id:'';
    if(!key||key.length>60||badKey(key)||RESERVED_SETTING.test(key))return null;
    if(d)return {t,id:key,u,d};
    const v=cleanSettingValue(r.v,key);if(!v)return null;
    return {t,id:key,u,d,v};
  }
  const id=intId(r.id);if(id===null)return null;
  if(d)return {t,id:String(id),u,d};
  const v=cleanTableRow(t,r.v,id);if(!v)return null;
  return {t,id:String(id),u,d,v};
}

let tBk=0,tCh=0,onChange=null,tomb={},tombTimer=0,tombLoaded=false,lastId=0,fullScan=true,bkDirty=0,lastBk=0,backingUp=false,gen=0;
const DELETE_KEY='prepd_backup_deleted_at';let deleteIntent=0;
const readDeleteIntent=()=>{try{return Math.max(deleteIntent,Number(localStorage.getItem(DELETE_KEY))||0)}catch{return deleteIntent}};
const markDeleteIntent=()=>{deleteIntent=Date.now();try{localStorage.setItem(DELETE_KEY,String(deleteIntent))}catch{}};
const clearDeleteIntent=()=>{deleteIntent=0;try{localStorage.removeItem(DELETE_KEY)}catch{}};
const dirty=new Map(),now=Date.now,nid=()=>lastId=Math.max(now()*1000+Math.floor(Math.random()*1000),lastId+1);
// An edit gets a timestamp newer than the copy this device last saw, even when this device's clock is
// behind another device's clock. A plain Date.now() here would make the server drop the edit as older.
export const nextStamp=prev=>Math.max(now(),(Number(prev)||0)+1);
// Remote data is written in one transaction marked with _prepdRemote. Hooks check that transaction,
// never a module-global flag, so a local edit made while a sync is running is still tracked.
const isRemoteTx=tx=>!!(tx&&tx._prepdRemote);
export const setOnChange=f=>{onChange=f};
export async function loadTombstones(){
  if(!tombLoaded){
    const raw=cleanTombstones((await db.appSettings.get(TOMB_KEY))?.value||{});
    const min=now()-KEEP;
    for(const t of [...TABLES,'settings']){
      const m={...(raw[t]||{})};
      for(const [id,v] of Object.entries(cleanTombstones({[t]:tomb[t]||{}})[t]||{}))m[id]=Math.max(m[id]||0,v);
      const kept={};for(const [id,v] of Object.entries(m))if(v>=min)kept[id]=v;
      if(Object.keys(kept).length)raw[t]=kept;else delete raw[t];
    }
    tomb=raw;tombLoaded=true;
  }
  return tomb;
}
const writeTomb=()=>tombLoaded?db.appSettings.put({key:TOMB_KEY,value:tomb}).catch(()=>{}):loadTombstones().then(()=>db.appSettings.put({key:TOMB_KEY,value:tomb})).catch(()=>{});
// Write tombstones now. Called on pagehide and when the tab is hidden, when a 300 ms timer may not fire.
const flushTomb=()=>{clearTimeout(tombTimer);tombTimer=0;return writeTomb()};
const saveTomb=()=>{clearTimeout(tombTimer);tombTimer=setTimeout(writeTomb,300)};
if(typeof addEventListener==='function')addEventListener('pagehide',flushTomb);
if(typeof document!=='undefined')document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flushTomb()});
const mark=(t,id)=>dirty.set(t+'|'+id,now());
const markGone=(t,id,u)=>{(tomb[t]||(tomb[t]={}))[String(id)]=(+u||0)>0?u:now();mark(t,id);saveTomb()};
for(const t of TABLES){
  db[t].hook('creating',(pk,o,tx)=>{if(isRemoteTx(tx))return;clearDeleteIntent();if(o)o._u=now();const k=pk===undefined?nid():pk;mark(t,k);scheduleAutoBackup();if(pk===undefined)return k});
  db[t].hook('updating',(m,pk,o,tx)=>{if(isRemoteTx(tx))return;mark(t,pk);scheduleAutoBackup();return {_u:nextStamp(o&&o._u)}});
  db[t].hook('deleting',(pk,o,tx)=>{if(isRemoteTx(tx))return;markGone(t,pk,nextStamp(o&&o._u));markDeleteIntent();scheduleAutoBackup()});
}
const bk=k=>/^(backup_|backupCursor|sync_tomb$)/.test(String(k||''));
db.appSettings.hook('creating',(pk,o,tx)=>{if(isRemoteTx(tx)||!o)return;if(!bk(o.key))clearDeleteIntent();o._u=o._u||now();if(!bk(o.key)){if(!LOCAL_SETTING.test(o.key))mark('settings',o.key);scheduleAutoBackup()}
});
db.appSettings.hook('updating',(m,pk,o,tx)=>{if(isRemoteTx(tx))return;if(!bk(pk)){if(!LOCAL_SETTING.test(pk))mark('settings',pk);scheduleAutoBackup()}return {_u:nextStamp(o&&o._u)}});
db.appSettings.hook('deleting',(pk,o,tx)=>{if(isRemoteTx(tx)||bk(pk)||LOCAL_SETTING.test(pk))return;markGone('settings',pk,nextStamp(o&&o._u));markDeleteIntent();scheduleAutoBackup()});
// `onlyTables` (optional) limits the delta to the listed data tables and skips settings. The client
// uses it after a family change to re-upload every shared row and tombstone under the new space.
export async function collectDelta(since,at,onlyTables){
  await loadTombstones();
  const only=Array.isArray(onlyTables)&&onlyTables.length?onlyTables.filter(t=>TABLES.includes(t)):null,tables=only||TABLES,whole=!only;
  const t0=now(),full=fullScan||(!since&&!at),out=[],keys=[...dirty.keys()].filter(k=>tables.includes(k.slice(0,k.indexOf('|'))));
  if(full){
    const [rows,st]=await Promise.all([Promise.all(tables.map(t=>db[t].toArray())),whole?db.appSettings.toArray():[]]),all=!since&&!at;
    // New for this device: edited after the saved push cursor (edit time, then table|id), or still dirty.
    // A dirty row is always sent, so a row with an older timestamp can never be dropped by a moved cursor.
    const after=(u,key)=>all||u>since||(u===since&&!!at&&key>at);
    tables.forEach((t,i)=>{for(const r of rows[i]){const u=r._u||0,key=t+'|'+r.id;if(after(u,key)||dirty.has(key))out.push({t,id:String(r.id),u,d:0,v:r})}});
    if(whole)for(const s of st){if(LOCAL_SETTING.test(s.key))continue;const u=s._u||0,key='settings|'+s.key;if(after(u,key)||dirty.has(key))out.push({t:'settings',id:s.key,u,d:0,v:s})}
    for(const t of [...TABLES,'settings'])for(const [id,ts] of Object.entries(tomb[t]||{})){if(!whole&&!tables.includes(t))continue;const key=t+'|'+id;if(after(ts,key)||dirty.has(key))out.push({t,id,u:ts,d:1,v:null})}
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
  // commit() ends a whole run; commit(sentRows) only clears the rows one upload chunk delivered, so a
  // run that stops at a rate limit keeps the unsent rows dirty and the next run resumes from there.
  // Keys in `keep` (items too large to upload) stay dirty, so they are retried and still reported.
  return {rows:out,commit:(sent,keep)=>{
    if(Array.isArray(sent)){
      for(const r of sent){const k=r.t+'|'+r.id,d=dirty.get(k);if(d!==undefined&&d<=t0)dirty.delete(k)}
    }else{
      for(const k of keys)if(dirty.get(k)<=t0&&!(keep&&keep.has(k)))dirty.delete(k);
      if(full&&whole)fullScan=false;
    }
  }};
}
// Same winner rule as the Worker upsert: higher stamp wins; on equal stamps a delete beats a put,
// and two different puts at the same stamp compare data so every device keeps the same copy.
export function remoteBeats(remote,localRow,localTomb=0){
  const ru=+remote?.u||0,rd=remote?.d?1:0,has=!!localRow,lt=has?+(localRow._u)||0:+localTomb||0,ld=has?0:1;
  if(ru!==lt)return ru>lt;
  if(rd!==ld)return rd>ld;
  if(rd)return false;
  return JSON.stringify(remote?.v??null)>JSON.stringify(localRow??null);
}
export async function applyRemote(rows){
  if(!Array.isArray(rows)||!rows.length)return 0;
  await loadTombstones();
  const by={};
  for(const raw of rows){const r=cleanRow(raw);if(!r)continue;(by[r.t]||(by[r.t]=[])).push(r)}
  const tables=Object.keys(by).filter(t=>t==='settings'||TABLES.includes(t));
  if(!tables.length)return 0;
  let n=0,tc=0;
  await db.transaction('rw',[...TABLES.map(t=>db[t]),db.appSettings],async tx=>{
    tx._prepdRemote=true;
    for(const t of tables){
      const s=t==='settings',tb=s?db.appSettings:db[t],rs=by[t],ids=rs.map(r=>s?r.id:+r.id);
      const cur=await tb.bulkGet(ids),state=new Map();
      rs.forEach((r,i)=>{if(!state.has(r.id))state.set(r.id,{row:cur[i],tomb:+(tomb[t]?.[r.id]||0)})});
      const puts=new Map(),dels=new Set();
      for(const r of rs){
        const st=state.get(r.id);
        if(r.d){
          if(r.u>st.tomb){st.tomb=r.u;(tomb[t]||(tomb[t]={}))[r.id]=r.u;tc=1}
          if(st.row&&remoteBeats(r,st.row,st.tomb)){st.row=undefined;dels.add(r.id);puts.delete(r.id)}
        }else{
          if(!remoteBeats(r,st.row,st.tomb))continue;
          // An equal-stamp delete beats a put, so a winning put is always newer than the tombstone.
          st.row=r.v;puts.set(r.id,r.v);dels.delete(r.id);
          if(st.tomb||tomb[t]?.[r.id]){st.tomb=0;delete tomb[t][r.id];tc=1}
        }
      }
      if(puts.size)await tb.bulkPut([...puts.values()]);
      if(dels.size)await tb.bulkDelete([...dels]);
      n+=puts.size+dels.size;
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
export const importUserData=async json=>{
  let d;try{d=typeof json==='string'?JSON.parse(json):json}catch{throw new Error('Not a SmartKitchen backup.')}
  if(!isObj(d)||d.app!=='SmartKitchen')throw new Error('Not a SmartKitchen backup.');
  const data={};
  for(const t of TABLES){
    const out=[],src=Array.isArray(d[t])?d[t]:[];
    for(const raw of src.slice(0,MAX_ROWS)){
      if(!isObj(raw))continue;
      const id=intId(raw.id);if(id===null)continue;
      const v=cleanTableRow(t,raw,id,IMPORT_BYTES);if(v)out.push(v);
    }
    data[t]=out;
  }
  const settings=[];
  if(Array.isArray(d.settings))for(const raw of d.settings.slice(0,MAX_SETTINGS)){
    if(!isObj(raw))continue;
    const key=typeof raw.key==='string'?raw.key:'';if(!key||key.length>60||badKey(key)||RESERVED_SETTING.test(key))continue;
    const v=cleanSettingValue(raw,key);if(v)settings.push(v);
  }
  const tb=cleanTombstones(d.tombstones);
  await db.transaction('rw',[...TABLES.map(t=>db[t]),db.appSettings],async tx=>{
    tx._prepdRemote=true;
    for(const t of TABLES){await db[t].clear();if(data[t].length)await db[t].bulkPut(data[t])}
    if(settings.length)await db.appSettings.bulkPut(settings);
    await db.appSettings.put({key:TOMB_KEY,value:tb});
  });
  tomb=tb;tombLoaded=true;fullScan=true;dirty.clear();clearDeleteIntent();
};
export const clearUserData=async()=>{
  gen++;clearTimeout(tBk);clearTimeout(tCh);clearTimeout(tombTimer);tBk=tCh=tombTimer=0;bkDirty=0;
  await db.transaction('rw',[...TABLES.map(t=>db[t]),db.appSettings],async tx=>{
    tx._prepdRemote=true;
    for(const t of TABLES)await db[t].clear();
    await db.appSettings.clear();
  });
  tomb={};tombLoaded=true;fullScan=true;dirty.clear();clearDeleteIntent();
};
async function runBackup(){
  if(backingUp||!bkDirty)return;
  backingUp=true;const g=gen;
  try{
    await new Promise(r=>typeof requestIdleCallback==='function'?requestIdleCallback(r,{timeout:3000}):setTimeout(r,50));
    if(g!==gen||!bkDirty)return;
    bkDirty=0;
    const cur=(await db.appSettings.get('backupCursor'))?.value??-1,n=(cur+1)%3,snap=await exportUserData();
    if(g!==gen)return;
    await db.transaction('rw',db.appSettings,async()=>{await db.appSettings.put({key:'backup_'+n,value:snap,ts:now()});await db.appSettings.put({key:'backupCursor',value:n})});
    clearDeleteIntent();lastBk=now();
  }finally{backingUp=false}
}
export function scheduleAutoBackup(){
  if(backingUp)return;
  bkDirty=1;
  clearTimeout(tBk);tBk=setTimeout(()=>runBackup().catch(()=>{}),Math.max(4000,lastBk+6e4-now()));
  clearTimeout(tCh);tCh=setTimeout(()=>{try{onChange?.()}catch{}},3000);
}
export async function autoRestore(){
  await loadTombstones();
  const counts=await Promise.all(TABLES.map(t=>db[t].count()));
  if(counts.some(c=>c))return false;
  const slots=(await db.appSettings.toArray()).filter(s=>s.key.startsWith('backup_')).sort((a,b)=>(b.ts||0)-(a.ts||0));
  if(!slots.length)return 'empty';
  const intent=readDeleteIntent();
  if(intent&&intent>=Number(slots[0].ts||0))return false;
  await importUserData(slots[0].value);return true;
}
