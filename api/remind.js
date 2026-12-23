import webpush from 'web-push';
import crypto from 'node:crypto';
const eq=(a,b)=>{const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length===y.length&&crypto.timingSafeEqual(x,y)};
// Defense in depth: only known Web Push services may be contacted (the Worker applies the same allowlist).
const PUSH_EXACT=new Set(['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com']);
const PUSH_SUFFIX=['.push.services.mozilla.com','.push.apple.com','.notify.windows.com'];
const pushOk=s=>{
  try{
    const u=new URL(String(s&&s.endpoint||''));
    if(u.protocol!=='https:'||u.username||u.password||(u.port&&u.port!=='443'))return false;
    const h=u.hostname.toLowerCase();
    return PUSH_EXACT.has(h)||PUSH_SUFFIX.some(x=>h.endsWith(x));
  }catch{return false}
};
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  const secret=process.env.CRON_SECRET,A=process.env.CF_ACCOUNT_ID,D=process.env.CF_D1_ID,T=process.env.CF_API_TOKEN;
  if(!secret||!eq(req.headers.authorization||'',`Bearer ${secret}`))return res.status(401).json({error:'Unauthorized'});
  const missing=['CF_ACCOUNT_ID','CF_D1_ID','CF_API_TOKEN','VAPID_PUBLIC_KEY','VAPID_PRIVATE_KEY'].filter(k=>!process.env[k]);
  if(missing.length){console.error('Reminders configuration missing:',missing.join(', '));return res.status(500).json({error:'Reminders are not configured yet.'});}
  const dry=req.query&&req.query.dry==='1';
  const q=async(sql,params=[])=>{
    const r=await fetch(`https://api.cloudflare.com/client/v4/accounts/${A}/d1/database/${D}/query`,{method:'POST',headers:{Authorization:'Bearer '+T,'Content-Type':'application/json'},body:JSON.stringify({sql,params}),signal:AbortSignal.timeout(10000)});
    const j=await r.json();if(!r.ok||!j.success)throw new Error('d1 '+r.status);
    return j.result?.[0]?.results||[];
  };
  try{
    webpush.setVapidDetails(process.env.VAPID_SUBJECT||'mailto:admin@example.com',process.env.VAPID_PUBLIC_KEY,process.env.VAPID_PRIVATE_KEY);
    const {decide,settleIgnored,dateKey,addDaysKey}=await import('../reminders.mjs');
    const now=Date.now();
    if(!dry)await Promise.all([
      q('DELETE FROM sessions WHERE exp<?',[now]),
      q('DELETE FROM sync_rows WHERE del=1 AND u<?',[now-120*864e5]),
      q('DELETE FROM rl WHERE w<?',[Math.floor(now/6e4)-5])]);
    const subs=await q('SELECT endpoint,user_id,sub,tz FROM push_subs');
    const byUser=new Map();for(const s of subs){if(!byUser.has(s.user_id))byUser.set(s.user_id,[]);byUser.get(s.user_id).push(s)}
    if(!byUser.size)return res.status(200).json({users:0,sent:0});
    const todayUtc=new Date(now).toISOString().slice(0,10),d0=addDaysKey(todayUtc,-1),d1=addDaysKey(todayUtc,4);
    const habitsOf=new Map(),featOf=new Map(),plansOf=new Map(),pantryOf=new Map(),stateOf=new Map();
    const ids=[...byUser.keys()];
    for(let i=0;i<ids.length;i+=80){
      const c=ids.slice(i,i+80),ph=c.map(()=>'?').join(',');
      // Shared meal plans and pantry items live under the family id. Join through family_members so a
      // subscriber sees the same union of private and family rows that /sync returns to the client.
      const [st,pl,pa,sa]=await Promise.all([
        q(`SELECT user_id,id,data FROM sync_rows WHERE t='settings' AND id IN ('habits','features') AND del=0 AND user_id IN (${ph})`,c),
        q(`SELECT ps.user_id AS user_id,s.id AS id,s.data AS data
           FROM (SELECT DISTINCT user_id FROM push_subs WHERE user_id IN (${ph})) ps
           LEFT JOIN family_members fm ON fm.user_id=ps.user_id
           JOIN sync_rows s ON (s.user_id=ps.user_id OR s.user_id=fm.family_id)
             AND s.t='mealPlans' AND s.del=0 AND json_extract(s.data,'$.date') BETWEEN ? AND ?`,[...c,d0,d1]),
        q(`SELECT ps.user_id AS user_id,COUNT(DISTINCT s.id) AS c
           FROM (SELECT DISTINCT user_id FROM push_subs WHERE user_id IN (${ph})) ps
           LEFT JOIN family_members fm ON fm.user_id=ps.user_id
           JOIN sync_rows s ON (s.user_id=ps.user_id OR s.user_id=fm.family_id)
             AND s.t='pantryItems' AND s.del=0
           GROUP BY ps.user_id`,c),
        q(`SELECT u.id user_id,u.last_open,p.sent,p.ignored,p.counted FROM users u LEFT JOIN push_state p ON p.user_id=u.id WHERE u.id IN (${ph})`,c)]);
      for(const r of st){let v={};try{v=JSON.parse(r.data).value||{}}catch{}(r.id==='habits'?habitsOf:featOf).set(r.user_id,v)}
      const seen=new Set();
      for(const r of pl){
        let p;try{p=JSON.parse(r.data)}catch{continue}
        if(!p||typeof p!=='object'||Array.isArray(p))continue;
        const key=r.user_id+'|'+(p.id!=null?String(p.id):JSON.stringify(p));
        if(seen.has(key))continue;seen.add(key);
        if(!plansOf.has(r.user_id))plansOf.set(r.user_id,[]);plansOf.get(r.user_id).push(p);
      }
      for(const r of pa)pantryOf.set(r.user_id,r.c);
      for(const r of sa){let sent=[];try{sent=JSON.parse(r.sent||'[]')}catch{}stateOf.set(r.user_id,{sent,ignored:r.ignored||0,counted:r.counted||0,last_open:r.last_open||0})}
    }
    const out=[];let sent=0;
    const deadline=Date.now()+45000;
    const handle=async([uid,list])=>{
      const habits=habitsOf.get(uid)||{},kitchenOn=(featOf.get(uid)||{}).kitchen!==false;
      const tz=habits.tz||list[0].tz||'UTC',st=stateOf.get(uid)||{sent:[],ignored:0,counted:0,last_open:0};
      const today=dateKey(now,tz),soon=new Set([0,1,2].map(i=>addDaysKey(today,i)).filter(Boolean));
      const upcoming3=(plansOf.get(uid)||[]).filter(p=>!p.logged&&soon.has(p.date)).length;
      const {ignored,counted}=settleIgnored({sent:st.sent,ignored:st.ignored,counted:st.counted},st.last_open,now);
      const d=decide({h:{...habits,rem:{sent:st.sent,ignored}},now,tz,upcoming3,pantryCount:kitchenOn?(pantryOf.get(uid)||0):0,mode:'push'});
      const item={user:uid.slice(0,8),tz,today,upcoming3,send:d.send,why:d.why||d.type};
      const save=(s,ig,co)=>q('INSERT INTO push_state(user_id,sent,ignored,counted) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET sent=excluded.sent,ignored=excluded.ignored,counted=excluded.counted',[uid,JSON.stringify(s),ig,co]);
      if(d.send&&!dry){
        const payload=JSON.stringify({title:d.title,body:d.body,url:d.url,tag:'prepd-reminder'});
        const targets=list.filter(pushOk).slice(0,10);
        const results=await Promise.allSettled(targets.map(s=>{
          let sub;
          try{sub=JSON.parse(s.sub)}catch{return Promise.reject(Object.assign(new Error('bad subscription'),{statusCode:0}))}
          try{return webpush.sendNotification(sub,payload,{timeout:8000,TTL:3600})}catch(e){return Promise.reject(e)}
        }));
        let delivered=0;
        for(let i=0;i<results.length;i++){
          const r=results[i];
          if(r.status==='fulfilled'){delivered++;continue}
          const code=r.reason&&r.reason.statusCode;
          if(code===404||code===410)await q('DELETE FROM push_subs WHERE endpoint=?',[targets[i].endpoint]).catch(()=>{});
        }
        item.delivered=delivered;
        if(delivered){sent++;await save([...st.sent.filter(t=>now-t<30*864e5),now].slice(-20),ignored,counted)}
      }else if(!dry&&(ignored!==st.ignored||counted!==st.counted))await save(st.sent,ignored,counted);
      out.push(item);
    };
    const queue=[...byUser];
    const worker=async()=>{
      while(queue.length){
        if(Date.now()>deadline){console.error('Reminder run reached its time budget; remaining users skipped.');break}
        const entry=queue.shift();
        try{await handle(entry)}catch(e){console.error('Reminder user failed:',entry&&entry[0]&&String(entry[0]).slice(0,8),e&&e.message)}
      }
    };
    await Promise.all(Array.from({length:Math.min(5,queue.length)},worker));
    return res.status(200).json({users:byUser.size,sent,dry,results:out});
  }catch(e){console.error('Reminder run failed:',e);return res.status(500).json({error:'Reminder run failed.'})}
}
