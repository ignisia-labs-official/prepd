const crypto=require('crypto');
const hits=new Map();
module.exports=async(req,res)=>{
  if(req.method!=='POST')return res.status(405).json({error:'POST only'});
  const SB=process.env.SUPABASE_URL,KEY=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!SB||!KEY)return res.status(501).json({error:'Passkeys aren’t set up on the server yet.'});
  const ip=(req.headers['x-forwarded-for']||'').split(',')[0]||'x',now=Date.now();
  const h=(hits.get(ip)||[]).filter(t=>now-t<6e4);
  if(h.length>=20)return res.status(429).json({error:'Too many attempts. Wait a minute and try again.'});
  h.push(now);hits.set(ip,h);
  const b=req.body||{},host=req.headers['x-forwarded-host']||req.headers.host||'',rpID=host.split(':')[0],origin=(rpID==='localhost'?'http://':'https://')+host;
  const HK=crypto.createHash('sha256').update('prepd-passkey'+KEY).digest();
  const sign=s=>crypto.createHmac('sha256',HK).update(s).digest('base64url');
  const pack=o=>{const p=Buffer.from(JSON.stringify(o)).toString('base64url');return p+'.'+sign(p)};
  const unpack=t=>{
    const [p,s]=String(t||'').split('.');if(!p||!s)return null;
    const a=Buffer.from(sign(p)),c=Buffer.from(s);
    if(a.length!==c.length||!crypto.timingSafeEqual(a,c))return null;
    try{const o=JSON.parse(Buffer.from(p,'base64url').toString());return o.e>Date.now()?o:null}catch{return null}
  };
  const H={apikey:KEY,'Content-Type':'application/json',...(KEY.startsWith('eyJ')?{Authorization:'Bearer '+KEY}:{})};
  const rest=async(path,o={})=>{
    const r=await fetch(`${SB}/rest/v1/${path}`,{...o,headers:{...H,...(o.headers||{})}});
    if(!r.ok)throw new Error('db '+r.status);
    const t=await r.text();return t?JSON.parse(t):null;
  };
  const me=async()=>{
    const t=String(req.headers.authorization||'').replace(/^Bearer /,'');if(!t||!b.pk)return null;
    const r=await fetch(`${SB}/auth/v1/user`,{headers:{apikey:String(b.pk),Authorization:'Bearer '+t}});
    if(!r.ok)return null;const u=await r.json();
    return {id:u.id,name:String(u.user_metadata?.username||String(u.email).split('@')[0]).toLowerCase()};
  };
  const pwh=p=>crypto.createHmac('sha256',HK).update('pw'+p).digest('base64url');
  try{
    const sw=await import('@simplewebauthn/server'),enc=encodeURIComponent;
    if(b.a==='status'){
      const u=await me();if(!u)return res.status(401).json({error:'Sign in first.'});
      const rows=await rest(`passkeys?select=credential_id,label,created_at&user_id=eq.${u.id}&order=created_at.asc`);
      return res.status(200).json({list:rows.map(r=>({id:r.credential_id,label:r.label||'Passkey',at:r.created_at}))});
    }
    if(b.a==='remove'){
      const u=await me();if(!u)return res.status(401).json({error:'Sign in first.'});
      if(!b.id)return res.status(400).json({error:'Bad request'});
      await rest(`passkeys?user_id=eq.${u.id}&credential_id=eq.${enc(String(b.id))}`,{method:'DELETE'});
      return res.status(200).json({ok:true});
    }
    if(b.a==='reg-options'){
      const u=await me();if(!u)return res.status(401).json({error:'Sign in first.'});
      const ex=await rest(`passkeys?select=credential_id,transports&user_id=eq.${u.id}`);
      if(ex.length>=10)return res.status(400).json({error:'You already have 10 passkeys. Remove one first.'});
      const o=await sw.generateRegistrationOptions({rpName:'Prepd',rpID,userName:u.name,userID:new TextEncoder().encode(u.id),attestationType:'none',
        excludeCredentials:ex.map(c=>({id:c.credential_id,transports:c.transports||undefined})),
        authenticatorSelection:{residentKey:'preferred',userVerification:'required'}});
      return res.status(200).json({options:o,token:pack({c:o.challenge,e:Date.now()+3e5,p:'reg',u:u.id})});
    }
    if(b.a==='reg-verify'){
      const u=await me(),t=unpack(b.token);
      if(!u||!t||t.p!=='reg'||t.u!==u.id)return res.status(400).json({error:'That took too long. Try again.'});
      const v=await sw.verifyRegistrationResponse({response:b.response,expectedChallenge:t.c,expectedOrigin:origin,expectedRPID:rpID,requireUserVerification:true});
      if(!v.verified)return res.status(400).json({error:'Couldn’t verify the passkey.'});
      const c=v.registrationInfo.credential;
      await rest('passkeys',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({credential_id:c.id,user_id:u.id,username:u.name,label:String(b.label||'').replace(/[<>]/g,'').slice(0,40)||null,public_key:Buffer.from(c.publicKey).toString('base64'),counter:c.counter||0,transports:c.transports||b.response?.response?.transports||[]})});
      return res.status(200).json({ok:true});
    }
    if(b.a==='login-options'){
      const n=String(b.username||'').trim().toLowerCase();let allow;
      if(/^[a-z0-9_]{3,20}$/.test(n)){
        const rows=await rest(`passkeys?select=credential_id,transports&username=eq.${enc(n)}`);
        if(rows.length)allow=rows.map(c=>({id:c.credential_id,transports:c.transports||undefined}));
      }
      const o=await sw.generateAuthenticationOptions({rpID,userVerification:'required',...(allow?{allowCredentials:allow}:{})});
      return res.status(200).json({options:o,token:pack({c:o.challenge,e:Date.now()+3e5,p:'login'})});
    }
    if(b.a==='login-verify'){
      const t=unpack(b.token);
      if(!t||t.p!=='login')return res.status(400).json({error:'That took too long. Try again.'});
      const rows=await rest(`passkeys?select=*&credential_id=eq.${enc(String(b.response?.id||''))}`);
      const row=rows[0];if(!row)return res.status(400).json({error:'No account has that passkey.'});
      const v=await sw.verifyAuthenticationResponse({response:b.response,expectedChallenge:t.c,expectedOrigin:origin,expectedRPID:rpID,requireUserVerification:true,
        credential:{id:row.credential_id,publicKey:new Uint8Array(Buffer.from(row.public_key,'base64')),counter:Number(row.counter)||0,transports:row.transports||undefined}});
      if(!v.verified)return res.status(400).json({error:'Passkey check failed.'});
      await rest(`passkeys?credential_id=eq.${enc(row.credential_id)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({counter:v.authenticationInfo.newCounter})});
      const ur=await fetch(`${SB}/auth/v1/admin/users/${row.user_id}`,{headers:H});
      const u=ur.ok?await ur.json():null;
      if(!u?.email)return res.status(502).json({error:'Couldn’t sign you in. Use your password.'});
      const gl=await fetch(`${SB}/auth/v1/admin/generate_link`,{method:'POST',headers:H,body:JSON.stringify({type:'magiclink',email:u.email})});
      const g=gl.ok?await gl.json():null,hash=g?.hashed_token||g?.properties?.hashed_token;
      if(!hash)return res.status(502).json({error:'Couldn’t sign you in. Use your password.'});
      return res.status(200).json({hash});
    }
    const name=String(b.username||'').trim().toLowerCase();
    if(b.a==='auth-options'){
      if(!/^[a-z0-9_]{3,20}$/.test(name)||String(b.password||'').length<8)return res.status(400).json({error:'Enter your username and a new password with at least 8 characters.'});
      const rows=await rest(`passkeys?select=credential_id,transports&username=eq.${enc(name)}`);
      if(!rows.length)return res.status(404).json({error:'No passkey is set up for that username.'});
      const o=await sw.generateAuthenticationOptions({rpID,userVerification:'required',allowCredentials:rows.map(c=>({id:c.credential_id,transports:c.transports||undefined}))});
      return res.status(200).json({options:o,token:pack({c:o.challenge,e:Date.now()+3e5,p:'auth',u:name,h:pwh(String(b.password))})});
    }
    if(b.a==='auth-verify'){
      const t=unpack(b.token),pw=String(b.password||'');
      if(!t||t.p!=='auth'||t.u!==name||t.h!==pwh(pw)||pw.length<8)return res.status(400).json({error:'That took too long. Try again.'});
      const rows=await rest(`passkeys?select=*&credential_id=eq.${enc(String(b.response?.id||''))}&username=eq.${enc(name)}`);
      const row=rows[0];if(!row)return res.status(400).json({error:'That passkey doesn’t match this account.'});
      const v=await sw.verifyAuthenticationResponse({response:b.response,expectedChallenge:t.c,expectedOrigin:origin,expectedRPID:rpID,requireUserVerification:true,
        credential:{id:row.credential_id,publicKey:new Uint8Array(Buffer.from(row.public_key,'base64')),counter:Number(row.counter)||0,transports:row.transports||undefined}});
      if(!v.verified)return res.status(400).json({error:'Passkey check failed.'});
      await rest(`passkeys?credential_id=eq.${enc(row.credential_id)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({counter:v.authenticationInfo.newCounter})});
      const r=await fetch(`${SB}/auth/v1/admin/users/${row.user_id}`,{method:'PUT',headers:H,body:JSON.stringify({password:pw})});
      if(!r.ok)return res.status(502).json({error:'Couldn’t change the password.'});
      return res.status(200).json({ok:true});
    }
    return res.status(400).json({error:'Bad request'});
  }catch(e){return res.status(400).json({error:'Passkey check failed. Please try again.'})}
};
