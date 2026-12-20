import {generateRegistrationOptions,verifyRegistrationResponse,generateAuthenticationOptions,verifyAuthenticationResponse} from '@simplewebauthn/server';
import {E} from './errors.js';
import {referralOn,referralStatus,referralRotate,referralLookup,referralShare,referralSignupGate,referralAfterSignup,referralAfterSync,referralAfterTouch,referralDeleteUser} from './referral.js';
const SESS=90*864e5,MAXS=10,QUOTA=20000,ROW=32768,NAME=/^[A-Za-z0-9_]{3,20}$/,TBL=new Set(['pantryItems','recipes','mealPlans','nutritionLogs','groceryList','settings']),SHARED_TBL=new Set(['pantryItems','groceryList','mealPlans','recipes']);
const WEAK=new Set(['password','password1','password123','passw0rd','12345678','123456789','1234567890','12345678910','qwertyuiop','qwerty123','qwerty12','iloveyou','11111111','00000000','111111111','abcd1234','abc12345','prepd123','prepd1234','letmein1','letmein123','welcome1','admin123','changeme','football','baseball','sunshine','princess','dragon1','monkey1','login123']);
const UNITS=new Set(['g','kg','oz','lb','ml','l','tsp','tbsp','cup','pcs']);
const BADKEY=new Set(['__proto__','constructor','prototype']);
// Workers rejects PBKDF2 iteration counts above 100000 at derive time; 100000 is the platform maximum and matches legacy hashes.
const PW_ITER=100000,PW_LEGACY=100000;
const COOKIE='prepd_sess',COOKIE_ATTR='Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+Math.floor(SESS/1000),COOKIE_CLEAR=`${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
const PUSH_HOST=/^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com)$/i,PUSH_SUB=/(^|\.)(push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/i;
const LIM={auth:['RL_AUTH',10],api:['RL_API',300],write:['RL_WRITE',30]},MEM=new Map(),SC=new Map();
const enc=new TextEncoder(),dec=new TextDecoder();
const SEC={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Strict-Transport-Security':'max-age=63072000','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"};
const J=(o,s=200,h={})=>new Response(JSON.stringify(o),{status:s,headers:{'Content-Type':'application/json',...SEC,...h}});
const BAD=/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u2028\u2029\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g;
const cs=(s,max=80)=>String(s??'').normalize('NFC').replace(BAD,'').replace(/[<>]/g,'').replace(/\s+/g,' ').trim().slice(0,max);
const num=(v,lo,hi)=>{v=+v;return Number.isFinite(v)?Math.min(hi,Math.max(lo,v)):null};
const keyOf=n=>String(n||'').toLowerCase().replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim().split(' ').map(w=>w.replace(/([bdgkjp])h/g,'$1').replace(/oo/g,'u').replace(/ee/g,'i').replace(/aa/g,'a').replace(/(.)\1+/g,'$1')).join(' ');
// Vercel overwrites X-Forwarded-For with the visitor IP and forwards it on external rewrites; direct callers can spoof it, so per-account limits remain the primary boundary.
const ipOf=req=>{
  const xff=(req.headers.get('X-Forwarded-For')||'').split(',')[0].trim();
  if(/^[0-9a-fA-F:.]{3,64}$/.test(xff))return xff;
  const rip=(req.headers.get('X-Real-IP')||'').trim();
  if(/^[0-9a-fA-F:.]{3,64}$/.test(rip))return rip;
  return req.headers.get('CF-Connecting-IP')||'x';
};
const ckOf=req=>{const m=new RegExp('(?:^|;\\s*)'+COOKIE+'=([^;]+)').exec(req.headers.get('Cookie')||'');return m&&/^[A-Za-z0-9_-]{20,128}$/.test(m[1])?m[1]:''};
const originsOf=env=>String(env.ALLOWED_ORIGINS||'').split(',').map(s=>s.trim()).filter(Boolean);
const originOf=req=>{const o=req.headers.get('Origin');if(o)return o;const h=(req.headers.get('X-Forwarded-Host')||'').split(',')[0].trim(),p=(req.headers.get('X-Forwarded-Proto')||'https').toLowerCase();return h&&p==='https'?'https://'+h:''};
function pushEndpoint(s){
  try{
    const ep=String(s?.endpoint||'');
    if(ep.length>600)return null;
    const u=new URL(ep);
    if(u.protocol!=='https:'||u.username||u.password||(u.port&&u.port!=='443')||u.pathname.length<2)return null;
    if(!PUSH_HOST.test(u.hostname)&&!PUSH_SUB.test(u.hostname))return null;
    const k=s.keys||{};
    if(typeof k.p256dh!=='string'||typeof k.auth!=='string'||k.p256dh.length>300||k.auth.length>300)return null;
    return ep;
  }catch{return null}
}
function outIng(a){
  return (Array.isArray(a)?a:[]).slice(0,60).map(i=>{
    if(!i||typeof i!=='object')return null;
    const unit=String(i.unit||'');
    return {...i,name:cs(i.name,80),qty:num(i.qty,0,100000)??0,unit:UNITS.has(unit)?unit:'g'};
  }).filter(Boolean);
}
const outSteps=a=>(Array.isArray(a)?a:[]).slice(0,60).map(s=>cs(s,2000)).filter(Boolean);
function cleanIng(i){
  const name=cs(i?.name,60).toLowerCase(),qty=num(i?.qty,0,100000),unit=String(i?.unit||'');
  if(!name||qty==null||!UNITS.has(unit))return null;
  const m=i.macros||{};
  return {name,qty,unit,macros:{calories:num(m.calories,0,100000)||0,protein:num(m.protein,0,100000)||0,carbs:num(m.carbs,0,100000)||0,fat:num(m.fat,0,100000)||0},taste:!!i.taste,d:num(i.d,0,20),pc:num(i.pc,0,5000)};
}
function cleanCorr(r){
  if(!r||typeof r!=='object')return null;
  const items=(Array.isArray(r.items)?r.items:[]).slice(0,20).map(x=>{
    const name=cs(x?.name,60).toLowerCase(),from=cs(x?.from,60).toLowerCase(),qty=num(x?.qty,0,100000),unit=String(x?.unit||'');
    if(!name||qty==null||!UNITS.has(unit))return null;
    return {from,name,qty,unit,scale:num(x?.scale,0,100)??1};
  }).filter(Boolean);
  const drop=(Array.isArray(r.drop)?r.drop:[]).slice(0,20).map(x=>cs(x,60).toLowerCase()).filter(Boolean);
  return items.length||drop.length?{items,drop}:null;
}
const b64=u=>{let s='';for(const c of u)s+=String.fromCharCode(c);return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')};
const unb=s=>{s=s.replace(/-/g,'+').replace(/_/g,'/');s+='='.repeat((4-s.length%4)%4);return Uint8Array.from(atob(s),c=>c.charCodeAt(0))};
const sha=async s=>b64(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s))));
const rnd=n=>b64(crypto.getRandomValues(new Uint8Array(n)));
const first=(env,sql,...p)=>env.DB.prepare(sql).bind(...p).first();
const run=(env,sql,...p)=>env.DB.prepare(sql).bind(...p).run();
const all=async(env,sql,...p)=>(await env.DB.prepare(sql).bind(...p).all()).results;
async function derivePw(p,salt,iters){
  const k=await crypto.subtle.importKey('raw',enc.encode(p),'PBKDF2',false,['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations:iters},k,256));
}
async function hashPw(p,salt=crypto.getRandomValues(new Uint8Array(16))){
  return PW_ITER+'.'+b64(salt)+'.'+b64(await derivePw(p,salt,PW_ITER));
}
async function checkPw(p,s){
  const a=String(s||'').split('.'),legacy=a.length===2,iters=legacy?PW_LEGACY:+a[0],sb=legacy?a[0]:a[1],hb=legacy?a[1]:a[2];
  if(!(iters>=PW_LEGACY&&iters<=PW_ITER)||!sb||!hb)return {ok:false,needUpgrade:false};
  let salt,h;try{salt=unb(sb);h=b64(unb(hb))}catch{return {ok:false,needUpgrade:false}}
  const x=b64(await derivePw(p,salt,iters));
  let d=x.length^h.length;for(let i=0;i<x.length&&i<h.length;i++)d|=x.charCodeAt(i)^h.charCodeAt(i);
  // Upgrade only when the current cost is higher than the stored one; re-hashing at the same cost doubles CPU for no gain.
  return {ok:d===0,needUpgrade:iters<PW_ITER};
}
const pwBad=(p,u)=>p.length<8||p.length>128||WEAK.has(p.toLowerCase())||p.toLowerCase()===String(u).toLowerCase();
const PWMSG='Choose a stronger password: at least 8 characters and not a common one.';
const hk=(env,u)=>crypto.subtle.importKey('raw',enc.encode(env.TOKEN_SECRET),{name:'HMAC',hash:'SHA-256'},false,u);
const sign=async(env,s)=>b64(new Uint8Array(await crypto.subtle.sign('HMAC',await hk(env,['sign']),enc.encode(s))));
const pack=async(env,o)=>{const p=b64(enc.encode(JSON.stringify(o)));return p+'.'+await sign(env,p)};
async function unpack(env,t){
  const [p,s]=String(t||'').split('.');if(!p||!s)return null;
  try{
    if(!await crypto.subtle.verify('HMAC',await hk(env,['verify']),unb(s),enc.encode(p)))return null;
    const o=JSON.parse(dec.decode(unb(p)));return o.e>Date.now()?o:null;
  }catch{return null}
}
const once=async(env,t)=>(await run(env,'INSERT OR IGNORE INTO rl(k,n,w) VALUES(?,1,?)','ch:'+await sha(t),Math.floor(Date.now()/6e4)+10)).meta.changes===1;
async function limit(c,kind,id=ipOf(c.req)){
  const {env}=c,[bn,max]=LIM[kind],k=kind+':'+id,w=Math.floor(Date.now()/6e4);let ok=true;
  if(env[bn])ok=(await env[bn].limit({key:k})).success;
  else if(kind==='auth'){const r=await first(env,'INSERT INTO rl(k,n,w) VALUES(?,1,?) ON CONFLICT(k) DO UPDATE SET n=CASE WHEN w<excluded.w THEN 1 ELSE n+1 END,w=excluded.w RETURNING n',k,w);ok=r.n<=max}
  else{
    let e=MEM.get(k);if(!e||e.w<w){MEM.delete(k);e={n:0,w};MEM.set(k,e)}
    ok=(++e.n)<=max;
    if(MEM.size>2000){for(const [kk,v] of MEM)if(v.w<w)MEM.delete(kk);while(MEM.size>2000)MEM.delete(MEM.keys().next().value)}
  }
  if(!ok)throw new E('Too many requests. Wait a minute and try again.',429);
}
async function newSession(env,uid){
  const t=rnd(32),h=await sha(t);
  await env.DB.batch([
    env.DB.prepare('INSERT INTO sessions(h,user_id,exp) VALUES(?,?,?)').bind(h,uid,Date.now()+SESS),
    env.DB.prepare('DELETE FROM sessions WHERE user_id=?1 AND h NOT IN (SELECT h FROM sessions WHERE user_id=?1 ORDER BY exp DESC LIMIT ?2)').bind(uid,MAXS)]);
  return t;
}
async function who(c){
  const {env,req}=c,ck=ckOf(req),hdr=(req.headers.get('Authorization')||'').slice(7).trim(),t=ck||hdr;
  if(!t||!/^[A-Za-z0-9_-]{20,128}$/.test(t))throw new E('Sign in first.',401);
  const h=await sha(t),n=Date.now(),cached=SC.get(h);
  if(cached&&cached.t>n){await limit(c,'api',cached.u.id);return cached.u}
  const r=await first(env,'SELECT s.user_id id,u.username name,s.exp FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.h=?',h);
  if(!r||r.exp<n)throw new E('Sign in first.',401);
  if(r.exp-n<SESS/2)await run(env,'UPDATE sessions SET exp=? WHERE h=?',n+SESS,h);
  if((!ck&&hdr)||r.exp-n<SESS/2)c.setSession(t); // migrate legacy bearer sessions and slide the cookie
  if(SC.size>500)SC.clear();
  const u={id:r.id,name:r.name,h};SC.set(h,{u,t:n+6e4});
  await limit(c,'api',u.id);
  return u;
}
const INS="INSERT INTO sync_rows(user_id,t,id,u,del,data,st,dev) SELECT ?1,json_extract(value,'$.t'),json_extract(value,'$.id'),json_extract(value,'$.u'),json_extract(value,'$.d'),json_extract(value,'$.v'),?2+key,?3 FROM json_each(?4) WHERE true ON CONFLICT(user_id,t,id) DO UPDATE SET u=excluded.u,del=excluded.del,data=excluded.data,st=excluded.st,dev=excluded.dev WHERE excluded.u>sync_rows.u OR (excluded.u=sync_rows.u AND COALESCE(excluded.data,'')>COALESCE(sync_rows.data,''))";
const H={};
H['/referral/flag']=async c=>({on:referralOn(c.env)});
H['/referral/status']=async c=>{if(!referralOn(c.env))throw new E('Not found',404);const u=await who(c);return referralStatus(c.env,u.id)};
H['/referral/rotate']=async c=>{if(!referralOn(c.env))throw new E('Not found',404);const u=await who(c);await limit(c,'write',u.id);return referralRotate(c.env,u.id)};
H['/referral/code']=async c=>referralLookup(c.env,c.b.code,c.b.device,ipOf(c.req));
H['/referral/share']=async c=>referralShare(c.env,c.b.id);
H['/auth/available']=async()=>({free:null}); // no DB lookup: prevents username enumeration
H['/auth/signup']=async c=>{
  const {env,b}=c;await limit(c,'auth');
  const u=String(b.u||'').trim(),p=String(b.p||'');
  if(!NAME.test(u))throw new E('Usernames use 3–20 letters, numbers or underscores.');
  await limit(c,'auth','u:'+u.toLowerCase());
  if(pwBad(p,u))throw new E(PWMSG);
  if(!b.age13)throw new E('You must be 13 or older to create an account.');
  if(!b.agree)throw new E('Agree to the Terms, Privacy Policy and Cookie Policy to create an account.');
  await referralSignupGate(env,b.invite,b.device,ipOf(c.req));
  const id=crypto.randomUUID(),n=Date.now();
  try{await run(env,'INSERT INTO users(id,username,uk,pw,created,last_open,consent,terms_v) VALUES(?,?,?,?,?,?,?,?)',id,u,u.toLowerCase(),await hashPw(p),n,n,n,cs(b.v,40))}
  catch(e){if(/UNIQUE/i.test(String(e.message)))throw new E('That username is taken. Try another.',409);throw e}
  try{await referralAfterSignup(env,{id,username:u,uk:u.toLowerCase()},b.invite)}catch(e){console.error('referral signup',e)}
  c.setSession(await newSession(env,id));
  return {username:u};
};
H['/auth/signin']=async c=>{
  const {env,b}=c,u=String(b.u||'').trim().toLowerCase(),p=String(b.p||'').slice(0,200);
  await limit(c,'auth');
  if(!NAME.test(u)){await hashPw(p);throw new E('Wrong username or password.',401)}
  await limit(c,'auth','u:'+u);
  const r=await first(env,'SELECT id,username,pw FROM users WHERE uk=?',u);
  if(!r){await hashPw(p);throw new E('Wrong username or password.',401)}
  const v=await checkPw(p,r.pw);
  if(!v.ok)throw new E('Wrong username or password.',401);
  if(v.needUpgrade)await run(env,'UPDATE users SET pw=? WHERE id=?',await hashPw(p),r.id);
  c.setSession(await newSession(env,r.id));
  return {username:r.username};
};
H['/auth/signout']=async c=>{const u=await who(c);await run(c.env,'DELETE FROM sessions WHERE h=?',u.h);SC.delete(u.h);c.clearSession();return {ok:1}};
H['/auth/verify']=async c=>{
  const u=await who(c);await limit(c,'auth',u.id);
  const p=String(c.b.p||'').slice(0,200),r=await first(c.env,'SELECT pw FROM users WHERE id=?',u.id);
  const v=r?await checkPw(p,r.pw):{ok:false};
  if(!v.ok)throw new E('Wrong password.',401);
  if(v.needUpgrade)await run(c.env,'UPDATE users SET pw=? WHERE id=?',await hashPw(p),u.id);
  return {ok:1};
};
H['/auth/delete']=async c=>{
  const {env,b}=c;await H['/auth/verify'](c);const u=await who(c),id=u.id,st=[];
  try{await referralDeleteUser(env,id)}catch{}
  if(b.shared){
    st.push(env.DB.prepare('DELETE FROM recipe_ings WHERE recipe_id IN (SELECT id FROM recipes_public WHERE created_by=? AND uses=0)').bind(id));
    st.push(env.DB.prepare('DELETE FROM recipes_public WHERE created_by=? AND uses=0').bind(id));
  }
  st.push(env.DB.prepare('UPDATE recipes_public SET created_by=NULL WHERE created_by=?').bind(id));
  // Hand over or remove the user's family, then clean rows that referenced this user.
  const handled=new Set(),fam=await first(env,'SELECT family_id,role FROM family_members WHERE user_id=?',id);
  if(fam){
    handled.add(fam.family_id);
    st.push(env.DB.prepare('DELETE FROM family_members WHERE user_id=?').bind(id));
    const next=await first(env,'SELECT user_id FROM family_members WHERE family_id=? AND user_id!=? ORDER BY joined LIMIT 1',fam.family_id,id);
    if(!next)st.push(env.DB.prepare('DELETE FROM family_invites WHERE family_id=?').bind(fam.family_id),env.DB.prepare('DELETE FROM sync_rows WHERE user_id=?').bind(fam.family_id),env.DB.prepare('DELETE FROM families WHERE id=?').bind(fam.family_id));
    else if(fam.role==='owner')st.push(env.DB.prepare('UPDATE family_members SET role=? WHERE family_id=? AND user_id=?').bind('owner',fam.family_id,next.user_id),env.DB.prepare('UPDATE families SET owner_id=? WHERE id=?').bind(next.user_id,fam.family_id));
  }
  for(const f of await all(env,'SELECT id FROM families WHERE owner_id=?',id)){
    if(handled.has(f.id))continue;
    const next=await first(env,'SELECT user_id FROM family_members WHERE family_id=? AND user_id!=? ORDER BY joined LIMIT 1',f.id,id);
    if(next)st.push(env.DB.prepare('UPDATE families SET owner_id=? WHERE id=?').bind(next.user_id,f.id));
    else st.push(env.DB.prepare('DELETE FROM family_invites WHERE family_id=?').bind(f.id),env.DB.prepare('DELETE FROM sync_rows WHERE user_id=?').bind(f.id),env.DB.prepare('DELETE FROM families WHERE id=?').bind(f.id));
  }
  st.push(env.DB.prepare('DELETE FROM family_invites WHERE from_user=? OR to_user=?').bind(id,id));
  st.push(env.DB.prepare('DELETE FROM shared_inbox WHERE from_user=? OR to_user=?').bind(id,id));
  st.push(env.DB.prepare("DELETE FROM unit_profiles WHERE substr(name_key,1,length(?)+1)=?||':'").bind(id,id));
  for(const t of ['sync_rows','sessions','passkeys','push_subs','push_state','corr_votes'])st.push(env.DB.prepare(`DELETE FROM ${t} WHERE user_id=?`).bind(id));
  await run(env,'CREATE TABLE IF NOT EXISTS recipe_uses(recipe_id TEXT NOT NULL, user_id TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(recipe_id, user_id))');
  st.push(env.DB.prepare('DELETE FROM recipe_uses WHERE user_id=?').bind(id));
  st.push(env.DB.prepare('DELETE FROM users WHERE id=?').bind(id));
  await env.DB.batch(st);SC.clear();c.clearSession();return {ok:1};
};
H['/touch']=async c=>{const u=await who(c);await run(c.env,'UPDATE users SET last_open=? WHERE id=?',Date.now(),u.id);try{await referralAfterTouch(c.env,u.id)}catch(e){console.error('referral touch',e)}return {ok:1}};
H['/sync']=async c=>{
  const {env,b}=c,u=await who(c),dev=cs(b.dev,40),cap=Date.now()+864e5,since=Math.max(0,Math.min(cap*1000,+b.since||0));
  if(!dev)throw new E('Bad request');
  const uniq=new Map();
  for(const r of Array.isArray(b.rows)?b.rows.slice(0,500):[]){
    if(!r||!TBL.has(r.t)||r.id==null||String(r.id).length>60)continue;
    if(r.t==='settings'&&BADKEY.has(String(r.id)))continue;
    const d=r.d?1:0;
    if(!d&&(!r.v||typeof r.v!=='object'||JSON.stringify(r.v).length>ROW))continue;
    const row={t:r.t,id:String(r.id),u:Math.min(cap,Math.max(0,Math.floor(+r.u)||0)),d,v:d?null:r.v};
    uniq.set(row.t+'\u0000'+row.id,row);
  }
  const rows=[...uniq.values()];
  if(rows.length)await limit(c,'write',u.id);
  const fam=await first(env,'SELECT family_id FROM family_members WHERE user_id=?',u.id);
  const fid=fam?.family_id||null;
  if(rows.length){
    const preU=[],preF=[];
    for(const r of rows)(fid&&SHARED_TBL.has(r.t)?preF:preU).push(r);
    const q=fid?await first(env,'SELECT COUNT(*) n FROM sync_rows WHERE user_id=?1 OR user_id=?2',u.id,fid):await first(env,'SELECT COUNT(*) n FROM sync_rows WHERE user_id=?',u.id);
    // Only rows whose (table, id) is not stored yet add to the quota, so updates and deletions still work at the limit.
    const fresh=async(uid,list)=>{
      if(!list.length)return 0;
      const r=await first(env,"SELECT COUNT(*) n FROM json_each(?1) j WHERE NOT EXISTS (SELECT 1 FROM sync_rows s WHERE s.user_id=?2 AND s.t=json_extract(j.value,'$.t') AND s.id=json_extract(j.value,'$.id'))",JSON.stringify(list),uid);
      return r?.n||0;
    };
    const add=await fresh(u.id,preU)+(fid?await fresh(fid,preF):0);
    if((q?.n||0)+add>QUOTA)throw new E('Storage limit reached. Remove some old items.',413);
  }
  const userRows=[],famRows=[];
  for(const r of rows)(fid&&SHARED_TBL.has(r.t)?famRows:userRows).push(r);
  const selU=env.DB.prepare('SELECT t,id,u,del d,data v,st FROM sync_rows WHERE user_id=?1 AND st>?2 AND dev!=?3 ORDER BY st LIMIT 501').bind(u.id,since,dev);
  const selF=fid?env.DB.prepare('SELECT t,id,u,del d,data v,st FROM sync_rows WHERE user_id=?1 AND st>?2 AND dev!=?3 ORDER BY st LIMIT 501').bind(fid,since,dev):null;
  const stmts=[],ts=Date.now()*1000;
  if(userRows.length)stmts.push(env.DB.prepare(INS).bind(u.id,ts,dev,JSON.stringify(userRows)));
  const uIdx=stmts.length;stmts.push(selU);
  let fIdx=-1;
  if(fid){
    if(famRows.length)stmts.push(env.DB.prepare(INS).bind(fid,ts,dev,JSON.stringify(famRows)));
    fIdx=stmts.length;stmts.push(selF);
  }
  const res=await env.DB.batch(stmts);
  try{await referralAfterSync(env,u.id)}catch(e){console.error('referral sync',e)}
  let out=res[uIdx].results||[];
  if(fIdx>=0)out=out.concat(res[fIdx].results||[]);
  out.sort((a,b)=>a.st-b.st);
  const more=out.length>500;if(more)out.length=500;
  return {rows:out,more,cursor:out.length?out[out.length-1].st:since};
};
H['/shared/counts']=async c=>{const u=await who(c);const r=await first(c.env,'SELECT COUNT(*) total,COALESCE(SUM(uses=0),0) unused FROM recipes_public WHERE created_by=?',u.id);return {total:r.total||0,unused:r.unused||0}};
H['/recipes/share']=async c=>{
  const {env,b}=c,u=await who(c);await limit(c,'write',u.id);
  const name=cs(b.name,80),key=keyOf(name),ing=(Array.isArray(b.ingredients)?b.ingredients:[]).slice(0,60).map(cleanIng).filter(Boolean);
  if(!name||!key||ing.length<2)return {ok:0};
  const ij=JSON.stringify(ing);if(ij.length>40000)return {ok:0};
  const ex=await first(env,'SELECT id FROM recipes_public WHERE created_by=? AND name_key=?',u.id,key);
  if(ex)return {ok:1,id:ex.id};
  const id=crypto.randomUUID(),url=/^https?:\/\//i.test(String(b.url||''))?cs(b.url,500).replace(/\s/g,''):null;
  await env.DB.batch([
    env.DB.prepare('INSERT INTO recipes_public(id,name,name_key,ingredients,servings,source_url,steps,created_by,created) VALUES(?,?,?,?,?,?,?,?,?)').bind(id,name,key,ij,Math.max(1,Math.min(100,Math.round(+b.servings)||1)),url,JSON.stringify((Array.isArray(b.steps)?b.steps:[]).slice(0,60).map(s=>cs(s,1000)).filter(Boolean)),u.id,Date.now()),
    env.DB.prepare("INSERT OR IGNORE INTO recipe_ings(name,recipe_id) SELECT DISTINCT lower(trim(json_extract(value,'$.name'))),?1 FROM json_each(?2) WHERE json_extract(value,'$.name') IS NOT NULL").bind(id,ij)]);
  return {ok:1,id};
};
H['/recipes/get']=async c=>{
  const id=String(c.b.id||'').slice(0,60);if(!id)return {r:null};
  const r=await first(c.env,'SELECT id,name,ingredients,servings,source_url,steps FROM recipes_public WHERE id=?',id);
  if(!r)return {r:null};
  let ing=[],st=[];try{ing=outIng(JSON.parse(r.ingredients))}catch{}try{st=outSteps(JSON.parse(r.steps||'[]'))}catch{}
  return {r:{id:r.id,name:r.name,servings:r.servings,ingredients:ing,sourceUrl:r.source_url||'',steps:st}};
};
H['/recipes/find']=async c=>{
  await who(c);
  const name=cs(c.b.name,80),raw=String(c.b.key||'').slice(0,100),key=name?keyOf(name):(/^[a-z0-9 ]{1,100}$/.test(raw)?raw:'');
  if(!key)return {r:null};
  for(const r of await all(c.env,'SELECT id,name,ingredients,servings,steps FROM recipes_public WHERE name_key=? ORDER BY uses DESC, created ASC LIMIT 5',key)){
    let ing=[];try{ing=outIng(JSON.parse(r.ingredients))}catch{}
    if(ing.length>=3){let st=[];try{st=outSteps(JSON.parse(r.steps||'[]'))}catch{}return {r:{id:r.id,name:r.name,servings:r.servings,ingredients:ing,steps:st}}}
  }
  return {r:null};
};
H['/recipes/use']=async c=>{
  const u=await who(c);await limit(c,'write',u.id);
  const id=String(c.b.id||'').slice(0,60);if(!id)return {ok:1};
  if(!await first(c.env,'SELECT 1 x FROM recipes_public WHERE id=?',id))return {ok:1};
  await run(c.env,'CREATE TABLE IF NOT EXISTS recipe_uses(recipe_id TEXT NOT NULL, user_id TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(recipe_id, user_id))');
  const ins=await run(c.env,'INSERT OR IGNORE INTO recipe_uses(recipe_id,user_id,created) VALUES(?,?,?)',id,u.id,Date.now());
  if(ins.meta.changes===1)await run(c.env,'UPDATE recipes_public SET uses=uses+1 WHERE id=?',id);
  return {ok:1};
};
H['/inbox/send']=async c=>{
  const {env,b}=c,u=await who(c);await limit(c,'write',u.id);
  const to=String(b.to||'').trim().toLowerCase();
  if(!NAME.test(to))throw new E('Enter a valid username.');
  const target=await first(env,'SELECT id,username FROM users WHERE uk=?',to);
  if(!target)return {ok:1}; // no username-existence oracle
  if(target.id===u.id)throw new E('You can’t send a recipe to yourself.');
  const sent=await first(env,'SELECT COUNT(*) n FROM shared_inbox WHERE from_user=? AND created>?',u.id,Date.now()-864e5);
  if((sent?.n||0)>=20)throw new E('Daily sharing limit reached (20 recipes/day). Try again tomorrow.',429);
  const name=cs(b.name,80),ing=(Array.isArray(b.ingredients)?b.ingredients:[]).slice(0,60).map(i=>{const unit=String(i?.unit||'');return {name:cs(i?.name,60),qty:num(i?.qty,0,100000)||0,unit:UNITS.has(unit)?unit:'g'}}).filter(i=>i.name);
  if(!name||!ing.length)throw new E('Recipe needs a name and at least one ingredient.');
  const st=(Array.isArray(b.steps)?b.steps:[]).slice(0,60).map(s=>cs(s,1000)).filter(Boolean);
  const url=/^https?:\/\//i.test(String(b.sourceUrl||''))?cs(b.sourceUrl,500).replace(/\s/g,''):null;
  const id=crypto.randomUUID();
  await run(env,'INSERT INTO shared_inbox(id,from_user,from_name,to_user,name,servings,ingredients,steps,source_url,created) VALUES(?,?,?,?,?,?,?,?,?,?)',id,u.id,u.name,target.id,name,Math.max(1,Math.min(100,Math.round(+b.servings)||1)),JSON.stringify(ing),JSON.stringify(st),url,Date.now());
  return {ok:1};
};
H['/inbox/list']=async c=>{
  const u=await who(c);
  const rs=await all(c.env,'SELECT id,from_name,name,servings,ingredients,steps,source_url,created FROM shared_inbox WHERE to_user=? ORDER BY created DESC LIMIT 50',u.id);
  return {items:rs.map(r=>{let ing=[],st=[];try{ing=outIng(JSON.parse(r.ingredients))}catch{}try{st=outSteps(JSON.parse(r.steps||'[]'))}catch{}return {id:r.id,from:r.from_name,name:r.name,servings:r.servings,ingredients:ing,steps:st,sourceUrl:r.source_url||'',created:r.created}})};
};
H['/inbox/delete']=async c=>{
  const u=await who(c),id=String(c.b.id||'').slice(0,60);if(!id)throw new E('Bad request');
  await run(c.env,'DELETE FROM shared_inbox WHERE id=? AND to_user=?',id,u.id);return {ok:1};
};
H['/family/status']=async c=>{
  const {env}=c,u=await who(c);
  const m=await first(env,'SELECT f.id,f.name,f.owner_id,fm.role FROM family_members fm JOIN families f ON f.id=fm.family_id WHERE fm.user_id=?',u.id);
  const members=m?await all(env,'SELECT u.id,u.username,fm.role,fm.joined FROM family_members fm JOIN users u ON u.id=fm.user_id WHERE fm.family_id=? ORDER BY fm.joined',m.id):[];
  const invites=await all(env,'SELECT id,family_id,family_name,from_name,created FROM family_invites WHERE to_user=? ORDER BY created DESC LIMIT 20',u.id);
  return {family:m?{id:m.id,name:m.name,role:m.role}:null,members,invites};
};
H['/family/create']=async c=>{
  const {env,b}=c,u=await who(c);await limit(c,'write',u.id);
  const ex=await first(env,'SELECT family_id FROM family_members WHERE user_id=?',u.id);
  if(ex)throw new E('Leave your current family before creating a new one.');
  const name=cs(b.name,60);if(!name)throw new E('Give your family a name.');
  const id=crypto.randomUUID(),n=Date.now();
  await env.DB.batch([
    env.DB.prepare('INSERT INTO families(id,name,owner_id,created) VALUES(?,?,?,?)').bind(id,name,u.id,n),
    env.DB.prepare('INSERT INTO family_members(family_id,user_id,role,joined) VALUES(?,?,?,?)').bind(id,u.id,'owner',n)]);
  return {ok:1,id,name};
};
H['/family/invite']=async c=>{
  const {env,b}=c,u=await who(c);await limit(c,'write',u.id);
  const m=await first(env,'SELECT f.id,f.name,fm.role FROM family_members fm JOIN families f ON f.id=fm.family_id WHERE fm.user_id=?',u.id);
  if(!m)throw new E('Create or join a family first.');
  if(m.role!=='owner')throw new E('Only the family owner can invite people.',403);
  const sent=await first(env,'SELECT COUNT(*) n FROM family_invites WHERE from_user=? AND created>?',u.id,Date.now()-864e5);
  if((sent?.n||0)>=20)throw new E('Daily invite limit reached (20 invites/day). Try again tomorrow.',429);
  const to=String(b.to||'').trim().toLowerCase();if(!NAME.test(to))throw new E('Enter a valid username.');
  const target=await first(env,'SELECT id,username FROM users WHERE uk=?',to);
  if(!target)return {ok:1}; // no username-existence oracle
  if(target.id===u.id)throw new E('You’re already in this family.');
  if(await first(env,'SELECT 1 x FROM family_members WHERE family_id=? AND user_id=?',m.id,target.id))throw new E('They’re already in your family.');
  if(await first(env,'SELECT 1 x FROM family_invites WHERE family_id=? AND to_user=?',m.id,target.id))throw new E('Invite already sent.');
  const id=crypto.randomUUID();
  await run(env,'INSERT INTO family_invites(id,family_id,family_name,from_user,from_name,to_user,created) VALUES(?,?,?,?,?,?,?)',id,m.id,m.name,u.id,u.name,target.id,Date.now());
  return {ok:1};
};
H['/family/respond']=async c=>{
  const {env,b}=c,u=await who(c);await limit(c,'write',u.id);
  const id=String(c.b.id||'').slice(0,60),inv=await first(env,'SELECT * FROM family_invites WHERE id=? AND to_user=?',id,u.id);
  if(!inv)throw new E('Invite not found.',404);
  if(!b.accept){await run(env,'DELETE FROM family_invites WHERE id=?',id);return {ok:1,accepted:false}}
  if(await first(env,'SELECT 1 x FROM family_members WHERE user_id=?',u.id))throw new E('Leave your current family before accepting another invite.');
  await env.DB.batch([
    env.DB.prepare('INSERT OR IGNORE INTO family_members(family_id,user_id,role,joined) VALUES(?,?,?,?)').bind(inv.family_id,u.id,'member',Date.now()),
    env.DB.prepare('DELETE FROM family_invites WHERE id=?').bind(id)]);
  return {ok:1,accepted:true,familyId:inv.family_id};
};
H['/family/leave']=async c=>{
  const {env}=c,u=await who(c);await limit(c,'write',u.id);
  const m=await first(env,'SELECT family_id,role FROM family_members WHERE user_id=?',u.id);
  if(!m)return {ok:1};
  await run(env,'DELETE FROM family_members WHERE family_id=? AND user_id=?',m.family_id,u.id);
  const next=await first(env,'SELECT user_id FROM family_members WHERE family_id=? ORDER BY joined LIMIT 1',m.family_id);
  if(!next)await env.DB.batch([env.DB.prepare('DELETE FROM family_invites WHERE family_id=?').bind(m.family_id),env.DB.prepare('DELETE FROM sync_rows WHERE user_id=?').bind(m.family_id),env.DB.prepare('DELETE FROM families WHERE id=?').bind(m.family_id)]);
  else if(m.role==='owner')await env.DB.batch([env.DB.prepare('UPDATE family_members SET role=? WHERE family_id=? AND user_id=?').bind('owner',m.family_id,next.user_id),env.DB.prepare('UPDATE families SET owner_id=? WHERE id=?').bind(next.user_id,m.family_id)]);
  return {ok:1};
};
H['/ingredient/known']=async c=>{
  await who(c);const n=(Array.isArray(c.b.names)?c.b.names:[]).slice(0,4).map(x=>String(x).slice(0,80));if(!n.length)return {known:false};
  return {known:!!await first(c.env,`SELECT 1 x FROM recipe_ings WHERE name IN (${n.map(()=>'?').join(',')}) LIMIT 1`,...n)};
};
H['/corrections/put']=async c=>{
  const u=await who(c);await limit(c,'write',u.id);
  const line=cs(c.b.line,200).toLowerCase(),r=cleanCorr(c.b.result);
  if(!line||!r)return {ok:0};
  const res=JSON.stringify(r);
  await run(c.env,'INSERT OR IGNORE INTO corr_votes(line_key,rh,user_id,result) VALUES(?,?,?,?)',line,await sha(res),u.id,res);return {ok:1};
};
H['/corrections/get']=async c=>{
  const u=await who(c),k=(Array.isArray(c.b.keys)?c.b.keys:[]).slice(0,60).map(x=>String(x).slice(0,200));if(!k.length)return {map:{}};
  // Only the caller's own corrections are returned (no cross-user poisoning or Sybil voting).
  const rs=await all(c.env,`SELECT line_key,result FROM corr_votes WHERE user_id=? AND line_key IN (${k.map(()=>'?').join(',')}) ORDER BY rowid DESC`,u.id,...k),map={};
  for(const r of rs)if(!(r.line_key in map)){try{const v=cleanCorr(JSON.parse(r.result));if(v)map[r.line_key]=v}catch{}}
  return {map};
};
H['/profile/get']=async c=>{
  const u=await who(c),k=cs(c.b.key,80);if(!k)return {p:null};
  // Namespaced per user so no one can poison a shared global profile pool.
  const r=await first(c.env,'SELECT pc,d FROM unit_profiles WHERE name_key=?',(u.id+':'+k).slice(0,120));
  return {p:r&&(r.pc||r.d)?r:null};
};
H['/profile/put']=async c=>{
  const u=await who(c);await limit(c,'write',u.id);
  const k=cs(c.b.key,80),pk=(u.id+':'+k).slice(0,120),pc=+c.b.pc>0&&+c.b.pc<5000?+c.b.pc:null,d=+c.b.d>0&&+c.b.d<20?+c.b.d:null;
  if(k&&(pc||d))await run(c.env,'INSERT INTO unit_profiles(name_key,pc,d) VALUES(?,?,?) ON CONFLICT(name_key) DO UPDATE SET pc=COALESCE(excluded.pc,unit_profiles.pc),d=COALESCE(excluded.d,unit_profiles.d)',pk,pc,d);
  return {ok:1};
};
H['/push/save']=async c=>{
  const u=await who(c);await limit(c,'write',u.id);
  const s=c.b.sub,ep=pushEndpoint(s);if(!ep)throw new E('Bad request');
  const j=JSON.stringify(s);if(j.length>4000)throw new E('Bad request');
  const ex=await first(c.env,'SELECT user_id FROM push_subs WHERE endpoint=?',ep);
  if(ex&&ex.user_id!==u.id)throw new E('Bad request');
  if(!ex){const n=await first(c.env,'SELECT COUNT(*) n FROM push_subs WHERE user_id=?',u.id);if((n?.n||0)>=5)throw new E('Too many devices. Remove one first.')}
  await run(c.env,'INSERT INTO push_subs(endpoint,user_id,sub,tz) VALUES(?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET user_id=excluded.user_id,sub=excluded.sub,tz=excluded.tz WHERE push_subs.user_id=excluded.user_id',ep,u.id,j,c.b.tz?cs(c.b.tz,60):null);
  return {ok:1};
};
H['/push/delete']=async c=>{const u=await who(c);await run(c.env,'DELETE FROM push_subs WHERE endpoint=? AND user_id=?',String(c.b.endpoint||'').slice(0,600),u.id);return {ok:1}};
H['/passkey']=async c=>{
  const {env,b}=c,o=originOf(c.req);
  let rpID='';try{const u=new URL(o);if(u.protocol==='https:'||u.hostname==='localhost')rpID=u.hostname}catch{}
  if(!rpID)throw new E('Origin not allowed',403);
  const a=b.a,tj=x=>{try{return JSON.parse(x||'[]')}catch{return[]}};
  if(a==='status'){const u=await who(c);return {list:(await all(env,'SELECT credential_id,label,created FROM passkeys WHERE user_id=? ORDER BY created',u.id)).map(r=>({id:r.credential_id,label:r.label||'Passkey',at:r.created}))}}
  if(a==='remove'){const u=await who(c);if(!b.id)throw new E('Bad request');await run(env,'DELETE FROM passkeys WHERE user_id=? AND credential_id=?',u.id,String(b.id));return {ok:1}}
  if(a==='reg-options'){
    const u=await who(c);await limit(c,'write',u.id);
    const ex=await all(env,'SELECT credential_id,transports FROM passkeys WHERE user_id=?',u.id);
    if(ex.length>=10)throw new E('You already have 10 passkeys. Remove one first.');
    const op=await generateRegistrationOptions({rpName:'Prepd',rpID,userName:u.name,userID:enc.encode(u.id),attestationType:'none',excludeCredentials:ex.map(x=>({id:x.credential_id,transports:tj(x.transports)})),authenticatorSelection:{residentKey:'required',userVerification:'required'}});
    return {options:op,token:await pack(env,{c:op.challenge,e:Date.now()+3e5,p:'reg',u:u.id})};
  }
  if(a==='reg-verify'){
    const u=await who(c),t=await unpack(env,b.token);
    if(!t||t.p!=='reg'||t.u!==u.id||!await once(env,b.token))throw new E('That took too long. Try again.');
    let v;try{v=await verifyRegistrationResponse({response:b.response,expectedChallenge:t.c,expectedOrigin:o,expectedRPID:rpID,requireUserVerification:true})}catch{throw new E('Couldn’t verify the passkey.')}
    if(!v.verified)throw new E('Couldn’t verify the passkey.');
    const k=v.registrationInfo.credential;
    await run(env,'INSERT INTO passkeys(credential_id,user_id,username,label,public_key,counter,transports,created) VALUES(?,?,?,?,?,?,?,?)',k.id,u.id,u.name.toLowerCase(),cs(b.label,40)||null,b64(k.publicKey),k.counter||0,JSON.stringify(k.transports||b.response?.response?.transports||[]),Date.now());
    return {ok:1};
  }
  if(a==='login-options'){
    // Discoverable credentials only: do not reveal whether a username has passkeys or their credential IDs.
    await limit(c,'auth');
    const op=await generateAuthenticationOptions({rpID,userVerification:'required'});
    return {options:op,token:await pack(env,{c:op.challenge,e:Date.now()+3e5,p:'login'})};
  }
  if(a==='login-verify'||a==='auth-verify'){
    await limit(c,'auth');const t=await unpack(env,b.token),pw=String(b.password||''),n=String(b.username||'').trim().toLowerCase(),reset=a==='auth-verify';
    if(!t||t.p!==(reset?'auth':'login')||(reset&&(t.u!==n||t.h!==await sign(env,'pw'+pw)||pwBad(pw,n)))||!await once(env,b.token))throw new E('That took too long. Try again.');
    const id=String(b.response?.id||''),row=await first(env,reset?'SELECT * FROM passkeys WHERE credential_id=? AND username=?':'SELECT * FROM passkeys WHERE credential_id=?',...(reset?[id,n]:[id]));
    if(!row)throw new E(reset?'That passkey doesn’t match this account.':'No account has that passkey.');
    let v;try{v=await verifyAuthenticationResponse({response:b.response,expectedChallenge:t.c,expectedOrigin:o,expectedRPID:rpID,requireUserVerification:true,credential:{id:row.credential_id,publicKey:unb(row.public_key),counter:row.counter||0,transports:tj(row.transports)}})}catch{throw new E('Passkey check failed.')}
    if(!v.verified)throw new E('Passkey check failed.');
    await run(env,'UPDATE passkeys SET counter=? WHERE credential_id=?',v.authenticationInfo.newCounter||0,row.credential_id);
    if(reset){await env.DB.batch([env.DB.prepare('UPDATE users SET pw=? WHERE id=?').bind(await hashPw(pw),row.user_id),env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(row.user_id)]);SC.clear();c.clearSession();return {ok:1}}
    const u=await first(env,'SELECT id,username FROM users WHERE id=?',row.user_id);
    if(!u)throw new E('Couldn’t sign you in. Use your password.');
    c.setSession(await newSession(env,u.id));
    return {username:u.username};
  }
  if(a==='auth-options'){
    // Password-reset passkey prompt: do not return credential IDs for a username.
    await limit(c,'auth');const n=String(b.username||'').trim().toLowerCase(),pw=String(b.password||'');
    if(!NAME.test(n)||pwBad(pw,n))throw new E(PWMSG);
    const op=await generateAuthenticationOptions({rpID,userVerification:'required'});
    return {options:op,token:await pack(env,{c:op.challenge,e:Date.now()+3e5,p:'auth',u:n,h:await sign(env,'pw'+pw)})};
  }
  throw new E('Bad request');
};
export default{
  async fetch(req,env,ctx){
    const o=req.headers.get('Origin')||'',allowed=originsOf(env),listed=!!o&&allowed.includes(o);
    let ok=listed;
    if(!ok&&!o){
      const fh=(req.headers.get('X-Forwarded-Host')||'').split(',')[0].trim().toLowerCase(),fp=(req.headers.get('X-Forwarded-Proto')||'').toLowerCase();
      ok=!!fh&&fp==='https'&&allowed.some(a=>a.toLowerCase()==='https://'+fh);
    }
    const cors=listed?{'Access-Control-Allow-Origin':o,'Access-Control-Allow-Headers':'Authorization,Content-Type','Access-Control-Allow-Methods':'POST,OPTIONS','Access-Control-Max-Age':'86400',Vary:'Origin'}:{};
    if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{...SEC,...cors}});
    if(req.method!=='POST')return J({error:'POST only'},405,cors);
    const path=new URL(req.url).pathname,h=Object.prototype.hasOwnProperty.call(H,path)?H[path]:null;
    if(!h)return J({error:'Not found'},404,cors);
    if(!ok)return J({error:'Origin not allowed'},403,cors);
    if(!/^application\/json/i.test(req.headers.get('Content-Type')||''))return J({error:'Bad request'},415,cors);
    if((env.TOKEN_SECRET||'').length<32)return J({error:'The server isn’t configured yet.'},500,cors);
    let c;
    try{
      c={env,req,ctx,setSession:t=>{c.cookie=`${COOKIE}=${t}; ${COOKIE_ATTR}`},clearSession:()=>{c.cookie=COOKIE_CLEAR}};
      await limit(c,'api');
      const txt=await req.text();
      if(txt.length>1.5e6)throw new E('Too large',413);
      let b={};try{b=JSON.parse(txt)}catch{}
      c.b=b&&typeof b==='object'&&!Array.isArray(b)?b:{};
      const out=await h(c);
      return J(out,200,{...cors,...(c.cookie?{'Set-Cookie':c.cookie}:{})});
    }catch(e){
      if(!(e instanceof E))console.error(e);
      const s=e instanceof E?e.s:500;
      return J({error:e instanceof E?e.message:'Something went wrong. Please try again.'},s,{...cors,...(c&&c.cookie?{'Set-Cookie':c.cookie}:{}),...(s===429?{'Retry-After':'60'}:{})});
    }
  }
};
