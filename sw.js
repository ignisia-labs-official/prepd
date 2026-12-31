const V='sk-v82',ASSETS=['./','index.html','app.js','shareLinks.js','yearReview.js','yearReviewUi.js','yearReviewText.js','shareCard.js','dataPort.js','cookNow.js','grocerySections.js','costEstimate.js','feedback.js','inviteNudge.js','inviteRewards.js','receiptParser.js','db.js','engine.js','ingredient-engine.js','ingredientParser.js','sources.js','quality.js','steps.js','timers.js','corrections.js','habits.js','foodcheck.js','push.js','reminders.mjs','config.js','cloud.js','referral.js','vendor/dexie.js','units.js','inventoryEngine.js','shelf.js','saver.js','icons.js','passkey.js','menu.js','ui.js','turnstile-ui.js','help.js','legal.js','recipeFinder.js','diet.js','sanitize.js','i18n.js','combo.js','translate.js','translate-worker.js','boot.js','lang/en.json','lang/zh.json','lang/hi.json','lang/es.json','lang/ar.json','lang/fr.json','manifest.webmanifest','icon.svg','icon-192.png','icon-512.png','apple-touch-icon.png','favicon.ico'];
const ASSET_PATHS=new Set(ASSETS.filter(a=>a!=='./').map(a=>'/'+a));
const ICON_RE=/^\/icons\/[a-z0-9-]+\.svg$/,VENDOR_RE=/^\/vendor\/(?!.*\.\.)[A-Za-z0-9._/-]+\.(?:js|mjs)$/;
const safeUrl=raw=>{try{const u=new URL(String(raw||'./#grocery'),self.location.origin);return u.origin===self.location.origin?u.pathname+u.search+u.hash:null}catch{return null}};
const cleanRes=res=>{try{const h=new Headers(res.headers);h.delete('content-encoding');h.delete('content-length');return new Response(res.body,{status:res.status,statusText:res.statusText,headers:h})}catch{return res}};
// Landing pages (all six languages) and 404 are never cached and never stored as the app shell.
const LANDING_RE=/^\/(?:(?:es|hi|zh|ar|fr)\/)?landing(?:\/|$)/,isLanding=p=>LANDING_RE.test(String(p||''))||p==='/404.html';
const putIn=async(key,res)=>{try{const k=new URL(typeof key==='string'?key:key.url,self.location.origin);if(isLanding(k.pathname))return res}catch{}if(res&&res.ok&&res.type==='basic'){let copy;try{copy=cleanRes(res.clone())}catch{return res}try{const c=await caches.open(V);await c.put(key,copy)}catch{}}return res};
const fromCache=async req=>{try{const hit=await caches.match(req);return hit?cleanRes(hit):null}catch{return null}};
self.addEventListener('install',e=>{
  e.waitUntil(caches.open(V).then(c=>Promise.all(ASSETS.map(a=>fetch(a,{cache:'reload'}).then(r=>r.ok?c.put(a,cleanRes(r)):0).catch(()=>{}))))); 
  self.skipWaiting();
});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))));self.clients.claim()});
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const u=new URL(r.url);if(u.origin!==location.origin)return;
  if(isLanding(u.pathname))return;
  if(u.pathname.startsWith('/api/')||u.pathname.startsWith('/cloud/')||u.pathname.startsWith('/_vercel/'))return;
  if(u.pathname==='/config.js'){
    e.respondWith((async()=>{try{const res=await fetch(r);if(res&&res.ok)await putIn(r,res);if(res)return res}catch{}const hit=await fromCache(r);return hit||Response.error()})());return;
  }
  if(r.mode==='navigate'){
    e.respondWith((async()=>{
      try{const res=await fetch(r);if(res&&res.ok&&/text\/html/i.test(res.headers.get('content-type')||''))await putIn('index.html',res);if(res)return res}catch{}
      try{const hit=await (await caches.open(V)).match('index.html')||await caches.match('index.html');if(hit)return cleanRes(hit)}catch{}
      return Response.error();
    })());return;
  }
  if(!ASSET_PATHS.has(u.pathname)&&!ICON_RE.test(u.pathname)&&!VENDOR_RE.test(u.pathname))return;
  // App assets: try the network first, then fall back to the cached copy.
  e.respondWith((async()=>{
    try{const res=await fetch(r);if(res&&res.ok){await putIn(r,res);return res}const hit=await fromCache(r);return hit||res||Response.error()}catch{const hit=await fromCache(r);return hit||Response.error()}
  })());
});
self.addEventListener('periodicsync',e=>{if(e.tag==='shortage-check')e.waitUntil(self.clients.matchAll().then(cs=>cs.forEach(c=>c.postMessage('check-shortages'))))});
self.addEventListener('push',e=>{
  let d={};try{d=e.data.json()}catch{d={body:e.data?e.data.text():''}}
  const url=safeUrl(d?.url)||'./#grocery';
  e.waitUntil(self.registration.showNotification(String(d?.title||'Prepd').slice(0,120),{body:String(d?.body||'').slice(0,500),icon:'/icon-192.png',badge:'/icon-192.png',tag:String(d?.tag||'prepd').slice(0,60),data:{url}}));
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  const url=safeUrl(e.notification.data&&e.notification.data.url)||'./#grocery';
  const isLandingWin=w=>{try{return isLanding(new URL(w.url).pathname)}catch{return false}};
  e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{
    // Never focus the marketing landing page from a notification. Open the app if no app window exists.
    const c=cs.find(w=>!isLandingWin(w));if(!c)return clients.openWindow(url);
    c.postMessage({go:url});return c.focus();
  }));
});
