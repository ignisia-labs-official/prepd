const PP='https://cdn.jsdelivr.net/npm/@mintplex-labs/piper-tts-web@1.0.4/+esm';

const RK={medium:1,high:2};
let p=null,cat=null,q=Promise.resolve();
async function pick(fam,reg){
  try{
    if(!cat){const a=await p.voices();cat=Array.isArray(a)?a:Object.values(a)}
    const exact=cat.filter(v=>v.language&&v.language.family===fam&&v.language.code===reg&&RK[v.quality]).sort((a,b)=>(RK[b.quality]||0)-(RK[a.quality]||0))[0];
    if(exact)return exact.key;
  }catch{}
  return null;
}
const run=async d=>{
  const {id,op}=d;
  try{
    if(op==='init'){
      p=p||await import(PP);
      const v=await pick(d.fam,d.reg);
      if(!v)throw new Error('nov');
      await p.download(v,x=>x&&x.total&&postMessage({id,t:'p',p:x.loaded/x.total}));
      return postMessage({id,t:'d',voice:v});
    }
    if(!p)throw new Error('not ready');
    const buf=await(await p.predict({text:d.text,voiceId:d.voice})).arrayBuffer();
    postMessage({id,t:'w',buf},[buf]);
  }catch(e){postMessage({id,t:'e',m:String(e&&e.message||e)})}
};
onmessage=e=>{q=q.then(()=>run(e.data))};