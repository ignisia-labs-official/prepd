const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const nz=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
export function combo(host,{ph,opts,pick,none,tail,add,max=6}){
  host.innerHTML=`<input autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="40" placeholder="${esc(ph)}" aria-label="${esc(ph)}"><div class="cbl"></div>`;
  const i=host.firstChild,l=host.lastChild;let cur=[];
  const draw=()=>{
    const q=nz(i.value);if(!q){l.innerHTML='';cur=[];return}
    cur=opts().map(o=>({o,t:nz(o.l+' '+(o.k||''))})).filter(x=>x.t.includes(q)).sort((a,b)=>nz(b.o.l).startsWith(q)-nz(a.o.l).startsWith(q)).slice(0,max).map(x=>x.o);
    l.innerHTML=cur.map(o=>`<button type="button" class="sgr" data-o="${esc(o.v)}"><b>${esc(o.l)}</b><span>${esc(o.s||'')}</span></button>`).join('')+(cur.length&&!tail?'':cur.length?'':none?none(i.value.trim()):'')+(tail?tail(i.value.trim()):'');
    l.querySelectorAll('.err').forEach(x=>{x.setAttribute('role','alert');x.setAttribute('aria-live','assertive')});
  };
  const take=v=>{i.value='';draw();pick(v)};
  i.oninput=draw;
  i.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();if(cur[0])take(cur[0].v);else l.querySelector('[data-add]')?.click()}};
  l.onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.o!==undefined)take(b.dataset.o);
    else if(b.dataset.add!==undefined){const v=i.value.trim();i.value='';draw();add(v)}
  };
  return {focus:()=>i.focus()};
}
