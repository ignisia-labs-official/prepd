const ALLOW=['9jafoodie.com','africanbites.com','amiraspantry.com','aromaticessence.co','budgetbytes.com','cafedelites.com','chopstickchronicles.com','cookieandkate.com','cookingcarnival.com','cookingwithayeh.com','cookwithmanali.com','damndelicious.net','daringgourmet.com','demandafrica.com','downshiftology.com','feelgoodfoodie.net','gimmesomeoven.com','hebbarskitchen.com','hot-thai-kitchen.com','hungryhuy.com','indianhealthyrecipes.com','inspiredtaste.net','isabeleats.com','italianrecipebook.com','jocooks.com','justonecookbook.com','kimchimari.com','koreanbapsang.com','laylita.com','lemonblossoms.com','lidiasitaly.com','loveandlemons.com','maangchi.com','marionskitchen.com','mexicanplease.com','mexicoinmykitchen.com','minimalistbaker.com','ministryofcurry.com','muybuenocookbook.com','mycolombianrecipes.com','mydarlinglemonthyme.com','mydiasporakitchen.com','mylatinatable.com','mymoroccanfood.com','natashaskitchen.com','omnivorescookbook.com','onceuponachef.com','pinchofyum.com','preciouscore.com','rasamalaysia.com','recipetineats.com','rotinrice.com','sisijemimah.com','skinnytaste.com','spendwithpennies.com','spiceupthecurry.com','steamykitchen.com','swasthi.com','thecookierookie.com','themediterraneandish.com','thewoksoflife.com','vegrecipesofindia.com','whiskaffair.com'];
// Exact allowlisted hosts only (plus their www. variant); arbitrary subdomains are rejected.
const ALLOWED=new Set(ALLOW.flatMap(d=>[d,'www.'+d]));
const ok=u=>u.protocol==='https:'&&!u.username&&!u.password&&(!u.port||u.port==='443')&&ALLOWED.has(u.hostname.toLowerCase());
const hits=new Map(),WINDOW=6e4,LIMIT=1000,SOFT=1000,MAX=5000,IP_RE=/^[0-9A-Za-z:.-]{3,64}$/,MAX_BODY=2000000;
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
  let u;try{u=new URL(String(req.query.url||''))}catch{return fail(res,400,'Bad URL')}
  if(!ok(u))return fail(res,403,'Site not allowed');
  try{
    let r,cur=u;
    for(let i=0;i<4;i++){
      r=await fetch(cur,{redirect:'manual',headers:{'User-Agent':'Mozilla/5.0 (compatible; PrepdBot/1.0)',Accept:'text/html,application/json'},signal:AbortSignal.timeout(5000)});
      const loc=r.status>=300&&r.status<400&&r.headers.get('location');
      if(!loc)break;
      let n;try{n=new URL(loc,cur)}catch{return fail(res,502,'Fetch failed')}
      if(!ok(n))return fail(res,403,'Redirect not allowed');
      cur=n;
    }
    if(r.status>=300&&r.status<400)return fail(res,502,'Fetch failed');
    // Read at most MAX_BODY bytes: keep the chunk that crosses the cap, cut the joined buffer
    // to exactly MAX_BODY bytes, and skip the body entirely when the response has none.
    const chunks=[];let n=0,truncated=false;
    if(r.body)for await(const c of r.body){
      const b=Buffer.isBuffer(c)?c:Buffer.from(c);
      if(!b.length)continue;
      if(n+b.length>MAX_BODY){chunks.push(b.subarray(0,MAX_BODY-n));truncated=true;break}
      chunks.push(b);n+=b.length;
    }
    const data=Buffer.concat(chunks).subarray(0,MAX_BODY);
    const t=data.toString('utf8'),json=/json/i.test(r.headers.get('content-type')||'');
    res.status(r.status).setHeader('Content-Type',json?'application/json; charset=utf-8':'text/plain; charset=utf-8').setHeader('X-Content-Type-Options','nosniff').setHeader('Content-Security-Policy',"default-src 'none'; sandbox").setHeader('Cache-Control',truncated?'no-store':'s-maxage=3600').send(t);
  }catch{fail(res,502,'Fetch failed')}
}
