const PP='https://cdn.jsdelivr.net/npm/@mintplex-labs/piper-tts-web@1.0.4/+esm';
let p=null,v='',q=Promise.resolve();
const run=async d=>{
  const {id,op}=d;
  try{
    if(op==='init'){
      p=p||await import(PP);
      if(v!==d.voice){await p.download(d.voice,x=>x&&x.total&&postMessage({id,t:'p',p:x.loaded/x.total}));v=d.voice}
      return postMessage({id,t:'d'});
    }
    if(!p)throw new Error('not ready');
    const buf=await(await p.predict({text:d.text,voiceId:d.voice})).arrayBuffer();
    postMessage({id,t:'w',buf},[buf]);
  }catch(e){postMessage({id,t:'e',m:String(e&&e.message||e)})}
};
onmessage=e=>{q=q.then(()=>run(e.data))};
