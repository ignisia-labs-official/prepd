// inventoryEngine.js
import {db,today} from './db.js';
import {engine} from './engine.js';
import {unitText} from './i18n.js';
import {stamp,diffD} from './shelf.js';
export const UNITS=['g','kg','oz','lb','ml','l','tsp','tbsp','cup','pcs'];
const MASS={g:1,kg:1000,oz:28.3495,lb:453.592},VOLU={ml:1,l:1000,tsp:5,tbsp:15,cup:240};
let prof={};const unresolved=new Set();
export const setProfiles=p=>{prof=p||{}};
export const getProfiles=()=>prof;
export const takeUnresolved=()=>{const a=[...unresolved];unresolved.clear();return a};
const kc=new Map();
const known=n=>{
  const E=engine();if(!E)return null;
  const k=String(n).toLowerCase();if(kc.has(k))return kc.get(k);
  let g=null;try{g=E.getIngredient(k)}catch{}
  kc.set(k,g);return g;
};
// A failed lookup is retried after a day, not marked as permanently missing.
const RETRY_MS=864e5;
const lookupBlocked=p=>!!p?.tried||(Number.isFinite(p?.triedAt)&&Date.now()-p.triedAt<RETRY_MS);
const gp=(u,n)=>{
  if(MASS[u])return MASS[u];
  const k=nk(n),p=prof[k];
  if(u==='pcs'){const w=p?.pc??known(n)?.piece;if(w>0)return w;if(engine()&&!lookupBlocked(p))unresolved.add(k);return 100}
  const d=p?.d??known(n)?.density;
  if(!(d>0)){if(engine()&&!lookupBlocked(p))unresolved.add(k);return VOLU[u]||1}
  return (VOLU[u]||1)*d;
};
const baseUnit=u=>u==='pcs'?'pcs':MASS[u]?'g':'ml';
export const toGrams=(q,u,n)=>q*gp(u,n);
export const convertAmount=(q,from,to,n)=>from===to?q:q*gp(from,n)/gp(to,n);
const SYN=[[/^(whole )?wheat flour$|^atta$|^chapati flour$/,'atta'],
 [/^(whole )?milk$/,'milk'],[/^(?:all[- ]purpose|plain)?\s*flour$|^maida$/,'flour'],[/^cheddar(?: cheese)?$|^cheese$/,'cheese'],
 [/^(?:heavy )?cream$/,'cream'],[/^(?:besan|gram flour)$/,'besan'],[/^(?:semolina|sooji|suji|rava)$/,'semolina'],
 [/^(?:kidney beans?|rajma)$/,'rajma'],[/^(?:black pepper|peppercorns?)$/,'black pepper'],[/^(?:coriander powder|ground coriander)$/,'coriander powder'],
 [/^(?:tamarind|tamarind paste)$/,'tamarind'],[/^(?:ketchup|tomato ketchup)$/,'ketchup'],
 [/^(curd|dahi|yogh?urt|plain yogh?urt)$/,'curd'],[/^(coriander leaves?|cilantro|dhania)$/,'cilantro'],
 [/^(capsicum|bell peppers?)$/,'bell pepper'],[/^(green )?chil+(i|ies|y|is|es)?$|^green chil+(i|ies|y|is|es)?$/,'green chili'],[/^(jeera|cumin|cumin seeds?)$/,'cumin'],
 [/^(haldi|turmeric( powder)?)$/,'turmeric'],[/^(vegetable oil|cooking oil|oil)$/,'oil'],[/^(brinjal|eggplants?|aubergines?)$/,'eggplant'],[/^(spring onions?|scallions?)$/,'scallion']];
const sing=w=>w.length>3&&/ies$/.test(w)?w.slice(0,-3)+'y':/(ss|us|is)$/.test(w)?w:/oes$/.test(w)?w.slice(0,-2):w.length>3&&/s$/.test(w)?w.slice(0,-1):w;
const nkc=new Map();
export const nk=n=>{const c=nkc.get(n);if(c!==undefined)return c;const v=nk0(n);if(nkc.size>5000)nkc.clear();nkc.set(n,v);return v};
const nk0=n=>{
  const raw=String(n||'').toLowerCase().replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim();
  for(const [r,v] of SYN)if(r.test(raw))return v;
  const s=raw.split(' ').map(sing).join(' ');
  for(const [r,v] of SYN)if(r.test(s))return v;
  return s;
};
const PK=[
[/coconut milk/,'can',400,'ml'],[/ice[- ]?cream/,'tub',500,'ml'],[/noodles?|pasta|spaghetti|macaroni|vermicelli/,'pack',250,'g'],[/besan|gram flour/,'pack',500,'g'],[/atta|whole wheat flour|wheat flour/,'bag',5000,'g'],[/rice flour/,'pack',500,'g'],
[/maida|all[- ]purpose flour|flour/,'bag',1000,'g'],[/semolina|rava|suji|sooji|poha|oats/,'pack',500,'g'],[/rice/,'bag',5000,'g'],[/sugar/,'bag',1000,'g'],
[/jaggery/,'pack',500,'g'],[/\bsalt\b/,'pack',1000,'g'],[/dal\b|lentil|moong|toor|chana|masoor|urad|rajma|chickpea/,'pack',1000,'g'],
[/milk/,'carton',1000,'ml'],[/curd|yogh?urt|dahi/,'tub',500,'g'],[/paneer/,'pack',200,'g'],[/butter/,'pack',200,'g'],[/cheese/,'pack',200,'g'],
[/cream/,'carton',200,'ml'],[/ghee/,'jar',500,'ml'],[/\boil\b/,'bottle',1000,'ml'],[/\beggs?\b/,'tray',600,'g'],[/onion|potato/,'bag',2000,'g'],
[/tomato/,'pack',1000,'g'],[/ginger|garlic|green chil/,'pack',100,'g'],[/^curry$|curry leaves?|curry leaf/,'bunch',30,'g'],[/coriander leaves|cilantro|\bmint\b/,'bunch',100,'g'],
[/spinach|palak|methi|fenugreek leaves/,'bunch',250,'g'],[/chicken/,'pack',1000,'g'],[/mutton|lamb|beef|pork/,'pack',500,'g'],[/fish|prawn|shrimp/,'pack',500,'g'],
[/bell pepper|capsicum/,'pack',500,'g'],
[/powder|masala|turmeric|haldi|cumin|jeera|chili|chilli|pepper|cardamom|cinnamon|clove|mustard|fenugreek|\bhing\b|asafoetida|paprika|spice|seeds?/,'packet',100,'g'],
[/\btea\b|coffee/,'pack',250,'g'],[/cashew|almond|raisin|peanut|walnut|pistachio/,'pack',250,'g'],[/tamarind/,'block',200,'g']];
let over={},extra=new Set();
export const setPrefs=({packs={},staples=[]}={})=>{over=Object.fromEntries(Object.entries(packs).map(([k,v])=>[nk(k),v]));extra=new Set(staples.map(nk))};
export function pkgFor(i){
  const n=(i.name||'').toLowerCase().trim(),bu=baseUnit(i.unit||'g'),pc=bu==='pcs';
  const o=over[nk(n)];if(o?.size>0)return {n:o.n||'pack',size:o.size,unit:o.unit||bu,custom:true};
  const m=PK.find(x=>x[0].test(n));
  if(m)return {n:m[1],size:m[2],unit:m[3]};
  if(i.pkg?.size>0)return {...i.pkg,unit:bu};
  if(pc)return null;
  return bu==='ml'?(['tsp','tbsp'].includes(i.unit)?{n:'packet',size:100,unit:'g'}:{n:'bottle',size:1000,unit:'ml'}):{n:'pack',size:500,unit:'g'};
}
const plural=(w,n)=>n===1?w:w==='loaf'?'loaves':/(x|ch|sh|s)$/.test(w)?w+'es':w+'s';
export const sizeText=(v,u)=>sz(v,u);
const fmtQty=(v,u)=>{const n=Number(v);if(!Number.isFinite(n)||n<=0)return 0;if(n<0.01)return +n.toFixed(4);if(n<0.1)return +n.toFixed(2);if(n<1)return +n.toFixed(2);return u==='pcs'?+n.toFixed(1):Math.round(n)};
const sz=(v,u)=>{v=+v;u=String(u||'pcs');if(u==='g')return v>=1000?+(v/1000).toFixed(2)+' kg':fmtQty(v,'g')+' g';if(u==='ml')return v>=1000?+(v/1000).toFixed(2)+' L':fmtQty(v,'ml')+' ml';const q=fmtQty(v,'pcs');return q+' '+unitText(u,q)};
const wholeQty=v=>Math.max(1,Math.ceil(Number(v||0)-1e-9));
export function groceryText(g){
  if(g.basic){const q=fmtQty(g.qty,'qty');return {title:g.name,sub:`${q} ${unitText(g.unit,q)}`}}
  const p=g.pkg&&g.pkg.size>0?g.pkg:pkgFor(g);
  if(!p){const q=wholeQty(g.qty);return {title:g.name,sub:`${q} ${unitText(g.unit,q)}`}}
  const packs=Number(g.packs)>0?g.packs:Math.max(1,Math.ceil((g.qty*gp(g.unit,g.name))/(p.size*gp(p.unit||baseUnit(g.unit),g.name))-1e-6));
  const bu=baseUnit(p.unit||baseUnit(g.unit)),needQty=convertAmount(g.qty,g.unit,bu,g.name),q=wholeQty(Number.isFinite(needQty)?needQty:g.qty);
  return {title:`${packs} ${plural(p.n,packs)} (${sizeText(p.size,p.unit)}) · ${g.name}`,sub:`needs ${q} ${unitText(bu,q)}`};
}
export const isStaple=i=>{const n=(i.name||i.canonical_name||'').trim();return !!i.staple||extra.has(nk(n))||/^((tap|cold|hot|warm|boiling|filtered|cool|lukewarm|plain|running)\s+)?water$|^ice(\s+cubes?)?$/i.test(n)};
const notifOK=()=>typeof Notification!=='undefined'&&Notification.permission==='granted';
const skip=i=>isStaple(i)||i.taste;
export const planScale=(p,r)=>p.portions!=null?p.portions/(r.servings||1):(p.scale||1);
const safeNum=(v,def=0)=>{const n=Number(v);return Number.isFinite(n)?n:def};
const sumMacros=(ings,scale)=>ings.reduce((a,i)=>{const m=i&&typeof i==='object'?i.macros:null;if(!m||typeof m!=='object')return a;
  for(const k of['calories','protein','carbs','fat'])a[k]+=Math.max(0,safeNum(m[k]))*scale;return a},{calories:0,protein:0,carbs:0,fat:0});

export async function deductIngredientsFromPantry(recipeId,portionScale=1,{logMeal=true,store=db}={}){
  const d=store||db;
  const r=await d.recipes.get(recipeId);if(!r)throw new Error('Recipe not found');
  const rawScale=safeNum(portionScale,1),scale=rawScale>0?Math.min(rawScale,1000):1;
  const ings=Array.isArray(r.ingredients)?r.ingredients:[];
  const missing=[];
  await d.transaction('rw',d.pantryItems,d.nutritionLogs,async()=>{
    const pantry=await d.pantryItems.toArray(),by=new Map(),puts=new Map(),dels=new Set();
    for(const p of Array.isArray(pantry)?pantry:[]){if(!p||typeof p!=='object')continue;const k=nk(p.name);(by.get(k)||by.set(k,[]).get(k)).push(p)}
    for(const ing of ings){
      if(!ing||typeof ing!=='object'||skip(ing))continue;
      const qty=Number(ing.qty);if(!Number.isFinite(qty)||qty<=0)continue;
      const unit=String(ing.unit||'g'),per=gp(unit,ing.name);
      if(!Number.isFinite(per)||per<=0)continue;
      let need=qty*scale*per;if(!Number.isFinite(need)||need<=0)continue;
      const stock=(by.get(nk(ing.name))||[]).slice().sort((a,b)=>(a.expiry||'9')<(b.expiry||'9')?-1:1);
      for(const p of stock){
        if(need<=0)break;
        const have=safeNum(p.qty,NaN);if(!Number.isFinite(have)||have<=0)continue;
        const w=gp(p.unit,ing.name);if(!Number.isFinite(w)||w<=0)continue;
        const take=Math.min(have*w,need),left=have-take/w;if(!Number.isFinite(left))continue;
        p.qty=left;need-=take;
        if(p.qty<=0.001){if(p.id!=null)dels.add(p.id);puts.delete(p.id)}else if(p.id!=null)puts.set(p.id,p);
      }
      if(need>0.5){const mq=need/per;missing.push({name:String(ing.name??''),qty:Number.isFinite(mq)&&mq>0?mq:0,unit})}
    }
    if(dels.size)await d.pantryItems.bulkDelete([...dels]);
    if(puts.size)await d.pantryItems.bulkPut([...puts.values()]);
    if(logMeal)await d.nutritionLogs.add({date:today(),recipeId,name:r.name,...sumMacros(ings,scale)});
  });
  return {missing};
}

export async function checkUpcomingMenuShortages(forecastHours=24,{addToGrocery=false}={}){
  const end=new Date(Date.now()+forecastHours*36e5).toLocaleDateString('sv');
  const [planned,pantry]=await Promise.all([db.mealPlans.where('date').between(today(),end,true,true).toArray(),db.pantryItems.toArray()]);
  const live=planned.filter(p=>!p.logged),ids=[...new Set(live.map(p=>p.recipeId))];
  const recs=new Map((ids.length?await db.recipes.bulkGet(ids):[]).filter(Boolean).map(r=>[r.id,r])),need=new Map(),have=new Map();
  for(const p of live){
    const r=recs.get(p.recipeId);if(!r)continue;const sc=planScale(p,r);
    for(const i of r.ingredients){if(skip(i))continue;const k=nk(i.name);
      const e=need.get(k)||need.set(k,{name:i.name,unit:i.unit,qty:0}).get(k);e.qty+=i.qty*sc*gp(i.unit,i.name)}
  }
  for(const p of pantry){const k=nk(p.name);have.set(k,(have.get(k)||0)+p.qty*gp(p.unit,p.name))}
  const shortages=[];
  for(const [k,n] of need){
    const h=have.get(k)||0;
    if(h<n.qty-0.5){
      const pkg=pkgFor(n),base=n.qty-h;
      shortages.push({name:n.name,unit:n.unit,pkg,qty:Math.ceil(base/gp(n.unit,n.name)*10)/10,packs:pkg?Math.max(1,Math.ceil(base/(pkg.size*gp(pkg.unit||baseUnit(n.unit),n.name))-1e-6)):0})}
  }
  shortages.changed=false;
  if(addToGrocery){
    const open=await db.groceryList.where('checked').equals(0).filter(g=>g.auto&&(!g.listId||g.listId==='main')).toArray(),byName=new Map(),keep=new Set(),adds=[],puts=[],dels=[];
    for(const g of open){const k=nk(g.name);if(byName.has(k))dels.push(g.id);else byName.set(k,g)}
    for(const s of shortages){
      const k=nk(s.name);keep.add(k);
      const row={name:s.name,qty:s.qty,unit:s.unit,pkg:s.pkg||null,packs:s.packs,auto:true,food:true},ex=byName.get(k);
      if(!ex)adds.push({...row,checked:0});
      else if(ex.qty!==row.qty||ex.unit!==row.unit||ex.packs!==row.packs||ex.name!==row.name||JSON.stringify(ex.pkg)!==JSON.stringify(row.pkg))puts.push({...ex,...row});
    }
    for(const [k,g] of byName)if(!keep.has(k))dels.push(g.id);
    if(adds.length||puts.length||dels.length){
      await db.transaction('rw',db.groceryList,async()=>{
        if(dels.length)await db.groceryList.bulkDelete(dels);
        if(puts.length)await db.groceryList.bulkPut(puts);
        if(adds.length)await db.groceryList.bulkAdd(adds);
      });
      shortages.changed=true;
    }
  }else if(shortages.length&&notifOK()){
    try{
      const reg=await navigator.serviceWorker?.ready;
      const o={body:shortages.slice(0,4).map(s=>s.name).join(', ')+(shortages.length>4?'…':''),tag:'shortage',icon:'icon-192.png'};
      reg?reg.showNotification('Short on ingredients',o):new Notification('Short on ingredients',o);
    }catch{}
  }
  return shortages;
}

export function convertMetricToFractionalUI(remainingQuantity,totalCapacity){
  if(!totalCapacity)return `${Math.round(remainingQuantity)}`;
  const r=Math.max(0,Math.min(1,remainingQuantity/totalCapacity));
  if(r<=0.03)return 'empty';
  if(r>=0.97)return 'full';
  if(Math.abs(r-.5)<.06)return 'half full';
  if(Math.abs(r-.75)<.06)return '¾ full';
  if(Math.abs(r-.25)<.06)return '¼ full';
  const t=Math.round(r*10);return t===10?'full':`~${t}/10ths full`;
}

export async function stockInMany(list){
  if(!list.length)return;
  const pan=await db.pantryItems.toArray(),by=new Map(),upd=new Map(),adds=[];
  for(const p of pan){const k=nk(p.name);(by.get(k)||by.set(k,[]).get(k)).push(p)}
  for(const {name,qty,unit,o={}} of list){
    const s=stamp(name,o),k=nk(name),arr=by.get(k)||by.set(k,[]).get(k),p=arr.find(x=>!x.expiry||Math.abs(diffD(x.expiry,s.expiry))<=2);
    if(p){
      const nq=p.qty+qty*gp(unit,name)/gp(p.unit,name);
      Object.assign(p,{qty:nq,capacity:Math.max(p.capacity||0,nq),expiry:p.expiry||s.expiry,bought:p.bought||s.bought,loc:p.loc||s.loc});
      if(p.id!=null)upd.set(p.id,p);
    }else{const n={name,qty,unit,capacity:qty,...s};arr.push(n);adds.push(n)}
  }
  await db.transaction('rw',db.pantryItems,async()=>{
    if(upd.size)await db.pantryItems.bulkPut([...upd.values()]);
    if(adds.length)await db.pantryItems.bulkAdd(adds);
  });
}
export const stockIn=(name,qty,unit,o)=>stockInMany([{name,qty,unit,o}]);

export async function restockFromGrocery(id,opts={}){
  const g=await db.groceryList.get(id);if(!g)return {pantry:false};
  if(g.food===false||opts.skipPantry){await db.groceryList.delete(id);return {pantry:false}}
  const pk=g.pkg&&g.packs,un=pk?(g.pkg.unit||baseUnit(g.unit)):g.unit,amt=pk?g.pkg.size*g.packs:g.qty;
  await stockIn(g.name,amt,un);
  await db.groceryList.delete(id);
  return {pantry:true};
}
