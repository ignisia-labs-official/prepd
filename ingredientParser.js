import {loadEngine,engine} from './engine.js';
import {toGrams} from './inventoryEngine.js';
import {apply as applyCorrections,prefetch} from './corrections.js';
import {suspect} from './quality.js';
const r1=n=>Math.round(n*10)/10,q4=n=>Math.max(.25,Math.round(n*4)/4);
let DETAIL='high';
export const setDetail=d=>{DETAIL=['low','medium','high'].includes(d)?d:'high'};
export const getDetail=()=>DETAIL;
function trim(items){
  if(DETAIL==='high'||items.length<2&&!items.some(i=>i.tier))return items;
  const keep=items.filter(it=>{
    if(it.tier)return DETAIL==='low'?it.tier==='major':it.tier!=='trace';
    if(it.category==='unknown')return true;
    const g=it.grams||0,minor=it.category==='spice'||it.category==='herb';
    if(DETAIL==='low')return !it.always&&!it.vague&&!minor&&g>=15;
    return !it.always&&!it.vague&&!(minor&&g<5);
  });
  return keep.length?keep:[items.slice().sort((a,b)=>(b.grams||0)-(a.grams||0))[0]];
}
function toItem(it,line){
  const name=String(it.name).replace(/\s*\(.*?\)\s*/g,' ').replace(/\s+/g,' ').trim().toLowerCase(),du=it.displayUnit,dq=Number(it.displayQty);
  let qty,unit,d=null,pc=null;
  if(['cup','tbsp','tsp'].includes(du)&&dq>0){qty=q4(dq);unit=du;d=it.density>0?+(+it.density).toFixed(3):null}
  else if(du==='pcs'&&dq>0&&it.grams>0){qty=Math.max(.5,Math.round(dq*2)/2);unit='pcs';pc=+(it.grams/dq).toFixed(1)}
  else{unit=it.unit==='ml'?'ml':'g';qty=r1(it.quantity)||1;if(unit==='ml'&&it.density>0)d=+(+it.density).toFixed(3)}
  const n=it.nutrition||{};
  const alts=(it.alternatives||[]).map(a=>a.name).filter(x=>x&&String(x).toLowerCase()!==String(it.name).toLowerCase()).slice(0,3);
  return {name,qty,unit,staple:false,taste:it.always===true,display:line,d,pc,review:!!it.needsReview,unknown:it.category==='unknown',alts,
    macros:{calories:r1(n.kcal||0),protein:r1(n.protein||0),carbs:r1(n.carbs||0),fat:r1(n.fat||0)}};
}
export async function parseIngredients(text){
  const lines=String(text).split('\n').map(s=>s.trim()).filter(Boolean),out=[];
  const E=await loadEngine();
  prefetch(lines).catch(()=>{});
  for(const line of lines){
    let items=[];try{items=E.parseIngredients(line,{detail:DETAIL})}catch{}
    if(!items.length)throw new Error(`Couldn't read: “${line.slice(0,40)}”. Try something like “2 cups flour”.`);
    items=trim(items);
    const made=applyCorrections(line,items.map(it=>toItem(it,line)));
    out.push(...made.map(i=>({...i,suspect:!i.learned&&(i.review||i.unknown||suspect(line,i.name))})));
  }
  if(!out.length)throw new Error('Paste at least one ingredient.');
  return out;
}
export function reprice(item,altName){
  const g=engine()?.getIngredient(String(altName).toLowerCase()),name=String(g?.name||altName).replace(/\s*\(.*?\)\s*/g,' ').replace(/\s+/g,' ').trim().toLowerCase();
  const raw=g?.nutrition;if(!raw)return {name};
  const n=Array.isArray(raw)?raw:[raw.kcal,raw.protein,raw.carbs,raw.fat];
  const k=toGrams(item.qty,item.unit,name)/100,r=x=>Math.round((x||0)*k*10)/10;
  return {name,macros:{calories:r(n[0]),protein:r(n[1]),carbs:r(n[2]),fat:r(n[3])}};
}
