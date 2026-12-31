import {db,today,scheduleAutoBackup} from './db.js';
import {engine} from './engine.js';
import {nk} from './inventoryEngine.js';
export const SOON=4,LOCS=['fridge','freezer','pantry'],LOCL={fridge:'Fridge',freezer:'Freezer',pantry:'Pantry'};
const R=[
[/\b(canned|tinned|tetra|condensed|evaporated|coconut (milk|cream)|peanut butter|paste|pur[eé]e|passata|ketchup|sauce|pickles?|achar|jam|honey|stock|broth|spread|vinegar|powder|dried|dry|roasted|bay leaf|bay leaves|black pepper|peppercorns?|noodles?|pasta|spaghetti|macaroni|vermicelli|flour|atta|maida|besan|rice|dals?|lentils?|rajma|chana|chickpeas?|kidney beans|sugar|jaggery|salt|oil|ghee|poha|rava|semolina|sooji|oats|spices?|masala|seeds?|tea|coffee|nuts?|almonds?|cashews?|raisins?|cereal|cornflakes|biscuits?|cookies?|chips|namkeen|papad|turmeric|haldi|cumin|jeera|cardamom|cinnamon)\b/,365,'pantry'],
[/\b(leftovers?|cooked)\b/,3,'fridge'],
[/\b(fish|prawns?|shrimps?|squid|crab|salmon|seafood)\b/,2,'fridge'],
[/\b(chicken|mutton|lamb|beef|pork|mince|keema|meat|bacon|sausages?|ham|turkey)\b/,3,'fridge'],
[/\beggs?\b/,28,'fridge'],
[/\b(milk|cream|paneer|tofu)\b/,5,'fridge'],
[/\b(curd|yogh?urt|dahi|raita|lassi|buttermilk)\b/,7,'fridge'],
[/\bcheese\b/,21,'fridge'],
[/\bbutter\b/,60,'fridge'],
[/\b(spinach|palak|methi|lettuce|coriander|cilantro|dhania|mint|pudina|curry leaf|curry leaves|basil|parsley|dill|kale|greens|leaves|sprouts|spring onions?|scallions?)\b/,4,'fridge'],
[/\b(mushrooms?|berries|strawberr\w*|raspberr\w*|blueberr\w*|grapes?)\b/,5,'fridge'],
[/\b(tomato\w*|cucumbers?|zucchini|courgettes?|okra|bhindi|brinjal|eggplants?|aubergines?|(green|french|cluster|runner) beans|peas|cauliflower|gobi|broccoli|capsicum|bell peppers?|lauki|karela|gourd|drumsticks?)\b/,7,'fridge'],
[/\b(green chil+\w*|fresh chil+\w*|hari mirch)\b/,10,'fridge'],
[/\b(carrots?|beetroots?|radish\w*|mooli|cabbage|lemons?|limes?|oranges?|apples?|pears?|pomegranates?|guavas?)\b/,14,'fridge'],
[/\bginger\b/,21,'fridge'],
[/\bgarlic\b/,60,'pantry'],
[/\b(onions?|potato\w*|pumpkin|yam|shallots?)\b/,30,'pantry'],
[/\b(bananas?|mango\w*|papaya|pineapple|melon|watermelon|chikoo|sapota)\b/,5,'pantry'],
[/\b(bread|buns?|pav|rotis?|naan|tortillas?|chapatis?|parathas?)\b/,5,'pantry']];
const F={leafy:[4,'fridge'],herb:[5,'fridge'],produce:[7,'fridge'],dense:[14,'fridge'],protein:[3,'fridge'],fat:[60,'fridge'],liquid:[30,'pantry'],granular:[365,'pantry'],spice:[365,'pantry'],nut:[365,'pantry']};
function base(name){
  const n=String(name).toLowerCase();
  for(const [r,d,l] of R)if(r.test(n))return {days:d,loc:l};
  let c;try{c=engine()?.getIngredient(n)?.category}catch{}
  const f=F[c];return f?{days:f[0],loc:f[1]}:{days:30,loc:'pantry'};
}
// What this account has taught Prepd: per ingredient, learned shelf life and usual storage place.
const dict=src=>{const o=Object.create(null);if(src&&typeof src==='object')for(const k of Object.keys(src))o[k]=src[k];return o};
let LRN=dict();
export async function loadShelf(){LRN=dict((await db.appSettings.get('shelfLearn'))?.value)}
export function shelf(name){
  const b=base(name),k=nk(name),p=Object.prototype.hasOwnProperty.call(LRN,k)?LRN[k]:null;
  // Learned values are untrusted settings: keep them only when they are a sane number and a known place.
  const d=p&&Number.isFinite(+p.days)&&+p.days>0?Math.max(1,Math.min(730,Math.round(+p.days))):b.days;
  const loc=p&&LOCS.includes(p.loc)?p.loc:b.loc;
  return {days:d,loc};
}
export async function learnShelf(name,{days,loc,w=.5}={}){
  const k=nk(name),b=base(name),p=(Object.prototype.hasOwnProperty.call(LRN,k)?LRN[k]:null)||{n:0};
  if(days>0&&isFinite(days)){const cur=p.days??b.days;p.days=Math.min(730,Math.max(1,cur+(days-cur)*w))}
  if(loc)p.loc=loc;
  p.n=(p.n||0)+1;LRN[k]=p;
  await db.appSettings.put({key:'shelfLearn',value:JSON.parse(JSON.stringify(LRN))});scheduleAutoBackup();
}
const DAY=/^\d{4}-\d{2}-\d{2}$/;
// A real calendar day (rejects junk strings and impossible days like 2026-02-31), else ''.
const validDay=s=>{const v=String(s??'');if(!DAY.test(v))return '';const d=new Date(v+'T12:00');return Number.isFinite(d.getTime())&&d.toLocaleDateString('sv')===v?v:''};
const dayMs=s=>{const v=String(s??'');if(!v)return NaN;if(DAY.test(v)){const t=validDay(v);return t?new Date(t+'T12:00').getTime():NaN}const d=new Date(v);return Number.isFinite(d.getTime())?d.getTime():NaN};
export const addD=(s,n)=>{const d=new Date((validDay(s)||today())+'T12:00');d.setDate(d.getDate()+(Number.isFinite(+n)?Math.round(+n):0));return d.toLocaleDateString('sv')};
export const diffD=(a,b)=>{const x=dayMs(a),y=dayMs(b);return Number.isFinite(x)&&Number.isFinite(y)?Math.round((x-y)/864e5):NaN};
export function stamp(name,o={}){
  const s=shelf(name),bought=validDay(o.bought)||today(),loc=LOCS.includes(o.loc)?o.loc:s.loc;
  const days=loc==='freezer'&&s.days<60?Math.max(s.days,90):s.days;
  return {bought,loc,expiry:validDay(o.expiry)||addD(bought,days)};
}
export const left=i=>{if(!i||!i.expiry)return null;const d=diffD(i.expiry,today());return Number.isFinite(d)?d:null};
export const status=i=>{if(!i)return 'ok';const l=left(i);return l===null||l>SOON?'ok':l<0?'expired':'soon'};
export async function backfill(){
  const rows=(await db.pantryItems.toArray()).filter(i=>!i.expiry||!i.loc);
  if(!rows.length)return false;
  await db.pantryItems.bulkPut(rows.map(i=>({...i,...stamp(i.name,{bought:i.bought,loc:i.loc,expiry:i.expiry})})));
  return true;
}
