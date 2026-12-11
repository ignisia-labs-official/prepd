import {clean} from './sanitize.js';
export const PRESETS=[['vegetarian','Vegetarian'],['vegan','Vegan'],['pescatarian','Pescatarian'],['eggless','Eggless'],['dairy_free','Dairy-free'],['gluten_free','Gluten-free'],['nut_free','Nut-free'],['soy_free','Soy-free'],['shellfish_free','Shellfish-free'],['no_pork','No pork'],['no_beef','No beef'],['halal','Halal'],['jain','Jain']];
const WHY={vegetarian:'vegetarian',vegan:'vegan',pescatarian:'pescatarian',eggless:'eggless',dairy_free:'dairy-free',gluten_free:'gluten-free',nut_free:'nut-free',soy_free:'soy-free',shellfish_free:'shellfish-free',no_pork:'pork-free',no_beef:'beef-free',halal:'halal',jain:'Jain'};
const RULES={vegetarian:['meat','fish','shellfish','gelatin'],vegan:['meat','fish','shellfish','gelatin','egg','dairy','honey'],pescatarian:['meat','gelatin'],eggless:['egg'],dairy_free:['dairy'],gluten_free:['gluten'],nut_free:['nuts'],soy_free:['soy'],shellfish_free:['shellfish'],no_pork:['pork'],no_beef:['beef'],halal:['pork','alcohol','gelatin'],jain:['meat','fish','shellfish','gelatin','egg','honey','rootveg']};
const re=s=>new RegExp(`\\b(?:${s})\\b`);
const R={
  meat:re('chicken|mutton|lamb|goat|beef|veal|pork|bacon|ham|gammon|sausages?|turkey|duck|goose|steak|mince|minced|keema|salami|chorizo|prosciutto|pancetta|pepperoni|meatballs?|meat|brisket|liver|oxtail|venison|rabbit|lard|suet|bone broth'),
  fish:re('fish|salmon|tuna|cod|tilapia|sardines?|anchov(?:y|ies)|mackerel|trout|haddock|bass|snapper|hilsa|rohu|pomfret|halibut|herring|catfish|swordfish|bonito|katsuobushi|dashi|worcestershire'),
  shellfish:re('shrimps?|prawns?|crabs?|lobsters?|clams?|mussels?|oysters?|scallops?|squid|calamari|octopus|crayfish|shellfish|belacan|cuttlefish|langoustines?|cockles?'),
  gelatin:re('gelatin|gelatine'),
  egg:re('eggs?|mayo|mayonnaise|meringue|omelet+e?|aioli|hollandaise'),
  honey:re('honey'),
  pork:re('pork|bacon|ham|gammon|lard|prosciutto|pancetta|chorizo|salami|sausages?|pepperoni|hot dogs?'),
  beef:re('beef|veal|steak|brisket|oxtail|sirloin|ribeye|suet'),
  alcohol:re('wine|beer|ale|lager|stout|rum|vodka|whiskey|whisky|brandy|cognac|sake|mirin|sherry|bourbon|liqueur|vermouth|tequila|gin|champagne|prosecco'),
  soy:re('soy|soya|soybeans?|tofu|tempeh|edamame|miso|tamari|shoyu|natto|tvp')
};
const PL=new Set(['peanut','almond','cashew','cocoa','cacao','shea','nut','apple','sunflower','coconut','soy','soya','oat','rice','hazelnut','pistachio','walnut','hemp','flax']);
const DAIRY=/\b(?:milk|butter|ghee|cheese|cream|yogh?urt|curds?|dahi|paneer|whey|casein|khoya|mawa|buttermilk|custard|kefir|lassi|raita|mozzarella|parmesan|cheddar|feta|ricotta|mascarpone|halloumi|labneh)\b/g;
function dairy(t){
  DAIRY.lastIndex=0;let m;
  while((m=DAIRY.exec(t))){
    const pre=t.slice(0,m.index).trim().split(' ').pop();
    if(PL.has(pre))continue;
    if(m[0]==='cream'&&/^\s+of\s+tartar/.test(t.slice(m.index+5)))continue;
    return true;
  }
  return false;
}
const GF=/\b(?:rice|gram|chickpea|besan|almond|coconut|corn|tapioca|potato|oat|buckwheat|sorghum|millet|ragi|jowar|bajra|cassava|arrowroot)\s+(?:flour|noodles|pasta|bread|crumbs|tortillas?)\b/g;
const GL=/\b(?:flour|atta|maida|wheat|bread|breadcrumbs|panko|pasta|spaghetti|penne|macaroni|fusilli|lasagn?e|noodles|ramen|udon|semolina|rava|sooji|suji|couscous|barley|rye|seitan|soy sauce|tortillas?|pita|naan|roti|chapati|paratha|puri|biscuits?|crackers?|bulgur|farro|spelt|malt|pastry|dough|filo|phyllo|croutons?)\b/;
const gluten=t=>GL.test(t.replace(GF,' '));
const NUTS=/\b(?:almonds?|cashews?|walnuts?|pecans?|pistachios?|hazelnuts?|macadamias?|pine nuts?|brazil nuts?|peanuts?|groundnuts?|nuts?|marzipan|praline|nutella|pesto|satay)\b/;
const ROOT=/\b(?:onions?|garlic|potato(?:es)?|carrots?|radish(?:es)?|mooli|beetroots?|beets?|turnips?|ginger|sweet potato(?:es)?|yams?|shallots?|leeks?|scallions?|spring onions?|mushrooms?|kimchi)\b/;
const rootveg=t=>ROOT.test(t.replace(/\b(?:dry|dried|ground)\s+ginger|ginger\s+powder|saunth\b/g,' '));
const alcohol=t=>R.alcohol.test(t.replace(/\b(?:wine|cider|rice|malt)\s+vinegar\b/g,' '));
const CAT={meat:t=>R.meat.test(t),fish:t=>R.fish.test(t),shellfish:t=>R.shellfish.test(t),gelatin:t=>R.gelatin.test(t),egg:t=>R.egg.test(t),honey:t=>R.honey.test(t),pork:t=>R.pork.test(t),beef:t=>R.beef.test(t),soy:t=>R.soy.test(t),alcohol,dairy,gluten,nuts:t=>NUTS.test(t),rootveg};
const ALT={
  meat:[[/chicken/,['tofu','paneer','soya chunks','chickpeas']],[/bacon|ham|sausage|salami|chorizo|pepperoni|prosciutto|pancetta/,['smoked tofu','mushrooms','tempeh']],[/stock|broth/,['vegetable stock']],[/beef|steak|mince|minced|keema|veal|lamb|mutton|goat|pork|meatball/,['mushrooms','lentils','jackfruit','tofu']],[/./,['tofu','mushrooms','chickpeas']]],
  fish:[[/fish sauce/,['soy sauce','tamari','mushroom']],[/worcestershire/,['soy sauce','balsamic vinegar']],[/dashi|bonito|katsuobushi/,['kombu','vegetable stock']],[/./,['tofu','chickpeas','mushrooms']]],
  shellfish:[[/oyster/,['hoisin sauce','soy sauce','mushroom']],[/shrimp paste|belacan/,['miso paste','soy sauce']],[/./,['mushrooms','tofu','cod']]],
  gelatin:[[/./,['agar']]],
  egg:[[/mayo/,['vegan mayonnaise','yogurt']],[/./,['flaxseed','banana','silken tofu','chickpea flour']]],
  honey:[[/./,['maple syrup','jaggery','sugar']]],
  dairy:[[/ghee/,['coconut oil','vegetable oil']],[/buttermilk/,['oat milk','coconut milk']],[/butter/,['coconut oil','olive oil','vegetable oil']],[/cheese|parmesan|mozzarella|cheddar|feta|ricotta|mascarpone|halloumi/,['tofu','cashews']],[/cream/,['coconut cream','oat milk']],[/yogh?urt|curd|dahi|raita|lassi|labneh|kefir/,['coconut milk','almond milk']],[/paneer|khoya|mawa/,['tofu','chickpeas']],[/./,['oat milk','almond milk','soy milk','coconut milk']]],
  gluten:[[/soy sauce/,['tamari','coconut aminos']],[/pasta|spaghetti|penne|macaroni|fusilli|lasagn/,['rice noodles','quinoa']],[/noodles|ramen|udon/,['rice noodles','glass noodles']],[/bread|toast|pita|naan|roti|chapati|paratha|puri|tortilla/,['jowar','ragi','rice flour']],[/breadcrumbs|panko|croutons?/,['cornmeal','rice flour']],[/semolina|rava|sooji|suji|couscous|bulgur|barley|farro|spelt/,['quinoa','rice','millet']],[/./,['rice flour','besan','almond flour','cornstarch']]],
  nuts:[[/peanut|groundnut/,['sunflower seeds','pumpkin seeds']],[/./,['sunflower seeds','pumpkin seeds','sesame seeds']]],
  soy:[[/soy sauce|tamari|shoyu/,['coconut aminos','worcestershire sauce']],[/tofu|tempeh|edamame|soya|tvp/,['paneer','chickpeas','lentils']],[/miso/,['tahini','tomato paste']],[/./,['chickpeas','lentils']]],
  pork:[[/bacon/,['chicken','turkey','beef']],[/./,['chicken','lamb','beef']]],
  beef:[[/./,['chicken','lamb','mushrooms']]],
  alcohol:[[/wine|sherry|vermouth|sake|mirin/,['vegetable stock','grape juice','rice vinegar']],[/beer|ale|lager|stout/,['vegetable stock','chicken stock']],[/./,['vegetable stock','water']]],
  rootveg:[[/onion|shallot|leek|scallion/,['asafoetida','tomato','cabbage']],[/garlic/,['asafoetida']],[/potato/,['raw banana','bottle gourd','pumpkin']],[/carrot|beet|radish|turnip|mooli/,['pumpkin','bell pepper','zucchini']],[/ginger/,['ginger powder']],[/mushroom/,['paneer','tofu']],[/./,['pumpkin','bell pepper']]]
};
const MOD=/\b(?:vegan|vegetarian|veggie|plant based|meatless|dairy free|gluten free|egg free|eggless|nut free)\s+(?:\w+\s+)?\w+/g;
const norm=s=>String(s||'').toLowerCase().replace(/[^a-z\s-]+/g,' ').replace(/-/g,' ').replace(MOD,' ').replace(/\s+/g,' ').trim();
let st={p:[],c:[],s:0},cus=[];
export const get=()=>st;
export function setDiet(v){
  const p=(Array.isArray(v?.p)?v.p:[]).filter(k=>RULES[k]);
  const c=(Array.isArray(v?.c)?v.c:[]).slice(0,30).map(x=>({w:clean(x?.w,40).toLowerCase(),a:clean(x?.a,40).toLowerCase()})).filter(x=>x.w);
  st={p:[...new Set(p)],c,s:v?.s?1:0};
  cus=c.map(x=>({...x,re:new RegExp('\\b'+x.w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?:e?s)?\\b','i')}));
}
export const active=()=>st.p.length>0||st.c.length>0;
export const strict=()=>!!st.s&&active();
function hit(t){
  for(const c of cus)if(c.re.test(t))return {cat:'custom',why:'on your avoid list',c};
  for(const k of st.p)for(const cat of RULES[k])if(CAT[cat](t))return {cat,why:'not '+WHY[k]};
  return null;
}
export function check(text){
  if(!active())return null;
  const t=norm(text),h=hit(t);
  if(!h)return null;
  if(h.cat==='custom')return {why:h.why,alts:h.c.a?[h.c.a]:[]};
  const e=(ALT[h.cat]||[]).find(x=>x[0].test(t));
  return {why:h.why,alts:(e?e[1]:[]).filter(a=>!hit(norm(a))).slice(0,3)};
}
export function scan(lines){
  if(!active())return [];
  const out=[];
  for(const line of lines){const v=check(line);if(v)out.push({line,...v})}
  return out;
}