import {loadEngine,engine} from './engine.js';
import {toGrams} from './inventoryEngine.js';
import {apply as applyCorrections,prefetch} from './corrections.js';
import {suspect} from './quality.js';
import * as diet from './diet.js';
const r1=n=>Math.round(n*10)/10,q4=n=>!(n>0)?0:n>=.5?Math.round(n*4)/4:Math.max(.001,Math.round(n*1000)/1000),rq=n=>!(n>0)?0:n>=1?Math.round(n*10)/10:n>=.1?Math.round(n*100)/100:Math.max(.001,Math.round(n*1000)/1000);
// Ingredient detail level is fixed at the full ("high") list; there is no selector in the UI.
const DETAIL='high';
function toItem(it,line){
  const name=String(it.name).replace(/\s*\(.*?\)\s*/g,' ').replace(/\s+/g,' ').trim().toLowerCase(),du=it.displayUnit,dq=Number(it.displayQty);
  let qty,unit,d=null,pc=null;
  if(['cup','tbsp','tsp'].includes(du)&&dq>0){qty=q4(dq);unit=du;d=it.density>0?+(+it.density).toFixed(3):null}
  else if(du==='pcs'&&dq>0&&it.grams>0){qty=dq>=.5?Math.round(dq*2)/2:rq(dq);unit='pcs';pc=+(it.grams/dq).toFixed(1)}
  else{unit=it.unit==='ml'?'ml':'g';const raw=Number(it.quantity);qty=Number.isFinite(raw)&&raw>0?rq(raw):1;if(unit==='ml'&&it.density>0)d=+(+it.density).toFixed(3)}
  const n=it.nutrition||{};
  const alts=(it.alternatives||[]).map(a=>a.name).filter(x=>x&&String(x).toLowerCase()!==String(it.name).toLowerCase()&&!diet.check(x)).slice(0,3);
  return {name,qty,unit,staple:false,taste:it.always===true,display:line,d,pc,review:!!it.needsReview,unknown:it.category==='unknown',alts,
    macros:{calories:r1(n.kcal||0),protein:r1(n.protein||0),carbs:r1(n.carbs||0),fat:r1(n.fat||0)}};
}
export async function parseIngredients(text){
  const raw=String(text??''),lines=raw.split(/\r?\n/).map(s=>s.trim().slice(0,500)).filter(Boolean).slice(0,300),out=[];
  if(!lines.length)throw new Error('Paste at least one ingredient.');
  const E=await loadEngine();
  prefetch(lines).catch(()=>{});
  for(const line of lines){
    let items=[];try{items=E.parseIngredients(line,{detail:DETAIL})}catch{}
    if(!Array.isArray(items)||!items.length)throw new Error(`Couldn't read: “${line.slice(0,40)}”. Try something like “2 cups flour”.`);
    const made=applyCorrections(line,items.map(it=>toItem(it,line)));
    out.push(...made.map(i=>({...i,suspect:!i.learned&&(i.review||i.unknown||suspect(line,i.name))})));
  }
  if(!out.length)throw new Error('Paste at least one ingredient.');
  return out;
}
export function reprice(item,altName){
  const zero={calories:0,protein:0,carbs:0,fat:0};
  let g=null;try{g=engine()?.getIngredient(String(altName??'').toLowerCase())}catch{}
  const name=String(g?.name||altName||'').replace(/\s*\(.*?\)\s*/g,' ').replace(/\s+/g,' ').trim().toLowerCase();
  const raw=g?.nutrition;if(!raw)return {name,macros:{...zero}};
  const n=Array.isArray(raw)?raw:[raw.kcal,raw.protein,raw.carbs,raw.fat];
  const q=Number(item?.qty),unit=item?.unit;
  const grams=Number.isFinite(q)&&q>0?toGrams(q,unit,name):0;
  const k=Number.isFinite(grams)&&grams>0?grams/100:0;
  const r=x=>{const v=Number(x);return Number.isFinite(v)?Math.round(v*k*10)/10:0};
  return {name,macros:{calories:r(n[0]),protein:r(n[1]),carbs:r(n[2]),fat:r(n[3])}};
}
