// Grocery list store sections. Pure classification so it can be tested and reused by the UI.
export const GROCERY_SECTIONS = ['produce', 'dairy', 'meat', 'dry', 'frozen', 'other'];
export const SECTION_LABELS = {
  produce: 'Produce',
  dairy: 'Dairy',
  meat: 'Meat',
  dry: 'Dry goods',
  frozen: 'Frozen',
  other: 'Other'
};

const FROZEN = /\b(?:frozen|freezer|ice cream|ice loll(?:y|ies)|popsicles?)\b/i;
const COCONUT_DRY = /\bcoconut (?:milk|cream|powder)\b/i;
const NUT_BUTTER = /\b(?:peanut|almond|cashew|nut|seed|cocoa|sunflower|soy|shea|apple)s?\s+butters?\b/i;
const BUTTER_BEANS = /\bbutter beans?\b/i;
const CANNED_PRODUCE = /\b(?:canned|tinned)\s+(?:tomato(?:es)?|beans?|corn|peas|fruit|vegetables?|chickpeas?|mushrooms?|tuna|fish|meat|chicken|sardines?|salmon|poultry)\b/i;
const MEAT = /\b(?:chicken|mutton|lamb|beef|pork|fish|prawns?|shrimps?|salmon|tuna|turkey|bacon|sausages?|ham|keema|mince|meat|seafood|poultry)\b/i;
// Egg noodles and egg pasta are dry goods, not dairy.
const DAIRY = /\b(?:milk|curd|yogh?urt|dahi|paneer|cheese|butter|cream|ghee|eggs?(?!\s*(?:noodles?|pasta|vermicelli)\b)|buttermilk)\b/i;
// Prepared goods (sauces, ketchup, vinegar, jam, tea, powders, pastes) are shelf-stable dry goods,
// even when their name starts with a fruit, vegetable or spice.
const PREPARED = /\b(?:ketchup|sauces?|vinegar|jam|jelly|marmalade|chutney|pickles?|tea|coffee|powder|masala|paste|extract|essence|seasoning|puree|stock|broths?|bouillons?|soups?|chips|crisps|flakes)\b/i;
const PRODUCE = new RegExp('\\b(?:' + [
  'onions?', 'potatoes?', 'potato', 'tomatoes?', 'tomato', 'garlic', 'ginger',
  'green chil(?:i|li|ly|ies|es)s?', 'red chil(?:i|li|ly|ies|es)s?', 'chil(?:i|li|ly|ies|es)(?!\\s*(?:powder|flakes|sauce|paste))',
  'coriander(?:\\s+leaves?)?(?!\\s*(?:powder|seeds?))', 'cilantro', 'dhania', 'mint', 'spinach', 'palak', 'methi', 'fenugreek leaves?',
  'curry leaves?', 'carrots?', 'cucumbers?', 'lettuce', 'cabbage', 'cauliflower', 'broccoli',
  'bell peppers?', 'capsicums?', 'eggplants?', 'brinjal', 'aubergines?', 'zucchini', 'mushrooms?',
  'lemons?', 'limes?', 'apples?', 'bananas?', 'oranges?', 'mangoes?', 'mango', 'grapes?', 'berries', 'strawberries', 'strawberry',
  'avocado', 'celery', 'corn(?!\\s*(?:flour|starch|meal))', 'sweetcorn', 'beans?', 'spring onions?', 'scallions?', 'peas', 'butter beans?'
].map(s => '(?:' + s + ')').join('|') + ')\\b', 'i');
const PRODUCE_GUARD = /\b(?:coffee|cocoa|vanilla|cacao)\s+beans?\b/i;
const DRY = /\b(?:rice|flour|atta|maida|besan|semolina|rava|suji|sooji|dal|lentils?|moong|toor|chana|masoor|urad|rajma|chickpeas?|pasta|noodles?|bread|oats|poha|sugar|jaggery|salt|oils?|spices?|masala|turmeric|haldi|cumin|jeera|chili powder|chilli powder|coriander powder|garam masala|cardamom|cinnamon|cloves?|mustard seeds?|pepper|paprika|tea|coffee|cashews?|almonds?|raisins?|peanuts?|walnuts?|pistachios?|coconut milk|coconut cream|sauces?|ketchup|vinegar|honey|jam|canned|tinned?|biscuits?|cookies?|cereal|granola|dry|pantry|grains?|staples?|chickpeas?)\b/i;

export function grocerySection(itemOrName) {
  let name = '', category = '';
  if (typeof itemOrName === 'string') name = itemOrName;
  else if (itemOrName && typeof itemOrName === 'object') {
    name = String(itemOrName.name ?? '');
    category = String(itemOrName.category ?? '');
  }
  const text = (name + ' ' + category).toLowerCase().replace(/\s+/g, ' ').trim();
  if (!text) return 'other';

  // Frozen wins over fresh produces and dairy (e.g. frozen peas, ice cream).
  if (FROZEN.test(text)) return 'frozen';
  // Plant milks and nut butters are shelf goods, not dairy.
  if (COCONUT_DRY.test(name) || NUT_BUTTER.test(name)) return 'dry';
  if (PREPARED.test(name)) return 'dry';
  // Tinned fish, meat and vegetables live in dry goods even though the meat or vegetable name is in them.
  if (CANNED_PRODUCE.test(name)) return 'dry';
  if (MEAT.test(text)) return 'meat';
  // Butter beans are a vegetable, not dairy.
  if (BUTTER_BEANS.test(name)) return 'produce';
  if (DAIRY.test(text)) return 'dairy';
  if (PRODUCE.test(name) && !PRODUCE_GUARD.test(name)) return 'produce';
  // Produce categories on unknown items still count as produce.
  if (/\b(?:produce|vegetables?|fruits?|fresh herbs?)\b/i.test(category) && !PRODUCE_GUARD.test(text)) return 'produce';
  if (DRY.test(text)) return 'dry';
  return 'other';
}

export function groupBySection(items, sectionOf = grocerySection) {
  const buckets = new Map(GROCERY_SECTIONS.map(s => [s, []]));
  for (const item of Array.isArray(items) ? items : []) {
    let key;
    try { key = sectionOf(item); } catch { key = 'other'; }
    if (!buckets.has(key)) key = 'other';
    buckets.get(key).push(item);
  }
  return GROCERY_SECTIONS
    .filter(s => buckets.get(s).length > 0)
    .map(s => ({ section: s, label: SECTION_LABELS[s], items: buckets.get(s) }));
}
