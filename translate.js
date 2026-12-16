const O={es:['Xenova/opus-mt-en-es',''],fr:['Xenova/opus-mt-en-fr',''],de:['Xenova/opus-mt-en-de',''],it:['Xenova/opus-mt-en-it',''],ru:['Xenova/opus-mt-en-ru',''],zh:['Xenova/opus-mt-en-zh',''],nl:['Xenova/opus-mt-en-nl',''],sv:['Xenova/opus-mt-en-sv',''],cs:['Xenova/opus-mt-en-cs',''],vi:['Xenova/opus-mt-en-vi',''],uk:['Xenova/opus-mt-en-uk',''],pt:['Xenova/opus-mt-en-ROMANCE','>>pt<< '],pl:['Xenova/opus-mt-en-mul','>>pol<< '],tr:['Xenova/opus-mt-en-mul','>>tur<< '],ar:['Xenova/opus-mt-en-ar',''],hi:['Xenova/opus-mt-en-hi',''],fi:['Xenova/opus-mt-en-fi',''],ro:['Xenova/opus-mt-en-ro',''],da:['Xenova/opus-mt-en-da',''],hu:['Xenova/opus-mt-en-hu',''],id:['Xenova/opus-mt-en-id',''],af:['Xenova/opus-mt-en-af','']};
const N={es:'spa_Latn',fr:'fra_Latn',de:'deu_Latn',it:'ita_Latn',pt:'por_Latn',nl:'nld_Latn',ru:'rus_Cyrl',pl:'pol_Latn',uk:'ukr_Cyrl',zh:'zho_Hans',tr:'tur_Latn',sv:'swe_Latn',cs:'ces_Latn',vi:'vie_Latn',af:'afr_Latn',ar:'arb_Arab',bn:'ben_Beng',bg:'bul_Cyrl',ca:'cat_Latn',cy:'cym_Latn',da:'dan_Latn',et:'est_Latn',eu:'eus_Latn',fa:'pes_Arab',fi:'fin_Latn',gl:'glg_Latn',ka:'kat_Geor',el:'ell_Grek',gu:'guj_Gujr',he:'heb_Hebr',hi:'hin_Deva',hu:'hun_Latn',hy:'hye_Armn',id:'ind_Latn',is:'isl_Latn',ja:'jpn_Jpan',kn:'kan_Knda',kk:'kaz_Cyrl',ko:'kor_Hang',ku:'kmr_Latn',lb:'ltz_Latn',lt:'lit_Latn',lv:'lvs_Latn',ml:'mal_Mlym',mr:'mar_Deva',ne:'npi_Deva',no:'nob_Latn',ro:'ron_Latn',si:'sin_Sinh',sk:'slk_Latn',sl:'slv_Latn',sq:'als_Latn',sr:'srp_Cyrl',sw:'swh_Latn',ta:'tam_Taml',te:'tel_Telu',th:'tha_Thai',ur:'urd_Arab',uz:'uzn_Latn'};
const NOSP=new Set(['zh','ja','th']);
let W=null,seq=0;const pend=new Map();
const wk=()=>{
  if(W)return W;
  W=new Worker('translate-worker.js',{type:'module'});
  W.onmessage=e=>{const d=e.data,p=pend.get(d.id);if(!p)return;if(d.t==='p'){p.cb&&p.cb(d.p);return}pend.delete(d.id);d.t==='e'?p.rej(new Error(d.m)):p.res(d)};
  W.onerror=()=>{for(const p of pend.values())p.rej(new Error('translate'));pend.clear();try{W.terminate()}catch{}W=null};
  return W;
};
const rpc=(m,cb)=>new Promise((res,rej)=>{const id=++seq;pend.set(id,{res,rej,cb});wk().postMessage({id,...m})});
export const has=c=>!!(O[c]||N[c]);
export async function load(c,cb){
  const k=[];
  if(O[c])k.push({id:O[c][0],mode:'opus'});
  if(N[c])k.push({id:'Xenova/nllb-200-distilled-600M',mode:'nllb'});
  if(!k.length)throw new Error('unsupported');
  await rpc({op:'init',cands:k},cb);
}
export async function run(texts,c){
  const o=O[c];
  return (await rpc({op:'tr',texts,prefix:o?o[1]:'',nllb:N[c]||'',sep:NOSP.has(c)?'':' '})).r;
}
