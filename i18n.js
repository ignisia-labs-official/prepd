import * as T from './translate.js';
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
export const byCode=c=>LANGS.find(x=>x.c===c);
const sysL=()=>{for(const l of navigator.languages||[navigator.language]){const p=String(l).toLowerCase().split('-')[0];if(byCode(p))return p}return 'en'};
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
const fin=(s,k,v)=>{if(out.size>20000)out.clear();out.add(v.trim());return s.replace(k,()=>v)};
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
function att(e){if(e.closest?.('[data-nt]'))return;for(const a of ATTR){const x=e.getAttribute?.(a);if(x){const v=tr(x);if(v&&v!==x)e.setAttribute(a,v)}}}
function walk(r){
  if(r.nodeType===3)return txt(r);
  if(r.nodeType!==1||SKIP.has(r.nodeName))return;
  att(r);
  const w=document.createTreeWalker(r,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT);let n;
  while((n=w.nextNode())){if(n.nodeType===3)txt(n);else if(!SKIP.has(n.nodeName))att(n)}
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
  if(!T.has(L))return Promise.resolve('fail');
  if(rdy)return Promise.resolve('ok');
  return loading||(loading=T.load(L,cb).then(()=>{rdy=true;flush();return 'ok'},()=>{loading=null;return 'fail'}));
}
const sleepP=ms=>new Promise(r=>setTimeout(r,ms));
export async function trList(a,ms=6000){
  if(L==='en')return a;
  if(!rdy&&loading)await Promise.race([loading,sleepP(ms)]);
  if(!rdy)return a;
  const keys=a.map(x=>tpl(String(x).trim())),miss=[...new Set(keys.map(k=>k.t).filter(t=>t&&!dyn.has(t)&&!bad.has(t)&&/\p{L}{2}/u.test(t)))];
  for(let i=0;i<miss.length;i+=20){
    const b=miss.slice(i,i+20);
    try{const r=await T.run(b,L);b.forEach((x,j)=>{if(r[j]&&typeof r[j]==='string')dyn.set(x,r[j]);else bad.add(x)})}catch{b.forEach(x=>bad.add(x))}
  }
  save();
  return a.map((x,i)=>{
    const {t,n}=keys[i],v=dyn.get(t);if(v===undefined)return x;
    const r=n.length?fill(v,n):v;if(!r)return x;
    if(out.size>20000)out.clear();out.add(r.trim());return r;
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
