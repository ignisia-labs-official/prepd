export const REGIONS={
  indian:['hebbarskitchen.com','cookwithmanali.com','ministryofcurry.com','spiceupthecurry.com','aromaticessence.co','whiskaffair.com','vegrecipesofindia.com','indianhealthyrecipes.com','swasthi.com','cookingcarnival.com'],
  american:['spendwithpennies.com','budgetbytes.com','damndelicious.net','thecookierookie.com','recipetineats.com','loveandlemons.com','pinchofyum.com','minimalistbaker.com','cookieandkate.com','skinnytaste.com','gimmesomeoven.com','inspiredtaste.net','jocooks.com','onceuponachef.com','downshiftology.com'],
  eastasian:['thewoksoflife.com','justonecookbook.com','omnivorescookbook.com','maangchi.com','koreanbapsang.com','kimchimari.com','steamykitchen.com','chopstickchronicles.com'],
  seasian:['rasamalaysia.com','hungryhuy.com','hot-thai-kitchen.com','marionskitchen.com','rotinrice.com'],
  mideast:['themediterraneandish.com','feelgoodfoodie.net','cookingwithayeh.com','mymoroccanfood.com','amiraspantry.com','mydarlinglemonthyme.com','lemonblossoms.com'],
  latin:['isabeleats.com','mexicoinmykitchen.com','mycolombianrecipes.com','laylita.com','mexicanplease.com','muybuenocookbook.com','mylatinatable.com'],
  african:['africanbites.com','sisijemimah.com','preciouscore.com','mydiasporakitchen.com','9jafoodie.com','demandafrica.com'],
  europe:['italianrecipebook.com','natashaskitchen.com','cafedelites.com','daringgourmet.com','lidiasitaly.com']};
const KEYS={
  indian:/\b(aloo|alu|gobi|paneer|dal|dahl|daal|masala|biryani|biriyani|tikka|korma|vindaloo|saag|palak|chole|chana|rajma|roti|chapati|paratha|parantha|naan|dosa|idli|sambar|upma|poha|samosa|pakora|bhaji|raita|kheer|halwa|lassi|tandoori|khichdi|thali|bhindi|baingan|jeera|ghee|kadai|kadhai|pulao|curry)\b/,
  eastasian:/\b(sushi|ramen|teriyaki|miso|tempura|udon|dumplings?|gyoza|kung pao|chow mein|lo mein|fried rice|bulgogi|kimchi|bibimbap|japchae|tteokbokki|mapo|dim sum|bao|katsu|yakitori|soba|tofu)\b/,
  seasian:/\b(pad thai|pho|banh mi|tom yum|tom kha|laksa|satay|rendang|nasi|adobo|pancit|larb|spring rolls?|lumpia|sambal|massaman)\b/,
  mideast:/\b(hummus|falafel|shawarma|kebabs?|tagine|shakshuka|tabbouleh|baba ganoush|kofta|fattoush|labneh|couscous|pita|baklava|dolma|manakish|shish|harissa)\b/,
  latin:/\b(tacos?|burritos?|enchiladas?|empanadas?|arepas?|ceviche|tamales?|pozole|mole|quesadillas?|guacamole|fajitas?|churros?|salsa|carnitas|pupusas?|feijoada|chimichurri|tostadas?|elote)\b/,
  african:/\b(jollof|egusi|suya|injera|fufu|bobotie|puff puff|moi moi|berbere|doro wat|peri peri|piri piri|chakalaka)\b/,
  europe:/\b(pasta|lasagn?a|risotto|pizza|carbonara|pierogi|goulash|paella|schnitzel|gnocchi|ratatouille|quiche|crepes?|borscht|stroganoff|bolognese|tiramisu|moussaka|spanakopita|souvlaki|gyro)\b/};
const ORDER=['indian','american','mideast','eastasian','seasian','latin','african','europe'];
export const ALL_SITES=Object.values(REGIONS).flat();
export function normalizeSite(s){
  const v=String(s||'').trim().toLowerCase().replace(/^https?:\/\//,'').replace(/^www\./,'').split(/[/?#]/)[0].trim();
  return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(v)?v:'';
}
export function regionPlan(name,customSites=[]){
  const custom=[...new Set((customSites||[]).map(normalizeSite).filter(Boolean))];
  const q=String(name).toLowerCase(),alt=q.replace(/([bdgkjp])h(?=[aeiou])/g,'$1');
  const hit=Object.keys(KEYS).filter(r=>KEYS[r].test(q)||KEYS[r].test(alt));
  const firstBase=hit.length?hit:['indian','american'];
  const restBase=ORDER.filter(r=>!firstBase.includes(r));
  const cSet=new Set(custom);
  const first=[...custom,...firstBase.flatMap(r=>REGIONS[r]).filter(d=>!cSet.has(d))];
  const rest=restBase.flatMap(r=>REGIONS[r]).filter(d=>!cSet.has(d));
  return {custom,first,rest};
}
