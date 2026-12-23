// Looks up grams-per-piece and grams-per-ml for an ingredient from USDA FoodData Central (server-side).
// Set USDA_API_KEY in Vercel (free at fdc.nal.usda.gov/api-key-signup). Without a key the lookup is disabled.
const hits=new Map(),WINDOW=6e4,LIMIT=20,SOFT=1000,MAX=5000,IP_RE=/^[0-9A-Za-z:.-]{3,64}$/;
let lastPrune=0;
// Trusted-proxy order: Vercel's own headers first, then the right-most X-Forwarded-For entry
// (added by the nearest proxy), then the socket address. Never trust the left-most
// client-supplied X-Forwarded-For entry.
function clientIp(req){
  const h=req.headers||{};
  const first=v=>String(v||'').split(',')[0].trim();
  const last=v=>{const a=String(v||'').split(',').map(s=>s.trim()).filter(Boolean);return a.length?a[a.length-1]:''};
  const cands=[first(h['x-vercel-forwarded-for']),first(h['x-real-ip']),last(h['x-forwarded-for']),String((req.socket&&req.socket.remoteAddress)||'')];
  for(const v of cands)if(IP_RE.test(v))return v;
  return 'x';
}
function prune(now){
  for(const [k,arr] of hits){
    const live=arr.filter(t=>now-t<WINDOW);
    if(live.length)hits.set(k,live);else hits.delete(k);
  }
  while(hits.size>MAX)hits.delete(hits.keys().next().value);
}
function maybePrune(now){
  if(hits.size>MAX||(hits.size>SOFT&&now-lastPrune>1e4)){lastPrune=now;prune(now)}
}
const fail=(res,s,m)=>res.status(s).setHeader('Cache-Control','no-store').json({error:m});
export default async function handler(req,res){
  const ip=clientIp(req),now=Date.now();
  maybePrune(now);
  const h=(hits.get(ip)||[]).filter(t=>now-t<WINDOW);
  if(h.length>=LIMIT)return fail(res,429,'Too many requests');
  h.push(now);hits.set(ip,h);
  if(hits.size>MAX)prune(now);
  const q=String(req.query.name||'').toLowerCase().replace(/[^a-z ]/g,' ').trim().slice(0,60);
  if(!q)return fail(res,400,'Missing name');
  const key=process.env.USDA_API_KEY;
  if(!key){console.error('USDA_API_KEY is not configured.');return fail(res,503,'Unit lookup is not configured.')}
  const apiKey=encodeURIComponent(key),sig=()=>AbortSignal.timeout(7000);
  try{
    const r1=await fetch(`https://api.nal.usda.gov/fdc/v1/foods/search?query=${encodeURIComponent(q)}&dataType=Foundation,SR%20Legacy&pageSize=5&api_key=${apiKey}`,{signal:sig()});
    if(!r1.ok)throw new Error('usda '+r1.status);
    const s=await r1.json();
    const word=q.split(' ').pop();
    const f=(s.foods||[]).find(x=>String(x.description).toLowerCase().includes(word));
    // A valid reply with no match is a definitive miss; failures fall through to the 502 catch below.
    if(!f){res.setHeader('Cache-Control','no-store');return res.status(200).json({found:false})}
    const r2=await fetch(`https://api.nal.usda.gov/fdc/v1/food/${f.fdcId}?api_key=${apiKey}`,{signal:sig()});
    if(!r2.ok)throw new Error('usda '+r2.status);
    const d=await r2.json();
    let pc=null,dens=null;
    const ports=(d.foodPortions||[]).map(p=>({g:p.gramWeight/(p.amount||1),t:`${p.modifier||''} ${p.portionDescription||''} ${p.measureUnit?.name||''}`.toLowerCase()})).filter(p=>p.g>0);
    for(const [re,div] of [[/\bcup\b/,240],[/\btbsp\b|tablespoon/,15],[/\btsp\b|teaspoon/,5]]){const p=ports.find(x=>re.test(x.t));if(p){dens=p.g/div;break}}
    for(const re of [/medium/,/\beach\b|\bwhole\b/,/large/,/small/]){const p=ports.find(x=>re.test(x.t)&&!/slice|cup|tbsp|tsp|chunk|oz\b|strip/.test(x.t));if(p){pc=p.g;break}}
    res.setHeader('Cache-Control','s-maxage=86400');
    res.status(200).json({found:!!(pc||dens),pc:pc?Math.round(pc*10)/10:null,d:dens?Math.round(dens*1000)/1000:null,desc:f.description});
  }catch{res.setHeader('Cache-Control','no-store');res.status(502).json({error:'Unit lookup failed.'})}
}
