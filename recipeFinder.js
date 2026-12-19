import {regionPlan,REGIONS} from './sources.js';
import {loadEngine} from './engine.js';
const PROXIES=['/api/fetch?url=','https://api.allorigins.win/raw?url='];
const MDB='https://www.themealdb.com/api/json/v1/1/';
async function tryFetch(u,ms){
  const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);
  try{return await fetch(u,{signal:c.signal})}finally{clearTimeout(t)}
}
async function get(url,ms=5000){
  // First-party proxy only serves the built-in site list; user-added sources fall through to the public CORS proxy.
  try{
    const r=await tryFetch(PROXIES[0]+encodeURIComponent(url),ms);
    if(r.ok)return await r.text();
  }catch{}
  const r=await tryFetch(PROXIES[1]+encodeURIComponent(url),ms);
  if(!r.ok)throw new Error('failed');return r.text();
}
const dom=h=>new DOMParser().parseFromString(h,'text/html');
const clean=s=>dom(String(s)).documentElement.textContent.replace(/\s+/g,' ').trim();
const tidy=async s=>{try{const E=await loadEngine();return E.stripPreface?E.stripPreface(s):s}catch{return s}};
const shuf=a=>{a=[...a];for(let i=a.length;i>1;){const j=Math.floor(Math.random()*i--);[a[i],a[j]]=[a[j],a[i]]}return a};
const STOP=new Set(['recipe','recipes','with','and','the','style','easy','how','to','make','in']);
export const words=t=>String(t).toLowerCase().split(/[^a-z0-9]+/).filter(w=>w&&!STOP.has(w));
export const fold=w=>w.toLowerCase().replace(/([bdgkjp])h/g,'$1').replace(/([aeiou])h(?=[^aeiou]|$)/g,'$1').replace(/oo/g,'u').replace(/ee/g,'i').replace(/aa/g,'a').replace(/(.)\1+/g,'$1').replace(/[aeiouy]+$/,'');
function lev(a,b){
  if(a===b)return 0;const m=a.length,n=b.length;if(Math.abs(m-n)>2)return 3;
  let p=Array.from({length:n+1},(_,j)=>j);
  for(let i=1;i<=m;i++){const c=[i];for(let j=1;j<=n;j++)c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));p=c}
  return p[n];
}
export const same=(a,b)=>{const x=fold(a),y=fold(b);if(x===y)return true;const l=Math.min(x.length,y.length);return l>=4&&lev(x,y)<=(l>=8?2:1)};
export const rel=(q,text)=>{
  const w=words(q),t=String(text).toLowerCase(),tk=words(t);if(!w.length)return true;
  return w.filter(x=>t.includes(x)||tk.some(y=>same(x,y))).length/w.length>=(w.length<=2?1:.66);
};
const variants=q=>[...new Set([q.trim(),q.toLowerCase().replace(/([bdgkjp])h(?=[aeiou])/g,'$1').trim()])].filter(Boolean);
async function viaRest(d,q){
  const r=JSON.parse(await get(`https://${d}/wp-json/wp/v2/posts?search=${encodeURIComponent(q)}&per_page=8&_fields=link,title`));
  return r.map(x=>({link:x.link,title:clean(x.title?.rendered||'')}));
}
async function viaHtml(d,q){
  const h=await get(`https://${d}/?s=${encodeURIComponent(q)}`),out=[];
  dom(h).querySelectorAll('a[href]').forEach(a=>{
    let u;try{u=new URL(a.getAttribute('href'),`https://${d}/`)}catch{return}
    if(u.hostname!==d&&u.hostname!=='www.'+d)return;
    const p=u.pathname;
    if(p.length<8||u.search||/^\/(category|tag|page|author|wp-|feed|search|about|contact|privacy|shop|cart|recipes?\/?$)/.test(p))return;
    out.push({link:u.origin+p,title:a.textContent.replace(/\s+/g,' ').trim()});
  });
  return out;
}
async function siteSearch(d,qs,need,html){
  const out=[];
  await Promise.all(qs.map(async q=>{try{
    for(const x of await (html?viaHtml(d,q):viaRest(d,q)))if(rel(need,x.title+' '+x.link)&&!out.includes(x.link))out.push(x.link);
  }catch{}}));
  return out;
}
function recipeNode(x){
  if(!x||typeof x!=='object')return null;
  if(Array.isArray(x)){for(const i of x){const r=recipeNode(i);if(r)return r}return null}
  if([].concat(x['@type']||[]).includes('Recipe'))return x;
  return recipeNode(x['@graph']);
}
function flat(x){
  if(!x)return [];if(typeof x==='string')return [x];if(Array.isArray(x))return x.flatMap(flat);
  if(typeof x==='object')return x.itemListElement?flat(x.itemListElement):flat(x.text||x.name);
  return [];
}
function extract(html){
  for(const s of dom(html).querySelectorAll('script[type="application/ld+json"]')){
    let n;try{n=recipeNode(JSON.parse(s.textContent))}catch{continue}
    const lines=(n?.recipeIngredient||[]).map(clean).filter(Boolean);
    if(lines.length>=3){
      const y=parseInt([].concat(n.recipeYield||[]).join(' ').match(/\d+/)?.[0]);
      const steps=flat(n.recipeInstructions).flatMap(s=>String(s).split(/\n+/)).map(clean)
        .map(s=>s.replace(/^(?:step\s*)?\d{1,2}\s*[.):\-–]\s*/i,'')).filter(s=>s.length>2);
      const meta=[].concat(n.recipeCategory||[],n.keywords||[]).join(' ').toLowerCase();
      return {title:clean(n.name||''),yield:y>0?y:4,lines,steps,meta};
    }
  }
  return null;
}
function fromMeal(m){
  const lines=[];for(let i=1;i<=20;i++){const n=(m['strIngredient'+i]||'').trim();if(n)lines.push(`${(m['strMeasure'+i]||'').trim()} ${n}`.trim())}
  const steps=String(m.strInstructions||'').split(/\r?\n+/).map(s=>s.replace(/^(?:step\s*)?\d{1,2}\s*[.):\-–]\s*/i,'').trim()).filter(s=>s.length>2&&!/^step\s*\d+$/i.test(s));
  return lines.length>=3?{title:m.strMeal,yield:4,lines,steps,url:m.strSource||'https://www.themealdb.com/meal/'+m.idMeal}:null;
}
async function mdb(path,ms=6000){
  const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);
  try{return await(await fetch(MDB+path,{signal:c.signal})).json()}finally{clearTimeout(t)}
}
export async function mealById(id){
  try{const m=(await mdb('lookup.php?i='+encodeURIComponent(id))).meals?.[0],r=m&&fromMeal(m);if(r){r.steps=await tidy(r.steps);return r}}catch{}
  throw new Error('Couldn’t load that recipe.');
}
const MQ={breakfast:['breakfast','brunch'],lunch:['lunch','salad','bowl'],dinner:['dinner','main course']};
const TB=/\b(desserts?|cakes?|cupcakes?|cookies?|brownies?|ice cream|cocktails?|smoothies?|lemonade|puddings?|muffins?|fudge|jam|chutney|pickles?|dips?|cheesecake|candy|halwa|kheer|laddu|ladoo|payasam|drinks?|beverages?)\b/;
const NOTMEAL=/\b(snacks?|appetizers?|starters?|sauces?|condiments?|sides?|side dish)\b/;
const BF=/\b(breakfast|brunch|pancakes?|waffles?|omelet+e?s?|frittata|oatmeal|porridge|granola|toast|paratha|poha|upma|idli|dosa|cheela|chilla|crepes?|scrambled?|shakshuka|hash|congee|bhurji|uttapam|muesli|bagels?)\b/;
const fits=(slot,t,c)=>{
  t=String(t).toLowerCase();c=String(c).toLowerCase();
  if(TB.test(t)||/\b(desserts?|drinks?|beverages?|cocktails?)\b/.test(c))return false;
  if(slot==='breakfast')return /\b(breakfast|brunch)\b/.test(c)||BF.test(t);
  if(/\b(lunch|dinner|mains?|entree|supper)\b/.test(c))return true;
  return !NOTMEAL.test(c)&&!/\b(breakfast|brunch)\b/.test(c)&&!BF.test(t);
};
const AREAS={indian:['Indian'],american:['American','Canadian'],eastasian:['Chinese','Japanese'],seasian:['Thai','Vietnamese','Malaysian','Filipino'],mideast:['Moroccan','Egyptian','Turkish','Tunisian'],latin:['Mexican'],african:['Kenyan','Egyptian','Tunisian','Moroccan'],europe:['Italian','French','Greek','Spanish','British','Polish','Portuguese','Dutch','Irish','Russian']};
const seen=new Set();
async function fromSite(d,slot){
  const q=encodeURIComponent(MQ[slot][Math.floor(Math.random()*MQ[slot].length)]);
  let posts;
  for(const p of [1+Math.floor(Math.random()*3),1]){
    try{posts=JSON.parse(await get(`https://${d}/wp-json/wp/v2/posts?search=${q}&per_page=20&page=${p}&_fields=link,title`));if(posts.length)break}catch{}
  }
  if(!posts?.length)throw 0;
  const c=shuf(posts).filter(p=>!seen.has(p.link)).slice(0,4);
  if(!c.length)throw 0;
  return Promise.any(c.map(async p=>{
    const x=extract(await get(p.link));
    if(!x||!fits(slot,x.title||clean(p.title?.rendered||''),x.meta))throw 0;
    return {...x,url:p.link};
  }));
}
const mealOk=(slot,m)=>slot==='breakfast'?m.strCategory==='Breakfast':!/^(Dessert|Breakfast|Starter|Side)$/i.test(m.strCategory||'')&&!TB.test(String(m.strMeal).toLowerCase());
async function mealCuisine(slot,keys){
  if(slot==='breakfast')return null;
  const areas=shuf(keys.flatMap(k=>AREAS[k]||[])).slice(0,3);
  for(const a of areas){
    try{
      const l=shuf((await mdb('filter.php?a='+a)).meals||[]).slice(0,4);
      for(const p of l){
        const m=(await mdb('lookup.php?i='+p.idMeal)).meals?.[0],r=m&&mealOk(slot,m)&&!seen.has(p.idMeal)&&fromMeal(m);
        if(r)return r;
      }
    }catch{}
  }
  return null;
}
async function mealAny(slot){
  try{
    if(slot==='breakfast'){
      const l=shuf((await mdb('filter.php?c=Breakfast')).meals||[]).slice(0,6);
      for(const p of l){const m=(await mdb('lookup.php?i='+p.idMeal)).meals?.[0],r=m&&fromMeal(m);if(r)return r}
    }
    for(let i=0;i<8;i++){
      const m=(await mdb('random.php')).meals?.[0],r=m&&mealOk(slot,m)&&fromMeal(m);
      if(r)return r;
    }
  }catch{}
  return null;
}
export async function randomMeal(slot,cuis){
  const keys=(cuis&&cuis.length?cuis:Object.keys(REGIONS)).filter(k=>REGIONS[k]);
  const sites=shuf(keys).slice(0,2).flatMap(k=>shuf(REGIONS[k]).slice(0,4));
  let r=null;
  try{r=await Promise.race([Promise.any(sites.map(d=>fromSite(d,slot))),new Promise((_,j)=>setTimeout(j,14000))])}catch{}
  r=r||await mealCuisine(slot,keys)||await mealAny(slot);
  if(!r)throw new Error('Couldn’t find a meal. Check your connection and try again.');
  r.steps=await tidy(r.steps);seen.add(r.url);
  return r;
}
async function mealDb(name,qs){
  for(const q of qs){try{
    const m=(await mdb('search.php?s='+encodeURIComponent(q))).meals?.[0];
    if(!m||!rel(name,m.strMeal))continue;
    const r=fromMeal(m);if(r)return r;
  }catch{}}
  return null;
}
const readPage=async(l,name)=>{const x=extract(await get(l));if(!x||!rel(name,(x.title||'')+' '+l))throw 0;return {...x,url:l}};
function race(sites,prio,qs,name,html,customSet=new Set()){
  return new Promise(resolve=>{
    let left=sites.length,done=false;const ts=[];
    if(!left)return resolve(null);
    const fin=v=>{if(done)return;done=true;for(const t of ts)clearTimeout(t);resolve(v)};
    const no=()=>{if(!done&&--left===0)fin(null)};
    for(const d of sites)
      siteSearch(d,qs,name,html)
        .then(links=>links.length?Promise.any(links.slice(0,2).map(l=>readPage(l,name))):Promise.reject())
        .then(v=>{if(done)return;const wait=customSet.has(d)?0:prio.has(d)?(customSet.size?250:0):(prio.size?450:0);wait?ts.push(setTimeout(()=>fin(v),wait)):fin(v)},no);
  });
}
const never=new Promise(()=>{});
export async function findRecipe(name,onStatus=()=>{},customSources=[]){
  const qs=variants(name),plan=regionPlan(name,customSources),customSet=new Set(plan.custom),prio=new Set(plan.first),all=[...plan.first,...plan.rest];
  const backup=mealDb(name,qs).then(m=>m?new Promise(res=>setTimeout(()=>res(m),2500)):never);
  const deadline=Date.now()+20000;
  const longWords=[...new Set(words(name).filter(w=>w.length>=4))].sort((a,b)=>b.length-a.length).slice(0,2);
  const phases=[
    [`Searching ${all.length} recipe sites…`,()=>race(all,prio,qs,name,false,customSet)],
    ['Trying site search pages…',()=>race([...plan.first.slice(0,8),...plan.rest.slice(0,8)],prio,qs,name,true,customSet)],
    ['Checking spelling variants…',()=>longWords.length?race(all,prio,longWords,name,false,customSet):null]];
  let r=null;
  for(const [msg,run] of phases){
    if(Date.now()>deadline)break;
    onStatus(msg);
    r=await Promise.race([run(),backup]);if(r)break;
  }
  r=r||await Promise.race([backup,new Promise(res=>setTimeout(()=>res(null),600))]);
  if(!r)throw new Error('No recipe found for that name.');
  r.steps=await tidy(r.steps);
  return r;
}
