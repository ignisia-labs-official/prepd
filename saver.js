import {db} from './db.js';
import {loadEngine} from './engine.js';
import {nk,toGrams,isStaple} from './inventoryEngine.js';
import {parseIngredients} from './ingredientParser.js';
import {detectTimers} from './steps.js';
import {left,status,stamp,SOON} from './shelf.js';
export const soonCount=async()=>(await db.pantryItems.toArray()).filter(i=>status(i)!=='ok').length;
export const counts=async()=>(await db.appSettings.get('saver'))?.value||{used:0,tossed:0};
export async function act(id,k){
  const i=await db.pantryItems.get(id);if(!i)return;
  if(k==='freeze')return db.pantryItems.update(id,{loc:'freezer',expiry:stamp(i.name,{loc:'freezer'}).expiry});
  const c=await counts();c[k==='used'?'used':'tossed']++;
  await db.pantryItems.delete(id);await db.appSettings.put({key:'saver',value:c});
}
export async function recommend(){
  await loadEngine();
  const [pan,recs]=await Promise.all([db.pantryItems.toArray(),db.recipes.toArray()]);
  const soon=new Map(),have=new Map();
  for(const p of pan){const k=nk(p.name);have.set(k,(have.get(k)||0)+toGrams(p.qty,p.unit,p.name));const l=left(p);if(l!==null&&l<=SOON)soon.set(k,Math.min(soon.get(k)??9,l))}
  const items=pan.filter(i=>{const l=left(i);return l!==null&&l<=SOON}).sort((a,b)=>left(a)-left(b));
  if(!soon.size)return {soon:items,list:[]};
  const list=[];
  for(const r of recs){
    if(r.basic||!r.ingredients?.length)continue;
    const ings=r.ingredients.filter(i=>!isStaple(i)&&!i.taste);if(!ings.length)continue;
    const sv=r.servings||1,use=[],miss=[];let got=0,urg=0;
    for(const i of ings){
      const k=nk(i.name),need=toGrams(i.qty,i.unit,i.name)/sv,h=have.get(k)||0;
      if(h>=need*.8)got++;else miss.push(i.name);
      if(soon.has(k)&&h>0){use.push(i.name);urg+=1+(SOON-Math.max(0,soon.get(k)))/SOON}
    }
    if(!use.length)continue;
    const steps=r.steps?.length?r.steps:(r.instructions||[]);
    let mins=null;
    if(steps.length)mins=Math.max(5,Math.round(steps.reduce((a,s)=>a+detectTimers(s).reduce((x,t)=>x+t.seconds,0)+120,0)/300)*5);
    const cov=got/ings.length;
    list.push({id:r.id,name:r.name,use:[...new Set(use)],miss,mins,cover:Math.round(cov*100),score:urg*3+cov*4+(mins!=null&&mins<=20?1.5:0)-(mins!=null&&mins>30?2:0)});
  }
  return {soon:items,list:list.sort((a,b)=>b.score-a.score).slice(0,8)};
}
export async function ideas(names){
  const out=[];
  await Promise.all(names.slice(0,3).map(async n=>{
    for(const q of new Set([n.replace(/ /g,'_'),n.split(' ').pop()])){
      try{
        const c=new AbortController(),t=setTimeout(()=>c.abort(),3500);
        const r=await fetch('https://www.themealdb.com/api/json/v1/1/filter.php?i='+encodeURIComponent(q),{signal:c.signal});clearTimeout(t);
        const m=(await r.json()).meals;
        if(m?.length){out.push(...m.slice(0,3).map(x=>({name:x.strMeal})));return}
      }catch{}
    }
  }));
  return out.filter((x,i)=>out.findIndex(y=>y.name===x.name)===i).slice(0,6);
}
const SKIP=/\b(total|subtotal|gst\w*|cgst|sgst|igst|vat|tax|change|cash|card|upi|visa|thank|thanks|invoice|bill|receipt|date|mrp|discount|saved|savings|balance|store|phone|tel|www|http\S*|round\w*|amount|qty|rate|price|hsn|cashier|order|paid|payment|tender|loyalty|points|coupon|offer|customer|address|welcome|visit|items?|description|particulars)\b/i;
const U={kg:'kg',g:'g',gm:'g',gms:'g',ml:'ml',l:'l',lt:'l',ltr:'l',pcs:'pcs',pc:'pcs',pkt:'pcs',pack:'pcs'};
export function receiptLines(t){
  const out=[];
  for(let l of String(t).split(/\r?\n/)){
    l=l.toLowerCase().replace(/[₹$€£|]|\brs\.?/g,' ');
    if(!l.trim()||SKIP.test(l))continue;
    l=l.replace(/(?:\s+\d+[.,]\d{2}(?:\s+[a-fh-km-z])?)+\s*$/,' ');
    let n=1,u=null,c=1;
    const m=l.match(/(\d+(?:[.,]\d+)?)\s*(kg|gms?|g|ml|ltr|lt|l|pcs|pc|pkt|pack)\b/);
    if(m){n=parseFloat(m[1].replace(',','.'));u=U[m[2]]||'pcs';l=l.replace(m[0],' ');if(u==='pcs'){c=n;n=1;u=null}}
    const x=l.match(/(\d+)\s*[x×@](?=\s|\d)\s*|\s[x×@]\s*(\d+)\b/);
    if(x){c*=+(x[1]||x[2]);l=l.replace(x[0],' ')}
    else{const q=l.match(/^\s*(\d+)\s+(?=[a-z])/);if(q){c*=+q[1];l=l.replace(q[0],' ')}}
    const name=l.replace(/[^a-z ]+/g,' ').split(/\s+/).filter(w=>w.length>1&&!/^(rs|mrp|pkt|pack|net|wt|gm)$/.test(w)).join(' ').trim();
    if(name.length<3)continue;
    out.push(u?`${+(n*c).toFixed(2)} ${u} ${name}`:`${+c.toFixed(2)} ${name}`);
  }
  return out;
}
export async function readLines(lines){
  await loadEngine();const out=[];
  for(const l of lines){try{out.push(...await parseIngredients(l))}catch{}}
  return out;
}
const prep=f=>new Promise((res,rej)=>{
  const im=new Image(),u=URL.createObjectURL(f);
  im.onload=()=>{
    const s=Math.min(2,2000/Math.max(im.width,im.height)),c=document.createElement('canvas');
    c.width=Math.round(im.width*s);c.height=Math.round(im.height*s);
    const x=c.getContext('2d');x.drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);
    const d=x.getImageData(0,0,c.width,c.height),p=d.data;
    for(let i=0;i<p.length;i+=4){const g=.299*p[i]+.587*p[i+1]+.114*p[i+2],v=Math.max(0,Math.min(255,(g-128)*1.5+128));p[i]=p[i+1]=p[i+2]=v}
    x.putImageData(d,0,0);res(c.toDataURL('image/png'));
  };
  im.onerror=rej;im.src=u;
});
export async function scan(file,onStatus=()=>{}){
  const img=await prep(file);
  onStatus('Loading reader…');
  const T=await import('https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.esm.min.js'),Z=T.default?.createWorker?T.default:T;
  const w=await Z.createWorker('eng');
  try{
    onStatus('Reading receipt…');
    const {data}=await w.recognize(img);
    return {lines:receiptLines(data.text)};
  }finally{try{await w.terminate()}catch{}}
}
