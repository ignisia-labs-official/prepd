// Cooking steps: splitting pasted text into steps and finding times that need a timer (powered by the ingredient engine).
import {engine} from './engine.js';
const clean=s=>String(s).replace(/\s+/g,' ').trim();
const strip=p=>p.replace(/^(?:step\s*)?\d{1,2}\s*[.):\-–]\s*/i,'').replace(/^[•\-*]\s*/,'');
// Split inline step markers on one line: "Step 1. Chop. Step 2. Fry.", "Step 1: Chop Step 2: Fry", "1. Chop 2. Fry".
const splitInline=line=>clean(line)
  .replace(/\s+(?=step\s*\d{1,2}\s*[.):\-–]\s+)/gi,'\n')
  .replace(/(?<![Ss][Tt][Ee][Pp])\s+(?=\d{1,2}\s*[.)]\s+[A-Z])/g,'\n');
function localSplit(text){
  const t=String(text||'').replace(/\r/g,'').trim();if(!t)return [];
  const parts=t.split(/\n+/).flatMap(line=>splitInline(line).split('\n')).map(clean).filter(Boolean);
  return parts.map(strip).filter(p=>p.length>2);
}
const wordsOf=a=>a.join(' ').toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
const sameWords=(a,b)=>{const x=wordsOf(a),y=wordsOf(b);return x.length===y.length&&x.every((w,i)=>w===y[i])};
const timerSig=a=>{const m=new Map();for(const s of a)for(const t of detectTimers(s)){const k=t.seconds+':'+t.label;m.set(k,(m.get(k)||0)+1)}return [...m].sort().map(([k,n])=>k+'*'+n).join('|')};
// "1. Chop… 2. Fry…", "Step 1: … Step 2: …" or one step per line → array of step strings
export function splitSteps(text){
  const local=localSplit(text);
  try{const E=engine();if(E){
    const s=(E.splitStepsText(String(text||''))||[]).map(x=>strip(clean(x))).filter(p=>p.length>2);
    // Keep every step the user typed: accept the engine split when its words and timers match the local split.
    if(s.length&&(!local.length||(sameWords(s,local)&&timerSig(s)===timerSig(local))))return s;
  }}catch{}
  return local;
}
export function fmtTime(s){s=Math.round(s);const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60,p=n=>String(n).padStart(2,'0');return h?`${h}:${p(m)}:${p(x)}`:`${m}:${p(x)}`}
const short=s=>s>=3600?`${+(s/3600).toFixed(2)} hr`:s>=60?`${+(s/60).toFixed(1).replace(/\.0$/,'')} min`:`${s} sec`;
const cap=w=>w?w[0].toUpperCase()+w.slice(1).toLowerCase():'Timer';
// Times in one step that deserve a timer, e.g. {label:"Simmer · 10–15 min", seconds:600}. Ranges use the lower end.
export function detectTimers(text){
  const out=[],seen=new Set();let d=[];
  try{d=engine()?.detectDurations(String(text))||[]}catch{}
  for(const x of d){
    const secs=Math.round(x.seconds);if(!(secs>=5&&secs<=172800))continue;
    const verb=x.label&&x.label!=='other'?x.label:(x.kind&&x.kind!=='other'?x.kind:'timer');
    const rng=x.rangeText?String(x.rangeText).replace(/(\d)\s*-\s*(\d)/,'$1–$2'):'';
    const key=verb+secs;if(seen.has(key))continue;seen.add(key);
    out.push({label:`${cap(verb)} · ${rng||short(secs)}`,seconds:secs});
  }
  return out;
}
// One call for everything: steps with their timers.
export function parseSteps(text){return splitSteps(text).map((t,i)=>({index:i,text:t,timers:detectTimers(t)}))}