// Self-learning from user corrections. When someone fixes a parsed ingredient (name, amount, unit, or removes it) the
// fix is remembered on this device and applied the next time the same line appears. Fixes are also synced to your
// own account so your other devices reuse them; the server only returns your own corrections, never other users'.
// Name fixes ("Ground Beef" → "Garlic") are only applied elsewhere after they were made on 2+ different lines, and
// only to results that look wrong for the line, so one mistaken fix can never rewrite correct ingredients.
import {db} from './db.js';
import * as cloud from './cloud.js';
import {toGrams} from './inventoryEngine.js';
import {suspect} from './quality.js';
const KEY='parseCorrections';
const dict=src=>{const o=Object.create(null);if(src&&typeof src==='object')for(const k of Object.keys(src))o[k]=src[k];return o};
let st={lines:dict(),alias:dict()},shared=dict();
const lk=l=>String(l||'').toLowerCase().replace(/\s+/g,' ').trim();
const sk=k=>k.slice(0,200); // server stores line keys truncated to 200 characters
export async function loadCorrections(){const v=(await db.appSettings.get(KEY))?.value;st=v&&v.lines&&typeof v.lines==='object'?{lines:dict(v.lines),alias:dict(v.alias)}:{lines:dict(),alias:dict()}}
const save=()=>db.appSettings.put({key:KEY,value:JSON.parse(JSON.stringify(st))});
export async function prefetch(lines){
  const keys=[...new Set(lines.map(lk))].filter(k=>k&&!(sk(k) in shared)&&!st.lines[k]).slice(0,60);
  if(!keys.length||!cloud.isReady())return;
  try{const got=await cloud.getCorrections(keys.map(sk));for(const k of keys)shared[sk(k)]=got[sk(k)]||null}catch{}
}
const scale=(m,s)=>Object.fromEntries(Object.entries(m||{}).map(([k,v])=>[k,Math.round(v*s*10)/10]));
// Applies what was learned to freshly parsed items of one input line. Corrected items get learned:true.
export function apply(line,items){
  const k=lk(line),c=st.lines[k]||shared[sk(k)];let out=items;
  if(c)out=items.filter(i=>!(c.drop||[]).includes(i.name)).map(i=>{
    const m=(c.items||[]).find(x=>x.from===i.name);
    return m?{...i,name:m.name,qty:m.qty,unit:m.unit,macros:scale(i.macros,m.scale??1),learned:true}:i});
  return out.map(i=>{
    const a=st.alias[i.name];
    return !i.learned&&a&&a.lines.length>=2&&suspect(line,i.name)?{...i,name:a.to,learned:true}:i});
}
// final: items the user kept (each has .orig = what the parser produced); removed: items the user deleted.
export async function learn(final,removed=[]){
  const by=dict(),drop=dict();
  for(const i of final)if(i.orig&&i.display)(by[lk(i.display)]||=[]).push(i);
  for(const i of removed)if(i.orig&&i.display)(drop[lk(i.display)]||=[]).push(i.orig.name);
  let changed=false;
  for(const k of new Set([...Object.keys(by),...Object.keys(drop)])){
    const ch=(by[k]||[]).filter(i=>i.name!==i.orig.name||i.unit!==i.orig.unit||Math.abs(i.qty-i.orig.qty)>1e-6);
    const dr=drop[k]||[];
    if(!ch.length&&!dr.length)continue;
    const items=ch.map(i=>{const g0=toGrams(i.orig.qty,i.orig.unit,i.orig.name),g1=toGrams(i.qty,i.unit,i.name);
      return {from:i.orig.name,name:i.name,qty:i.qty,unit:i.unit,scale:g0>0?Math.round(g1/g0*1000)/1000:1}});
    const result={items,drop:dr};
    st.lines[k]=result;changed=true;
    for(const i of ch)if(i.name!==i.orig.name){
      const a=st.alias[i.orig.name];
      if(a&&a.to===i.name){if(!a.lines.includes(k))a.lines.push(k)}else st.alias[i.orig.name]={to:i.name,lines:[k]};
    }
    cloud.contributeCorrection(k,result);
  }
  if(changed)await save();
}
export const stats=()=>({lines:Object.keys(st.lines).length,aliases:Object.values(st.alias).filter(a=>a.lines.length>=2).length});