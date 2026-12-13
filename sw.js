const V='sk-v47',ASSETS=['./','index.html','app.js','db.js','engine.js','ingredient-engine.js','ingredientParser.js','sources.js','quality.js','steps.js','timers.js','corrections.js','habits.js','foodcheck.js','push.js','reminders.mjs','config.js','cloud.js','units.js','inventoryEngine.js','shelf.js','saver.js','icons.js','passkey.js','menu.js','help.js','legal.js','recipeFinder.js','diet.js','sanitize.js','i18n.js','combo.js','translate.js','translate-worker.js','voice.js','tts-worker.js','preppy.js','intent-engine.js','intent-fuzzy.js','intent-metrics.js','intent-lang-en.js','intent-lang-es.js','intent-lang-fr.js','intent-lang-de.js','intent-lang-it.js','intent-lang-pt.js','intent-lang-nl.js','intent-lang-ru.js','intent-lang-pl.js','intent-lang-uk.js','intent-lang-zh.js','intent-lang-tr.js','intent-lang-sv.js','intent-lang-cs.js','intent-lang-vi.js','lang/en.json','lang/es.json','lang/fr.json','lang/de.json','lang/it.json','lang/pt.json','lang/nl.json','lang/ru.json','lang/pl.json','lang/uk.json','lang/zh.json','lang/tr.json','lang/sv.json','lang/cs.json','lang/vi.json','manifest.webmanifest','icon.svg','icon-192.png','icon-512.png','apple-touch-icon.png','favicon.ico'];
self.addEventListener('install',e=>{
  e.waitUntil(caches.open(V).then(c=>Promise.all(ASSETS.map(a=>fetch(a,{cache:'reload'}).then(r=>r.ok?c.put(a,r):0).catch(()=>{})))));
  self.skipWaiting();
});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))));self.clients.claim()});
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);
  if(r.method!=='GET'||(u.origin!==location.origin&&u.hostname!=='cdn.jsdelivr.net')||u.pathname.startsWith('/api/')||u.pathname.startsWith('/_vercel/'))return;
  const put=res=>{if(res&&res.ok){const cp=res.clone();caches.open(V).then(c=>c.put(r,cp))}return res};
  if(u.pathname.endsWith('/config.js')){
    e.respondWith(fetch(r).then(put).catch(()=>caches.match(r)));return;
  }
  e.respondWith(caches.match(r,{ignoreSearch:true}).then(hit=>hit||fetch(r).then(put).catch(()=>r.mode==='navigate'?caches.match('index.html'):undefined)));
});
self.addEventListener('periodicsync',e=>{if(e.tag==='shortage-check')e.waitUntil(self.clients.matchAll().then(cs=>cs.forEach(c=>c.postMessage('check-shortages'))))});
self.addEventListener('push',e=>{
  let d={};try{d=e.data.json()}catch{d={body:e.data?e.data.text():''}}
  e.waitUntil(self.registration.showNotification(d.title||'Prepd',{body:d.body||'',icon:'icon-192.png',badge:'icon-192.png',tag:d.tag||'prepd',data:{url:d.url||'./'}}));
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  const url=(e.notification.data&&e.notification.data.url)||'./#grocery';
  e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{
    const c=cs[0];if(!c)return clients.openWindow(url);
    c.postMessage({go:url});return c.focus();
  }));
});
