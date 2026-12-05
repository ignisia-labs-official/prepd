import './autocomplete.js'; // grocery list autocomplete behaviour
const st=document.createElement('style');
st.textContent=`.dd{position:relative;display:block;width:100%;padding:.8rem 2.2rem .8rem .9rem;border-radius:.9rem;border:1px solid var(--line);background:var(--card);color:var(--ink);box-shadow:none;margin-bottom:.6rem;text-align:left;font-weight:500;cursor:pointer;transition:border-color .2s,box-shadow .2s,transform .2s var(--bounce)}\n.dd span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.dd:active{transform:scale(.98);box-shadow:none}\n.dd.open{border-color:var(--acc);box-shadow:0 0 0 3px var(--accT)}\n.dd:after{content:\"\";position:absolute;right:.95rem;top:50%;width:.42rem;height:.42rem;border-right:2px solid var(--acc);border-bottom:2px solid var(--acc);transform:translateY(-70%) rotate(45deg);transition:transform .32s var(--bounce)}\n.dd.open:after{transform:translateY(-25%) rotate(225deg)}\n.f>.dd{flex:.7}\n.ddm{position:fixed;z-index:90;background:#fff;border:2px solid var(--line);box-shadow:0 12px 32px rgba(120,20,15,.2);border-radius:1.2rem;padding:.3rem;overflow:auto;opacity:0;transform:scale(.9) translateY(-6px);transition:opacity .12s,transform .14s var(--ease)}\n.ddm.on{opacity:1;transform:none;transition:opacity .15s,transform .34s var(--bounce)}\n.ddo{display:flex;align-items:center;justify-content:space-between;gap:.6rem;width:100%;background:none;color:var(--ink);box-shadow:none;border-radius:.8rem;padding:.65rem .8rem;font-weight:500;text-align:left;transition:background .15s,transform .15s var(--bounce)}\n.ddo:active{transform:scale(.97);box-shadow:none}\n.ddo.sel{background:var(--accT);color:var(--acc);font-weight:700}`;
document.head.append(st);
const setVal=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value');
const CHK='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';
let cur=null;
const close=()=>{
  if(!cur)return;const {m,b}=cur;cur=null;
  b.classList.remove('open');b.setAttribute('aria-expanded','false');m.classList.remove('on');setTimeout(()=>m.remove(),170);
};
function open(b,s){
  if(cur){const same=cur.b===b;close();if(same)return}
  const m=document.createElement('div');m.className='ddm';m.setAttribute('role','listbox');
  [...s.options].forEach((o,i)=>{
    const x=document.createElement('button');x.type='button';x.className='ddo'+(o.selected?' sel':'');x.setAttribute('role','option');x.dataset.i=i;
    const t=document.createElement('span');t.textContent=o.textContent;x.append(t);
    if(o.selected)x.insertAdjacentHTML('beforeend',CHK);
    m.append(x);
  });
  m.onclick=e=>{
    const x=e.target.closest('.ddo');if(!x)return;
    const v=s.options[+x.dataset.i].value;
    if(s.value!==v){setVal.set.call(s,v);s.dispatchEvent(new Event('change',{bubbles:true}))}
    b.firstChild.textContent=s.selectedOptions[0]?.textContent||'';close();
  };
  document.body.append(m);
  const r=b.getBoundingClientRect(),below=innerHeight-r.bottom-14,above=r.top-14,need=Math.min(m.scrollHeight,288),up=below<need&&above>below;
  m.style.minWidth=Math.max(r.width,128)+'px';m.style.maxHeight=Math.min(288,up?above:below)+'px';
  const h=m.offsetHeight,w=m.offsetWidth;
  m.style.left=Math.max(8,Math.min(r.left,innerWidth-w-8))+'px';m.style.top=(up?r.top-h-6:r.bottom+6)+'px';
  m.style.transformOrigin=(up?'bottom':'top')+' center';
  m.querySelector('.sel')?.scrollIntoView({block:'nearest'});
  b.classList.add('open');b.setAttribute('aria-expanded','true');cur={m,b};
  requestAnimationFrame(()=>m.classList.add('on'));
}
function enhance(s){
  if(s.dataset.dd)return;s.dataset.dd=1;
  const b=document.createElement('button');b.type='button';b.className='dd';b.setAttribute('aria-haspopup','listbox');b.setAttribute('aria-expanded','false');
  b.style.cssText=s.style.cssText;
  const l=s.getAttribute('aria-label');if(l)b.setAttribute('aria-label',l);
  b.innerHTML='<span></span>';
  const upd=()=>{b.firstChild.textContent=s.selectedOptions[0]?.textContent||''};
  Object.defineProperty(s,'value',{configurable:true,get(){return setVal.get.call(this)},set(v){setVal.set.call(this,v);upd()}});
  s.hidden=true;s.style.display='none';s.after(b);upd();
  s.addEventListener('change',upd);
  b.onclick=e=>{e.stopPropagation();open(b,s)};
}
const scan=n=>{if(n.nodeType!==1)return;if(n.matches('select'))enhance(n);n.querySelectorAll('select').forEach(enhance)};
new MutationObserver(ms=>{for(const m of ms)m.addedNodes.forEach(scan)}).observe(document.body,{childList:true,subtree:true});
scan(document.body);
document.addEventListener('pointerdown',e=>{if(cur&&!cur.m.contains(e.target)&&!cur.b.contains(e.target))close()},true);
addEventListener('scroll',e=>{if(cur&&!cur.m.contains(e.target))close()},true);
addEventListener('resize',close);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&cur){e.stopPropagation();close()}},true);
