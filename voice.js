import {LANGS} from './i18n.js';
const TF='https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.0/+esm';
const lg=c=>LANGS.find(x=>x.c===c)||LANGS[0];
const get=k=>{try{return localStorage.getItem(k)}catch{return null}},set=k=>{try{localStorage.setItem(k,'1')}catch{}};
let ctx=null,tts=null,asr=null,cur=null,paused=false,tok=0,hook=null,natC=null,natR=null,W=null,seq=0;const cache=new Map(),pend=new Map();
const AC=()=>ctx||(ctx=new (window.AudioContext||window.webkitAudioContext)());
export const unlock=()=>{try{const a=AC();a.resume();const s=a.createBufferSource();s.buffer=a.createBuffer(1,1,22050);s.connect(a.destination);s.start()}catch{}};
export const mem=()=>navigator.deviceMemory||0;
export const kind=c=>c==='en'&&mem()>=6?'kokoro':'piper';
export const size=c=>Math.round(((kind(c)==='kokoro'?92:65)+(c==='en'?40:45))/10)*10;
export const ready=c=>!!get(`pbv_${kind(c)}_${c}`);
const wk=()=>{
  if(W)return W;
  W=new Worker('tts-worker.js',{type:'module'});
  W.onmessage=e=>{const d=e.data,p=pend.get(d.id);if(!p)return;if(d.t==='p'){p.cb&&p.cb(d.p);return}pend.delete(d.id);d.t==='e'?p.rej(new Error(d.m)):p.res(d)};
  W.onerror=()=>{for(const p of pend.values())p.rej(new Error('tts'));pend.clear();try{W.terminate()}catch{}W=null;tts=null};
  return W;
};
const rpc=(m,cb)=>new Promise((res,rej)=>{const id=++seq;pend.set(id,{res,rej,cb});wk().postMessage({id,...m})});
async function nat(c){
  if(natC===c)return natR;
  natC=c;natR=null;
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR||!SR.available||!('processLocally'in SR.prototype))return null;
  const o={langs:[lg(c).b],processLocally:true};
  try{let a=await SR.available(o);if(a==='downloadable'||a==='downloading'){await SR.install(o);a=await SR.available(o)}if(a==='available')natR=SR}catch{}
  return natR;
}
export async function prepare(c,cb=()=>{}){
  unlock();const k=kind(c),L=lg(c);
  if(!tts||tts.k!==k||tts.c!==c){await rpc({op:'init',kind:k,voice:L.v},p=>cb(p*.6));tts={k,c}}
  if(!(await nat(c))&&(!asr||asr.c!==c)){
    const T=await import(TF);
    asr={c,f:await T.pipeline('automatic-speech-recognition',c==='en'?'Xenova/whisper-tiny.en':'Xenova/whisper-tiny',{progress_callback:(f=>p=>{if(p&&p.status==='progress'&&p.total){f[p.file]=[p.loaded,p.total];let l=0,t=0;for(const v of Object.values(f)){l+=v[0];t+=v[1]}cb(.6+l/t*.4)}})({})})};
  }
  cb(1);set(`pbv_${k}_${c}`);
}
const play=b=>new Promise(r=>{const s=AC().createBufferSource();s.buffer=b;s.connect(ctx.destination);s.onended=r;cur=s;s.start()});
async function synth(t,c){
  const d=await rpc({op:'say',text:t,voice:lg(c).v});
  if(d.t==='k'){const b=AC().createBuffer(1,d.audio.length,d.sr);b.copyToChannel(d.audio,0);return b}
  return AC().decodeAudioData(d.buf);
}
const parts=t=>(String(t).match(/[^.!?…;:\n]+[.!?…;:]*/g)||[String(t)]).map(x=>x.trim()).filter(Boolean);
const sys=(t,c)=>new Promise(r=>{try{const s=speechSynthesis,v=s.getVoices().find(x=>x.localService&&x.lang.toLowerCase().startsWith(c));if(!v)return r();const u=new SpeechSynthesisUtterance(t);u.voice=v;u.lang=v.lang;u.onend=u.onerror=r;s.speak(u)}catch{r()}});
export function stop(){tok++;try{cur&&cur.stop()}catch{}cur=null;try{speechSynthesis.cancel()}catch{}paused=false}
export async function speak(t,c){
  stop();const my=++tok;paused=true;
  const buf=s=>{const k=c+s,h=cache.get(k);if(h)return Promise.resolve(h);return synth(s,c).then(x=>{cache.set(k,x);if(cache.size>60)cache.delete(cache.keys().next().value);return x})};
  try{
    if(tts){
      const ps=parts(t);let nx=buf(ps[0]);
      for(let i=0;i<ps.length;i++){
        const b=await nx;if(my!==tok)return;
        nx=i+1<ps.length?buf(ps[i+1]):null;nx&&nx.catch(()=>{});
        await play(b);if(my!==tok)return;
      }
    }else await sys(t,c);
  }catch{if(my===tok)await sys(t,c)}
  finally{if(my===tok)setTimeout(()=>{if(my===tok){paused=false;hook&&hook()}},400)}
}
function nl(SR,c,h){
  let on=1,r,t,buf='',fails=0,t1=0;
  const fire=()=>{const s=buf.trim();buf='';hook&&hook();if(s)h.onText(s)};
  const go=()=>{
    if(!on)return;t1=performance.now();r=new SR();r.lang=lg(c).b;r.continuous=true;r.interimResults=true;r.processLocally=true;
    r.onresult=e=>{if(paused)return;buf=[...e.results].map(x=>x[0].transcript).join(' ');h.onHear(buf);clearTimeout(t);t=setTimeout(fire,2000)};
    r.onend=()=>{
      if(!on)return;
      fails=performance.now()-t1<1500?fails+1:0;
      if(fails>6){on=0;h.onError();return}
      setTimeout(go,fails>2?800:150);
    };
    r.onerror=e=>{if(e.error==='not-allowed'||e.error==='service-not-allowed'||e.error==='language-not-supported'){on=0;h.onError()}};
    try{r.start()}catch{}
  };
  hook=()=>{buf='';clearTimeout(t);try{r.abort()}catch{}};
  go();
  return()=>{on=0;hook=null;clearTimeout(t);try{r.abort()}catch{}};
}
const join=fs=>{let n=0;for(const f of fs)n+=f.length;const o=new Float32Array(n);let i=0;for(const f of fs){o.set(f,i);i+=f.length}return o};
const rs16=(x,sr)=>{if(sr===16000)return x;const k=sr/16000,n=Math.floor(x.length/k),o=new Float32Array(n);for(let i=0;i<n;i++){const p=i*k,a=Math.floor(p),f=p-a;o[i]=x[a]*(1-f)+(x[a+1]??x[a])*f}return o};
async function wl(c,h){
  const st=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
  const ac=AC();ac.resume();
  const src=ac.createMediaStreamSource(st),sp=ac.createScriptProcessor(4096,1,1),z=ac.createGain();z.gain.value=0;
  let fr=[],pre=[],talk=0,last=0,nf=.01,busy=0,voiced=0,on=1;
  const reset=()=>{fr=[];pre=[];talk=0;voiced=0};
  const fin=async()=>{
    const f=fr,v=voiced;reset();if(v<4)return;
    busy=1;h.onThink();
    try{
      const o=await asr.f(rs16(join(f),ac.sampleRate),c==='en'?{}:{language:lg(c).w,task:'transcribe'});
      const t=String(o.text||'').replace(/\[[^\]]*\]|\([^)]*\)/g,' ').replace(/\s+/g,' ').trim();
      if(t)h.onText(t);
    }catch{}finally{busy=0}
  };
  sp.onaudioprocess=e=>{
    if(!on)return;const d=new Float32Array(e.inputBuffer.getChannelData(0));
    if(paused||busy){reset();return}
    let s=0;for(let i=0;i<d.length;i++)s+=d[i]*d[i];
    const rms=Math.sqrt(s/d.length),thr=Math.max(.012,nf*3),now=performance.now();
    if(rms>thr){if(!talk){talk=1;fr=pre.slice();h.onHear('…')}voiced++;last=now}else if(!talk)nf=nf*.95+rms*.05;
    if(talk){fr.push(d);if(now-last>=2000||fr.length>ac.sampleRate/4096*25)fin()}
    else{pre.push(d);if(pre.length>3)pre.shift()}
  };
  src.connect(sp);sp.connect(z);z.connect(ac.destination);hook=reset;
  return()=>{on=0;hook=null;try{sp.disconnect();src.disconnect();z.disconnect()}catch{}st.getTracks().forEach(t=>t.stop())};
}
export async function listen(c,h){
  const SR=await nat(c);
  if(SR)return nl(SR,c,h);
  if(!asr||asr.c!==c)throw new Error('stt');
  return wl(c,h);
}
