const PP='https://cdn.jsdelivr.net/npm/@mintplex-labs/piper-tts-web@1.0.4/+esm';
const FB={en:'en_US-hfc_female-medium',es:'es_ES-davefx-medium',fr:'fr_FR-siwis-medium',de:'de_DE-thorsten-medium',it:'it_IT-paola-medium',pt:'pt_BR-faber-medium',nl:'nl_NL-mls_5809-low',ru:'ru_RU-irina-medium',pl:'pl_PL-gosia-medium',uk:'uk_UA-ukrainian_tts-medium',zh:'zh_CN-huayan-medium',tr:'tr_TR-dfki-medium',sv:'sv_SE-nst-medium',cs:'cs_CZ-jirka-medium',vi:'vi_VN-vais1000-medium'};
const RK={x_low:0,low:1,high:2,medium:3};
let p=null,cat=null,q=Promise.resolve();
async function pick(fam,reg){
  try{
    if(!cat){const a=await p.voices();cat=Array.isArray(a)?a:Object.values(a)}
    const c=cat.filter(v=>v.language&&v.language.family===fam).sort((a,b)=>((b.language.code===reg)-(a.language.code===reg))||((RK[b.quality]??0)-(RK[a.quality]??0)));
    const exact=c.find(v=>v.language.code===reg);if(exact)return exact.key;
    const sameLocale=c.find(v=>v.language.code.split('_')[0]===reg.split('_')[0]);if(sameLocale)return sameLocale.key;
  }catch{}
  return FB[fam]||null;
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