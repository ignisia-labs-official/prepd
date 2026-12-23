// Pure helpers for turning noisy OCR receipt text into clean ingredient lines.
// Kept free of DOM/browser APIs so it can be tested under node:test.
const SKIP=/\b(total|sub\s*total|grand\s*total|gst\w*|gstin|cgst|sgst|igst|vat|tax|taxable|change|cash|card|credit|debit|upi|txn|transaction|visa|master\s*card|rupay|amex|paytm|phonepe|gpay|thank|thanks|invoice|bill|receipt|time|discount|saved|savings|balance|store|phone|tel|mob|www|http\S*|round\w*|amount|qty|rate|price|hsn|fssai|cashier|order|paid|payment|tender|loyalty|points|coupon|offer|customer|address|welcome|visit|items?|description|particulars|carry\s*bag|pos|terminal|barcode|batch|mfg|exp|delivery|packing|parcel|service\s*charge|tip|gratuity|token|duplicate|counter|branch|gst\s*no|cin|contact|email|feedback|exchange|return|policy|thank\s*you|inclusive|inclusive\s*of\s*all\s*taxes|saved\s*rs)\b/i;
const U={kg:'kg',kgs:'kg',kilogram:'kg',kilograms:'kg',g:'g',gm:'g',gms:'g',grm:'g',gr:'g',gram:'g',grams:'g',ml:'ml',mls:'ml',l:'l',lt:'l',lts:'l',ltr:'l',ltrs:'l',litre:'l',litres:'l',liter:'l',liters:'l',pcs:'pcs',pc:'pcs',piece:'pcs',pieces:'pcs',pkt:'pcs',pkts:'pcs',pk:'pcs',pack:'pcs',packs:'pcs',packet:'pcs',packets:'pcs',bag:'pcs',bags:'pcs',box:'pcs',boxes:'pcs',can:'pcs',cans:'pcs',tin:'pcs',tins:'pcs',jar:'pcs',jars:'pcs',btl:'pcs',btls:'pcs',bottle:'pcs',bottles:'pcs',dozen:'dozen',dz:'dozen',sheet:'pcs',sheets:'pcs',roll:'pcs',rolls:'pcs',tablet:'pcs',tablets:'pcs',capsule:'pcs',capsules:'pcs',sachet:'pcs',sachets:'pcs',pod:'pcs',pods:'pcs',stick:'pcs',sticks:'pcs',bar:'pcs',bars:'pcs',loaf:'pcs',loaves:'pcs',bunch:'pcs',bunches:'pcs',bulb:'pcs',bulbs:'pcs',head:'pcs',heads:'pcs',tray:'pcs',trays:'pcs',carton:'pcs',cartons:'pcs',pouch:'pcs',pouches:'pcs'};
const UNIT_SRC='kilograms?|kgs?|grams?|gms?|grm|gr|g|mls?|ltrs?|litres?|liters?|lts?|lt|l|packets?|pkts?|packs?|pieces?|pcs?|pc|pk|dozen|dz|bags?|box(?:es)?|cans?|tins?|jars?|btls?|bottles?|sheets?|rolls?|tablets?|capsules?|sachets?|pods?|sticks?|bars?|loaves?|loaf|bunch(?:es)?|bulbs?|heads?|trays?|cartons?|pouches?';
const UNIT_RE=new RegExp(`(\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:[.,]\\d+)?)\\s*(${UNIT_SRC})\\b`);
const NAME_NOISE=/^(?:rs|mrp|pkt|pkts|pack|packs|net|wt|gm|gms|kg|ml|ltr|qty|pcs|pc|no|nos|x|inr|and|of)$/;
const META=/\b(?:pan\s*[:\-]?\s*[a-z]{5}\d{4}[a-z]|tin\s*[:\-]?\s*\d{6,}|date\s*:)/i;
const FRACTIONS={'¼':.25,'½':.5,'¾':.75,'⅐':1/7,'⅑':1/9,'⅒':.1,'⅓':1/3,'⅔':2/3,'⅕':.2,'⅖':.4,'⅗':.6,'⅘':.8,'⅙':1/6,'⅚':5/6,'⅛':.125,'⅜':.375,'⅝':.625,'⅞':.875};
const FRAC_CHARS='[¼½¾⅐⅑⅒⅓⅔⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]';
const expandFractions=s=>String(s ?? '')
  .replace(new RegExp(`(\\d+)\\s*(${FRAC_CHARS})`,'g'),(m,w,f)=>String(+(+w+FRACTIONS[f]).toFixed(4)))
  .replace(new RegExp(FRAC_CHARS,'g'),m=>String(+FRACTIONS[m].toFixed(4)));
const parseNum=s=>{
  const t=String(s||'').trim();
  const n=/^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(t)?t.replace(/,/g,''):/^\d+,\d+$/.test(t)?t.replace(',','.'):t;
  return parseFloat(n);
};
const cleanText=s=>String(s ?? '').normalize('NFKC').replace(/[⁄∕]/g,'/').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/[|¦]/g,' ').replace(/[×*]/g,' x ').replace(/[₹$€£¥]/g,' ').replace(/\brs\.?\s*/g,' ').replace(/\binr\b/g,' ').replace(/\s+/g,' ').trim().toLowerCase();

export function receiptLine(raw){
  let l=cleanText(expandFractions(raw));
  if(!l)return null;
  // Reject date and time lines before slash fractions are converted.
  if(/\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}/.test(l)||/\b\d{1,2}:\d{2}\b/.test(l))return null;
  if(l.replace(/[^\p{L}\p{N}]/gu,'').length<3)return null;
  // Labeled price metadata can share a line with a real item: "Milk 500 ml MRP 45.00".
  // Only drop a trailing single-letter tax code; never the first letter of the next word ("MRP 45.00 Milk").
  l=l.replace(/\b(?:mrp|m\.r\.p\.?|rate|price)\b\s*(?:[:=]|rs\.?)?\s*\d+(?:[.,]\d+)?(?:\s+[a-z*](?![a-z]))?/gi,' ').replace(/\s+/g,' ').trim();
  if(!l)return null;
  // Slash fractions (after date rejection), including mixed numbers such as "1 1/2".
  l=l.replace(/\b(\d+)\s+(\d+)\s*\/\s*(\d+)\b/g,(m,w,a,b)=>(+b?String(+(+w + +a/+b).toFixed(4)):m))
     .replace(/\b(\d+)\s*\/\s*(\d+)\b/g,(m,a,b)=>(+b?String(+(+a/+b).toFixed(4)):m));
  if(SKIP.test(l)||META.test(l))return null;
  let n=1,u=null,c=1,hadUnit=false,mult=false;
  // Rate columns: "2 @ 45.00", "2@45", "@ 45.00", "@45/kg". The count before @ is a pack count.
  // An @ column is never a trailing pack count, so strip every @ rate before the price/pack rules.
  const hasAt=l.includes('@');
  if(hasAt){
    l=l.replace(/\b(\d{1,3})\s*@\s*(?:rs\.?\s*)?\d+(?:[.,]\d+)?(?:\s*(?:\/|per)\s*[a-z]+)?/g,(m,q)=>{const k=+q;if(k>0){c*=k;mult=true}return ' '});
    l=l.replace(/@\s*(?:rs\.?\s*)?\d+(?:[.,]\d+)?(?:\s*(?:\/|per)\s*[a-z]+)?/g,' ').replace(/@/g,' ');
    l=l.replace(/\s+/g,' ').trim();
  }
  // Compact multipacks: "500mlx2" and "2x500ml".
  l=l.replace(new RegExp(`\\b(\\d{1,3})\\s*x\\s*(\\d{1,4}(?:[.,]\\d+)?)\\s*(${UNIT_SRC})\\b`,'gi'),'$1 x $2 $3')
     .replace(new RegExp(`\\b(\\d{1,4}(?:[.,]\\d+)?)\\s*(${UNIT_SRC})\\s*x\\s*(\\d{1,3})\\b`,'gi'),'$1 $2 x $3');
  // Strip trailing price columns (e.g. "45.00", "45.00 90.00", "45.00 A").
  const before=l;l=l.replace(/(?:\s+\d{1,5}[.,]\d{2}(?:\s+[a-z*](?![a-z]))?)+\s*$/,' ');const hadPrice=l!==before;
  const m=l.match(UNIT_RE);
  if(m){
    const v=parseNum(m[1]);if(!(v>0))return null;
    u=U[m[2]]||null;l=l.replace(m[0],' ');hadUnit=true;
    if(u==='pcs'){c*=v;u=null}
    else if(u==='dozen'){c*=v*12;u=null}
    else n=v;
  }
  if(!mult){
    const x=l.match(/\b(\d{1,3})\s*x\s+|\s+x\s*(\d{1,3})\b/);
    if(x){c*=+(x[1]||x[2]);mult=true;l=l.replace(x[0],' ')}
    else{
      // A leading count is only a pack count when a price column exists (not a brand such as "5 Star").
      const q=hadPrice?l.match(/^\s*(\d{1,2})\s+(?=\p{L})/u):null;
      if(q){c*=+q[1];mult=true;l=l.replace(q[0],' ')}
    }
  }
  // Trailing count column, e.g. "MILK 500 ML 2 120.00". Only trust it after a real price column, and never with @.
  if(!mult&&hadPrice&&!hasAt){const t=l.match(/\s+(\d{1,2})\s*$/);if(t&&+t[1]>0){c*=+t[1];l=l.replace(t[0],' ')}}
  // Keep a leading brand number ("5 Star") when it was not consumed as a pack count.
  const lead=(l.match(/^\s*(\d{1,2})\s+(?=\p{L})/u)||[])[1];
  let name=l.replace(/[^\p{L}\p{N}\s]+/gu,' ').replace(/\b\d+(?:[.,]\d+)?\b/g,' ').split(/\s+/).filter(w=>w.length>1&&!NAME_NOISE.test(w)&&/\p{L}/u.test(w)).join(' ').trim();
  if(lead&&name&&!name.startsWith(lead+' '))name=lead+' '+name;
  if(name.length<3)return null;
  const qty=+(n*c).toFixed(2),cnt=+(c).toFixed(2);
  return u&&u!=='pcs'?`${qty} ${u} ${name}`:`${cnt} ${name}`;
}
export function receiptLines(text){
  const out=[];
  for(const raw of String(text ?? '').split(/\r?\n/)){
    const line=receiptLine(raw);if(!line)continue;
    if(out.length&&out[out.length-1]===line)continue;
    out.push(line);
  }
  return out;
}
export function ocrLines(data){
  const lines=Array.isArray(data?.lines)?data.lines:[];
  const ls=lines.length?lines:(data?.blocks||[]).flatMap(b=>(b?.paragraphs||[]).flatMap(p=>p?.lines||[]));
  if(Array.isArray(ls)&&ls.length)return ls.map(l=>({text:String(l?.text??''),conf:typeof l?.confidence==='number'?l.confidence:null,bbox:l?.bbox||null}));
  const txt=String(data?.text??'');if(!txt.trim())return [];
  return txt.split(/\r?\n/).map(text=>({text,conf:null,bbox:null}));
}
export function mergeEntries(entries){
  const map=new Map(),out=[];
  for(const e of Array.isArray(entries)?entries:[]){
    if(!e||!e.line)continue;
    const k=e.line.toLowerCase().replace(/\s+/g,' ').trim(),prev=map.get(k);
    if(prev){if((e.conf??-1)>(prev.conf??-1)){if(e.src)prev.src=e.src;if(e.conf!=null)prev.conf=e.conf}continue}
    const item={...e,line:e.line};map.set(k,item);out.push(item);
  }
  return out;
}
export function entriesFromData(data,snapFn){
  const out=[];
  for(const l of ocrLines(data)){
    const line=receiptLine(l.text);if(!line)continue;
    out.push({line,conf:l.conf,src:l.bbox&&snapFn?{snap:()=>snapFn(l.bbox)}:undefined});
  }
  return out;
}
