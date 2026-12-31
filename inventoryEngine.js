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
// -ves plurals that end in -f/-fe (leaves, loaves, halves, knives...). Other -ves words
// (cloves, olives, chives) keep the normal -s rule so they do not turn into -f.
const VES={leaves:'leaf',loaves:'loaf',halves:'half',knives:'knife',shelves:'shelf',calves:'calf',wolves:'wolf',thieves:'thief',sheaves:'sheaf',hooves:'hoof',scarves:'scarf',wharves:'wharf',elves:'elf',lives:'life',wives:'wife'};
const sing=w=>VES[w]||(w.length>3&&/ies$/.test(w)?w.slice(0,-3)+'y':/(ss|us|is)$/.test(w)?w:/oes$/.test(w)?w.slice(0,-2):w.length>3&&/s$/.test(w)?w.slice(0,-1):w);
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
[/maida|all[- ]purpose flour|flour/,'bag',1000,'g'],[/semolina|rava|suji|sooji|poha|oats/,'pack',500,'g'],[/rice paper|rice cakes?/,'pack',250,'g'],[/vinegar|\bsauces?\b|juice|nectar|syrup|broth|stock/,'bottle',500,'ml'],[/rice/,'bag',5000,'g'],[/sugar/,'bag',1000,'g'],
[/jaggery/,'pack',500,'g'],[/\bsalt\b/,'pack',1000,'g'],[/dal\b|lentil|moong|toor|chana|masoor|urad|rajma|chickpea/,'pack',1000,'g'],
[/milk chocolate|chocolate bar/,'bar',100,'g'],[/milk/,'carton',1000,'ml'],[/curd|yogh?urt|dahi/,'tub',500,'g'],[/paneer/,'pack',200,'g'],[/butter beans?/,'can',400,'g'],[/butter/,'pack',200,'g'],[/cheese/,'pack',200,'g'],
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
  const rawPacks=Number(g.packs);
  const packs=rawPacks>0?Math.max(1,Math.ceil(rawPacks-1e-9)):Math.max(1,Math.ceil((g.qty*gp(g.unit,g.name))/(p.size*gp(p.unit||baseUnit(g.unit),g.name))-1e-6));
  // Show the need in a unit the row can be checked against: spoons and cups keep the pack's base unit,
  // measured items keep their own base unit (200 g of ghee must not read "needs 200 ml").
  const gu=UNITS.includes(g.unit)?g.unit:'g',ibu=baseUnit(gu),pbu=baseUnit(p.unit||ibu),subU=['tsp','tbsp','cup'].includes(gu)?pbu:ibu,needQty=convertAmount(g.qty,gu,subU,g.name),q=wholeQty(Number.isFinite(needQty)?needQty:g.qty);
  return {title:`${packs} ${plural(p.n,packs)} (${sizeText(p.size,p.unit)}) · ${g.name}`,sub:`needs ${q} ${unitText(subU,q)}`};
}
export const isStaple=i=>{const obj=!!i&&typeof i==='object',n=String(obj?(i.name||i.canonical_name||''):(i??'')).trim();return (obj&&!!i.staple)||extra.has(nk(n))||/^((tap|cold|hot|warm|boiling|filtered|cool|lukewarm|plain|running)\s+)?water$|^ice(\s+cubes?)?$/i.test(n)};
const notifOK=()=>typeof Notification!=='undefined'&&Notification.permission==='granted';
const skip=i=>isStaple(i)||i.taste;
export const planScale=(p,r)=>p.portions!=null?p.portions/(r.servings||1):(p.scale||1);
const safeNum=(v,def=0)=>{const n=Number(v);return Number.isFinite(n)?n:def};
const sumMacros=(ings,scale)=>ings.reduce((a,i)=>{const m=i&&typeof i==='object'?i.macros:null;if(!m||typeof m!=='object')return a;
  for(const k of['calories','protein','carbs','fat'])a[k]+=Math.max(0,safeNum(m[k]))*scale;return a},{calories:0,protein:0,carbs:0,fat:0});

export async function deductIngredientsFromPantry(recipeId,portionScale=1,{logMeal=true,store=db,planId=null}={}){
  const d=store||db;
  const r=await d.recipes.get(recipeId);if(!r)throw new Error('Recipe not found');
  const rawScale=safeNum(portionScale,1),scale=rawScale>0?Math.min(rawScale,1000):1;
  const ings=Array.isArray(r.ingredients)?r.ingredients:[];
  const missing=[];
  let alreadyLogged=false;
  const claim=planId!=null&&d.mealPlans&&typeof d.mealPlans.get==='function'&&typeof d.mealPlans.update==='function';
  const run=async()=>{
    if(claim){
      // Claim the meal in the same transaction: a second tap, tab or device sees logged=1 and skips the deduction and log.
      const plan=await d.mealPlans.get(planId);
      if(!plan||plan.logged){alreadyLogged=true;return}
      await d.mealPlans.update(planId,{logged:1});
    }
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
  };
  if(claim)await d.transaction('rw',d.mealPlans,d.pantryItems,d.nutritionLogs,run);
  else await d.transaction('rw',d.pantryItems,d.nutritionLogs,run);
  return alreadyLogged?{missing:[],alreadyLogged:true}:{missing};
}

// Pure decision step for the automatic grocery rows. It only ever adds rows or updates an
// existing auto row in place (same id). It never deletes a row, and it never touches manual
// rows, so a shortage check can not wipe or replace what the user already has on the list.
// `memory` remembers the need (qty|unit|packs) each ingredient was last auto-added for: once
// the user removes or checks off that row, the same need does not add it again. A need that
// has gone away drops its memory entry, so a later new shortage can add the item again.
export function planAutoGrocery({shortages=[],rows=[],memory={}}={}){
  const list=Array.isArray(rows)?rows:[],sh=Array.isArray(shortages)?shortages:[],mem=memory&&typeof memory==='object'&&!Array.isArray(memory)?memory:{};
  const main=g=>!g.listId||g.listId==='main';
  const open=new Map(),done=new Set();
  for(const g of list){if(!g||typeof g!=='object'||!main(g))continue;const k=nk(g.name);if(!k)continue;if(g.checked)done.add(k);else if(!open.has(k))open.set(k,g)}
  const adds=[],puts=[],nextMem={};
  for(const s of sh){
    if(!s)continue;const k=nk(s.name);if(!k)continue;
    const sig=`${s.qty}|${s.unit}|${s.packs}`,ex=open.get(k);
    nextMem[k]=sig;
    if(ex){
      if(ex.auto){
        const row={...ex,name:s.name,qty:s.qty,unit:s.unit,pkg:s.pkg||null,packs:s.packs,auto:true,food:true};
        if(ex.qty!==row.qty||ex.unit!==row.unit||ex.packs!==row.packs||ex.name!==row.name||JSON.stringify(ex.pkg||null)!==JSON.stringify(row.pkg))puts.push(row);
      }
      continue;
    }
    if(done.has(k)||mem[k]===sig)continue;
    adds.push({name:s.name,qty:s.qty,unit:s.unit,pkg:s.pkg||null,packs:s.packs,auto:true,food:true,checked:0});
  }
  const prevKeys=Object.keys(mem),nextKeys=Object.keys(nextMem);
  const memChanged=prevKeys.length!==nextKeys.length||nextKeys.some(k=>mem[k]!==nextMem[k]);
  return {adds,puts,memory:nextMem,changed:adds.length>0||puts.length>0||memChanged};
}
const sameMem=(a,b)=>{const ka=Object.keys(a),kb=Object.keys(b);return ka.length===kb.length&&ka.every(k=>a[k]===b[k])};

export async function checkUpcomingMenuShortages(forecastHours=24,{addToGrocery=false,store=db}={}){
  // Bad forecast values must not widen the window (an invalid date string-compares as "every future plan").
  const fh=Number(forecastHours),hours=Number.isFinite(fh)?Math.min(24*366,Math.max(1,fh)):24;
  const d=store||db,end=new Date(Date.now()+hours*36e5).toLocaleDateString('sv'),start=today();
  const [allPlans,allPantry]=await Promise.all([d.mealPlans.toArray(),d.pantryItems.toArray()]);
  const planned=(Array.isArray(allPlans)?allPlans:[]).filter(p=>p&&p.date>=start&&p.date<=end),pantry=Array.isArray(allPantry)?allPantry:[];
  const live=planned.filter(p=>!p.logged),ids=[...new Set(live.map(p=>p.recipeId))];
  const recRows=!ids.length?[]:(typeof d.recipes.bulkGet==='function'?await d.recipes.bulkGet(ids):(await d.recipes.toArray()).filter(r=>ids.includes(r.id)));
  const recs=new Map((recRows||[]).filter(Boolean).map(r=>[r.id,r])),need=new Map(),have=new Map();
  for(const p of live){
    const r=recs.get(p.recipeId);if(!r)continue;const sc=planScale(p,r);
    for(const i of (Array.isArray(r.ingredients)?r.ingredients:[])){if(!i||typeof i!=='object'||skip(i))continue;const q=Number(i.qty);if(!Number.isFinite(q)||q<=0)continue;const k=nk(i.name);if(!k)continue;
      const add=q*sc*gp(i.unit,i.name);if(!Number.isFinite(add)||add<=0)continue;
      const e=need.get(k)||need.set(k,{name:i.name,unit:i.unit,qty:0}).get(k);e.qty+=add}
  }
  for(const p of pantry){if(!p||typeof p!=='object')continue;const q=Number(p.qty);if(!Number.isFinite(q)||q<0)continue;const k=nk(p.name);if(!k)continue;const add=q*gp(p.unit,p.name);if(!Number.isFinite(add))continue;have.set(k,(have.get(k)||0)+add)}
  const shortages=[];
  for(const [k,n] of need){
    const h=have.get(k)||0;
    if(h<n.qty-0.5){
      const pkg=pkgFor(n),base=n.qty-h;
      shortages.push({name:n.name,unit:n.unit,pkg,qty:Math.ceil(base/gp(n.unit,n.name)*10)/10,packs:pkg?Math.max(1,Math.ceil(base/(pkg.size*gp(pkg.unit||baseUnit(n.unit),n.name))-1e-6)):0})}
  }
  shortages.changed=false;
  if(addToGrocery){
    const rows=await d.groceryList.toArray();
    const memRow=typeof d.appSettings?.get==='function'?await d.appSettings.get('autoList'):null;
    const mem=memRow&&memRow.value&&typeof memRow.value==='object'&&!Array.isArray(memRow.value)?memRow.value:{};
    const {adds,puts,memory}=planAutoGrocery({shortages,rows,memory:mem}),memChanged=!sameMem(mem,memory),writeMem=memChanged&&typeof d.appSettings?.put==='function';
    if(adds.length||puts.length||writeMem){
      const run=async()=>{
        if(puts.length)await d.groceryList.bulkPut(puts);
        if(adds.length)await d.groceryList.bulkAdd(adds);
        if(writeMem)await d.appSettings.put({key:'autoList',value:memory});
      };
      if(typeof d.transaction==='function'){
        if(writeMem)await d.transaction('rw',d.groceryList,d.appSettings,run);
        else await d.transaction('rw',d.groceryList,run);
      }else await run();
    }
    // `changed` only reports list rows added or updated, so callers never toast about a change that did not happen.
    shortages.changed=adds.length>0||puts.length>0;
  }else if(shortages.length&&notifOK()){
    try{
      const reg=await navigator.serviceWorker?.ready;
      const o={body:shortages.slice(0,4).map(s=>s.name).join(', ')+(shortages.length>4?'…':''),tag:'shortage',icon:'icon-192.png'};
      reg?reg.showNotification('Short on ingredients',o):new Notification('Short on ingredients',o);
    }catch{}
  }
  return shortages;
}

// Readable fill level only: empty, full, a clean fraction (half, ¾, ⅓...) or a rounded percent.
// It never returns strings like "~1/10ths full". No capacity or a bad number returns ''. 
const FRAC=[[1/8,'⅛'],[1/6,'⅙'],[1/5,'⅕'],[1/4,'¼'],[1/3,'⅓'],[3/8,'⅜'],[2/5,'⅖'],[1/2,'½'],[3/5,'⅗'],[5/8,'⅝'],[2/3,'⅔'],[3/4,'¾'],[4/5,'⅘'],[5/6,'⅚'],[7/8,'⅞']];
export function convertMetricToFractionalUI(remainingQuantity,totalCapacity){
  const cap=Number(totalCapacity),qty=Number(remainingQuantity);
  if(!Number.isFinite(cap)||cap<=0||!Number.isFinite(qty))return '';
  const r=Math.max(0,Math.min(1,qty/cap));
  if(r<=0.03)return 'empty';
  if(r>=0.97)return 'full';
  if(Math.abs(r-.5)<.06)return 'half full';
  if(Math.abs(r-.75)<.06)return '¾ full';
  if(Math.abs(r-.25)<.06)return '¼ full';
  let best=FRAC[0];
  for(const f of FRAC)if(Math.abs(r-f[0])<Math.abs(r-best[0]))best=f;
  if(Math.abs(r-best[0])<=.06)return `${best[1]} full`;
  return `${Math.round(r*100)}% full`;
}

export async function stockInMany(list,{store=db}={}){
  const d=store||db;
  if(!Array.isArray(list)||!list.length)return;
  // Only finite, positive amounts and known units reach the pantry: a tampered shared row can never write NaN or a negative stock.
  const clean=list.map(({name,qty,unit,o}={})=>({name:String(name??'').trim(),qty:Number(qty),unit:UNITS.includes(unit)?unit:'g',o:o&&typeof o==='object'?o:{}})).filter(x=>x.name&&Number.isFinite(x.qty)&&x.qty>0);
  if(!clean.length)return;
  await d.transaction('rw',d.pantryItems,async()=>{
    const pan=await d.pantryItems.toArray(),by=new Map(),upd=new Map(),adds=[];
    for(const p of (Array.isArray(pan)?pan:[])){if(!p||typeof p!=='object')continue;const k=nk(p.name);(by.get(k)||by.set(k,[]).get(k)).push(p)}
    for(const {name,qty,unit,o} of clean){
      const s=stamp(name,o),k=nk(name),arr=by.get(k)||by.set(k,[]).get(k),p=arr.find(x=>!x.expiry||Math.abs(diffD(x.expiry,s.expiry))<=2);
      const per=gp(unit,name),cur=p?gp(p.unit,name):0;
      if(p){
        const add=qty*per/cur,nq=Number(p.qty)+add;
        if(!Number.isFinite(per)||per<=0||!Number.isFinite(cur)||cur<=0||!Number.isFinite(add)||add<=0||!Number.isFinite(nq)||nq<=0)continue;
        Object.assign(p,{qty:nq,capacity:Math.max(Number.isFinite(+p.capacity)?+p.capacity:0,nq),expiry:p.expiry||s.expiry,bought:p.bought||s.bought,loc:p.loc||s.loc});
        if(p.id!=null)upd.set(p.id,p);
      }else{const n={name,qty,unit,capacity:qty,...s};arr.push(n);adds.push(n)}
    }
    if(upd.size)await d.pantryItems.bulkPut([...upd.values()]);
    if(adds.length)await d.pantryItems.bulkAdd(adds);
  });
}
export const stockIn=(name,qty,unit,o,store)=>stockInMany([{name,qty,unit,o}],{store});

export async function restockFromGrocery(id,opts={}){
  const d=opts.store||db;
  const g=await d.groceryList.get(id);if(!g)return {pantry:false};
  if(g.food===false||opts.skipPantry){await d.groceryList.delete(id);return {pantry:false}}
  // A grocery row can come from a shared family list, an old client or a backup: never trust packs/pkg/qty unchecked.
  const name=String(g.name??'').trim(),gu=UNITS.includes(g.unit)?g.unit:'g',gq=Number(g.qty);
  const size=g.pkg&&typeof g.pkg==='object'&&!Array.isArray(g.pkg)?Number(g.pkg.size):NaN;
  const punit=g.pkg&&typeof g.pkg.unit==='string'?g.pkg.unit:baseUnit(gu);
  const pkgOk=!!(g.pkg&&typeof g.pkg==='object'&&!Array.isArray(g.pkg)&&typeof g.pkg.n==='string'&&g.pkg.n.trim()&&Number.isFinite(size)&&size>0&&size<=1e6&&UNITS.includes(punit));
  const raw=Number(g.packs);
  let packs=Number.isFinite(raw)&&raw>0?Math.max(1,Math.ceil(raw-1e-9)):0;
  if(!packs&&pkgOk&&Number.isFinite(gq)&&gq>0){
    // Missing or bad packs on a valid pack: count whole packs the way the list shows them.
    const per=size*gp(punit,g.name);
    if(Number.isFinite(per)&&per>0)packs=Math.max(1,Math.ceil(gq*gp(gu,g.name)/per-1e-6));
  }
  const pk=pkgOk&&packs>0,amt=pk?size*packs:gq,un=pk?punit:gu;
  if(name&&Number.isFinite(amt)&&amt>0)await stockInMany([{name,qty:amt,unit:un}],{store:d});
  await d.groceryList.delete(id);
  return {pantry:true};
}
