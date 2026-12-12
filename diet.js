import {clean} from './sanitize.js';
export const PRESETS=[['vegetarian','Vegetarian'],['vegan','Vegan'],['pescatarian','Pescatarian'],['eggless','Eggless'],['dairy_free','Dairy-free'],['gluten_free','Gluten-free'],['nut_free','Nut-free'],['soy_free','Soy-free'],['shellfish_free','Shellfish-free'],['no_pork','No pork'],['no_beef','No beef'],['halal','Halal'],['jain','Jain']];
export const ALIAS={vegetarian:'veg veggie no meat',vegan:'plant based',pescatarian:'pescetarian fish',eggless:'egg free',dairy_free:'lactose milk',gluten_free:'celiac coeliac wheat',nut_free:'nuts allergy peanut',soy_free:'soya',shellfish_free:'seafood prawn shrimp',no_pork:'pig ham bacon',no_beef:'cow',halal:'muslim',jain:'jainism'};
const WHY={vegetarian:'vegetarian',vegan:'vegan',pescatarian:'pescatarian',eggless:'eggless',dairy_free:'dairy-free',gluten_free:'gluten-free',nut_free:'nut-free',soy_free:'soy-free',shellfish_free:'shellfish-free',no_pork:'pork-free',no_beef:'beef-free',halal:'halal',jain:'Jain'};
const RULES={vegetarian:['meat','fish','shellfish','gelatin'],vegan:['meat','fish','shellfish','gelatin','egg','dairy','honey','insect'],pescatarian:['meat','gelatin'],eggless:['egg'],dairy_free:['dairy'],gluten_free:['gluten'],nut_free:['nuts'],soy_free:['soy'],shellfish_free:['shellfish'],no_pork:['pork'],no_beef:['beef'],halal:['pork','alcohol','gelatin'],jain:['meat','fish','shellfish','gelatin','egg','honey','rootveg','insect']};
const re=s=>new RegExp(`\\b(?:${s})\\b`);
const R={
  meat:re('chicken|mutton|lamb|goat|beef|veal|pork|bacon|ham|gammon|sausages?|turkey|duck|goose|steak|mince|minced|keema|salami|chorizo|prosciutto|pancetta|pepperoni|meatballs?|meatloaf|meat|brisket|liver|oxtail|venison|rabbit|lard|suet|bone broth|poultry|nuggets?|wings?|drumsticks?|burgers?|patty|patties|schnitzel|jerky|kebabs?|gyro|shawarma|bologna|mortadella|pastrami|bresaola|coppa|speck|jamon|nduja|pate|foie gras|quail|pheasant|bison|boar|bone marrow|tallow|dripping|schmaltz|bacon bits'),
  fish:re('fish|salmon|tuna|cod|tilapia|sardines?|anchov(?:y|ies)|mackerel|trout|haddock|bass|snapper|hilsa|rohu|pomfret|halibut|herring|catfish|swordfish|bonito|katsuobushi|dashi|worcestershire|shark|eel|unagi|roe|caviar|kippers?|whitebait|pollock|sole|mahi mahi|barramundi|nam pla|cod liver'),
  shellfish:re('shrimps?|prawns?|crabs?|lobsters?|clams?|mussels?|oysters?|scallops?|squid|calamari|octopus|crayfish|shellfish|belacan|cuttlefish|langoustines?|cockles?|krill|abalone|whelks?|surimi'),
  gelatin:re('gelatin|gelatine|marshmallows?|jell ?o|gummy|gummies|aspic|collagen|isinglass'),
  egg:re('eggs?|mayo|mayonnaise|meringue|omelet+e?|aioli|hollandaise|custard|tiramisu|quiche|frittata|souffle|pavlova|eggnog|albumen|yolks?|egg noodles'),
  honey:re('honey|mead'),
  pork:re('pork|bacon|ham|gammon|lard|prosciutto|pancetta|chorizo|salami|sausages?|pepperoni|hot dogs?|carnitas|pulled pork|spare ribs?|pork belly|char siu|lardons?|guanciale|mortadella|nduja|coppa|serrano|jamon|speck|bratwurst|kielbasa|trotters?|crackling'),
  beef:re('beef|veal|steak|brisket|oxtail|sirloin|ribeye|suet|tallow|bone marrow|corned beef|pastrami|bresaola|roast beef|short ribs?|chuck|wagyu|tri tip|flank'),
  alcohol:re('wine|beer|ale|lager|stout|rum|vodka|whiskey|whisky|brandy|cognac|sake|mirin|sherry|bourbon|liqueur|vermouth|tequila|gin|champagne|prosecco|marsala|madeira|port wine|ruby port|tawny port|kirsch|amaretto|triple sec|cointreau|kahlua|baileys|grand marnier|cooking wine|shaoxing|calvados|absinthe|schnapps|ouzo|sambuca|cider'),
  soy:re('soy|soya|soybeans?|tofu|tempeh|edamame|miso|tamari|shoyu|natto|tvp|hoisin|teriyaki|lecithin'),
  insect:re('carmine|cochineal|shellac|confectioners? glaze|e120')
};
const MAY={
  meat:re('stock cubes?|bouillon|broth|stock|gravy|refried beans|baked beans|rennet|parmesan|parmigiano|pecorino|grana padano'),
  fish:re('caesar|pad thai|tom yum|curry paste|stock cubes?|bouillon|kimchi|pesto|tapenade|nam prik|massaman'),
  shellfish:re('curry paste|tom yum|laksa|xo sauce|paella|gumbo|jambalaya|bouillabaisse|stock cubes?|kimchi'),
  gelatin:re('cream cheese|mousse|panna cotta|cheesecake|trifle|frosting|candy|candies|sweets|gelato'),
  egg:re('brioche|challah|cakes?|pancakes?|waffles?|french toast|fresh pasta|noodles|batter|cookies?|brownies?|muffins?|donuts?|doughnuts?|pastry|pie crust|tempura|breaded|breadcrumbs?|ranch|caesar|tartar sauce|macarons?'),
  honey:re('granola|baklava|glaze|barbecue sauce|bbq sauce'),
  dairy:re('chocolate|caramel|toffee|fudge|naan|brioche|croissants?|pastry|cakes?|cookies?|biscuits?|margarine|pesto|ranch|caesar|korma|tikka masala|butter chicken|mashed potato(?:es)?|scones?|pancakes?|waffles?|muffins?|batter|bread|buns?|crackers?|chips|seasoning|stock cubes?|bouillon'),
  gluten:re('oats?|oatmeal|worcestershire|stock cubes?|bouillon|seasoning|curry powder|sausages?|meatballs?|burgers?|gravy|custard|ice cream|fries|crisps|chips|dressing'),
  nuts:re('granola|muesli|baklava|brownies?|cookies?|biscotti|pad thai|mole|romesco|curry paste|korma|energy bars?|chocolate|cereal|ice cream|pastry|cakes?|bread|dukkah'),
  soy:re('margarine|chocolate|bouillon|stock cubes?|seasoning|vegetable oil|mayo|mayonnaise|bread|dressing|protein powder|protein bars?|worcestershire'),
  pork:re('gelatin|stock cubes?|bouillon|baked beans|refried beans|pate|burgers?|meatballs?|dumplings?|wontons?|gyoza|dim sum|spring rolls?|pizza|stuffing|gravy|ramen|shortening'),
  beef:re('gelatin|stock cubes?|bouillon|beef flavou?r|gravy|burgers?|meatballs?|meatloaf|mince|minced|ground meat|keema|worcestershire|lasagn?e|bolognese|chili con carne|shortening|dumplings?|rennet'),
  alcohol:re('vanilla extract|vanilla essence|extracts?|essence|kombucha|tiramisu|trifle|bitters|rum cake'),
  rootveg:re('stock cubes?|bouillon|seasoning|curry paste|pesto|chutney|pickles?')
};
const SAFE=/\b(?:vegetable|veggie|veg|mushroom|kombu|miso|vegan|plant based|dairy free|gluten free)\s+(?:stock|broth|bouillon|cubes?|gravy|margarine|butter|cheese|sauce|sausages?|burgers?|mayo|mayonnaise|chocolate|bread|cake|cookies?)\b/g;
const GOAT=/\bgoats? (?:cheese|milk|yogh?urt)\b/g,FAKE=/\b(?:butter beans?|butter lettuce|cream of tartar)\b/g;
const PL=new Set(['peanut','almond','cashew','cocoa','cacao','shea','nut','apple','sunflower','coconut','soy','soya','oat','rice','hazelnut','pistachio','walnut','hemp','flax','pea','sesame']);
const DAIRY=/\b(?:milk|butter|ghee|cheese|cream|yogh?urt|curds?|dahi|paneer|whey|casein|khoya|mawa|buttermilk|kefir|lassi|raita|mozzarella|parmesan|cheddar|feta|ricotta|mascarpone|halloumi|labneh|ice cream|gelato|buttercream|bechamel|alfredo|gouda|brie|camembert|gruyere|swiss|provolone|gorgonzola|burrata|creme fraiche|half and half|condensed|evaporated|milk powder|malai|rabri|rasmalai|chhena|kulfi|tzatziki|skyr|quark|rennet)\b/g;
function dairy(t){
  t=t.replace(FAKE,' ');DAIRY.lastIndex=0;let m;
  while((m=DAIRY.exec(t))){
    const pre=t.slice(0,m.index).trim().split(' ').pop();
    if(PL.has(pre))continue;
    if(m[0]==='cream'&&/^\s+of\s+tartar/.test(t.slice(m.index+5)))continue;
    return true;
  }
  return false;
}
const GF=/\b(?:rice|gram|chickpea|besan|almond|coconut|corn|tapioca|potato|oat|buckwheat|sorghum|millet|ragi|jowar|bajra|cassava|arrowroot)\s+(?:flour|noodles|pasta|bread|crumbs|tortillas?)\b/g;
const GL=/\b(?:flour|atta|maida|wheat|bread|breadcrumbs|panko|pasta|spaghetti|penne|macaroni|fusilli|lasagn?e|noodles|ramen|udon|semolina|rava|sooji|suji|couscous|barley|rye|seitan|soy sauce|tortillas?|pita|naan|roti|chapati|paratha|puri|biscuits?|crackers?|bulgur|farro|spelt|malt|pastry|dough|filo|phyllo|croutons?|beer|lager|stout|ale|orzo|dumplings?|wontons?|gyoza|tempura|pizza|bagels?|pretzels?|cereal)\b/;
const gluten=t=>GL.test(t.replace(GF,' '));
const NUTS=/\b(?:almonds?|cashews?|walnuts?|pecans?|pistachios?|hazelnuts?|macadamias?|pine nuts?|brazil nuts?|peanuts?|groundnuts?|nuts?|marzipan|praline|nutella|pesto|satay|amaretto|frangipane|nougat|gianduja)\b/;
const ROOT=/\b(?:onions?|garlic|potato(?:es)?|carrots?|radish(?:es)?|mooli|beetroots?|beets?|turnips?|ginger|sweet potato(?:es)?|yams?|shallots?|leeks?|scallions?|spring onions?|mushrooms?|kimchi|celeriac|parsnips?|swedes?|rutabaga|taro|arbi|colocasia|suran|horseradish|daikon)\b/;
const rootveg=t=>ROOT.test(t.replace(/\b(?:dry|dried|ground)\s+ginger|ginger\s+powder|saunth\b/g,' '));
const alcohol=t=>R.alcohol.test(t.replace(/\b(?:wine|cider|rice|malt)\s+vinegar\b/g,' '));
const CAT={meat:t=>R.meat.test(t.replace(GOAT,' ')),fish:t=>R.fish.test(t),shellfish:t=>R.shellfish.test(t),gelatin:t=>R.gelatin.test(t),egg:t=>R.egg.test(t),honey:t=>R.honey.test(t),pork:t=>R.pork.test(t),beef:t=>R.beef.test(t),soy:t=>R.soy.test(t),insect:t=>R.insect.test(t),alcohol,dairy,gluten,nuts:t=>NUTS.test(t),rootveg};
const ALT={
  meat:[[/chicken/,['tofu','paneer','soya chunks','chickpeas']],[/bacon|ham|sausage|salami|chorizo|pepperoni|prosciutto|pancetta/,['smoked tofu','mushrooms','tempeh']],[/stock|broth|bouillon|gravy/,['vegetable stock']],[/parmesan|parmigiano|pecorino|grana padano/,['nutritional yeast','vegetarian hard cheese']],[/beef|steak|mince|minced|keema|veal|lamb|mutton|goat|pork|meatball/,['mushrooms','lentils','jackfruit','tofu']],[/./,['tofu','mushrooms','chickpeas']]],
  fish:[[/fish sauce/,['soy sauce','tamari','mushroom']],[/worcestershire/,['soy sauce','balsamic vinegar']],[/dashi|bonito|katsuobushi/,['kombu','vegetable stock']],[/./,['tofu','chickpeas','mushrooms']]],
  shellfish:[[/oyster/,['hoisin sauce','soy sauce','mushroom']],[/shrimp paste|belacan/,['miso paste','soy sauce']],[/./,['mushrooms','tofu','cod']]],
  gelatin:[[/./,['agar']]],
  insect:[[/./,['beet juice','paprika']]],
  egg:[[/mayo/,['vegan mayonnaise','yogurt']],[/./,['flaxseed','banana','silken tofu','chickpea flour']]],
  honey:[[/./,['maple syrup','jaggery','sugar']]],
  dairy:[[/ghee/,['coconut oil','vegetable oil']],[/buttermilk/,['oat milk','coconut milk']],[/butter/,['coconut oil','olive oil','vegetable oil']],[/cheese|parmesan|mozzarella|cheddar|feta|ricotta|mascarpone|halloumi/,['tofu','cashews']],[/cream/,['coconut cream','oat milk']],[/yogh?urt|curd|dahi|raita|lassi|labneh|kefir/,['coconut milk','almond milk']],[/paneer|khoya|mawa/,['tofu','chickpeas']],[/./,['oat milk','almond milk','soy milk','coconut milk']]],
  gluten:[[/soy sauce/,['tamari','coconut aminos']],[/pasta|spaghetti|penne|macaroni|fusilli|lasagn/,['rice noodles','quinoa']],[/noodles|ramen|udon/,['rice noodles','glass noodles']],[/bread|toast|pita|naan|roti|chapati|paratha|puri|tortilla/,['jowar','ragi','rice flour']],[/breadcrumbs|panko|croutons?/,['cornmeal','rice flour']],[/semolina|rava|sooji|suji|couscous|bulgur|barley|farro|spelt/,['quinoa','rice','millet']],[/./,['rice flour','besan','almond flour','cornstarch']]],
  nuts:[[/peanut|groundnut/,['sunflower seeds','pumpkin seeds']],[/./,['sunflower seeds','pumpkin seeds','sesame seeds']]],
  soy:[[/soy sauce|tamari|shoyu/,['coconut aminos','worcestershire sauce']],[/tofu|tempeh|edamame|soya|tvp/,['paneer','chickpeas','lentils']],[/miso/,['tahini','tomato paste']],[/./,['chickpeas','lentils']]],
  pork:[[/bacon/,['chicken','turkey','beef']],[/./,['chicken','lamb','beef']]],
  beef:[[/./,['chicken','lamb','mushrooms']]],
  alcohol:[[/wine|sherry|vermouth|sake|mirin/,['vegetable stock','grape juice','rice vinegar']],[/beer|ale|lager|stout/,['vegetable stock','chicken stock']],[/extract|essence/,['vanilla paste','vanilla powder']],[/./,['vegetable stock','water']]],
  rootveg:[[/onion|shallot|leek|scallion/,['asafoetida','tomato','cabbage']],[/garlic/,['asafoetida']],[/potato/,['raw banana','bottle gourd','pumpkin']],[/carrot|beet|radish|turnip|mooli/,['pumpkin','bell pepper','zucchini']],[/ginger/,['ginger powder']],[/mushroom/,['paneer','tofu']],[/./,['pumpkin','bell pepper']]]
};
const MOD=/\b(?:vegan|vegetarian|veggie|plant based|meatless|dairy free|gluten free|egg free|eggless|nut free)\s+(?:\w+\s+)?\w+/g;
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z\s-]+/g,' ').replace(/-/g,' ').replace(MOD,' ').replace(/\s+/g,' ').trim();
let st={p:[],c:[],s:0},cus=[];
export const get=()=>st;
export function setDiet(v){
  const p=(Array.isArray(v?.p)?v.p:[]).filter(k=>RULES[k]);
  const c=(Array.isArray(v?.c)?v.c:[]).slice(0,30).map(x=>({w:clean(x?.w,40).toLowerCase(),a:clean(x?.a,40).toLowerCase()})).filter(x=>x.w);
  st={p:[...new Set(p)],c,s:v?.s?1:0};
  cus=c.map(x=>({...x,re:new RegExp('\\b'+norm(x.w).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?:e?s)?\\b','i')}));
}
export const active=()=>st.p.length>0||st.c.length>0;
export const strict=()=>!!st.s&&active();
function hit(t){
  for(const c of cus)if(c.re.test(t))return {cat:'custom',why:'on your avoid list',c};
  for(const k of st.p)for(const cat of RULES[k])if(CAT[cat](t))return {cat,why:'not '+WHY[k]};
  const u=t.replace(SAFE,' ');
  for(const k of st.p)for(const cat of RULES[k]){const m=MAY[cat];if(m&&m.test(u))return {cat,why:'may not be '+WHY[k]+', check the label',maybe:1}}
  return null;
}
export function check(text){
  if(!active())return null;
  const t=norm(text),h=hit(t);
  if(!h)return null;
  if(h.cat==='custom')return {why:h.why,alts:h.c.a?[h.c.a]:[]};
  const e=(ALT[h.cat]||[]).find(x=>x[0].test(t));
  return {why:h.why,maybe:!!h.maybe,alts:(e?e[1]:[]).filter(a=>!hit(norm(a))).slice(0,3)};
}
export function scan(lines){
  if(!active())return [];
  const out=[];
  for(const line of lines){const v=check(line);if(v)out.push({line,...v})}
  return out;
}
