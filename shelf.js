import {db,today} from './db.js';
import {engine} from './engine.js';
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
export function shelf(name){
  const n=String(name).toLowerCase();
  for(const [r,d,l] of R)if(r.test(n))return {days:d,loc:l};
  let c;try{c=engine()?.getIngredient(n)?.category}catch{}
  const f=F[c];return f?{days:f[0],loc:f[1]}:{days:30,loc:'pantry'};
}
export const addD=(s,n)=>{const d=new Date(s+'T12:00');d.setDate(d.getDate()+n);return d.toLocaleDateString('sv')};
export const diffD=(a,b)=>Math.round((new Date(a+'T12:00')-new Date(b+'T12:00'))/864e5);
export function stamp(name,o={}){
  const s=shelf(name),bought=o.bought||today(),loc=o.loc||s.loc;
  const days=loc==='freezer'&&s.days<60?Math.max(s.days,90):s.days;
  return {bought,loc,expiry:o.expiry||addD(bought,days)};
}
export const left=i=>i.expiry?diffD(i.expiry,today()):null;
export const status=i=>{const l=left(i);return l===null||l>SOON?'ok':l<0?'expired':'soon'};
export async function backfill(){
  const rows=(await db.pantryItems.toArray()).filter(i=>!i.expiry||!i.loc);
  if(!rows.length)return false;
  await db.pantryItems.bulkPut(rows.map(i=>({...i,...stamp(i.name,{bought:i.bought,loc:i.loc,expiry:i.expiry})})));
  return true;
}
