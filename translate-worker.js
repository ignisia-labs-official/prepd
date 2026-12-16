const TF='https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.0/+esm';
let p=null,mode='',q=Promise.resolve();
const split=t=>{
  const s=String(t),out=[];let a=0;
  for(let i=0;i<s.length;i++){
    const ch=s[i];
    if(ch==='.'||ch==='!'||ch==='?'||ch==='。'||ch==='！'||ch==='？'){
      const nx=s[i+1];
      if(ch==='.'&&/\d/.test(s[i-1]||'')&&/\d/.test(nx||''))continue;
      if((ch==='.'||ch==='!'||ch==='?')&&nx&&!/\s/.test(nx))continue;
      out.push(s.slice(a,i+1));a=i+1;
    }
  }
  if(a<s.length)out.push(s.slice(a));
  return out.length?out:[s];
};
const run=async d=>{
  const id=d.id;
  try{
    if(d.op==='init'){
      if(!p){
        const T=await import(TF);let err=null;
        for(const c of d.cands){
          try{
            const f={};
            p=await T.pipeline('translation',c.id,{dtype:'q8',progress_callback:x=>{if(x&&x.status==='progress'&&x.total){f[x.file]=[x.loaded,x.total];let l=0,t=0;for(const v of Object.values(f)){l+=v[0];t+=v[1]}postMessage({id,t:'p',p:l/t})}}});
            mode=c.mode;err=null;break;
          }catch(e){err=e;p=null}
        }
        if(!p)throw err||new Error('no model');
      }
      return postMessage({id,t:'d',mode});
    }
    if(!p)throw new Error('not ready');
    const parts=[];
    d.texts.forEach((t,i)=>split(t).forEach(s=>{s=s.trim();if(s)parts.push({i,s})}));
    if(!parts.length)return postMessage({id,t:'r',r:d.texts.map(x=>String(x))});
    const ord=parts.map((_,k)=>k).sort((a,b)=>parts[a].s.length-parts[b].s.length),out=new Array(parts.length);
    const opt=mode==='nllb'?{src_lang:'eng_Latn',tgt_lang:d.nllb,max_new_tokens:200,num_beams:1}:{max_new_tokens:200,num_beams:1};
    for(let k=0;k<ord.length;k+=8){
      const idx=ord.slice(k,k+8),o=await p(idx.map(j=>(mode==='opus'?d.prefix:'')+parts[j].s),opt);
      (Array.isArray(o)?o:[o]).forEach((x,m)=>{out[idx[m]]=x.translation_text});
    }
    const r=d.texts.map(()=>[]);
    parts.forEach((x,k)=>r[x.i].push(out[k]||x.s));
    postMessage({id,t:'r',r:r.map(a=>a.join(d.sep))});
  }catch(e){postMessage({id,t:'e',m:String(e&&e.message||e)})}
};
onmessage=e=>{q=q.then(()=>run(e.data))};
