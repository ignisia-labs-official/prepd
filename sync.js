// Conflict-safe merge for Prepd's cloud snapshot.
// Every synced row carries _u (last write, ms). Deletions leave a tombstone so
// an older or half-loaded device can never wipe a plan or list item saved
// elsewhere. Merging is a union: a device can add or change rows, never drop
// rows it simply doesn't know about.
export const TABLES=['pantryItems','recipes','mealPlans','nutritionLogs','groceryList'];
export const TOMB_KEY='sync_tomb';
export const KEEP=120*864e5; // tombstones older than this are pruned
// Settings that belong to one device (or to the local backup), not to the account.
export const LOCAL_SETTING=/^(backup|cloud_|device_|sync_)/;
export const uOf=r=>+r?._u||0;
const idKey=v=>String(v);
const canonVal=v=>{
  if(Array.isArray(v))return v.map(canonVal);
  if(v&&typeof v==='object'){const o={};for(const k of Object.keys(v).sort())o[k]=canonVal(v[k]);return o}
  return v
};
export const canon=v=>JSON.stringify(canonVal(v));
// Newer _u wins; on an exact tie the canonical form decides, so every device
// converges on the same record instead of flip-flopping between two pushes.
const pick=(a,b)=>{
  const ua=uOf(a),ub=uOf(b);
  if(ua!==ub)return ua>ub?a:b;
  return canon(a)>=canon(b)?a:b
};
const byId=(a,b)=>idKey(a.id).localeCompare(idKey(b.id),'en',{numeric:true});
const byKey=(a,b)=>a.key<b.key?-1:a.key>b.key?1:0;
function cleanTombs(src){
  const out={},min=Date.now()-KEEP;
  for(const t of TABLES){
    const s=src?.[t];if(!s||typeof s!=='object')continue;
    const m={};
    for(const [id,v] of Object.entries(s)){const n=+v;if(n>0&&n>=min)m[idKey(id)]=n}
    out[t]=m
  }
  return out
}
// Canonical snapshot: stable order, no volatile fields, local-only settings dropped.
export function normalize(p){
  const out={app:'SmartKitchen',version:2};
  for(const t of TABLES){
    const seen=new Set(),rows=[];
    for(const r of Array.isArray(p?.[t])?p[t]:[]){
      if(!r||r.id===undefined||r.id===null||seen.has(idKey(r.id)))continue;
      seen.add(idKey(r.id));rows.push(r)
    }
    out[t]=rows.sort(byId)
  }
  const keys=new Set();
  out.settings=(Array.isArray(p?.settings)?p.settings:[])
    .filter(s=>s&&typeof s.key==='string'&&!LOCAL_SETTING.test(s.key)&&!keys.has(s.key)&&keys.add(s.key))
    .sort(byKey);
  out.tombstones=cleanTombs(p?.tombstones);
  return out
}
export function mergePayloads(a,b){
  const A=normalize(a),B=normalize(b),out={app:'SmartKitchen',version:2,tombstones:{}};
  for(const t of TABLES){
    const dead={...(A.tombstones[t]||{})};
    for(const [id,ts] of Object.entries(B.tombstones[t]||{}))dead[id]=Math.max(dead[id]||0,ts);
    const by=new Map();
    for(const r of A[t])by.set(idKey(r.id),r);
    for(const r of B[t]){const k=idKey(r.id),ex=by.get(k);by.set(k,ex?pick(ex,r):r)}
    const rows=[],live=new Set();
    for(const [id,r] of by){
      const d=dead[id];
      if(d&&d>=uOf(r))continue; // deleted after its last edit
      rows.push(r);live.add(id)
    }
    out[t]=rows.sort(byId);
    out.tombstones[t]={};
    // Keep a tombstone only while it has no live row; a live row is newer.
    for(const [id,ts] of Object.entries(dead))if(!live.has(id))out.tombstones[t][id]=ts;
  }
  const sm=new Map();
  for(const s of A.settings)sm.set(s.key,s);
  for(const s of B.settings){const ex=sm.get(s.key);sm.set(s.key,ex?pick(ex,s):s)}
  out.settings=[...sm.values()].sort(byKey);
  return out
}
