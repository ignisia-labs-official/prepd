const ALLOW=['9jafoodie.com','africanbites.com','amiraspantry.com','aromaticessence.co','budgetbytes.com','cafedelites.com','chopstickchronicles.com','cookieandkate.com','cookingcarnival.com','cookingwithayeh.com','cookwithmanali.com','damndelicious.net','daringgourmet.com','demandafrica.com','downshiftology.com','feelgoodfoodie.net','gimmesomeoven.com','hebbarskitchen.com','hot-thai-kitchen.com','hungryhuy.com','indianhealthyrecipes.com','inspiredtaste.net','isabeleats.com','italianrecipebook.com','jocooks.com','justonecookbook.com','kimchimari.com','koreanbapsang.com','laylita.com','lemonblossoms.com','lidiasitaly.com','loveandlemons.com','maangchi.com','marionskitchen.com','mexicanplease.com','mexicoinmykitchen.com','minimalistbaker.com','ministryofcurry.com','muybuenocookbook.com','mycolombianrecipes.com','mydarlinglemonthyme.com','mydiasporakitchen.com','mylatinatable.com','mymoroccanfood.com','natashaskitchen.com','omnivorescookbook.com','onceuponachef.com','pinchofyum.com','preciouscore.com','rasamalaysia.com','recipetineats.com','rotinrice.com','sisijemimah.com','skinnytaste.com','spendwithpennies.com','spiceupthecurry.com','steamykitchen.com','swasthi.com','thecookierookie.com','themediterraneandish.com','thewoksoflife.com','vegrecipesofindia.com','whiskaffair.com'];
const ok=u=>u.protocol==='https:'&&!u.username&&!u.password&&(!u.port||u.port==='443')&&ALLOW.some(d=>u.hostname===d||u.hostname.endsWith('.'+d));
const hits=new Map();
const fail=(res,s,m)=>res.status(s).setHeader('Cache-Control','no-store').json({error:m});
module.exports=async(req,res)=>{
  const ip=(req.headers['x-forwarded-for']||'').split(',')[0].trim()||'x',now=Date.now();
  const h=(hits.get(ip)||[]).filter(t=>now-t<6e4);
  if(h.length>=1000)return fail(res,429,'Too many requests');
  h.push(now);if(hits.size>5000)hits.clear();hits.set(ip,h);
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
    const chunks=[];let n=0;
    for await(const c of r.body){n+=c.length;if(n>2e6)break;chunks.push(c)}
    const t=Buffer.concat(chunks).toString('utf8').slice(0,2e6),json=/json/i.test(r.headers.get('content-type')||'');
    res.status(r.status).setHeader('Content-Type',json?'application/json; charset=utf-8':'text/plain; charset=utf-8').setHeader('X-Content-Type-Options','nosniff').setHeader('Content-Security-Policy',"default-src 'none'; sandbox").setHeader('Cache-Control','s-maxage=3600').send(t);
  }catch{fail(res,502,'Fetch failed')}
};