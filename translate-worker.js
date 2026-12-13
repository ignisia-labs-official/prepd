const TF='https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.0/+esm';
let p=null,mid='',q=Promise.resolve();
const split=t=>t.match(/[^.!?。！？]+[.!?。！？]*\s*/g)||[t];
const run=async d=>{
  const id=d.id;
  try{
    if(d.op==='init'){
      if(mid!==d.model){
        const T=await import(TF),f={};
        p=await T.pipeline('translation',d.model,{dtype:'q8',progress_callback:x=>{if(x&&x.status==='progress'&&x.total){f[x.file]=[x.loaded,x.total];let l=0,t=0;for(const v of Object.values(f)){l+=v[0];t+=v[1]}postMessage({id,t:'p',p:l/t})}}});
        mid=d.model;
      }
      return postMessage({id,t:'d'});
    }
    if(!p)throw new Error('not ready');
    const parts=[],idx=[];
    d.texts.forEach((t,i)=>split(String(t)).forEach(s=>{if(s.trim()){parts.push(d.prefix+s.trim());idx.push(i)}}));
    const r=d.texts.map(()=>[]);
    for(let i=0;i<parts.length;i+=12){
      const o=await p(parts.slice(i,i+12),{max_new_tokens:256});
      (Array.isArray(o)?o:[o]).forEach((x,k)=>r[idx[i+k]].push(x.translation_text));
    }
    postMessage({id,t:'r',r:r.map(a=>a.join(d.sep))});
  }catch(e){postMessage({id,t:'e',m:String(e&&e.message||e)})}
};
onmessage=e=>{q=q.then(()=>run(e.data))};
