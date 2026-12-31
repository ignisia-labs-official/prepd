import {clean} from './sanitize.js';
export const PRESETS=[['vegetarian','Vegetarian'],['vegan','Vegan'],['pescatarian','Pescatarian'],['eggless','Eggless'],['dairy_free','Dairy-free'],['gluten_free','Gluten-free'],['nut_free','Nut-free'],['soy_free','Soy-free'],['shellfish_free','Shellfish-free'],['no_pork','No pork'],['no_beef','No beef'],['halal','Halal'],['jain','Jain']];
export const ALIAS={vegetarian:'veg veggie no meat',vegan:'plant based',pescatarian:'pescetarian fish',eggless:'egg free',dairy_free:'lactose milk',gluten_free:'celiac coeliac wheat',nut_free:'nuts allergy peanut',soy_free:'soya',shellfish_free:'seafood prawn shrimp',no_pork:'pig ham bacon',no_beef:'cow',halal:'muslim',jain:'jainism'};
const WHY={vegetarian:'vegetarian',vegan:'vegan',pescatarian:'pescatarian',eggless:'eggless',dairy_free:'dairy-free',gluten_free:'gluten-free',nut_free:'nut-free',soy_free:'soy-free',shellfish_free:'shellfish-free',no_pork:'pork-free',no_beef:'beef-free',halal:'halal',jain:'Jain'};
const RULES={vegetarian:['meat','fish','shellfish','gelatin','insect'],vegan:['meat','fish','shellfish','gelatin','egg','dairy','honey','insect'],pescatarian:['meat','gelatin'],eggless:['egg'],dairy_free:['dairy'],gluten_free:['gluten'],nut_free:['nuts'],soy_free:['soy'],shellfish_free:['shellfish'],no_pork:['pork'],no_beef:['beef'],halal:['pork','alcohol','gelatin'],jain:['meat','fish','shellfish','gelatin','egg','honey','rootveg','insect']};
const re=s=>new RegExp(`\\b(?:${s})\\b`);
const PORK_S='pork|bacon|ham|gammon|lard|lardons?|prosciutto|pancetta|chorizo|salami|sausages?|pepperoni|hot dogs?|carnitas|pulled pork|spare ribs?|pork belly|char siu|guanciale|mortadella|nduja|coppa|serrano|jamon|speck|bratwurst|kielbasa|trotters?|crackling|pork rinds?|bologna|pastrami|spam|ham hock';
const R={
  meat:re('chicken|mutton|lamb|goat|beef|veal|pork|bacon|ham|gammon|sausages?|turkey|duck|goose|steak|mince|minced|keema|salami|chorizo|prosciutto|pancetta|pepperoni|meatballs?|meatloaf|meat|brisket|liver|oxtail|venison|rabbit|lard|suet|bone broth|poultry|nuggets?|wings?|drumsticks?|burgers?|patty|patties|schnitzel|jerky|kebabs?|gyro|shawarma|bologna|mortadella|pastrami|bresaola|coppa|speck|jamon|nduja|pate|foie gras|quail|pheasant|bison|boar|bone marrow|tallow|dripping|schmaltz|bacon bits|hot dogs?|hamburgers?|spam|meat sauce|meat stock|bone stock'),
  fish:re('fish|salmon|tuna|cod|tilapia|sardines?|anchov(?:y|ies)|mackerel|trout|haddock|bass|snapper|hilsa|rohu|pomfret|halibut|herring|catfish|swordfish|bonito|katsuobushi|dashi|worcestershire|shark|eel|unagi|roe|caviar|kippers?|whitebait|pollock|sole|mahi mahi|barramundi|nam pla|fish sauce|cod liver|fish oil|fish stock|fishballs?|fish cakes?|fish fingers?|lox|smoked salmon'),
  shellfish:re('shrimps?|prawns?|crabs?|crayfish|crawfish|crawdads?|lobsters?|clams?|mussels?|oysters?|scallops?|squid|calamari|octopus|shellfish|belacan|cuttlefish|langoustines?|cockles?|krill|abalone|whelks?|surimi|shrimp paste|oyster sauce|clam juice|clam chowder'),
  gelatin:re('gelatin|gelatine|marshmallows?|jell ?o|jello|gummy|gummies|aspic|collagen|isinglass|gelatin dessert'),
  egg:re('eggs?|mayo|mayonnaise|meringue|omelet+e?s?|aioli|hollandaise|custard|tiramisu|quiche|frittata|souffle|pavlova|eggnog|albumen|albumin|ovomucoid|yolks?|egg noodles|egg whites?|lemon curd|cream puffs?|profiteroles?|choux|angel food cake|sponge cake|egg wash'),
  honey:re('honey|mead|beeswax|royal jelly|propolis'),
  pork:re(PORK_S),
  beef:re('beef|veal|steak|brisket|oxtail|sirloin|ribeye|suet|tallow|bone marrow|corned beef|pastrami|bresaola|roast beef|short ribs?|wagyu|tri tip|flank|beef stock|beef broth|ground beef|minced beef|beef mince|bulgogi|chuck roast|beef jerky'),
  alcohol:re('wine|beer|ale|lager|stout|rum|vodka|whiskey|whisky|brandy|cognac|sake|mirin|sherry|bourbon|liqueur|vermouth|tequila|gin|champagne|prosecco|marsala|madeira|port wine|ruby port|tawny port|kirsch|amaretto|triple sec|cointreau|kahlua|baileys|grand marnier|cooking wine|shaoxing|calvados|absinthe|schnapps|ouzo|sambuca|cider|hard cider|hard seltzer|mulled wine|mimosa|margarita|mojito|martini|sangria|hot toddy|pina colada|rice wine|sherry vinegar'),
  soy:re('soy|soya|soybeans?|soy protein|soy lecithin|soy milk|soy sauce|soybean oil|tofu|tempeh|edamame|miso|tamari|shoyu|natto|yuba|okara|tvp|textured vegetable protein|hoisin|teriyaki|lecithin|ponzu|doenjang|gochujang|doubanjiang|black bean sauce'),
  insect:re('carmine|cochineal|carminic acid|shellac|confectioners? glaze|confectioner glaze|e120|lac dye')
};
const MAY={
  meat:re('stock cubes?|bouillon|broth|stock|gravy|refried beans|baked beans|rennet|parmesan|parmigiano|pecorino|grana padano|marshmallows?|gummy|gummies|jello|worcestershire'),
  fish:re('caesar|pad thai|tom yum|curry paste|stock cubes?|bouillon|kimchi|pesto|tapenade|nam prik|massaman'),
  shellfish:re('curry paste|tom yum|laksa|xo sauce|paella|gumbo|jambalaya|bouillabaisse|stock cubes?|kimchi'),
  gelatin:re('cream cheese|mousse|panna cotta|cheesecake|trifle|frosting|candy|candies|sweets|gelato|nougat|licorice|marshmallows?'),
  egg:re('mousse|marshmallow fluff|royal icing|brioche|challah|cakes?|pancakes?|waffles?|crepes?|french toast|fresh pasta|noodles|batter|cookies?|brownies?|muffins?|donuts?|doughnuts?|pastry|pie crust|tempura|breaded|breadcrumbs?|ranch|caesar|tartar sauce|macarons?|egg roll'),
  honey:re('granola|baklava|glaze|barbecue sauce|bbq sauce|cereal|energy bars?'),
  dairy:re('gulab jamun|barfi|burfi|chocolate|cocoa|caramel|toffee|fudge|naan|brioche|croissants?|pastry|cakes?|cookies?|biscuits?|margarine|pesto|ranch|caesar|korma|tikka masala|butter chicken|mashed potato(?:es)?|scones?|pancakes?|waffles?|muffins?|batter|bread|buns?|crackers?|chips|crisps|seasoning|stock cubes?|bouillon|white chocolate|doughnuts?|donuts?|granola|muesli|shortbread|tarts?|pies?|dressing|gravy'),
  gluten:re('oats?|oatmeal|worcestershire|stock cubes?|bouillon|seasoning|curry powder|sausages?|meatballs?|burgers?|gravy|custard|ice cream|fries|crisps|chips|dressing|licorice|tamari|vinegar|maltodextrin|caramel color|food starch|modified starch|surimi|instant noodles?|sauces?|soup|herbs?'),
  nuts:re('granola|muesli|baklava|brownies?|cookies?|biscotti|pad thai|mole|romesco|curry paste|korma|energy bars?|chocolate|cereal|ice cream|pastry|cakes?|bread|dukkah|macarons?|chocolate spread|ice cream cones?'),
  soy:re('margarine|chocolate|bouillon|stock cubes?|seasoning|vegetable oil|mayo|mayonnaise|bread|dressing|protein powder|protein bars?|worcestershire|biscuits?|cookies?|crackers?|cereal|granola|canned tuna|sausages?|burgers?|veggie burgers?|ice cream|chocolate bars?'),
  pork:re('gelatin|stock cubes?|bouillon|baked beans|refried beans|pate|burgers?|meatballs?|dumplings?|wontons?|gyoza|dim sum|spring rolls?|pizza|stuffing|gravy|ramen|shortening|marshmallows?|gummies|jello'),
  beef:re('gelatin|stock cubes?|bouillon|beef flavou?r|gravy|burgers?|meatballs?|meatloaf|mince|minced|ground meat|keema|worcestershire|lasagn[ae]|bolognese|chili con carne|shortening|dumplings?|rennet|marshmallows?'),
  alcohol:re('vanilla extract|vanilla essence|extracts?|essence|kombucha|tiramisu|trifle|bitters|rum cake|penne alla vodka|vodka sauce|beer batter|drunken noodles|coq au vin|beef bourguignon|boeuf bourguignon|eggnog|rum balls?|whipped cream? no'),
  rootveg:re('stock cubes?|bouillon|seasoning|curry paste|pesto|chutney|pickles?|spice|curry powder|papad|papadum')
};
const FOODWORDS='stock|broth|bouillon|cubes?|gravy|margarine|butter|cheese|sauce|sausages?|burgers?|mayo|mayonnaise|chocolate|bread|cake|cookies?|milk|yogurt|yoghurt|curd|cream|paneer|tofu|tempeh|noodles?|pasta|flour|breadcrumbs?|marshmallows?|gummies|gummy|jello|honey|eggs?|bacon|ham|meat|chicken|beef|pork|lamb|fish|tuna|salmon|shrimp|prawns|hot dogs?|whip|ice cream|dressing|ranch|pesto|oats?|oatmeal|spread|spreads|snack|snacks|bars?|candy|beer|wine|cider|lager|ale|tortillas?|gelatin|ghee|omelet+e?s?|frittata|quiche|lecithin|custard|mousse|panna cotta|tiramisu|kheer|basundi|shrikhand|latte|cappuccino';
// Safe labels are matched per diet and per category. A claim such as "vegetarian"
// must not hide dairy, egg, or fish, and "lactose free" must not hide dairy from vegans.
const SAFE_LABELS={
  meat:'vegetarian|vegan|veggie|veg|plant based|meat free|meatless|animal free|vegetable|mushroom|kombu',
  fish:'vegan|plant based|fish free',
  shellfish:'vegan|plant based|shellfish free|seafood free',
  gelatin:'vegan|plant based|gelatin free|gelatine free',
  egg:'vegan|plant based|egg free|eggless',
  dairy:'vegan|plant based|dairy free|non dairy',
  honey:'vegan|plant based|honey free',
  insect:'vegan|plant based|carmine free|cochineal free|shellac free',
  nuts:'nut free|peanut free|tree nut free',
  soy:'soy free|soya free|soybean free',
  gluten:'gluten free|wheat free',
  pork:'vegetarian|vegan|veggie|veg|plant based|meat free|meatless|animal free|pork free',
  beef:'vegetarian|vegan|veggie|veg|plant based|meat free|meatless|animal free|beef free',
  alcohol:'alcohol free|non alcoholic|dealcoholized|dealcoholised|zero alcohol',
  rootveg:''
};
const SAFE_OVERRIDE={
  'dairy_free:dairy':'dairy free|non dairy|lactose free|vegan|plant based'
};
const SAFE_RE_CACHE=new Map();
function safeRe(k,cat){
  const key=k+':'+cat;
  if(SAFE_RE_CACHE.has(key))return SAFE_RE_CACHE.get(key);
  const labels=SAFE_OVERRIDE[key]??SAFE_LABELS[cat]??'';
  const r=labels?new RegExp(`\\b(?:${labels})\\s+(?:\\w+\\s+){0,3}(?:${FOODWORDS})\\b`,'g'):null;
  SAFE_RE_CACHE.set(key,r);return r;
}
const stripSafe=(src,k,cat)=>{const r=safeRe(k,cat);return r?src.replace(r,' ').replace(/\s+/g,' ').trim():src};
const GOAT=/\bgoats? (?:cheese|milk|yogh?urt)\b/g,FAKE=/\b(?:butter beans?|butter lettuce|cream of (?:tartar|coconut)|cream soda|butternut|milk thistle)\b/g;
const DAIRY_SRC='milk|butter|butterfat|butterscotch|ghee|cheese|cream|yogh?urt|curds?|dahi|paneer|whey|casein|caseinate|lactose|milk solids|milk powder|buttermilk|kefir|lassi|raita|mozzarella|parmesan|parmigiano|pecorino|cheddar|feta|ricotta|mascarpone|halloumi|labneh|ice cream|gelato|buttercream|bechamel|alfredo|gouda|brie|camembert|gruyere|provolone|gorgonzola|burrata|creme fraiche|half and half|condensed milk|evaporated milk|malai|rabri|rasmalai|chhena|chenna|khoya|khoa|mawa|kulfi|tzatziki|skyr|quark|dulce de leche|milk chocolate|cheesecake|latte|cappuccino|custard|mousse|panna cotta|tiramisu|kheer|basundi|shrikhand';
const PLANT=new Set(['peanut','almond','cashew','cocoa','cacao','shea','nut','apple','sunflower','coconut','soy','soya','oat','rice','hazelnut','pistachio','walnut','hemp','flax','pea','sesame','olive','avocado','pumpkin','macadamia','brazil','tiger','quinoa','potato','banana','mango']);
function dairy(t){
  t=t.replace(FAKE,' ');let m;const g=new RegExp(DAIRY_SRC,'g');
  while((m=g.exec(t))){
    const pre=t.slice(0,m.index).trimEnd().split(/\s+/);
    const w1=pre[pre.length-1],w2=pre[pre.length-2];
    // Plant milks stay plant-based in drinks and cheeses: "oat latte", "coconut milk latte", "oat milk cheddar".
    if(PLANT.has(w1))continue;
    if(w1&&/^(?:milk|cream|yogh?urt)$/.test(w1)&&PLANT.has(w2))continue;
    return true;
  }
  return false;
}
const GFSAFE=/\b(?:(?:rice|gram|chickpea|besan|almond|coconut|corn|tapioca|potato|oat|buckwheat|sorghum|millet|ragi|jowar|bajra|cassava|arrowroot|mung|moong|lentil|quinoa|amaranth|teff|hemp|pea|lupin|chestnut)\s+(?:flour|noodles|pasta|crumbs|tortillas?|wrappers?|paper)|glass noodles|rice vermicelli|rice sticks|ginger ale)\b/g;
const GL=re('flour|atta|maida|wheat|wheat berries|wheat germ|wheat bran|bread|breadcrumbs?|panko|pasta|spaghetti|penne|macaroni|fusilli|lasagn[ae]|linguine|fettuccine|tagliatelle|ravioli|tortellini|gnocchi|noodles|ramen|udon|soba|semolina|rava|sooji|suji|couscous|barley|rye|seitan|vital wheat gluten|soy sauce|tortillas?|pita|naan|roti|chapati|paratha|puri|poori|biscuits?|crackers?|bulgur|bulghur|farro|spelt|freekeh|kamut|triticale|durum|malt|malted|malt extract|malt vinegar|pastry|dough|filo|phyllo|croutons?|beer|lager|stout|ale|croissants?|brioche|challah|orzo|dumplings?|wontons?|gyoza|tempura|pizza|bagels?|pretzels?|cereal|matzo|matzah|graham|breaded|batter|cake flour|self raising flour|self rising flour|wholemeal|whole wheat|wheat flour|all purpose flour|plain flour|rigatoni|capellini|farfalle|tagliatelle|pie crusts?|cous cous|pierogi|empanadas?|samosas?|wrappers?');
const gluten=t=>GL.test(t.replace(GFSAFE,' '));
const NUTS=re('almonds?|cashews?|walnuts?|pecans?|pistachios?|hazelnuts?|macadamias?|pine nuts?|brazil nuts?|peanuts?|groundnuts?|nuts?|marzipan|praline|nutella|pesto|satay|amaretto|frangipane|nougat|gianduja|nut butter|peanut butter|almond butter|cashew butter|almond flour|almond milk|cashew cream|cashew milk|nut milk|trail mix|mixed nuts|dukkah|baklava|chikki|peanut chikki|groundnut chikki|reese|snickers|ferrero|persipan|mandel|kaju|badam');
const ROOT=re('onions?|garlic|potato(?:es)?|carrots?|radish(?:es)?|mooli|beetroots?|beets?|turnips?|ginger|sweet potato(?:es)?|yams?|shallots?|leeks?|scallions?|spring onions?|mushrooms?|kimchi|celeriac|parsnips?|swedes?|rutabaga|taro|arbi|colocasia|suran|horseradish|daikon');
const rootveg=t=>ROOT.test(t.replace(/\b(?:dry|dried|ground)\s+ginger|ginger\s+powder|saunth\b/g,' '));
const ALCOOL=/\b(?:wine|cider|rice|malt|sherry|champagne|apple cider)\s+vinegar\b|\b(?:ginger ale|root beer|apple cider|sparkling cider|non alcoholic|non-alcoholic|alcohol free|alcohol-free|dealcoholized|virgin)\b/g;
const alcohol=t=>R.alcohol.test(t.replace(ALCOOL,' '));
const SOY_SAFE=/\b(?:(?:sunflower|safflower|egg)\s+lecithin|soy[-\s]?free\s+lecithin)\b/g;
const soy=t=>{t=t.replace(SOY_SAFE,' ');return R.soy.test(t)};
const NONPORK=/^(?:chicken|turkey|beef|lamb|mutton|veggie|vegetarian|vegan|plant|soy|tofu|fish|veal)$/;
function pork(t){
  const g=new RegExp(`\\b(?:${PORK_S})\\b`,'g');let m;
  while((m=g.exec(t))){
    if(/^(?:sausages?|bacon|ham|hot dogs?|bologna|pastrami)$/.test(m[0])){
      const pre=t.slice(0,m.index).trimEnd().split(/\s+/).pop();
      if(NONPORK.test(pre))continue;
    }
    return true;
  }
  return false;
}
const CAT={meat:t=>R.meat.test(t.replace(GOAT,' ')),fish:t=>R.fish.test(t),shellfish:t=>R.shellfish.test(t.replace(/\boyster\s+mushrooms?\b/g,' ')),gelatin:t=>R.gelatin.test(t),egg:t=>R.egg.test(t),honey:t=>R.honey.test(t),pork,beef:t=>R.beef.test(t),soy,insect:t=>R.insect.test(t),alcohol,dairy,gluten,nuts:t=>NUTS.test(t),rootveg};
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
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}\s-]+/gu,' ').replace(/-/g,' ').replace(/\s+/g,' ').trim();
const normU=norm;
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
let st={p:[],c:[],s:0},cus=[];
export const get=()=>st;
export function setDiet(v){
  const p=(Array.isArray(v?.p)?v.p:[]).filter(k=>RULES[k]);
  const seen=new Set(),c=[];
  for(const x of (Array.isArray(v?.c)?v.c:[]).slice(0,60)){
    const raw=String(x?.w??'').trim();if(raw.length>40)continue;
    const w=normU(raw),a=clean(x?.a,40).toLowerCase();
    if(!w||w.length>40||seen.has(w))continue;seen.add(w);c.push({w,a});if(c.length>=30)break;
  }
  st={p:[...new Set(p)],c,s:v?.s?1:0};
  cus=c.map(x=>({...x,re:new RegExp(`(?:^|[^\\p{L}\\p{N}])${esc(x.w)}(?:e?s)?(?=$|[^\\p{L}\\p{N}])`,'iu')}));
}
export const active=()=>st.p.length>0||st.c.length>0;
export const strict=()=>!!st.s&&active();
// Plant-based swaps use animal words for shape or flavour: "cauliflower wings", "coconut bacon", "banana blossom fish".
const PLANT_SUB=/\b(?:cauliflower|mushroom|eggplant|aubergine|banana blossom|banana heart|jackfruit|tempeh|tofu|seitan|coconut|veggie|beyond|impossible)\s+(?:wings?|steaks?|meatballs?|burgers?|bacon|fish|chicken|beef|pork|lamb|mutton|mince|sausages?|nuggets?|drumsticks?|ribs?|jerky|patty|patties|hot dogs?|meat)\b/g;
function hit(t,opts){
  for(const c of cus)if(c.re.test(t))return {cat:'custom',why:'on your avoid list',c};
  t=String(t).replace(PLANT_SUB,' ').replace(/\s+/g,' ').trim();
  const eggSafe=t=>t.replace(/\beggless(?:\s+\w+)?\b/g,' ').replace(/\b(?:rice|glass|mung bean|sweet potato|soba|whole wheat)\s+noodles\b/g,' ').replace(/\b(?:rice|glass)\s+pasta\b/g,' ');
  const catText=(cat,src)=>cat==='egg'?eggSafe(src):cat==='dairy'?src.replace(/\bcocoa butter\b/g,' '):src;
  for(const k of st.p)for(const cat of RULES[k])if(CAT[cat](catText(cat,stripSafe(t,k,cat))))return {cat,why:'not '+WHY[k]};
  for(const k of st.p)for(const cat of RULES[k]){const m=MAY[cat];if(m&&m.test(catText(cat,stripSafe(t,k,cat))))return {cat,why:'may not be '+WHY[k]+', check the label',maybe:1}}
  if(opts&&opts.uncertain)return {cat:'unknown',why:'not sure it fits your diet, check the label',maybe:1};
  return null;
}
export function check(text,opts){
  if(!active())return null;
  const t=norm(text),h=hit(t,opts);
  if(!h)return null;
  if(h.cat==='custom')return {why:h.why,alts:h.c.a?[h.c.a]:[]};
  if(h.cat==='unknown')return {why:h.why,maybe:1,alts:[]};
  const e=(ALT[h.cat]||[]).find(x=>x[0].test(t));
  return {why:h.why,maybe:!!h.maybe,alts:(e?e[1]:[]).filter(a=>!hit(norm(a))).slice(0,3)};
}
export function scan(lines,opts){
  if(!active())return [];
  const out=[];
  for(const line of Array.isArray(lines)?lines:[lines]){const v=check(line,opts);if(v)out.push({line,...v})}
  return out;
}
