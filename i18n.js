export const LANGS=[
{c:'en',n:'English',e:'English',b:'en-US',v:'en_US-hfc_female-medium',w:'english'},
{c:'es',n:'Español',e:'Spanish',b:'es-ES',v:'es_ES-davefx-medium',w:'spanish'},
{c:'fr',n:'Français',e:'French',b:'fr-FR',v:'fr_FR-siwis-medium',w:'french'},
{c:'de',n:'Deutsch',e:'German',b:'de-DE',v:'de_DE-thorsten-medium',w:'german'},
{c:'it',n:'Italiano',e:'Italian',b:'it-IT',v:'it_IT-paola-medium',w:'italian'},
{c:'pt',n:'Português',e:'Portuguese',b:'pt-BR',v:'pt_BR-faber-medium',w:'portuguese'},
{c:'nl',n:'Nederlands',e:'Dutch',b:'nl-NL',v:'nl_NL-mls_5809-low',w:'dutch'},
{c:'ru',n:'Русский',e:'Russian',b:'ru-RU',v:'ru_RU-irina-medium',w:'russian'},
{c:'pl',n:'Polski',e:'Polish',b:'pl-PL',v:'pl_PL-gosia-medium',w:'polish'},
{c:'uk',n:'Українська',e:'Ukrainian',b:'uk-UA',v:'uk_UA-ukrainian_tts-medium',w:'ukrainian'},
{c:'zh',n:'中文',e:'Chinese',b:'zh-CN',v:'zh_CN-huayan-medium',w:'chinese'},
{c:'tr',n:'Türkçe',e:'Turkish',b:'tr-TR',v:'tr_TR-dfki-medium',w:'turkish'},
{c:'sv',n:'Svenska',e:'Swedish',b:'sv-SE',v:'sv_SE-nst-medium',w:'swedish'},
{c:'cs',n:'Čeština',e:'Czech',b:'cs-CZ',v:'cs_CZ-jirka-medium',w:'czech'},
{c:'vi',n:'Tiếng Việt',e:'Vietnamese',b:'vi-VN',v:'vi_VN-vais1000-medium',w:'vietnamese'}];
const ls=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);v===null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch{}return null};
let L='en',cat=null,map=new Map,pats=[];
export const curLang=()=>L;
export const byCode=c=>LANGS.find(x=>x.c===c);
export const langName=c=>byCode(c)?.n||'English';
export const isAuto=()=>!byCode(ls('prepd_lang'));
export const setLang=c=>{if(byCode(c))ls('prepd_lang',c)};
export const clearLang=()=>ls('prepd_lang',null);
export const pp=k=>cat?.pp?.[k]||null;
const sys=()=>{for(const l of navigator.languages||[navigator.language]){const p=String(l).toLowerCase().split('-')[0];if(byCode(p))return p}return 'en'};
const tr=s=>{
  const k=s.trim();if(!k)return null;
  const v=map.get(k);if(v!==undefined)return s.replace(k,()=>v);
  for(const [r,t,nm] of pats){const m=r.exec(k);if(m)return s.replace(k,()=>t.replace(/\{(\w+)\}/g,(_,n)=>{const i=nm.indexOf(n);return i>=0?m[i+1]:''}))}
  return null;
};
const SKIP=new Set(['SCRIPT','STYLE','TEXTAREA','INPUT','NOSCRIPT']);
const ATTR=['placeholder','aria-label','title','alt'];
function txt(n){
  if(!n.nodeValue||SKIP.has(n.parentNode?.nodeName)||n.parentNode?.closest?.('[data-nt]'))return;
  const v=tr(n.nodeValue);if(v&&v!==n.nodeValue)n.nodeValue=v;
}
function att(e){for(const a of ATTR){const x=e.getAttribute?.(a);if(x){const v=tr(x);if(v&&v!==x)e.setAttribute(a,v)}}}
function walk(r){
  if(r.nodeType===3)return txt(r);
  if(r.nodeType!==1||SKIP.has(r.nodeName))return;
  att(r);
  const w=document.createTreeWalker(r,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT);let n;
  while((n=w.nextNode())){if(n.nodeType===3)txt(n);else if(!SKIP.has(n.nodeName))att(n)}
}
export async function initLang(){
  const s=ls('prepd_lang');L=byCode(s)?s:sys();document.documentElement.lang=L;
  if(L==='en')return;
  try{cat=await (await fetch(`lang/${L}.json`)).json()}catch{cat={}}
  const u=cat.ui||{};
  map=new Map(Object.entries(u).filter(([k])=>!k.includes('{')));
  pats=Object.entries(u).filter(([k])=>k.includes('{')).map(([k,v])=>[new RegExp('^'+k.replace(/[.*+?^$()|[\]\\]/g,'\\$&').replace(/\{(\w+)\}/g,'(.+?)')+'$'),v,[...k.matchAll(/\{(\w+)\}/g)].map(m=>m[1])]);
  walk(document.body);
  new MutationObserver(ms=>{
    for(const m of ms){
      if(m.type==='childList')m.addedNodes.forEach(walk);
      else if(m.type==='characterData')txt(m.target);
      else if(m.type==='attributes')att(m.target);
    }
  }).observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:ATTR});
}
