const KK='https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm',PP='https://cdn.jsdelivr.net/npm/@mintplex-labs/piper-tts-web@1.0.4/+esm';
let m=null,q=Promise.resolve();
const run=async d=>{
  const {id,op}=d;
  try{
    if(op==='init'){
      if(d.kind==='kokoro'){
        if(!m||m.k!=='kokoro'){
          const f={},{KokoroTTS}=await import(KK);
          m={k:'kokoro',m:await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX',{dtype:'q8',device:'wasm',progress_callback:p=>{if(p&&p.status==='progress'&&p.total){f[p.file]=[p.loaded,p.total];let l=0,t=0;for(const v of Object.values(f)){l+=v[0];t+=v[1]}postMessage({id,t:'p',p:l/t})}}})};
        }
      }else{
        const p=m&&m.k==='piper'?m.m:await import(PP);
        await p.download(d.voice,x=>x&&x.total&&postMessage({id,t:'p',p:x.loaded/x.total}));
        m={k:'piper',m:p};
      }
      return postMessage({id,t:'d'});
    }
    if(m.k==='kokoro'){
      const a=await m.m.generate(d.text,{voice:'af_heart'});
      return postMessage({id,t:'k',audio:a.audio,sr:a.sampling_rate},[a.audio.buffer]);
    }
    const buf=await(await m.m.predict({text:d.text,voiceId:d.voice})).arrayBuffer();
    postMessage({id,t:'w',buf},[buf]);
  }catch(e){postMessage({id,t:'e',m:String(e&&e.message||e)})}
};
onmessage=e=>{q=q.then(()=>run(e.data))};
