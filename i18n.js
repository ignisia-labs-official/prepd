import * as T from './translate.js';
const L0=[
['en','English','English','en-US','english'],
['es','Español','Spanish','es-ES','spanish'],
['fr','Français','French','fr-FR','french'],
['de','Deutsch','German','de-DE','german'],
['it','Italiano','Italian','it-IT','italian'],
['pt','Português','Portuguese','pt-BR','portuguese'],
['nl','Nederlands','Dutch','nl-NL','dutch'],
['ru','Русский','Russian','ru-RU','russian'],
['pl','Polski','Polish','pl-PL','polish'],
['uk','Українська','Ukrainian','uk-UA','ukrainian'],
['zh','中文','Chinese','zh-CN','chinese'],
['tr','Türkçe','Turkish','tr-TR','turkish'],
['sv','Svenska','Swedish','sv-SE','swedish'],
['cs','Čeština','Czech','cs-CZ','czech'],
['vi','Tiếng Việt','Vietnamese','vi-VN','vietnamese'],
['af','Afrikaans','Afrikaans','af-ZA','afrikaans'],
['ar','العربية','Arabic','ar-SA','arabic'],
['bn','বাংলা','Bengali','bn-BD','bengali'],
['bg','Български','Bulgarian','bg-BG','bulgarian'],
['ca','Català','Catalan','ca-ES','catalan'],
['co','Corsu','Corsican','co-FR',''],
['cy','Cymraeg','Welsh','cy-GB','welsh'],
['da','Dansk','Danish','da-DK','danish'],
['et','Eesti','Estonian','et-EE','estonian'],
['eu','Euskara','Basque','eu-ES','basque'],
['fa','فارسی','Persian','fa-IR','persian'],
['fi','Suomi','Finnish','fi-FI','finnish'],
['gl','Galego','Galician','gl-ES','galician'],
['ka','ქართული','Georgian','ka-GE','georgian'],
['el','Ελληνικά','Greek','el-GR','greek'],
['gu','ગુજરાતી','Gujarati','gu-IN','gujarati'],
['he','עברית','Hebrew','he-IL','hebrew'],
['hi','हिन्दी','Hindi','hi-IN','hindi'],
['hu','Magyar','Hungarian','hu-HU','hungarian'],
['hy','Հայերեն','Armenian','hy-AM','armenian'],
['id','Bahasa Indonesia','Indonesian','id-ID','indonesian'],
['is','Íslenska','Icelandic','is-IS','icelandic'],
['ja','日本語','Japanese','ja-JP','japanese'],
['kn','ಕನ್ನಡ','Kannada','kn-IN','kannada'],
['kk','Қазақша','Kazakh','kk-KZ','kazakh'],
['ko','한국어','Korean','ko-KR','korean'],
['ku','Kurdî','Kurdish','ku-TR',''],
['lb','Lëtzebuergesch','Luxembourgish','lb-LU','luxembourgish'],
['lt','Lietuvių','Lithuanian','lt-LT','lithuanian'],
['lv','Latviešu','Latvian','lv-LV','latvian'],
['ml','മലയാളം','Malayalam','ml-IN','malayalam'],
['mr','मराठी','Marathi','mr-IN','marathi'],
['ne','नेपाली','Nepali','ne-NP','nepali'],
['no','Norsk','Norwegian','nb-NO','norwegian'],
['ro','Română','Romanian','ro-RO','romanian'],
['si','සිංහල','Sinhala','si-LK','sinhala'],
['sk','Slovenčina','Slovak','sk-SK','slovak'],
['sl','Slovenščina','Slovenian','sl-SI','slovenian'],
['sq','Shqip','Albanian','sq-AL','albanian'],
['sr','Српски','Serbian','sr-RS','serbian'],
['sw','Kiswahili','Swahili','sw-KE','swahili'],
['ta','தமிழ்','Tamil','ta-IN','tamil'],
['te','తెలుగు','Telugu','te-IN','telugu'],
['th','ไทย','Thai','th-TH','thai'],
['ur','اردو','Urdu','ur-PK','urdu'],
['uz','Oʻzbekcha','Uzbek','uz-UZ','uzbek']];
export const LANGS=L0.map(([c,n,e,b,w])=>({c,n,e,b,w}));
const ls=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);v===null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch{}return null};
export const byCode=c=>LANGS.find(x=>x.c===c);
const sysL=()=>{for(const l of navigator.languages||[navigator.language]){const p=String(l).toLowerCase().split('-')[0],q=p==='nb'||p==='nn'?'no':p;if(byCode(q))return q}return 'en'};
let L=(()=>{const s=ls('prepd_lang');return byCode(s)?s:sysL()})();
try{document.documentElement.lang=L}catch{}
let cat=null,map=new Map,pats=[],dyn=new Map,out=new Set,need=new Set,bad=new Set,tmr=0,svT=0,obs=0,rdy=false,loading=null;
export const curLang=()=>L;
export const langName=c=>byCode(c)?.n||'English';
export const isAuto=()=>!byCode(ls('prepd_lang'));
export const setLang=c=>{if(byCode(c))ls('prepd_lang',c)};
export const clearLang=()=>ls('prepd_lang',null);
export const pp=k=>cat?.pp?.[k]||null;
const NUM=/\d+(?:[.,]\d+)?/g;
const tpl=k=>{const n=[];const t=k.replace(NUM,m=>{n.push(m);return '{'+(n.length-1)+'}'});return {t,n}};
const fill=(t,n)=>{for(let i=0;i<n.length;i++)if(!t.includes('{'+i+'}'))return null;return t.replace(/\{(\d+)\}/g,(_,i)=>n[i]??'')};
const mark=v=>{if(out.size>20000)out.clear();out.add(v.trim())};
const fin=(s,k,v)=>{mark(v);return s.replace(k,()=>v)};
const tr=s=>{
  const k=s.trim();if(!k||out.has(k))return null;
  let v=map.get(k);if(v!==undefined)return fin(s,k,v);
  for(const [r,t,nm] of pats){const m=r.exec(k);if(m)return fin(s,k,t.replace(/\{(\w+)\}/g,(_,n)=>{const i=nm.indexOf(n);return i>=0?m[i+1]:''}))}
  if(L==='en'||k.length>2500||!/\p{L}{2}/u.test(k)||/\d:\d\d/.test(k))return null;
  const {t,n}=tpl(k);
  if(bad.has(t))return null;
  v=dyn.get(t);
  if(v!==undefined){const r=n.length?fill(v,n):v;return r?fin(s,k,r):null}
  need.add(t);sched();return null;
};
const SKIP=new Set(['SCRIPT','STYLE','TEXTAREA','INPUT','NOSCRIPT']);
const ATTR=['placeholder','aria-label','title','alt'];
function txt(n){
  if(!n.nodeValue||SKIP.has(n.parentNode?.nodeName)||n.parentNode?.closest?.('[data-nt]'))return;
  const v=tr(n.nodeValue);if(v&&v!==n.nodeValue)n.nodeValue=v;
}
const SKA=new Set(['SCRIPT','STYLE','NOSCRIPT']);
function att(e){if(SKA.has(e.nodeName)||e.closest?.('[data-nt]'))return;for(const a of ATTR){const x=e.getAttribute?.(a);if(x){const v=tr(x);if(v&&v!==x)e.setAttribute(a,v)}}}
function walk(r){
  if(r.nodeType===3)return txt(r);
  if(r.nodeType!==1)return;
  att(r);
  if(SKIP.has(r.nodeName))return;
  const w=document.createTreeWalker(r,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT);let n;
  while((n=w.nextNode())){if(n.nodeType===3)txt(n);else att(n)}
}
const save=()=>{clearTimeout(svT);svT=setTimeout(()=>{try{const e=[...dyn.entries()].slice(-2500);ls('prepd_dyn_'+L,JSON.stringify(Object.fromEntries(e)))}catch{}},1000)};
const sched=()=>{clearTimeout(tmr);tmr=setTimeout(flush,250)};
async function flush(){
  if(L==='en'||!rdy||!need.size)return;
  const b=[...need].slice(0,40);b.forEach(x=>need.delete(x));
  try{
    const r=await T.run(b,L);
    b.forEach((x,i)=>{const v=r[i];if(v&&typeof v==='string')dyn.set(x,v);else bad.add(x)});
    save();walk(document.body);
  }catch{b.forEach(x=>bad.add(x))}
  if(need.size)sched();
}
export function startTranslate(cb){
  if(L==='en')return Promise.resolve('none');
  if(!T.has(L))return Promise.resolve('none');
  if(rdy)return Promise.resolve('ok');
  return loading||(loading=T.load(L,cb).then(()=>{rdy=true;flush();return 'ok'},()=>{loading=null;return 'fail'}));
}
export function trCached(a){
  if(L==='en')return a;
  const o=[];
  for(const x of a){
    const {t,n}=tpl(String(x).trim());
    if(!t||!/\p{L}{2}/u.test(t)||bad.has(t)){o.push(x);continue}
    const v=dyn.get(t);if(v===undefined)return null;
    const r=n.length?fill(v,n):v;
    if(r){mark(r);o.push(r)}else o.push(x);
  }
  return o;
}
export async function trList(a){
  if(L==='en')return a;
  if(!rdy){if(loading)await loading;if(!rdy)return a}
  const keys=a.map(x=>tpl(String(x).trim())),miss=[...new Set(keys.map(k=>k.t).filter(t=>t&&!dyn.has(t)&&!bad.has(t)&&/\p{L}{2}/u.test(t)))];
  for(let i=0;i<miss.length;i+=24){
    const b=miss.slice(i,i+24);
    try{const r=await T.run(b,L);b.forEach((x,j)=>{if(r[j]&&typeof r[j]==='string')dyn.set(x,r[j]);else bad.add(x)})}catch{b.forEach(x=>bad.add(x))}
  }
  save();
  return a.map((x,i)=>{
    const {t,n}=keys[i],v=dyn.get(t);if(v===undefined)return x;
    const r=n.length?fill(v,n):v;if(!r)return x;
    mark(r);return r;
  });
}
export async function initLang(){
  const s=ls('prepd_lang');L=byCode(s)?s:sysL();
  try{document.documentElement.lang=L}catch{}
  if(L==='en')return;
  try{cat=await (await fetch(`lang/${L}.json`)).json()}catch{cat={}}
  const u=cat.ui||{};
  map=new Map(Object.entries(u).filter(([k])=>!k.includes('{')));
  pats=Object.entries(u).filter(([k])=>k.includes('{')).map(([k,v])=>[new RegExp('^'+k.replace(/[.*+?^$()|[\]\\]/g,'\\$&').replace(/\{(\w+)\}/g,'(.+?)')+'$'),v,[...k.matchAll(/\{(\w+)\}/g)].map(m=>m[1])]);
  try{dyn=new Map(Object.entries(JSON.parse(ls('prepd_dyn_'+L)||'{}')))}catch{dyn=new Map}
  if(!obs){
    obs=1;
    new MutationObserver(ms=>{
      for(const m of ms){
        if(m.type==='childList')m.addedNodes.forEach(walk);
        else if(m.type==='characterData')txt(m.target);
        else if(m.type==='attributes')att(m.target);
      }
    }).observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:ATTR});
  }
  walk(document.body);
}
