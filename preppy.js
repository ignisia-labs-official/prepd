import * as V from './voice.js';
import * as I from './i18n.js';
import * as timers from './timers.js';
import {detectTimers,fmtTime} from './steps.js';
import {ic} from './icons.js';
const $=(s,r=document)=>r.querySelector(s),q1=n=>+(+n).toFixed(1),esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const EN={
prep:['Waking up…','Stretching my hat…','One moment…'],
ready:["Let's cook!","Okay, let's get cooking!","Apron on, let's go!"],
step:['Step {n}. {t}','Okay, step {n}. {t}','Alright, step {n}. {t}',"Here's step {n}. {t}"],
last:["That's the last step.",'Last one!','Final step.'],
done:["And that's it! Enjoy your meal.",'All done! That looks delicious.','Finished! Great cooking.'],
prev:['Going back.','Sure, back we go.','No problem.'],
jump:['Jumping to step {n}.','Sure, step {n}.','Okay, step {n}.'],
atfirst:["That's the first step.",'We are at the very beginning.'],
repeat:['Sure, again.','Once more.','Of course.'],
clar:['Let me break it down.','Okay, in smaller pieces.','Sure, slowly this time.'],
need:["You'll use {l}.","Here's what goes in: {l}."],
ingS:['For this step you need {l}.','This step uses {l}.'],
ingN:["This step doesn't need any ingredients.",'Nothing to measure for this step.'],
ingA:['All together you need {l}.','The full list: {l}.'],
qty:['You need {q} of {i}.','{q} of {i}.',"That's {q} of {i}."],
qtyN:["I can't find {i} in this recipe.","Hmm, I don't see {i} here."],
tset:['Timer set for {d}. I will tell you when it is done.','Okay, {d} on the clock.','Timer started, {d}.'],
tnone:["There's no time in this step. Say something like set a timer for five minutes.","I don't see a time here. Tell me how long."],
tstop:['Timer stopped.',"Okay, timer's off."],
tnostop:['No timers running.'],
tleft:['{t} has {d} left.','{d} left on {t}.'],
tnoleft:['No timers running right now.'],
tdone:['{t} is done!','Ding! {t} is ready.','Your {t} timer just finished.'],
temp:['Set it to {x}.','The step says {x}.'],
tempN:["This step doesn't mention a temperature."],
dur:['This step takes about {d}.','Around {d}.'],
durN:["This step doesn't give a time. Go by look and feel."],
sleep:["Okay, I'll nap. Tap me when you need me.",'Going to sleep. Tap me to wake me up.'],
thanks:['Anytime!',"You're welcome!",'Happy to help!'],
greet:['Hi again!','Hello! Ready for the next bit?'],
unk:["Sorry, I didn't catch that. Try next, repeat, or what do I need.",'Hmm, say that again?','I missed that. You can say next, repeat or explain.'],
hold:['Take your time. Say next when you are ready.',"No rush, I'll wait."],
dl:['Download Pocket TTS (about {mb} MB) for on-device speech.'],
dling:['Getting Pocket TTS ready… {p}%'],
dlfail:["I couldn't get ready. Check your connection and try again."],
mic:["I can't hear you. Allow the microphone, then tap me again."],
nplan:['Nothing planned yet. Want to plan something?','Hungry? Let us plan a meal.','Your plan is empty. Shall we fix that?'],
nlist:['Meals are planned. Ready to make your list?','Time to check your grocery list?'],
wave:['Hi!','Hey!','Psst, hello!']};
const UW={g:['gram','grams'],kg:['kilogram','kilograms'],ml:['milliliter','milliliters'],l:['liter','liters'],oz:['ounce','ounces'],lb:['pound','pounds'],tsp:['teaspoon','teaspoons'],tbsp:['tablespoon','tablespoons'],cup:['cup','cups'],pcs:['','']};
const LK={};
const pick=(k,v={})=>{const a=I.pp(k)||EN[k]||[k];let i=Math.floor(Math.random()*a.length);if(a.length>1&&i===LK[k])i=(i+1)%a.length;LK[k]=i;return a[i].replace(/\{(\w+)\}/g,(_,x)=>v[x]??'')};
const uw=(u,q)=>{const p=I.pp('u.'+u);if(p)return p[q===1?0:1];const a=UW[u];return a?a[q===1?0:1]:u};
const lst=a=>{try{return new Intl.ListFormat(I.curLang(),{type:'conjunction'}).format(a)}catch{return a.join(', ')}};
const dur=s=>{s=Math.round(s);const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60,f=(n,u)=>{try{return new Intl.NumberFormat(I.curLang(),{style:'unit',unit:u,unitDisplay:'long'}).format(n)}catch{return n+' '+u}};return [h&&f(h,'hour'),m&&f(m,'minute'),x&&f(x,'second')].filter(Boolean).join(' ')};
const words=s=>String(s).toLowerCase().split(/[^\p{L}]+/u).filter(w=>w.length>3);
const puff='<circle cx="42" cy="38" r="13"/><circle cx="60" cy="29" r="16"/><circle cx="78" cy="38" r="13"/><rect x="38" y="40" width="44" height="16" rx="6"/>';
const eye=x=>`<g><ellipse class="e" cx="${x}" cy="78" rx="5" ry="7" fill="#2a1517"/><circle class="e" cx="${x+1.8}" cy="75" r="1.8" fill="#fff"/><path class="eh" d="M${x-6} 80q6-10 12 0" fill="none" stroke="#2a1517" stroke-width="3.4" stroke-linecap="round"/><path class="es" d="M${x-6} 78q6 6 12 0" fill="none" stroke="#2a1517" stroke-width="3.4" stroke-linecap="round"/></g>`;
const face=()=>`<svg class="pbs s-idle" viewBox="0 0 120 120" aria-hidden="true"><g class="arm"><ellipse cx="101" cy="78" rx="8" ry="12" fill="#ff4d3d"/></g><ellipse cx="60" cy="80" rx="43" ry="35" fill="#ff4d3d"/><ellipse cx="42" cy="66" rx="9" ry="4" fill="#fff" opacity=".2"/><ellipse cx="36" cy="88" rx="6" ry="3.5" fill="#ff8a7d"/><ellipse cx="84" cy="88" rx="6" ry="3.5" fill="#ff8a7d"/>${eye(46)}${eye(74)}<path class="m" d="M53 90q7 6 14 0" fill="none" stroke="#2a1517" stroke-width="3" stroke-linecap="round"/><ellipse class="mo" cx="60" cy="92" rx="5.5" ry="4.5" fill="#7a1d14"/><g class="hat"><g fill="#fff" stroke="#f3e1e0" stroke-width="5" stroke-linejoin="round">${puff}</g><g fill="#fff">${puff}</g><path d="M40 54h40" stroke="#f3e1e0" stroke-width="2" stroke-linecap="round"/></g><text class="zz" x="92" y="40" font-size="16" font-weight="800" fill="#ff4d3d">z</text></svg>`;
const st=document.createElement('style');
st.textContent=`.pbs{width:100%;height:100%;display:block;overflow:visible;animation:pbb 3.2s ease-in-out infinite}
.pbs .e{transform-box:fill-box;transform-origin:center;transition:transform .2s}
.pbs .eh,.pbs .es,.pbs .mo,.pbs .zz{display:none}
.pbs .hat{transform-origin:60px 56px;transition:transform .4s var(--bounce)}
.s-think .e{transform:scaleY(.25)}
.s-happy .e{display:none}.s-happy .eh{display:block}.s-happy{animation:pbj .5s var(--bounce) 2}
.s-sleep{animation:none}.s-sleep .e{display:none}.s-sleep .es{display:block}.s-sleep .hat{transform:translate(-44px,50px) rotate(-80deg)}.s-sleep .zz{display:block;animation:pbz 2s ease-in-out infinite}
.s-talk .m{display:none}.s-talk .mo{display:block;transform-box:fill-box;transform-origin:center;animation:pbm .28s ease-in-out infinite alternate}.s-talk .hat{animation:pbh .5s ease-in-out infinite}
.arm{transform-origin:100px 68px}.wv .arm{animation:pbw .4s ease-in-out infinite alternate}
@keyframes pbb{50%{transform:translateY(-2.5%)}}@keyframes pbj{40%{transform:translateY(-12%) scale(1.04)}}@keyframes pbz{50%{transform:translateY(-6px);opacity:.4}}@keyframes pbm{to{transform:scaleY(.4)}}
@keyframes pbh{0%,100%{transform:rotate(0) translateY(0)}30%{transform:rotate(-7deg) translateY(-3px)}70%{transform:rotate(6deg) translateY(-1px)}}@keyframes pbw{from{transform:rotate(-30deg)}to{transform:rotate(-78deg)}}
#pbf{position:fixed;right:max(.9rem,calc(50% - 17.1rem));bottom:calc(1rem + env(safe-area-inset-bottom));width:4.6rem;height:4.6rem;z-index:58;background:none;padding:0;box-shadow:none;border-radius:50%;transition:transform .4s var(--bounce),width .4s var(--bounce),height .4s var(--bounce),opacity .2s}
#pbf.big{width:7.4rem;height:7.4rem}#pbf.hold{opacity:0;pointer-events:none;transform:scale(.6)}
.pbl{position:absolute;right:calc(100% - .6rem);top:50%;transform:translateY(-50%);background:#fff;color:var(--acc);border:2px solid #ffd9d4;box-shadow:0 2px 0 #ffd9d4;border-radius:2rem;padding:.4rem .8rem;font-size:.85rem;font-weight:650;white-space:nowrap;pointer-events:none}.pbl:empty{display:none}
.pbq{background:#fff;border:2px solid var(--line);box-shadow:0 3px 0 var(--line);border-radius:1.2rem;padding:.6rem .85rem;font-weight:600;font-size:.92rem;line-height:1.35;max-width:15rem;pointer-events:auto}
.pbk{display:flex;gap:.4rem;margin-top:.4rem;pointer-events:auto}
#pbb{position:fixed;z-index:59;right:max(.9rem,calc(50% - 17.1rem));bottom:calc(5.9rem + env(safe-area-inset-bottom));opacity:0;transform:translateY(8px) scale(.96);transform-origin:bottom right;transition:opacity .2s,transform .3s var(--bounce);pointer-events:none}
#pbb.on{opacity:1;transform:none;pointer-events:auto}#pbb.big{bottom:calc(8.9rem + env(safe-area-inset-bottom))}
.pbo{position:fixed;inset:0;z-index:57;background:#fff;display:flex;flex-direction:column;padding:calc(env(safe-area-inset-top) + .8rem) 1.2rem calc(env(safe-area-inset-bottom) + 1rem);opacity:0;transition:opacity .25s}.pbo.on{opacity:1}
.pbt{display:flex;align-items:center;gap:.8rem;margin-bottom:.8rem}.pbt .g{width:2.4rem;height:2.4rem;padding:0;border-radius:50%}.pbn{flex:1;text-align:center;font-weight:700;color:var(--acc);margin-right:2.4rem}
.pbm{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:1.2rem;overflow-y:auto;padding:0 .2rem}
.pbx{font-size:clamp(1.7rem,6.6vw,2.6rem);font-weight:780;line-height:1.22;letter-spacing:-.025em}
.pbc{display:flex;flex-wrap:wrap;gap:.4rem;justify-content:center}
.pbh{color:var(--mute);font-size:.88rem;min-height:1.3em;max-width:50%;position:absolute;left:1.2rem;bottom:calc(5.6rem + env(safe-area-inset-bottom))}
.pbp{position:absolute;left:1.2rem;bottom:calc(1.2rem + env(safe-area-inset-bottom));display:flex;gap:.6rem}.pbp .g{width:3.4rem;height:3.4rem;padding:0;border-radius:50%;font-size:1.6rem}
#pbw{position:fixed;z-index:6;bottom:calc(5.8rem + env(safe-area-inset-bottom));display:flex;align-items:flex-end;gap:.2rem;pointer-events:none;transition:transform .55s var(--bounce)}
#pbw.l{left:0;transform:translateX(-78%)}#pbw.r{right:0;flex-direction:row-reverse;transform:translateX(78%)}
#pbw.l.in{transform:translateX(-14%)}#pbw.r.in{transform:translateX(14%)}
#pbw.n.l{transform:translateX(-105%)}#pbw.n.r{transform:translateX(105%)}#pbw.n.in{transform:none}
.pbw1{width:5rem;height:5rem;padding:0;background:none;box-shadow:none;border-radius:50%;pointer-events:auto;flex:none}
#pbw.l .pbw1{transform:rotate(14deg)}#pbw.r .pbw1{transform:rotate(-14deg)}
.cbl{margin:-.2rem 0 .6rem}`;
document.head.append(st);
const setM=(el,m,t,w)=>{const s=el&&el.querySelector('.pbs');if(s)s.setAttribute('class','pbs s-'+m+(t?' s-talk':''))};
let A=null,P=null,eng=null,engP=null,nOn=(()=>{try{return localStorage.getItem('prepd_pb')!=='0'}catch{return true}})(),t0=Date.now(),lastN=0,lastP=0,ses=0,hd=0;
export const nudges=()=>nOn;
export const setNudges=on=>{nOn=!!on;try{localStorage.setItem('prepd_pb',on?'1':'0')}catch{}};
export const hold=n=>{hd=n?1:0;if(A){A.el.classList.toggle('hold',!!hd);if(hd)unb()}};
function bub(h,btns=[],ms=0){
  let b=$('#pbb');if(!b){b=document.createElement('div');b.id='pbb';document.body.append(b)}
  const on=b.classList.contains('on');
  b.className=(A&&A.mode==='on'?'big':'')+(on?' on':'');
  b.innerHTML=`<div class="pbq">${h}</div>${btns.length?`<div class="pbk">${btns.map((x,k)=>`<button class="cp" data-k="${k}">${esc(x[0])}</button>`).join('')}</div>`:''}`;
  b.onclick=e=>{const k=e.target.closest('[data-k]')?.dataset.k;if(k!=null)btns[k][1]()};
  requestAnimationFrame(()=>b.classList.add('on'));clearTimeout(b._t);if(ms)b._t=setTimeout(unb,ms);
}
function unb(){const b=$('#pbb');if(!b)return;b.classList.remove('on');setTimeout(()=>{if(b.isConnected&&!b.classList.contains('on'))b.remove()},260)}
export function attach(sh,c){
  if(A)A.close();
  if(!Array.isArray(c?.steps)||!c.steps.some(x=>String(x||'').trim()))return {close(){}};
  const el=document.createElement('button');el.id='pbf';el.type='button';el.setAttribute('aria-label','Cook with Preppy');
  el.innerHTML=face()+'<span class="pbl"></span>';document.body.append(el);
  A={c,el,mode:'off',i:0,sid:0,close:()=>{if(!A||A.el!==el)return;stopAll();el.remove();unb();A=null}};
  const a=A;lab();el.onclick=tap;
  return {close:a.close};
}
const lab=()=>{if(!A)return;$('.pbl',A.el).textContent=A.mode==='sleep'?'Wake Preppy':A.mode==='off'?'Cook with Preppy':'';A.el.classList.toggle('big',A.mode==='on');setM(A.el,A.mode==='sleep'?'sleep':'idle')};
const tap=()=>{if(!A||A.busy)return;V.unlock();A.mode==='on'?sleep():start()};
function askDl(c){
  return new Promise(res=>{
    const dl=async()=>{
      V.unlock();bub(esc(pick('dling',{p:0})));
      try{await V.prepare(c,p=>bub(esc(pick('dling',{p:Math.round(p*100)}))));unb();res(1)}
      catch{bub(esc(pick('dlfail')),[['Retry',dl],['Close',()=>{unb();res(0)}]])}
    };
    bub(esc(pick('dl',{mb:V.size(c)})),[['Download',dl],['Not now',()=>{unb();res(0)}]]);
  });
}
async function start(){
  if(!Array.isArray(A?.c?.steps)||!A.c.steps.some(x=>String(x||'').trim()))return;
  const c=I.curLang();A.busy=1;
  try{
    if(!V.ready(c)&&!await askDl(c))return;
    setM(A.el,'think');bub(esc(pick('prep')));
    await V.prepare(c);if(!A)return;
    A.mode='on';lab();openOv();unb();
    A.stop=await V.listen(c,{onHear:t=>{if(!A)return;const h=$('.pbh');if(h)h.textContent=t;setM(A.el,'think')},onThink:()=>A&&setM(A.el,'think'),onText:hear,onError:()=>A&&fail('mic')});
    await say(pick('ready'),'happy','');
    await readStep(A.i);
  }catch(e){fail(e)}finally{if(A)A.busy=0}
}
function fail(e){
  if(!A)return;const s=String(e&&(e.name+' '+e.message)||e),mic=/mic|NotAllowed|Permission|NotFound/i.test(s);
  stopAll();A.mode='sleep';lab();bub(esc(pick(mic?'mic':'dlfail')),[['Close',unb]],7000);
}
function stopAll(){V.stop();if(A){A.stop&&A.stop();A.stop=null;A.off&&A.off();A.off=null;try{A.wl&&A.wl.release()}catch{}A.wl=null;closeOv()}}
function sleep(m=1){
  if(!A)return;stopAll();A.mode='sleep';lab();
  if(m)bub(esc(pick('sleep')),[],3500);
}
function openOv(){
  closeOv();const o=document.createElement('div');o.className='pbo';
  o.innerHTML=`<div class="pbt"><button class="g" data-x aria-label="Close">✕</button><span class="pbn"></span></div><div class="dots"></div><div class="pbm"><div class="pbx"></div><div class="pbc"></div></div><div class="pbh"></div><div class="pbp"><button class="g" data-p aria-label="Previous step">‹</button><button class="g" data-n aria-label="Next step">›</button></div>`;
  document.body.append(o);requestAnimationFrame(()=>o.classList.add('on'));A.ov=o;A.off=timers.onTick(tick);
  o.onclick=e=>{
    const b=e.target.closest('button');if(!b)return;const d=b.dataset;
    if(d.x!==undefined)return sleep();
    if(d.p!==undefined)return go(A.i-1,'','idle');
    if(d.n!==undefined)return nxt();
    if(d.tk)timers.find(d.tk)?timers.stop(d.tk):timers.start(d.tk,`${A.c.name} · ${d.lab.split(' · ')[0]}`,+d.s);
  };
  rend();
  try{navigator.wakeLock&&navigator.wakeLock.request('screen').then(w=>{if(A)A.wl=w;else w.release()}).catch(()=>{})}catch{}
}
function closeOv(){if(A&&A.ov){A.ov.remove();A.ov=null}}
const os=()=>A.c.orig||A.c.steps;
const stT=i=>detectTimers(os()[i]).map((d,k)=>({...d,k:`${A.c.id}:${i}:${k}`}));
const running=()=>timers.all().filter(t=>String(t.id).startsWith(A.c.id+':'));
const tn=t=>String(t.label).split(' · ').slice(1).join(' · ')||t.label;
function rend(){
  if(!A||!A.ov)return;const o=A.ov,n=A.c.steps.length,i=A.i;
  $('.pbn',o).textContent=`Step ${i+1} of ${n}`;
  $('.pbx',o).textContent=A.c.steps[i];
  $('.dots',o).innerHTML=A.c.steps.map((_,k)=>`<i class="${k===i?'on':''}"></i>`).join('');
  $('.pbc',o).innerHTML=stT(i).map(d=>`<button class="tm" data-tk="${d.k}" data-s="${d.seconds}" data-lab="${esc(d.label)}"></button>`).join('');
  $('[data-p]',o).disabled=i===0;$('[data-n]',o).disabled=i===n-1;tick();
}
function tick(){
  if(!A||!A.ov)return;
  A.ov.querySelectorAll('.tm').forEach(b=>{const t=timers.find(b.dataset.tk),v=b.dataset.lab.split(' · ')[0];b.classList.toggle('run',!!t);b.innerHTML=ic('clock',14,'bi')+esc(t?`${v} · ${fmtTime(timers.left(t))}`:b.dataset.lab)});
}
async function say(t,m='idle',d=t){
  if(!A)return;const my=++A.sid;
  if(d)bub(esc(d));else unb();
  setM(A.el,m,true);
  try{await V.speak(t,I.curLang())}finally{if(A&&A.sid===my&&A.mode==='on')setM(A.el,'idle')}
}
function readStep(i,pre='',m='happy'){
  const n=A.c.steps.length,lead=(pre+' '+pick('step',{n:i+1,t:''}).trim()).trim(),end=i===n-1?' '+pick('last'):'';
  return say(`${lead} ${A.c.steps[i]}${end}`,m,lead+end);
}
function go(i,pre='',m='happy'){if(!A)return;A.i=Math.max(0,Math.min(A.c.steps.length-1,i));rend();return readStep(A.i,pre,m)}
const nxt=()=>A.i>=A.c.steps.length-1?say(pick('done'),'happy'):go(A.i+1,'','happy');
const qv=g=>q1(g.qty*A.c.mk()/A.c.sv0);
const fmtQ=g=>{const q=qv(g);return `${q} ${uw(g.unit,q)}`.trim()};
const fmtI=g=>`${fmtQ(g)} ${g.name}`;
const mention=i=>{const t=A.c.steps[i].toLowerCase();return A.c.ings.filter(g=>words(g.name).some(w=>t.includes(w)))};
const findI=x=>{
  x=String(x||'').toLowerCase();if(!x)return null;
  return A.c.ings.find(g=>{const n=g.name.toLowerCase();return n===x||n.includes(x)||x.includes(n)})||A.c.ings.find(g=>words(g.name).some(w=>words(x).includes(w)))||null;
};
function fb(t){
  t=t.toLowerCase();
  const m=t.match(/(\d+)\s*(hours?|hrs?|minutes?|mins?|seconds?|secs?)/),secs=m?+m[1]*(/^h/.test(m[2])?3600:/^m/.test(m[2])?60:1):0;
  const R=[['timer_start',/\b(set|start)\b.*\btimer\b|\btimer\b.*\bfor\b/],['timer_stop',/\b(stop|cancel|turn off)\b.*\btimer/],['timer_status',/\btimer\b.*\b(left|remaining)|how much time/],['sleep',/\b(sleep|stop listening|mute|be quiet)\b/],['quit',/\b(stop cooking|exit|quit|i'?m done cooking)\b/],['prev',/\b(back|previous|go back)\b/],['repeat',/\b(repeat|again|say that|what was that)\b/],['clarify',/\b(explain|clarify|what do you mean|how do i|don'?t understand|help)\b/],['ingredients',/\b(ingredients?|what do i need)\b/],['thanks',/\b(thanks|thank you)\b/],['greet',/\b(hi|hello|hey)\b/],['next',/\b(next|continue|done|finished|ready|go on)\b/]];
  for(const [k,re] of R)if(re.test(t))return {intent:k,slots:{secs,scope:/\b(all|every)/.test(t)?'all':'step'}};
  return {intent:'unknown',slots:{}};
}
const loadEng=()=>engP||(engP=import('./intent-engine.js').then(async m=>{const e=m.createEngine({lang:I.curLang()});await e.setLang?.(I.curLang());eng=e}).catch(()=>{engP=0}));
async function und(t){
  if(!eng&&engP!==0)await loadEng();
  const c={lang:I.curLang(),step:A.i,steps:A.c.steps.length,timers:running().map(x=>({id:x.id,label:tn(x),secsLeft:timers.left(x)})),ingredients:A.c.ings.map(x=>x.name)};
  if(eng)try{return eng.understand(t,c)}catch{}
  return fb(t);
}
async function hear(t){
  if(!A||A.mode!=='on')return;
  const h=$('.pbh');if(h)h.textContent='“'+t+'”';setM(A.el,'think');
  const r=await und(t);if(!A||A.mode!=='on')return;
  for(const x of [r,...(r.also||[])]){if(!A||A.mode!=='on')return;await act(x)}
}
async function act(r){
  const s=r.slots||{},n=A.c.steps.length,i=A.i;
  switch(r.intent){
  case 'next':return nxt();
  case 'prev':return i?go(i-1,pick('prev'),'idle'):say(pick('atfirst'));
  case 'first':return go(0,pick('jump',{n:1}));
  case 'last':return go(n-1,pick('jump',{n}));
  case 'goto':return s.n>=1&&s.n<=n?go(s.n-1,pick('jump',{n:s.n})):say(pick('unk'));
  case 'repeat':return readStep(i,pick('repeat'),'idle');
  case 'clarify':{
    const t=A.c.steps[i],parts=(t.match(/[^.!?;]+[.!?;]*/g)||[t]).map(x=>x.trim()).filter(Boolean),m=mention(i);
    return say(`${pick('clar')} ${parts.join(' ... ')}${m.length?' '+pick('need',{l:lst(m.map(fmtI))}):''}`,'idle');
  }
  case 'ingredients':{const all=s.scope==='all',m=all?A.c.ings:mention(i);return say(m.length?pick(all?'ingA':'ingS',{l:lst(m.slice(0,10).map(fmtI))}):pick('ingN'))}
  case 'ingredient_qty':{const g=findI(s.ing);return say(g?pick('qty',{q:fmtQ(g),i:g.name}):pick('qtyN',{i:s.ing||''}))}
  case 'timer_start':{
    let l=s.secs>0?[{k:`${A.c.id}:${i}:v${Date.now()%1e5}`,seconds:s.secs,label:'Timer'}]:stT(i).filter(d=>!timers.find(d.k));
    if(!l.length)return stT(i).length?act({intent:'timer_status'}):say(pick('tnone'));
    l.forEach(d=>timers.start(d.k,`${A.c.name} · ${d.label.split(' · ')[0]}`,d.seconds));rend();
    return say(pick('tset',{d:lst(l.map(d=>dur(d.seconds)))}),'happy');
  }
  case 'timer_stop':{const rn=running();if(!rn.length)return say(pick('tnostop'));rn.forEach(t=>timers.stop(t.id));rend();return say(pick('tstop'))}
  case 'timer_status':{const rn=running();return say(rn.length?rn.map(t=>pick('tleft',{t:tn(t),d:dur(timers.left(t))})).join(' '):pick('tnoleft'))}
  case 'temperature':{const m=os()[i].match(/\d{2,3}\s*(?:°|º|degrees?)\s*[CF]?/i);return say(m?pick('temp',{x:m[0].replace(/°|º/,' degrees ').replace(/\s+/g,' ').trim()}):pick('tempN'))}
  case 'duration':{const d=stT(i).reduce((a,x)=>a+x.seconds,0);return say(d?pick('dur',{d:dur(d)}):pick('durN'))}
  case 'wait':return say(pick('hold'));
  case 'sleep':case 'quit':await say(pick('sleep'));return sleep(0);
  case 'thanks':return say(pick('thanks'),'happy');
  case 'greet':return say(pick('greet'),'happy');
  default:return say(pick('unk'));
  }
}
addEventListener('prepd-timer-done',e=>{
  const t=e.detail;if(!A||A.mode!=='on'||!String(t.id).startsWith(A.c.id+':'))return;
  const k=+String(t.id).split(':')[1],n=A.c.steps.length,nx=k+1<n?k+1:null,a=pick('tdone',{t:tn(t)});
  if(nx!=null&&A.i<=nx){A.i=nx;rend();return readStep(nx,a,'happy')}
  say(a+(nx==null?' '+pick('done'):''),'happy');
});
export function init(o){P=o;t0=Date.now();setInterval(tick2,15000)}
async function tick2(){
  if(!nOn||document.visibilityState!=='visible'||A||ses>6||$('#pbw')||hd||P.busy())return;
  const n=Date.now();
  if(n-lastN>25*6e4&&n-t0>40000){
    const s=await P.state().catch(()=>null);
    if(s&&(s.plan||s.list)){lastN=n;ses++;const k=s.plan?'plan':'list';return pk({t:pick(k==='plan'?'nplan':'nlist'),b:[[k==='plan'?'Plan':'Open list',()=>P.act(k)],['Later',()=>{}]]})}
  }
  if(n-lastP>(100+Math.random()*100)*1e3&&n-t0>30000&&Math.random()<.5){lastP=n;ses++;pk()}
}
function pk(o){
  if($('#pbw'))return;
  const side=Math.random()<.5?'l':'r',w=document.createElement('div');w.id='pbw';w.className=side+(o?' n':'');
  if(!o)w.style.bottom=(24+Math.random()*28)+'%';
  const b=o?`<div class="pbq">${esc(o.t)}</div><div class="pbk">${o.b.map((x,k)=>`<button class="cp" data-k="${k}">${esc(x[0])}</button>`).join('')}</div>`:'';
  w.innerHTML=`<button class="pbw1" aria-label="Preppy">${face()}</button><div class="pbwb">${b}</div>`;document.body.append(w);
  const out=()=>{w.classList.remove('in','wv');setTimeout(()=>w.remove(),600)};
  w.onclick=e=>{
    const k=e.target.closest('[data-k]')?.dataset.k;
    if(k!=null){o.b[k][1]();out();return}
    if(e.target.closest('.pbw1')){setM(w,'happy');setTimeout(out,500)}
  };
  requestAnimationFrame(()=>requestAnimationFrame(()=>{w.classList.add('in','wv')}));
  if(o)setTimeout(()=>w.classList.remove('wv'),2600);
  setTimeout(out,o?16000:3600);
}
