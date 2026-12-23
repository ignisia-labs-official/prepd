// Per-ingredient unit data (grams per piece, grams per ml): learned from recipes, synced to your own account, or fetched from USDA on demand.
import {setProfiles,getProfiles,takeUnresolved,nk} from './inventoryEngine.js';
import {getProfile,contributeProfile} from './cloud.js';
import {db} from './db.js';
const save=()=>db.appSettings.put({key:'unitProfiles',value:getProfiles()});
export async function loadProfiles(){setProfiles((await db.appSettings.get('unitProfiles'))?.value||{})}
// Remember densities / piece weights seen while parsing recipes, and sync them to your own account.
export async function learn(items){
  const p={...getProfiles()};let ch=false;
  for(const i of items){
    const k=nk(i.name),cur=p[k]||{},pc=i.pc&&!cur.pc?i.pc:null,d=i.d&&!cur.d?i.d:null;
    if(pc||d){p[k]={...cur,...(pc&&{pc}),...(d&&{d}),src:cur.src||'recipe'};ch=true;contributeProfile(k,pc,d)}
  }
  if(ch){setProfiles(p);await save()}
}
// Retry a failed lookup after a day. A definitive "not found" stays marked as tried.
export const RETRY_MS=24*864e5;
const TIMEOUT=Symbol('timeout');
const limit=(p,ms)=>Promise.race([p,new Promise(r=>setTimeout(()=>r(TIMEOUT),ms))]);   // never wait long on the network
// Returns {state:'ok',pc,d} | {state:'none'} (server confirmed no data) | {state:'error'} (network/HTTP failure).
async function usda(k){
  const c=new AbortController(),t=setTimeout(()=>c.abort(),4000);
  try{
    const r=await fetch('/api/units?name='+encodeURIComponent(k),{signal:c.signal});
    if(!r.ok)return {state:'error'};
    let j;try{j=await r.json()}catch{return {state:'error'}}
    if(!j||typeof j!=='object')return {state:'error'};
    const pc=Number(j.pc),d=Number(j.d);
    if(j.found&&(pc>0||d>0))return {state:'ok',pc:pc>0?pc:null,d:d>0?d:null};
    if(j.found===false)return {state:'none'};
    return {state:'error'};
  }catch{return {state:'error'}}finally{clearTimeout(t)}
}
const retryBlocked=(e,now)=>!!e?.tried||(Number.isFinite(e?.triedAt)&&now-e.triedAt<RETRY_MS);
// Looks up anything the engine had to guess (e.g. a pantry item counted in pcs): community data first, then USDA.
// Runs in the background (never while the user waits); lookups happen in parallel.
export async function resolveUnits(opts={}){
  const now=Number.isFinite(opts.now)?opts.now:Date.now();
  const lookup=typeof opts.usda==='function'?opts.usda:usda;
  const getProf=typeof opts.getProfile==='function'?opts.getProfile:getProfile;
  const contribute=typeof opts.contribute==='function'?opts.contribute:contributeProfile;
  const persist=typeof opts.save==='function'?opts.save:save;
  const names=(typeof opts.take==='function'?opts.take:takeUnresolved)().slice(0,8);if(!names.length)return false;
  const p={...getProfiles()};let changed=false;
  await Promise.all(names.map(async k=>{
    if(retryBlocked(p[k],now))return;
    // Community lookup: an object is data, null is a confirmed miss, a failure or timeout is transient.
    let cState='error',cVal=null;
    try{
      const r=await limit(Promise.resolve().then(()=>getProf(k)),2500);
      if(r===TIMEOUT||r===undefined)cState='error';
      else if(r===null)cState='none';
      else if(typeof r==='object'&&(Number(r.pc)>0||Number(r.d)>0)){cState='ok';cVal={pc:Number(r.pc)>0?Number(r.pc):null,d:Number(r.d)>0?Number(r.d):null,src:r.src||'cloud'}}
      else cState='none';
    }catch{cState='error'}
    let data=null,fresh=false;
    if(cState==='ok')data=cVal;
    else{
      let u;try{u=await lookup(k)}catch{u={state:'error'}}
      if(!u||typeof u!=='object')u={state:'error'};
      if(u.state==='ok'&&(Number(u.pc)>0||Number(u.d)>0)){data={pc:Number(u.pc)>0?Number(u.pc):null,d:Number(u.d)>0?Number(u.d):null,src:'usda'};fresh=true}
      else if(u.state==='none'&&cState==='none'){p[k]={...p[k],tried:1};delete p[k].triedAt;return}
      else{
        // Transient failure: remember when to retry, never mark the item as permanently missing.
        p[k]={...p[k],triedAt:now};delete p[k].tried;return;
      }
    }
    if(data&&(data.pc||data.d)){
      p[k]={...p[k],...(data.pc&&{pc:data.pc}),...(data.d&&{d:data.d}),src:data.src};
      delete p[k].tried;delete p[k].triedAt;
      changed=true;
      if(fresh)contribute(k,data.pc,data.d);
    }
  }));
  setProfiles(p);await persist();return changed;
}
