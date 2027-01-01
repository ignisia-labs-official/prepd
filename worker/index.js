import {generateRegistrationOptions,verifyRegistrationResponse,generateAuthenticationOptions,verifyAuthenticationResponse} from '@simplewebauthn/server';
import {E} from './errors.js';
import {newRecoveryCodes,normalizeRecoveryCode,isValidRecoveryCode} from './recovery.js';
import {referralOn,referralStatus,referralRotate,referralLookup,referralShare,referralSignupGate,referralAfterSignupCode,referralAfterSync,referralAfterTouch,referralDeleteStatements} from './referral.js';
import {gunzipBase64Json} from './sync-gzip.js';
import {feedbackStatus,feedbackSave} from './feedback.js';
import {createJoinCode,listJoinCodes,revokeJoinCode,joinWithCode,purgeFamilyCodes,purgeUserCodes} from './familyInvite.js';
import {proxyBlocked,clientIp,readLimitedText} from './net.js';
const SESS=90*864e5,MAXS=10,QUOTA=20000,ROW=131072,NAME=/^[A-Za-z0-9_]{3,20}$/,TBL=new Set(['pantryItems','recipes','mealPlans','nutritionLogs','groceryList','settings']),SHARED_TBL=new Set(['pantryItems','groceryList','mealPlans','recipes']);
// Storage limits: row count, stored bytes per user (own rows plus family rows), and aux rows per user.
const BYTE_QUOTA=16*1024*1024,AUX_CAP=500,MAX_BODY=1.5e6;
const WEAK=new Set(['password','password1','password123','passw0rd','12345678','123456789','1234567890','12345678910','qwertyuiop','qwerty123','qwerty12','iloveyou','11111111','00000000','111111111','abcd1234','abc12345','prepd123','prepd1234','letmein1','letmein123','welcome1','admin123','changeme','football','baseball','sunshine','princess','dragon1','monkey1','login123']);
const UNITS=new Set(['g','kg','oz','lb','ml','l','tsp','tbsp','cup','pcs']);
const BADKEY=new Set(['__proto__','constructor','prototype']);
// Workers rejects PBKDF2 iteration counts above 100000 at derive time; 100000 is the platform maximum and matches legacy hashes.
const PW_ITER=100000,PW_LEGACY=100000;
const COOKIE='prepd_sess',COOKIE_ATTR='Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+Math.floor(SESS/1000),COOKIE_CLEAR=`${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
const PUSH_HOST=/^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com)$/i,PUSH_SUB=/(^|\.)(push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/i;
const LIM={auth:['RL_AUTH',10],api:['RL_API',300],write:['RL_WRITE',30]},MEM=new Map();
const enc=new TextEncoder(),dec=new TextDecoder();
const SEC={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Strict-Transport-Security':'max-age=63072000','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"};
const J=(o,s=200,h={})=>new Response(JSON.stringify(o),{status:s,headers:{'Content-Type':'application/json',...SEC,...h}});
const BAD=/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u2028\u2029\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g;
const cs=(s,max=80)=>String(s??'').normalize('NFC').replace(BAD,'').replace(/[<>]/g,'').replace(/\s+/g,' ').trim().slice(0,max);
const num=(v,lo,hi)=>{v=+v;return Number.isFinite(v)?Math.min(hi,Math.max(lo,v)):null};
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
const RC_DDL='CREATE TABLE IF NOT EXISTS recovery_codes(user_id TEXT NOT NULL,code_hash TEXT NOT NULL,created INTEGER NOT NULL,used_at INTEGER,PRIMARY KEY(user_id,code_hash))';
const SE_DDL='CREATE TABLE IF NOT EXISTS signup_events(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id TEXT NOT NULL UNIQUE,created INTEGER NOT NULL,source TEXT,invite_code TEXT,invited INTEGER NOT NULL DEFAULT 0)';
let RC_READY=false,SE_READY=false;
async function ensureRecovery(env){if(RC_READY)return;await run(env,RC_DDL);RC_READY=true}
async function ensureSignups(env){if(SE_READY)return;await run(env,SE_DDL);SE_READY=true}
const rcHash=(env,uid,code)=>sign(env,'rc:'+uid+':'+normalizeRecoveryCode(code));
async function issueRecoveryCodes(env,userId,replace=false){
  await ensureRecovery(env);
  const codes=newRecoveryCodes(),now=Date.now(),stmts=[replace?env.DB.prepare('DELETE FROM recovery_codes WHERE user_id=?').bind(userId):env.DB.prepare('DELETE FROM recovery_codes WHERE user_id=? AND used_at IS NOT NULL').bind(userId)];
  for(const c of codes)stmts.push(env.DB.prepare('INSERT OR IGNORE INTO recovery_codes(user_id,code_hash,created,used_at) VALUES(?,?,?,NULL)').bind(userId,await rcHash(env,userId,c),now));
  await env.DB.batch(stmts);
  return codes;
}
const refSrc=v=>{const s=String(v||'').toLowerCase().replace(/[^a-z0-9_-]/g,'').slice(0,40);return s||''};
async function unpack(env,t){
  const a=String(t||'').split('.');if(a.length!==2||!a[0]||!a[1])return null;
  const [p,s]=a;
  try{
    if(!await crypto.subtle.verify('HMAC',await hk(env,['verify']),unb(s),enc.encode(p)))return null;
    const o=JSON.parse(dec.decode(unb(p)));return o.e>Date.now()?o:null;
  }catch{return null}
}
// The rl table may not exist yet on older databases: create it lazily and retry once if it vanishes.
const RL_DDL='CREATE TABLE IF NOT EXISTS rl(k TEXT PRIMARY KEY,n INTEGER NOT NULL,w INTEGER NOT NULL)';
const RL_READY=new WeakSet();
async function ensureRl(env){
  const db=env&&env.DB;if(!db)return;
  if(RL_READY.has(db))return;
  await run(env,RL_DDL);
  RL_READY.add(db);
}
async function rlExec(env,mode,sql,...p){
  const go=async()=>{await ensureRl(env);const st=env.DB.prepare(sql).bind(...p);return mode==='first'?st.first():st.run()};
  try{return await go()}catch(e){
    if(!/no such table/i.test(String(e&&e.message)))throw e;
    RL_READY.delete(env.DB);
    return go();
  }
}
// Delete rate-limit rows from old windows so attacker-chosen keys cannot grow the table forever.
// A ch: row carries w = minute + 10 and survives at least 15 minutes, past the 5 minute token expiry.
const pruneRl=(env,w)=>rlExec(env,'run','DELETE FROM rl WHERE w<?',w-5).catch(()=>{});
const once=async(env,t)=>{const w=Math.floor(Date.now()/6e4)+10,ins=(await rlExec(env,'run','INSERT OR IGNORE INTO rl(k,n,w) VALUES(?,1,?)','ch:'+await sha(t),w)).meta.changes===1;if(ins)await pruneRl(env,w);return ins};
// Fixed-window limiter. An optional max overrides the default for a bucket; buckets with an
// override always use the rl table or memory so they can be stricter than the RL_* bindings.
async function limit(c,kind,id,max){
  const {env}=c,[bn,def]=LIM[kind],who=id==null?(c.ip||'x'):id,k=kind+':'+who,w=Math.floor(Date.now()/6e4),cap=max||def;let ok=true;
  if(env[bn]&&!max)ok=(await env[bn].limit({key:k})).success;
  else if(kind==='auth'){const r=await rlExec(env,'first','INSERT INTO rl(k,n,w) VALUES(?,1,?) ON CONFLICT(k) DO UPDATE SET n=CASE WHEN w<excluded.w THEN 1 ELSE n+1 END,w=excluded.w RETURNING n',k,w);if(r&&r.n===1)await pruneRl(env,w);ok=(r?.n||0)<=cap}
  else{
    let e=MEM.get(k);if(!e||e.w<w){MEM.delete(k);e={n:0,w};MEM.set(k,e)}
    ok=(++e.n)<=cap;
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
  const h=await sha(t),n=Date.now();
  const r=await first(env,'SELECT s.user_id id,u.username name,s.exp FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.h=?',h);
  if(!r||r.exp<n)throw new E('Sign in first.',401);
  if(r.exp-n<SESS/2)await run(env,'UPDATE sessions SET exp=? WHERE h=?',n+SESS,h);
  if((!ck&&hdr)||r.exp-n<SESS/2)c.setSession(t); // migrate legacy bearer sessions and slide the cookie
  const u={id:r.id,name:r.name,h};
  await limit(c,'api',u.id);
  return u;
}
// Upsert rule: higher client stamp wins; on equal stamps a delete wins over a put, and two
// different payloads at the same stamp pick the same winner on every server (data tie-break).
const INS="INSERT INTO sync_rows(user_id,t,id,u,del,data,st,dev) SELECT ?1,json_extract(value,'$.t'),json_extract(value,'$.id'),json_extract(value,'$.u'),json_extract(value,'$.d'),json_extract(value,'$.v'),?2+key,?3 FROM json_each(?4) WHERE true ON CONFLICT(user_id,t,id) DO UPDATE SET u=excluded.u,del=excluded.del,data=excluded.data,st=excluded.st,dev=excluded.dev WHERE excluded.u>sync_rows.u OR (excluded.u=sync_rows.u AND (excluded.del>sync_rows.del OR (excluded.del=sync_rows.del AND COALESCE(excluded.data,'')>COALESCE(sync_rows.data,''))))";
const H={};
H['/feedback/status']=async c=>{const u=await who(c);return feedbackStatus(c.env,u.id)};
H['/feedback/save']=async c=>{const u=await who(c);await limit(c,'write',u.id);return feedbackSave(c.env,u.id,c.b)};
H['/referral/flag']=async c=>({on:referralOn(c.env)});
H['/referral/status']=async c=>{if(!referralOn(c.env))throw new E('Not found',404);const u=await who(c);return referralStatus(c.env,u.id)};
H['/referral/rotate']=async c=>{if(!referralOn(c.env))throw new E('Not found',404);const u=await who(c);await limit(c,'write',u.id);return referralRotate(c.env,u.id)};
H['/referral/code']=async c=>referralLookup(c.env,c.b.code,c.b.device,c.ip);
H['/referral/share']=async c=>referralShare(c.env,c.b.id,c.ip);
H['/auth/available']=async()=>({free:null}); // no DB lookup: prevents username enumeration
H['/auth/signup']=async c=>{
  const {env,b}=c;await limit(c,'auth');
  const u=String(b.u||'').trim(),p=String(b.p||'');
  if(!NAME.test(u))throw new E('Usernames use 3–20 letters, numbers or underscores.');
  await limit(c,'auth','su:'+u.toLowerCase());
  if(pwBad(p,u))throw new E(PWMSG);
  if(!b.age13)throw new E('You must be 13 or older to create an account.');
  if(!b.agree)throw new E('Agree to the Terms, Privacy Policy and Cookie Policy to create an account.');
  await referralSignupGate(env,b.invite,b.device,c.ip);
  const id=crypto.randomUUID(),n=Date.now();
  try{await run(env,'INSERT INTO users(id,username,uk,pw,created,last_open,consent,terms_v) VALUES(?,?,?,?,?,?,?,?)',id,u,u.toLowerCase(),await hashPw(p),n,n,n,cs(b.v,40))}
  catch(e){if(/UNIQUE/i.test(String(e.message)))throw new E('That username isn’t available. Try another.',409);throw e}
  let invitedCode='';
  try{invitedCode=await referralAfterSignupCode(env,{id,username:u,uk:u.toLowerCase()},b.invite)}catch(e){console.error('referral signup',e)}
  let recoveryCodes=[];
  try{recoveryCodes=await issueRecoveryCodes(env,id)}catch(e){console.error('recovery codes',e)}
  try{
    const invited=!!invitedCode;
    const rawCodes=(Array.isArray(b.invite)?b.invite:[b.invite]).map(x=>String(x??'').trim().toUpperCase()).filter(x=>/^[A-Z0-9]{8}$/.test(x));
    const inv=invitedCode||rawCodes[0]||null;
    await ensureSignups(env);
    await run(env,'INSERT OR IGNORE INTO signup_events(user_id,created,source,invite_code,invited) VALUES(?,?,?,?,?)',id,n,refSrc(b.ref)||(invited?'invite':'direct'),inv,invited?1:0);
  }catch(e){console.error('signup tracking',e)}
  c.setSession(await newSession(env,id));
  return {username:u,recoveryCodes};
};
H['/auth/signin']=async c=>{
  const {env,b}=c,u=String(b.u||'').trim().toLowerCase(),p=String(b.p||'').slice(0,200);
  await limit(c,'auth');
  if(!NAME.test(u)){await hashPw(p);throw new E('Wrong username or password.',401)}
  // The per-username bucket counts failed attempts only, so a correct password is never locked out.
  const r=await first(env,'SELECT id,username,pw FROM users WHERE uk=?',u);
  if(!r){await limit(c,'auth','u:'+u);await hashPw(p);throw new E('Wrong username or password.',401)}
  const v=await checkPw(p,r.pw);
  if(!v.ok){await limit(c,'auth','u:'+u);throw new E('Wrong username or password.',401)}
  if(v.needUpgrade)await run(env,'UPDATE users SET pw=? WHERE id=?',await hashPw(p),r.id);
  c.setSession(await newSession(env,r.id));
  return {username:r.username};
};
H['/auth/signout']=async c=>{const u=await who(c);await run(c.env,'DELETE FROM sessions WHERE h=?',u.h);c.clearSession();return {ok:1}};
H['/auth/verify']=async c=>{
  const u=await who(c);await limit(c,'auth',u.id);
  const p=String(c.b.p||'').slice(0,200),r=await first(c.env,'SELECT pw FROM users WHERE id=?',u.id);
  const v=r?await checkPw(p,r.pw):{ok:false};
  if(!v.ok)throw new E('Wrong password.',401);
  if(v.needUpgrade)await run(c.env,'UPDATE users SET pw=? WHERE id=?',await hashPw(p),u.id);
  return {ok:1};
};
H['/auth/recover']=async c=>{
  const {env,b}=c;await limit(c,'auth');
  const u=String(b.u||'').trim().toLowerCase(),code=normalizeRecoveryCode(b.code),p=String(b.p||'').slice(0,200);
  // Stricter per-username bucket (5 per minute) counts failed attempts only, so a valid recovery code is never locked out.
  const fail=async()=>{await limit(c,'auth','r:'+u,5);throw new E('That username or recovery code is wrong.',401)};
  if(!NAME.test(u)){await hashPw(p);throw new E('That username or recovery code is wrong.',401)}
  if(!isValidRecoveryCode(code)){await hashPw(p);await fail()}
  // Validate the new password before looking up the username so a weak-password 400 cannot reveal account existence.
  if(pwBad(p,u))throw new E(PWMSG);
  const r=await first(env,'SELECT id FROM users WHERE uk=?',u);
  if(!r){await hashPw(p);await fail()}
  await ensureRecovery(env);
  const h=await rcHash(env,r.id,code),t=Date.now(),nh=await hashPw(p);
  const claim=await run(env,'UPDATE recovery_codes SET used_at=? WHERE user_id=? AND code_hash=? AND used_at IS NULL',t,r.id,h);
  if((claim?.meta?.changes||0)!==1)await fail();
  try{
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET pw=? WHERE id=?').bind(nh,r.id),
      env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(r.id),
      env.DB.prepare('DELETE FROM passkeys WHERE user_id=?').bind(r.id)]);
  }catch(e){
    try{await run(env,'UPDATE recovery_codes SET used_at=NULL WHERE user_id=? AND code_hash=? AND used_at=?',r.id,h,t)}catch{}
    throw e;
  }
  c.clearSession();
  return {ok:1};
};
H['/auth/recovery-new']=async c=>{
  const {env}=c;await H['/auth/verify'](c);const u=await who(c);await limit(c,'write',u.id);await limit(c,'auth','rn:'+u.id,5);
  return {ok:1,codes:await issueRecoveryCodes(env,u.id,true)};
};
H['/auth/delete']=async c=>{
  const {env}=c;await H['/auth/verify'](c);const u=await who(c),id=u.id,uk=String(u.name||'').toLowerCase(),st=[];
  try{await ensureRecovery(env);await ensureSignups(env)}catch{}
  const tables=new Set((await all(env,"SELECT name FROM sqlite_master WHERE type='table'")).map(r=>r.name));
  const hasInv=tables.has('family_invites'),handled=new Set();
  // Every data delete goes into the final batch, so a failed batch leaves the account intact.
  if(tables.has('referral_events')&&tables.has('referral_attachments')&&tables.has('referral_codes'))st.push(...referralDeleteStatements(env,id));
  if(tables.has('recipe_ings')&&tables.has('recipes_public'))st.push(env.DB.prepare('DELETE FROM recipe_ings WHERE recipe_id IN (SELECT id FROM recipes_public WHERE created_by=?)').bind(id));
  if(tables.has('recipes_public'))st.push(env.DB.prepare('DELETE FROM recipes_public WHERE created_by=?').bind(id));
  if(tables.has('shared_inbox'))st.push(env.DB.prepare('DELETE FROM shared_inbox WHERE from_user=? OR to_user=?').bind(id,id));
  // Hand over or remove each family in guarded SQL, then clean rows that referenced this user.
  // Ownership only moves when this user is still the owner, and a family is removed only when no member remains.
  const hand=fid=>{
    if(handled.has(fid))return;handled.add(fid);
    st.push(env.DB.prepare('DELETE FROM family_members WHERE user_id=? AND family_id=?').bind(id,fid));
    st.push(env.DB.prepare('UPDATE families SET owner_id=COALESCE((SELECT user_id FROM family_members WHERE family_id=?1 AND user_id!=?2 ORDER BY joined, user_id LIMIT 1),owner_id) WHERE id=?1 AND owner_id=?2').bind(fid,id));
    st.push(env.DB.prepare("UPDATE family_members SET role='owner' WHERE family_id=?1 AND user_id=(SELECT owner_id FROM families WHERE id=?1) AND role!='owner'").bind(fid));
    st.push(env.DB.prepare("UPDATE family_members SET role='member' WHERE family_id=?1 AND role='owner' AND user_id!=(SELECT owner_id FROM families WHERE id=?1)").bind(fid));
    st.push(env.DB.prepare('DELETE FROM sync_rows WHERE user_id=?1 AND NOT EXISTS (SELECT 1 FROM family_members WHERE family_id=?1)').bind(fid));
    if(hasInv)st.push(env.DB.prepare('DELETE FROM family_invites WHERE family_id=?1 AND NOT EXISTS (SELECT 1 FROM family_members WHERE family_id=?1)').bind(fid));
    st.push(env.DB.prepare('DELETE FROM families WHERE id=?1 AND NOT EXISTS (SELECT 1 FROM family_members WHERE family_id=?1)').bind(fid));
  };
  const fam=await first(env,'SELECT family_id FROM family_members WHERE user_id=?',id);
  if(fam)hand(fam.family_id);
  for(const f of await all(env,'SELECT id FROM families WHERE owner_id=?',id))hand(f.id);
  st.push(env.DB.prepare('DELETE FROM family_members WHERE user_id=?').bind(id));
  if(hasInv)st.push(env.DB.prepare('DELETE FROM family_invites WHERE from_user=? OR to_user=?').bind(id,id));
  st.push(env.DB.prepare("DELETE FROM unit_profiles WHERE name_key>=?1||':' AND name_key<?1||';'").bind(id));
  for(const t of ['sync_rows','sessions','passkeys','push_subs','push_state','corr_votes'])st.push(env.DB.prepare(`DELETE FROM ${t} WHERE user_id=?`).bind(id));
  if(!tables.has('recipe_uses'))await run(env,'CREATE TABLE IF NOT EXISTS recipe_uses(recipe_id TEXT NOT NULL, user_id TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(recipe_id, user_id))');
  st.push(env.DB.prepare('DELETE FROM recipe_uses WHERE user_id=?').bind(id));
  if(tables.has('recovery_codes'))st.push(env.DB.prepare('DELETE FROM recovery_codes WHERE user_id=?').bind(id));
  if(tables.has('signup_events'))st.push(env.DB.prepare('DELETE FROM signup_events WHERE user_id=?').bind(id));
  if(tables.has('user_feedback'))st.push(env.DB.prepare('DELETE FROM user_feedback WHERE user_id=?').bind(id));
  // Rate-limit rows can hold the deleted username (and the user id) in their keys; remove them too.
  if(tables.has('rl')){
    const rk=['auth:su:'+uk,'auth:u:'+uk,'auth:r:'+uk,'auth:pkr:'+uk,'auth:'+id,'auth:rn:'+id,'auth:pkreg:'+id];
    for(const p of await all(env,'SELECT credential_id FROM passkeys WHERE user_id=?',id))rk.push('auth:pkv:'+await sha(p.credential_id));
    st.push(env.DB.prepare(`DELETE FROM rl WHERE k IN (${rk.map(()=>'?').join(',')})`).bind(...rk));
  }
  st.push(env.DB.prepare('DELETE FROM users WHERE id=?').bind(id));
  await env.DB.batch(st);c.clearSession();
  try{await purgeUserCodes(env,id)}catch{}
  for(const fid of handled){try{await purgeFamilyCodes(env,fid)}catch{}}
  return {ok:1};
};
H['/touch']=async c=>{const u=await who(c);await run(c.env,'UPDATE users SET last_open=? WHERE id=?',Date.now(),u.id);try{await referralAfterTouch(c.env,u.id)}catch(e){console.error('referral touch',e)}return {ok:1}};
H['/sync']=async c=>{
  const {env,b}=c,u=await who(c),dev=cs(b.dev,40),cap=Date.now()+864e5,since=Math.max(0,Math.min(cap*1000,+b.since||0));
  if(!dev)throw new E('Bad request');
  const uniq=new Map();
  if(Array.isArray(b.rows)&&b.rows.length>500)throw new E('Too many rows in one sync request.',413);
  for(const r of Array.isArray(b.rows)?b.rows:[]){
    if(!r||!TBL.has(r.t)||r.id==null||String(r.id).length>60)continue;
    if(r.t==='settings'&&BADKEY.has(String(r.id)))continue;
    const d=r.d?1:0;
    if(!d){
      if(!r.v||typeof r.v!=='object')continue;
      if(JSON.stringify(r.v).length>ROW)throw new E('This item is too large to be backed up.',413);
    }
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
    // Only rows whose (table, id) is not stored yet add to the row quota, so updates and deletions still work at the limit.
    const fresh=async(uid,list)=>{
      if(!list.length)return 0;
      const r=await first(env,"SELECT COUNT(*) n FROM json_each(?1) j WHERE NOT EXISTS (SELECT 1 FROM sync_rows s WHERE s.user_id=?2 AND s.t=json_extract(j.value,'$.t') AND s.id=json_extract(j.value,'$.id'))",JSON.stringify(list),uid);
      return r?.n||0;
    };
    const add=await fresh(u.id,preU)+(fid?await fresh(fid,preF):0);
    if((q?.n||0)+add>QUOTA)throw new E('Storage limit reached. Remove some old items.',413);
    // Byte quota covers the user's own rows plus their family's rows. The delta replaces the
    // stored bytes of updated rows and subtracts bytes freed by deletes, so shrinking writes work at the limit.
    const byteCap=Number(env.SYNC_BYTE_QUOTA)>0?Math.floor(Number(env.SYNC_BYTE_QUOTA)):BYTE_QUOTA;
    const used=await first(env,fid?'SELECT COALESCE(SUM(length(CAST(data AS BLOB))),0) b FROM sync_rows WHERE user_id=?1 OR user_id=?2':'SELECT COALESCE(SUM(length(CAST(data AS BLOB))),0) b FROM sync_rows WHERE user_id=?',...(fid?[u.id,fid]:[u.id]));
    const delta=async(uid,list)=>{
      if(!list.length)return 0;
      const r=await first(env,`SELECT COALESCE(SUM(CASE WHEN s.id IS NULL THEN 0 ELSE length(CAST(s.data AS BLOB)) END),0) old_b,
        COALESCE(SUM(CASE WHEN json_extract(j.value,'$.d')=1 OR json_extract(j.value,'$.v') IS NULL THEN 0 ELSE length(CAST(json_extract(j.value,'$.v') AS BLOB)) END),0) new_b
        FROM json_each(?1) j
        LEFT JOIN sync_rows s ON s.user_id=?2 AND s.t=json_extract(j.value,'$.t') AND s.id=json_extract(j.value,'$.id')`,JSON.stringify(list),uid);
      return (r?.new_b||0)-(r?.old_b||0);
    };
    const dBytes=(await delta(u.id,preU))+(fid?await delta(fid,preF):0);
    if((used?.b||0)+dBytes>byteCap)throw new E('Storage limit reached. Remove some old items.',413);
  }
  const userRows=[],famRows=[];
  for(const r of rows)(fid&&SHARED_TBL.has(r.t)?famRows:userRows).push(r);
  const selU=env.DB.prepare('SELECT t,id,u,del d,data v,st FROM sync_rows WHERE user_id=?1 AND st>?2 AND (dev IS NULL OR dev!=?3) ORDER BY st LIMIT 501').bind(u.id,since,dev);
  const selF=fid?env.DB.prepare('SELECT t,id,u,del d,data v,st FROM sync_rows WHERE user_id=?1 AND st>?2 AND (dev IS NULL OR dev!=?3) ORDER BY st LIMIT 501').bind(fid,since,dev):null;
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
H['/family/status']=async c=>{
  const {env}=c,u=await who(c);
  const m=await first(env,'SELECT f.id,f.name,f.owner_id,fm.role FROM family_members fm JOIN families f ON f.id=fm.family_id WHERE fm.user_id=?',u.id);
  const members=m?await all(env,'SELECT u.id,u.username,fm.role,fm.joined FROM family_members fm JOIN users u ON u.id=fm.user_id WHERE fm.family_id=? ORDER BY fm.joined',m.id):[];
  return {family:m?{id:m.id,name:m.name,role:m.role}:null,members};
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
H['/family/leave']=async c=>{
  const {env}=c,u=await who(c);await limit(c,'write',u.id);
  const m=await first(env,'SELECT family_id,role FROM family_members WHERE user_id=?',u.id);
  if(!m)return {ok:1};
  const fid=m.family_id;
  const hasInv=(await first(env,"SELECT 1 x FROM sqlite_master WHERE type='table' AND name='family_invites'"))!=null;
  // Remove the membership and transfer ownership in one guarded batch. The owner changes only
  // if this user is still the owner, and the next owner is the earliest remaining member at that moment.
  await env.DB.batch([
    env.DB.prepare('DELETE FROM family_members WHERE family_id=? AND user_id=?').bind(fid,u.id),
    env.DB.prepare('UPDATE families SET owner_id=COALESCE((SELECT user_id FROM family_members WHERE family_id=?1 ORDER BY joined, user_id LIMIT 1),owner_id) WHERE id=?1 AND owner_id=?2').bind(fid,u.id),
    env.DB.prepare("UPDATE family_members SET role='owner' WHERE family_id=?1 AND user_id=(SELECT owner_id FROM families WHERE id=?1) AND role!='owner'").bind(fid),
    env.DB.prepare("UPDATE family_members SET role='member' WHERE family_id=?1 AND role='owner' AND user_id!=(SELECT owner_id FROM families WHERE id=?1)").bind(fid)
  ]);
  const fam=await first(env,'SELECT owner_id FROM families WHERE id=?',fid);
  if(fam){
    const cnt=await first(env,'SELECT COUNT(*) n FROM family_members WHERE family_id=?',fid);
    if(!cnt?.n){
      // Last member left: move shared rows back to the leaving account, then remove the family.
      const dead=[
        env.DB.prepare('DELETE FROM family_members WHERE family_id=?').bind(fid),
        env.DB.prepare("INSERT INTO sync_rows(user_id,t,id,u,del,data,st,dev) SELECT ?1,t,id,u,del,data,st,dev FROM sync_rows WHERE user_id=?2 ON CONFLICT(user_id,t,id) DO UPDATE SET u=excluded.u,del=excluded.del,data=excluded.data,st=excluded.st,dev=excluded.dev WHERE excluded.u>sync_rows.u OR (excluded.u=sync_rows.u AND (excluded.del>sync_rows.del OR (excluded.del=sync_rows.del AND COALESCE(excluded.data,'')>COALESCE(sync_rows.data,''))))").bind(u.id,fid),
        env.DB.prepare('DELETE FROM sync_rows WHERE user_id=?').bind(fid),
        env.DB.prepare('DELETE FROM families WHERE id=?').bind(fid)
      ];
      if(hasInv)dead.splice(3,0,env.DB.prepare('DELETE FROM family_invites WHERE family_id=?').bind(fid));
      await env.DB.batch(dead);
      try{await purgeFamilyCodes(env,fid)}catch{}
    }else{
      // Repair an ownership pointer that a concurrent leave left on a non-member.
      const ok=await first(env,'SELECT 1 x FROM family_members WHERE family_id=? AND user_id=?',fid,fam.owner_id);
      if(!ok){
        const next=await first(env,'SELECT user_id FROM family_members WHERE family_id=? ORDER BY joined, user_id LIMIT 1',fid);
        if(next)await env.DB.batch([
          env.DB.prepare('UPDATE families SET owner_id=? WHERE id=?').bind(next.user_id,fid),
          env.DB.prepare("UPDATE family_members SET role='owner' WHERE family_id=? AND user_id=?").bind(fid,next.user_id),
          env.DB.prepare("UPDATE family_members SET role='member' WHERE family_id=? AND role='owner' AND user_id!=?").bind(fid,next.user_id)
        ]);
      }
    }
  }
  try{await purgeUserCodes(env,u.id)}catch{}
  return {ok:1};
};
H['/family/code/create']=async c=>{const {env}=c,u=await who(c);await limit(c,'write',u.id);return createJoinCode(env,u)};
H['/family/code/list']=async c=>{const {env}=c,u=await who(c);return listJoinCodes(env,u)};
H['/family/code/revoke']=async c=>{const {env,b}=c,u=await who(c);await limit(c,'write',u.id);return revokeJoinCode(env,u,b.code)};
H['/family/code/join']=async c=>{const {env,b}=c,u=await who(c);await limit(c,'write',u.id);return joinWithCode(env,u,b.code)};
H['/corrections/put']=async c=>{
  const u=await who(c);await limit(c,'write',u.id);
  const line=cs(c.b.line,200).toLowerCase(),r=cleanCorr(c.b.result);
  if(!line||!r)return {ok:0};
  const res=JSON.stringify(r),rh=await sha(res);
  const ex=await first(c.env,'SELECT 1 x FROM corr_votes WHERE line_key=? AND rh=? AND user_id=?',line,rh,u.id);
  if(!ex){const n=await first(c.env,'SELECT COUNT(*) n FROM corr_votes WHERE user_id=?',u.id);if((n?.n||0)>=AUX_CAP)throw new E('Too many saved corrections. Remove some first.',413)}
  await run(c.env,'INSERT OR IGNORE INTO corr_votes(line_key,rh,user_id,result) VALUES(?,?,?,?)',line,rh,u.id,res);return {ok:1};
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
  if(k&&(pc||d)){
    const ex=await first(c.env,'SELECT 1 x FROM unit_profiles WHERE name_key=?',pk);
    if(!ex){const n=await first(c.env,"SELECT COUNT(*) n FROM unit_profiles WHERE name_key>=?1||':' AND name_key<?1||';'",u.id);if((n?.n||0)>=AUX_CAP)throw new E('Too many saved unit entries. Remove some first.',413)}
    await run(c.env,'INSERT INTO unit_profiles(name_key,pc,d) VALUES(?,?,?) ON CONFLICT(name_key) DO UPDATE SET pc=COALESCE(excluded.pc,unit_profiles.pc),d=COALESCE(excluded.d,unit_profiles.d)',pk,pc,d);
  }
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
    const u=await who(c);await limit(c,'write',u.id);await limit(c,'auth','pkreg:'+u.id,5);
    // Adding a passkey requires the current account password again.
    const pw=String(b.password||'').slice(0,200),ur=await first(env,'SELECT pw FROM users WHERE id=?',u.id);
    const pv=ur?await checkPw(pw,ur.pw):{ok:false};
    if(!pv.ok)throw new E('That password isn’t right.',403);
    const ex=await all(env,'SELECT credential_id,transports FROM passkeys WHERE user_id=?',u.id);
    if(ex.length>=10)throw new E('You already have 10 passkeys. Remove one first.');
    const op=await generateRegistrationOptions({rpName:'Prepd',rpID,userName:u.name,userID:enc.encode(u.id),attestationType:'none',excludeCredentials:ex.map(x=>({id:x.credential_id,transports:tj(x.transports)})),authenticatorSelection:{residentKey:'required',userVerification:'required'}});
    return {options:op,token:await pack(env,{c:op.challenge,e:Date.now()+3e5,p:'reg',u:u.id})};
  }
  if(a==='reg-verify'){
    const u=await who(c);await limit(c,'write',u.id);await limit(c,'auth','pkreg:'+u.id,5);
    const pw=String(b.password||'').slice(0,200),ur=await first(env,'SELECT pw FROM users WHERE id=?',u.id);
    const pv=ur?await checkPw(pw,ur.pw):{ok:false};
    if(!pv.ok)throw new E('That password isn’t right.',403);
    const t=await unpack(env,b.token);
    if(!t||t.p!=='reg'||t.u!==u.id)throw new E('That took too long. Try again.');
    // Re-check the cap and duplicates at verification time too, since options may be stale.
    const cnt=await first(env,'SELECT COUNT(*) n FROM passkeys WHERE user_id=?',u.id);
    if((cnt?.n||0)>=10)throw new E('You already have 10 passkeys. Remove one first.');
    const cid=String(b.response?.id||'');
    if(cid&&await first(env,'SELECT 1 x FROM passkeys WHERE credential_id=?',cid))throw new E('This passkey is already set up.',409);
    if(!await once(env,b.token))throw new E('That took too long. Try again.');
    let v;try{v=await verifyRegistrationResponse({response:b.response,expectedChallenge:t.c,expectedOrigin:o,expectedRPID:rpID,requireUserVerification:true})}catch{throw new E('Couldn’t verify the passkey.')}
    if(!v.verified)throw new E('Couldn’t verify the passkey.');
    const k=v.registrationInfo.credential;
    try{
      await run(env,'INSERT INTO passkeys(credential_id,user_id,username,label,public_key,counter,transports,created) VALUES(?,?,?,?,?,?,?,?)',k.id,u.id,u.name.toLowerCase(),cs(b.label,40)||null,b64(k.publicKey),k.counter||0,JSON.stringify(k.transports||b.response?.response?.transports||[]),Date.now());
    }catch(e){if(/unique|constraint|primary key/i.test(String(e&&e.message)))throw new E('This passkey is already set up.',409);throw e}
    return {ok:1};
  }
  if(a==='login-options'){
    // Discoverable credentials only: do not reveal whether a username has passkeys or their credential IDs.
    await limit(c,'auth');
    const op=await generateAuthenticationOptions({rpID,userVerification:'required'});
    return {options:op,token:await pack(env,{c:op.challenge,e:Date.now()+3e5,p:'login'})};
  }
  if(a==='login-verify'||a==='auth-verify'){
    await limit(c,'auth');const t=await unpack(env,b.token),pw=String(b.password||''),n=String(b.username||'').trim().toLowerCase(),reset=a==='auth-verify',id=String(b.response?.id||'');
    // Stricter buckets count failed attempts only, so an attacker cannot lock a valid passkey or reset out.
    const failed=async()=>{if(reset&&NAME.test(n))await limit(c,'auth','pkr:'+n,5);if(id)await limit(c,'auth','pkv:'+await sha(id),8)};
    if(!t||t.p!==(reset?'auth':'login')||(reset&&(t.u!==n||t.h!==await sign(env,'pw'+pw)||pwBad(pw,n)))||!await once(env,b.token)){await failed();throw new E('That took too long. Try again.')}
    const row=await first(env,reset?'SELECT * FROM passkeys WHERE credential_id=? AND username=?':'SELECT * FROM passkeys WHERE credential_id=?',...(reset?[id,n]:[id]));
    if(!row){await failed();throw new E(reset?'That passkey doesn’t match this account.':'No account has that passkey.')}
    let v;try{v=await verifyAuthenticationResponse({response:b.response,expectedChallenge:t.c,expectedOrigin:o,expectedRPID:rpID,requireUserVerification:true,credential:{id:row.credential_id,publicKey:unb(row.public_key),counter:row.counter||0,transports:tj(row.transports)}})}catch{await failed();throw new E('Passkey check failed.')}
    if(!v.verified){await failed();throw new E('Passkey check failed.')}
    await run(env,'UPDATE passkeys SET counter=? WHERE credential_id=?',v.authenticationInfo.newCounter||0,row.credential_id);
    if(reset){await ensureRecovery(env);await env.DB.batch([env.DB.prepare('UPDATE users SET pw=? WHERE id=?').bind(await hashPw(pw),row.user_id),env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(row.user_id),env.DB.prepare('DELETE FROM recovery_codes WHERE user_id=?').bind(row.user_id)]);c.clearSession();return {ok:1}}
    const u=await first(env,'SELECT id,username FROM users WHERE id=?',row.user_id);
    if(!u)throw new E('Couldn’t sign you in. Use your password.');
    c.setSession(await newSession(env,u.id));
    return {username:u.username};
  }
  if(a==='auth-options'){
    // Password-reset passkey prompt: do not return credential IDs for a username.
    const n=String(b.username||'').trim().toLowerCase(),pw=String(b.password||'');
    await limit(c,'auth');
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
    if(await proxyBlocked(req,env))return J({error:'Forbidden'},403,cors);
    let c;
    try{
      c={env,req,ctx,ip:await clientIp(req,env),setSession:t=>{c.cookie=`${COOKIE}=${t}; ${COOKIE_ATTR}`},clearSession:()=>{c.cookie=COOKIE_CLEAR}};
      await limit(c,'api');
      // Reject oversized bodies before buffering them.
      if(Number(req.headers.get('Content-Length'))>MAX_BODY)throw new E('Too large',413);
      const txt=await readLimitedText(req,MAX_BODY);
      let b={};try{b=JSON.parse(txt)}catch{}
      if(path==='/sync'&&b&&typeof b==='object'&&!Array.isArray(b)&&typeof b.__sync_gz==='string'){
        try{b=await gunzipBase64Json(b.__sync_gz);}
        catch(e){throw e&&e.s?new E(e.message,e.s):new E('Invalid compressed request.',400)}
      }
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
