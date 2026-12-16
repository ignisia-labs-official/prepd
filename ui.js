const st=document.createElement('style');
st.textContent=`.fl{display:block;font-size:.8rem;font-weight:650;color:var(--mute);margin:.1rem 0 .25rem .15rem}
.fw{flex:1;min-width:0;display:flex;flex-direction:column}.fw.u{flex:.7}
.rvr .fw>*:not(.fl){margin-bottom:0}.f:has(.fw){align-items:flex-end}
.sk{border-radius:1.4rem;margin-bottom:.6rem;background:linear-gradient(90deg,#f6eceb,#fff4f2,#f6eceb);background-size:200% 100%;animation:shm 1.2s linear infinite}
@keyframes shm{to{background-position:-200% 0}}`;
document.head.append(st);
const SK=new Set(['checkbox','radio','hidden','file','submit','button','range','image','reset']);
const cut=s=>String(s||'').split('\n')[0].replace(/\s*,?\s*(e\.g\.|for example).*$/i,'').trim();
let uid=0;
const mk=(t,el)=>{const l=document.createElement('label');l.className='fl';l.textContent=t;if(!el.id){do{el.id='fl'+(++uid)}while(document.getElementById(el.id))}l.htmlFor=el.id;return l};
function fix(el){
  if(el.dataset.lb)return;el.dataset.lb=1;
  if(SK.has(el.type)||(el.hidden&&!el.dataset.dd))return;
  const t=cut(el.getAttribute('aria-label')||el.getAttribute('placeholder'));if(!t)return;
  const p=el.parentElement;if(!p)return;
  if(p.classList.contains('f')){
    if(p.querySelector(':scope>span'))return;
    const w=document.createElement('div');w.className='fw'+(el.tagName==='SELECT'?' u':'');
    p.insertBefore(w,el);w.append(mk(t,el),el);
    const d=w.nextElementSibling;if(d&&d.classList.contains('dd'))w.append(d);
    return;
  }
  (p.style.position==='relative'?p:el).before(mk(t,el));
}
const Q='input,select,textarea',q=new Set();let raf=0;
const flush=()=>{raf=0;for(const n of q)if(n.isConnected){if(n.matches&&n.matches(Q))fix(n);n.querySelectorAll&&n.querySelectorAll(Q).forEach(fix)}q.clear()};
new MutationObserver(ms=>{for(const m of ms)m.addedNodes.forEach(n=>{if(n.nodeType===1)q.add(n)});if(q.size&&!raf)raf=requestAnimationFrame(flush)}).observe(document.body,{childList:true,subtree:true});
document.body.querySelectorAll(Q).forEach(fix);
const EX='[data-sc],[data-pv],.ddo,.dd,.sgr,.cbl button,[data-nocd],.pbp button,#pbf,.pbw1',cd=new WeakMap();
document.addEventListener('click',e=>{
  const b=e.target.closest&&e.target.closest('button');if(!b||b.disabled||b.dataset.armed||b.matches(EX))return;
  const n=performance.now();
  if(n-(cd.get(b)||-1e4)<1800){e.stopImmediatePropagation();e.preventDefault();return}
  cd.set(b,n);
},true);
