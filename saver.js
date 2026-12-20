// saver.js
import {db,today} from './db.js';
import {loadEngine} from './engine.js';
import {nk,toGrams,isStaple} from './inventoryEngine.js';
import {parseIngredients} from './ingredientParser.js';
import {detectTimers} from './steps.js';
import {classifyFast} from './foodcheck.js';
import {left,status,stamp,SOON,diffD,learnShelf} from './shelf.js';
import {receiptLine,receiptLines,mergeEntries,entriesFromData} from './receiptParser.js';
export {receiptLine,receiptLines};
export const soonCount=async()=>(await db.pantryItems.toArray()).filter(i=>status(i)!=='ok').length;
export const counts=async()=>(await db.appSettings.get('saver'))?.value||{used:0,tossed:0};
export async function act(id,k){
  const i=await db.pantryItems.get(id);if(!i)return;
  if(k==='freeze')return db.pantryItems.update(id,{loc:'freezer',expiry:stamp(i.name,{loc:'freezer'}).expiry});
  const l=left(i),el=i.bought?diffD(today(),i.bought):null;
  if(l!==null&&el!==null&&el>0&&i.loc!=='freezer'){
    if(k==='tossed'&&l>1)await learnShelf(i.name,{days:el,w:.4});
    else if(k==='used'&&l<-1)await learnShelf(i.name,{days:el,w:.3});
  }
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
        if(m?.length){out.push(...m.slice(0,3).map(x=>({name:x.strMeal,id:x.idMeal})));return}
      }catch{}
    }
  }));
  return out.filter((x,i)=>out.findIndex(y=>y.id===x.id)===i).slice(0,6);
}
export async function readEntries(entries,strict){
  await loadEngine();const out=[];let skipped=0;
  for(const e of entries||[]){
    if(!e?.line)continue;
    if(strict){let food=true;try{food=classifyFast(e.line,null).food}catch{}if(!food){skipped++;continue}}
    let items=null;try{items=await parseIngredients(e.line)}catch{}
    if(items?.length)out.push(...items.map(i=>({...i,src:e.src,low:e.conf!=null&&e.conf<72})));
    else if(strict)skipped++;
    else out.push({name:e.line.replace(/^[\d.\s]+/,'').trim()||'item',qty:1,unit:'pcs',unknown:true,unread:true,src:e.src});
  }
  out.skipped=skipped;return out;
}
// Prepare the photo: upscale small images, stretch contrast, and build a locally thresholded copy for a second OCR pass.
const prep=f=>new Promise((res,rej)=>{
  if(!f)return rej(new Error('Choose a receipt photo.'));
  const im=new Image(),u=URL.createObjectURL(f);
  im.onload=()=>{
    try{
      const mw=im.naturalWidth||im.width,mh=im.naturalHeight||im.height;
      if(!mw||!mh)throw new Error('That image could not be read.');
      const maxSide=Math.max(mw,mh),s=maxSide>1800?1800/maxSide:maxSide<1200?Math.min(3,1400/maxSide):1;
      const w=Math.max(1,Math.round(mw*s)),h=Math.max(1,Math.round(mh*s));
      const oc=document.createElement('canvas');oc.width=w;oc.height=h;const ox=oc.getContext('2d');ox.fillStyle='#fff';ox.fillRect(0,0,w,h);ox.drawImage(im,0,0,w,h);
      URL.revokeObjectURL(u);
      const gc=document.createElement('canvas');gc.width=w;gc.height=h;const gx=gc.getContext('2d');gx.drawImage(oc,0,0);
      const gd=gx.getImageData(0,0,w,h),gp=gd.data,n=w*h,gray=new Uint8Array(n),hist=new Uint32Array(256);
      for(let i=0,j=0;i<gp.length;i+=4,j++){const g=Math.round(.299*gp[i]+.587*gp[i+1]+.114*gp[i+2]);gray[j]=g;hist[g]++}
      let lo=0,hi=255,acc=0;
      for(let i=0;i<256;i++){acc+=hist[i];if(acc>=n*0.02){lo=i;break}}
      acc=0;for(let i=255;i>=0;i--){acc+=hist[i];if(acc>=n*0.02){hi=i;break}}
      if(hi-lo<20){lo=0;hi=255}
      const span=hi-lo,cur=new Uint8Array(n);
      for(let j=0;j<n;j++){const v=Math.max(0,Math.min(255,Math.round((gray[j]-lo)*255/span)));cur[j]=v;gp[j*4]=gp[j*4+1]=gp[j*4+2]=v}
      gx.putImageData(gd,0,0);
      const bc=document.createElement('canvas');bc.width=w;bc.height=h;const bx=bc.getContext('2d');
      const bd=bx.createImageData(w,h),bp=bd.data,win=Math.max(11,Math.round(Math.min(w,h)/14)|1),r=win>>1;
      const integ=new Float64Array((w+1)*(h+1));
      for(let y=0;y<h;y++){let row=0;for(let x=0;x<w;x++){row+=cur[y*w+x];integ[(y+1)*(w+1)+x+1]=integ[y*(w+1)+x+1]+row}}
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const x0=Math.max(0,x-r),y0=Math.max(0,y-r),x1=Math.min(w-1,x+r),y1=Math.min(h-1,y+r),area=(x1-x0+1)*(y1-y0+1);
        const sum=integ[(y1+1)*(w+1)+x1+1]-integ[y0*(w+1)+x1+1]-integ[(y1+1)*(w+1)+x0]+integ[y0*(w+1)+x0];
        const v=cur[y*w+x]<(sum/area)*0.92?0:255,i=(y*w+x)*4;
        bp[i]=bp[i+1]=bp[i+2]=v;bp[i+3]=255;
      }
      bx.putImageData(bd,0,0);
      const snap=b=>{
        try{
          const x0=Number(b?.x0),y0=Number(b?.y0),x1=Number(b?.x1??b?.x0),y1=Number(b?.y1??b?.y0);
          if(![x0,y0,x1,y1].every(Number.isFinite))return null;
          const pad=16,sx=Math.max(0,Math.floor(Math.min(x0,x1)-pad)),sy=Math.max(0,Math.floor(Math.min(y0,y1)-pad)),sw=Math.min(w-sx,Math.ceil(Math.abs(x1-x0)+2*pad)),sh=Math.min(h-sy,Math.ceil(Math.abs(y1-y0)+2*pad));
          if(!(sw>0&&sh>0))return null;
          const k=document.createElement('canvas');k.width=sw;k.height=sh;const kx=k.getContext('2d');kx.fillStyle='#fff';kx.fillRect(0,0,sw,sh);kx.drawImage(oc,sx,sy,sw,sh,0,0,sw,sh);
          return k.toDataURL('image/jpeg',.82);
        }catch{return null}
      };
      res({url:gc.toDataURL('image/png'),alt:bc.toDataURL('image/png'),snap});
    }catch(e){try{URL.revokeObjectURL(u)}catch{};rej(e)}
  };
  im.onerror=()=>{try{URL.revokeObjectURL(u)}catch{};rej(new Error('Could not open that image. Try another photo.'))};
  im.src=u;
});
export async function scan(file,onStatus=()=>{}){
  const {url,alt,snap}=await prep(file);
  onStatus('Loading reader…');
  const T=await import('./vendor/tesseract/tesseract.esm.js'),Z=T.default?.createWorker?T.default:T;
  // Worker and core are served from this origin. Only language data comes from the pinned public tessdata host.
  const base=location.href;
  const w=await Z.createWorker('eng',1,{workerPath:new URL('vendor/tesseract/worker.min.js',base).href,corePath:new URL('vendor/tesseract/core',base).href,langPath:'https://tessdata.projectnaptha.com/4.0.0',workerBlobURL:false});
  const read=async(img,psm)=>{
    try{if(psm)await w.setParameters({tessedit_pageseg_mode:psm,preserve_interword_spaces:'1'})}catch{}
    const {data}=await w.recognize(img);
    return entriesFromData(data,snap);
  };
  try{
    onStatus('Reading receipt…');
    let entries=await read(url,'6');
    const confs=entries.map(e=>e.conf).filter(c=>typeof c==='number'),avg=confs.length?confs.reduce((a,b)=>a+b,0)/confs.length:0;
    if(entries.length<4||(confs.length&&avg<72)){
      onStatus('Double-checking the small print…');
      try{const more=await read(alt,'6');entries=mergeEntries([...entries,...more])}catch{}
    }
    return {entries};
  }finally{try{await w.terminate()}catch{}}
}
