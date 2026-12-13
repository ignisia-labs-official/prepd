const M={es:['Xenova/opus-mt-en-es',''],fr:['Xenova/opus-mt-en-fr',''],de:['Xenova/opus-mt-en-de',''],it:['Xenova/opus-mt-en-it',''],ru:['Xenova/opus-mt-en-ru',''],zh:['Xenova/opus-mt-en-zh',''],nl:['Xenova/opus-mt-en-nl',''],sv:['Xenova/opus-mt-en-sv',''],cs:['Xenova/opus-mt-en-cs',''],vi:['Xenova/opus-mt-en-vi',''],uk:['Xenova/opus-mt-en-uk',''],pt:['Xenova/opus-mt-en-ROMANCE','>>pt<< '],pl:['Xenova/opus-mt-en-mul','>>pol<< '],tr:['Xenova/opus-mt-en-mul','>>tur<< ']};
let W=null,seq=0;const pend=new Map();
const wk=()=>{
  if(W)return W;
  W=new Worker('translate-worker.js',{type:'module'});
  W.onmessage=e=>{const d=e.data,p=pend.get(d.id);if(!p)return;if(d.t==='p'){p.cb&&p.cb(d.p);return}pend.delete(d.id);d.t==='e'?p.rej(new Error(d.m)):p.res(d)};
  W.onerror=()=>{for(const p of pend.values())p.rej(new Error('translate'));pend.clear();try{W.terminate()}catch{}W=null};
  return W;
};
const rpc=(m,cb)=>new Promise((res,rej)=>{const id=++seq;pend.set(id,{res,rej,cb});wk().postMessage({id,...m})});
export const has=c=>!!M[c];
export async function load(c,cb){
  const m=M[c];if(!m)throw new Error('unsupported');
  await rpc({op:'init',model:m[0]},cb);
}
export async function run(texts,c){
  const m=M[c];if(!m)throw new Error('unsupported');
  return (await rpc({op:'tr',texts,prefix:m[1],sep:c==='zh'?'':' '})).r;
}
