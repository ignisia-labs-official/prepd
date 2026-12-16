import {LANGS} from './i18n.js';
const TF='https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.0/+esm',UA=navigator.userAgent;
const AP=/iPhone|iPad|iPod/.test(UA)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)||(/Macintosh/.test(UA)&&!/Chrome|Chromium|Edg|Firefox/.test(UA));
const lg=c=>LANGS.find(x=>x.c===c)||LANGS[0];
const get=k=>{try{return localStorage.getItem(k)}catch{return null}},set=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
let ctx=null,tts=null,asr=null,cur=null,paused=false,tok=0,hook=null,natC=null,natR=null,W=null,seq=0,mic=null,VS=null;
const cache=new Map(),pend=new Map(),SV=new Map();
const AC=()=>ctx||(ctx=new (window.AudioContext||window.webkitAudioContext)());
export const unlock=()=>{try{const a=AC();a.resume();const s=a.createBufferSource();s.buffer=a.createBuffer(1,1,22050);s.connect(a.destination);s.start()}catch{}};
export const size=c=>Math.round(((AP?0:65)+(c==='en'?40:45))/10)*10;
export const ready=c=>!!get('pbw_'+c);
const wk=()=>{
  if(W)return W;
  W=new Worker('tts-worker.js',{type:'module'});
  W.onmessage=e=>{const d=e.data,p=pend.get(d.id);if(!p)return;if(d.t==='p'){p.cb&&p.cb(d.p);return}pend.delete(d.id);d.t==='e'?p.rej(new Error(d.m)):p.res(d)};
  W.onerror=()=>{for(const p of pend.values())p.rej(new Error('tts'));pend.clear();try{W.terminate()}catch{}W=null;tts=null};
  return W;
};
const rpc=(m,cb)=>new Promise((res,rej)=>{const id=++seq;pend.set(id,{res,rej,cb});wk().postMessage({id,...m})});
const norm=s=>String(s||'').toLowerCase().trim().replace(/_/g,'-').replace(/^(nb|nn)(?=-|$)/,'no').replace(/^iw(?=-|$)/,'he').replace(/^in(?=-|$)/,'id');
const getVoices=()=>new Promise(r=>{
  try{
    const s=window.speechSynthesis;if(!s)return r([]);
    let d=0;
    const g=()=>{let l=[];try{l=s.getVoices()||[]}catch{}if(l.length&&!d){d=1;r(l)}};
    g();
    try{s.addEventListener?.('voiceschanged',g,{once:true})}catch{}
    s.onvoiceschanged=g;
    setTimeout(()=>{if(!d){d=1;try{r(s.getVoices()||[])}catch{r([])}}},1500);
  }catch{r([])}
});
const vs=()=>{if(VS)return VS;const p=getVoices();VS=p.then(l=>{if(!l.length)VS=null;return l});return VS};
const BAD=/\b(albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|ralph|kathy|agnes|princess|hysterical|deranged)\b/i;
async function best(c){
  if(SV.has(c))return SV.get(c);
  const want=norm(lg(c).b),f=want.split('-')[0];let b=null,bs=-9;
  for(const v of await vs()){
    if(!v.localService)continue;
    const l=norm(v.lang);if(l.split('-')[0]!==f)continue;
    const n=v.name||'',s=(/premium/i.test(n)?4:0)+(/enhanced|siri/i.test(n)?3:0)+(l===want?2:0)+(v.default?1:0)-(BAD.test(n)?5:0);
    if(s>bs){bs=s;b=v}
  }
  if(b)SV.set(c,b);return b;
}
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
  unlock();
  if(!tts||tts.c!==c){
    const L=lg(c);
    if(AP&&await best(c))tts={c,m:'sys'};
    else{
      try{const d=await rpc({op:'init',fam:L.f||c,reg:L.b.replace('-','_')},p=>cb(p*.6));tts={c,m:'piper',v:d.voice}}
      catch(e){if(!await best(c))throw e;tts={c,m:'sys'}}
    }
  }
  if(!(await nat(c))&&(!asr||asr.c!==c)){
    const T=await import(TF);
    asr={c,f:await T.pipeline('automatic-speech-recognition',c==='en'?'Xenova/whisper-tiny.en':'Xenova/whisper-tiny',{progress_callback:(f=>p=>{if(p&&p.status==='progress'&&p.total){f[p.file]=[p.loaded,p.total];let l=0,t=0;for(const v of Object.values(f)){l+=v[0];t+=v[1]}cb(.6+l/t*.4)}})({})})};
  }
  cb(1);set('pbw_'+c,tts.m==='sys'?'sys':tts.v);
}
const play=b=>new Promise((r,j)=>{
  try{
    const a=AC(),s=a.createBufferSource(),g=a.createGain(),t=a.currentTime,d=b.duration||.05;
    try{a.resume?.()}catch{}
    s.buffer=b;
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(1,t+.015);
    const e=Math.max(t+.015,t+d-.03);
    g.gain.setValueAtTime(1,e);g.gain.linearRampToValueAtTime(0,Math.max(e+.005,t+d));
    s.connect(g);g.connect(a.destination);
    s.onended=()=>r();s.onerror=()=>r();
    cur=s;s.start(t);
  }catch{j(new Error('play'))}
});
async function synth(t){
  const d=await rpc({op:'say',text:t,voice:tts.v});
  return AC().decodeAudioData(d.buf);
}
const parts=t=>(String(t).match(/[^.!?…;:\n。！？؟]+[.!?…;:。！？؟]*/g)||[String(t)]).map(x=>x.trim()).filter(Boolean);
const sysOne=async(t,c)=>{
  try{
    const v=SV.get(c)||await best(c);if(!v)return;
    const s=window.speechSynthesis;if(!s)return;
    await new Promise(r=>{try{const u=new SpeechSynthesisUtterance(t);u.voice=v;u.lang=v.lang;u.onend=u.onerror=()=>r();s.speak(u)}catch{r()}});
  }catch{}
};
const sess=t=>{try{if(AP&&navigator.audioSession)navigator.audioSession.type=t}catch{}};
export function stop(){tok++;try{cur&&cur.stop()}catch{}cur=null;try{speechSynthesis.cancel()}catch{}paused=false}
export async function speak(t,c){
  stop();const my=++tok;
  const ps=parts(t);
  if(!ps.length){if(mic){sess('play-and-record');mic.resume();hook&&hook()}return}
  paused=true;mic&&mic.pause();sess('playback');
  try{
    if(tts&&tts.m==='piper'){
      const buf=s=>{const k=tts.v+s,h=cache.get(k);if(h)return Promise.resolve(h);return synth(s).then(x=>{cache.set(k,x);if(cache.size>60)cache.delete(cache.keys().next().value);return x})};
      let nx=buf(ps[0]);
      for(let i=0;i<ps.length;i++){
        const b=await nx;if(my!==tok)return;
        nx=i+1<ps.length?buf(ps[i+1]):null;nx&&nx.catch(()=>{});
        await play(b);if(my!==tok)return;
      }
    }else for(const s of ps){if(my!==tok)return;await sysOne(s,c)}
  }catch{
    if(my===tok)for(const s of ps){if(my!==tok)return;await sysOne(s,c)}
  }
  finally{if(my===tok)setTimeout(()=>{if(my===tok){paused=false;sess(mic?'play-and-record':'playback');mic&&mic.resume();hook&&hook()}},400)}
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
  const ac=AC();ac.resume();
  const z=ac.createGain();z.gain.value=0;z.connect(ac.destination);
  let st=null,src=null,sp=null,fr=[],pre=[],talk=0,last=0,nf=.01,busy=0,voiced=0,on=1,opening=0;
  const reset=()=>{fr=[];pre=[];talk=0;voiced=0};
  const fin=async()=>{
    const f=fr,v=voiced;reset();if(v<4)return;
    busy=1;h.onThink();
    try{
      const o=await asr.f(rs16(join(f),ac.sampleRate),c==='en'?{}:(lg(c).w?{language:lg(c).w,task:'transcribe'}:{}));
      const t=String(o.text||'').replace(/\[[^\]]*\]|\([^)]*\)/g,' ').replace(/\s+/g,' ').trim();
      if(t)h.onText(t);
    }catch{}finally{busy=0}
  };
  const proc=e=>{
    if(!on)return;const d=new Float32Array(e.inputBuffer.getChannelData(0));
    if(paused||busy){reset();return}
    let s=0;for(let i=0;i<d.length;i++)s+=d[i]*d[i];
    const rms=Math.sqrt(s/d.length),thr=Math.max(.012,nf*3),now=performance.now();
    if(rms>thr){if(!talk){talk=1;fr=pre.slice();h.onHear('…')}voiced++;last=now}else if(!talk)nf=nf*.95+rms*.05;
    if(talk){fr.push(d);if(now-last>=2000||fr.length>ac.sampleRate/4096*25)fin()}
    else{pre.push(d);if(pre.length>3)pre.shift()}
  };
  const open=async()=>{
    if(!on||st||opening)return;opening=1;
    try{
      sess('play-and-record');
      const s=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:!AP,noiseSuppression:!AP,autoGainControl:!AP}});
      if(!on||paused){s.getTracks().forEach(t=>t.stop());sess('playback');return}
      st=s;src=ac.createMediaStreamSource(s);sp=ac.createScriptProcessor(4096,1,1);sp.onaudioprocess=proc;src.connect(sp);sp.connect(z);
    }catch(e){sess('playback');throw e}finally{opening=0}
  };
  const shut=()=>{try{sp&&(sp.onaudioprocess=null,sp.disconnect());src&&src.disconnect()}catch{}if(st)st.getTracks().forEach(t=>t.stop());st=src=sp=null;sess('playback')};
  await open();if(!st)throw new Error('mic');
  hook=reset;mic={pause(){shut();reset()},resume(){open().catch(()=>{})}};
  return()=>{on=0;hook=null;mic=null;shut();try{z.disconnect()}catch{}};
}
export async function listen(c,h){
  const SR=await nat(c);
  if(SR)return nl(SR,c,h);
  if(!asr||asr.c!==c)throw new Error('stt');
  return wl(c,h);
}
