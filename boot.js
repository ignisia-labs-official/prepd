// boot.js – shell bootstrap: analytics stub, viewport helpers and the load-failure overlay.
// Kept as an external script so the page can use a CSP without inline scripts.
// Save the landing referral tag (?ref=...) for signup tracking, then strip it before app.js or referral code reads the URL. Keep all other params and the hash.
(()=>{try{const u=new URL(location.href);if(u.searchParams.has('ref')){const r=String(u.searchParams.get('ref')||'').toLowerCase().replace(/[^a-z0-9_-]/g,'').slice(0,40);if(r){try{localStorage.setItem('prepd_ref',r)}catch{}}u.searchParams.delete('ref');history.replaceState(history.state,'',u.pathname+u.search+u.hash)}}catch{}})();
window.va=window.va||function(){(window.vaq=window.vaq||[]).push(arguments)};
// Called by app.js once the app shell is running (before onboarding). Stops the boot overlay from appearing.
window.__bootReady=()=>{window.__appBooted=1;const e=document.getElementById('boot');if(e)e.style.display='none'};
(function(){const set=()=>{const m=document.querySelector('meta[name="theme-color"]');if(!m)return;let bg='';try{bg=getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()}catch{}if(/^#[0-9a-f]{3}$/i.test(bg))bg='#'+bg[1]+bg[1]+bg[2]+bg[2]+bg[3]+bg[3];if(bg)m.setAttribute('content',bg)};const run=()=>{set();new MutationObserver(set).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']})};if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',run,{once:true});else run()})();
import('./turnstile-ui.js').catch(()=>{});
import('./yearReviewUi.js').catch(()=>{});

(()=>{const v=window.visualViewport,r=document.documentElement.style;if(!v)return;
const f=()=>{const k=Math.max(0,innerHeight-v.height-v.offsetTop);if(k>80){r.setProperty('--kb',k+'px');r.setProperty('--sh',(v.height-16)+'px')}else{r.removeProperty('--kb');r.removeProperty('--sh')}};
v.addEventListener('resize',f);v.addEventListener('scroll',f);
addEventListener('focusin',e=>{const t=e.target;if(t.matches&&t.matches('input,textarea'))setTimeout(()=>{try{t.scrollIntoView({block:'center'})}catch{}},300)})})();
(()=>{
const show=()=>{if(window.__ok||window.__appBooted)return;const e=document.getElementById('boot');if(e)e.style.display='flex'};
addEventListener('error',e=>{if(window.__ok)return;if(e.target===window||(e.target&&e.target.tagName==='SCRIPT'))show()},true);
setTimeout(show,12000);
window.__bootClear=async()=>{try{for(const r of await navigator.serviceWorker.getRegistrations())await r.unregister();for(const k of await caches.keys())await caches.delete(k)}catch{}location.reload()};
document.addEventListener('click',e=>{
  const b=e.target&&e.target.closest?e.target.closest('#bootReload,#bootClear'):null;if(!b)return;
  if(b.id==='bootReload')location.reload();else window.__bootClear();
});
})();
