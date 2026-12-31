import test from 'node:test';
import assert from 'node:assert/strict';
import * as diet from '../diet.js';

// [text, preset, expected] where expected is 'safe' | 'flag' | 'maybe'
const CORPUS = [
  // Vegetarian
  ['2 chicken breasts', 'vegetarian', 'flag'], ['1 cup lentils', 'vegetarian', 'safe'], ['1 tbsp fish sauce', 'vegetarian', 'flag'],
  ['2 tbsp oyster sauce', 'vegetarian', 'flag'], ['1 tbsp gelatin', 'vegetarian', 'flag'], ['1 cup vegetable stock', 'vegetarian', 'safe'],
  ['1 cup chicken stock', 'vegetarian', 'flag'], ['1 cup beef broth', 'vegetarian', 'flag'], ['2 cups vegetable broth', 'vegetarian', 'safe'],
  ['1 tbsp Worcestershire sauce', 'vegetarian', 'flag'], ['1 cup mushroom broth', 'vegetarian', 'safe'], ['2 tbsp parmesan', 'vegetarian', 'maybe'],
  ['1 cup stock cubes', 'vegetarian', 'maybe'], ['2 tbsp nutritional yeast', 'vegetarian', 'safe'], ['1 cup marshmallows', 'vegetarian', 'flag'],
  ['1 cup vegan marshmallows', 'vegetarian', 'safe'], ['1 cup vegan chicken', 'vegetarian', 'safe'], ['2 cups firm tofu', 'vegetarian', 'safe'],
  ['1 cup paneer', 'vegetarian', 'safe'], ['1 cup gochujang', 'vegetarian', 'safe'], ['1 tbsp hoisin sauce', 'vegetarian', 'safe'],
  ['1 cup refried beans', 'vegetarian', 'maybe'], ['2 tbsp vegetable oil', 'vegetarian', 'safe'], ['1 cup gelatin-free yogurt', 'vegetarian', 'safe'],
  ['200g seitan', 'vegetarian', 'safe'], ['1 cup mushrooms', 'vegetarian', 'safe'], ['1 onion, chopped', 'vegetarian', 'safe'],
  // Vegan
  ['2 eggs', 'vegan', 'flag'], ['1 cup milk', 'vegan', 'flag'], ['1 cup oat milk', 'vegan', 'safe'], ['1 cup almond milk', 'vegan', 'safe'],
  ['2 tbsp butter', 'vegan', 'flag'], ['2 tbsp peanut butter', 'vegan', 'safe'], ['2 tbsp coconut oil', 'vegan', 'safe'], ['1 cup honey', 'vegan', 'flag'],
  ['1 cup maple syrup', 'vegan', 'safe'], ['1 cup yogurt', 'vegan', 'flag'], ['1 cup coconut yogurt', 'vegan', 'safe'], ['1 cup soy yogurt', 'vegan', 'safe'],
  ['1 tbsp ghee', 'vegan', 'flag'], ['1 cup paneer', 'vegan', 'flag'], ['1 cup tofu', 'vegan', 'safe'], ['1 cup cheese', 'vegan', 'flag'],
  ['1 cup vegan cheese', 'vegan', 'safe'], ['1 cup nutritional yeast', 'vegan', 'safe'], ['1 tbsp beeswax', 'vegan', 'flag'], ['1 tsp honey', 'vegan', 'flag'],
  ['1 cup buttermilk', 'vegan', 'flag'], ['1 cup oat cream', 'vegan', 'safe'], ['1 cup cream of coconut', 'vegan', 'safe'], ['1 cup heavy cream', 'vegan', 'flag'],
  ['1 cup cream of tartar', 'vegan', 'safe'], ['1 cup butter beans', 'vegan', 'safe'], ['1 cup butter lettuce', 'vegan', 'safe'], ['1 cup butterscotch chips', 'vegan', 'flag'],
  ['1 cup milk chocolate', 'vegan', 'flag'], ['1 cup dark chocolate', 'vegan', 'maybe'], ['2 tbsp vegan butter', 'vegan', 'safe'], ['1 cup eggless cake', 'vegan', 'maybe'],
  ['1 cup almond flour', 'vegan', 'safe'], ['1 cup gelatin', 'vegan', 'flag'], ['1 tbsp carmine', 'vegan', 'flag'], ['1 cup shellac', 'vegan', 'flag'],
  // Pescatarian
  ['2 chicken thighs', 'pescatarian', 'flag'], ['2 salmon fillets', 'pescatarian', 'safe'], ['2 cups shrimp', 'pescatarian', 'safe'],
  ['1 cup beef stock', 'pescatarian', 'flag'], ['1 cup vegetable stock', 'pescatarian', 'safe'], ['1 cup gelatin', 'pescatarian', 'flag'],
  ['2 tbsp oyster sauce', 'pescatarian', 'safe'], ['1 cup bacon', 'pescatarian', 'flag'], ['1 cup anchovy fillets', 'pescatarian', 'safe'],
  // Eggless
  ['2 eggs', 'eggless', 'flag'], ['2 egg whites', 'eggless', 'flag'], ['2 tbsp mayonnaise', 'eggless', 'flag'], ['1 cup eggless cake', 'eggless', 'safe'],
  ['1 cup eggplant', 'eggless', 'safe'], ['1 cup meringue', 'eggless', 'flag'], ['2 tbsp vegan mayo', 'eggless', 'safe'], ['1 cup lemon curd', 'eggless', 'flag'],
  ['1 cup fresh pasta', 'eggless', 'maybe'], ['1 cup rice noodles', 'eggless', 'safe'], ['1 cup aioli', 'eggless', 'flag'], ['1 cup cake', 'eggless', 'maybe'],
  // Dairy-free
  ['1 cup milk', 'dairy_free', 'flag'], ['1 cup coconut milk', 'dairy_free', 'safe'], ['1 cup soy milk', 'dairy_free', 'safe'], ['1 cup oat milk', 'dairy_free', 'safe'],
  ['1 cup rice milk', 'dairy_free', 'safe'], ['2 tbsp butter', 'dairy_free', 'flag'], ['2 tbsp almond butter', 'dairy_free', 'safe'], ['2 tbsp apple butter', 'dairy_free', 'safe'],
  ['2 tbsp cocoa butter', 'dairy_free', 'safe'], ['1 cup heavy cream', 'dairy_free', 'flag'], ['1 cup coconut cream', 'dairy_free', 'safe'], ['1 cup sour cream', 'dairy_free', 'flag'],
  ['1 cup cheese', 'dairy_free', 'flag'], ['1 cup cashew cheese', 'dairy_free', 'safe'], ['1 cup vegan cheese', 'dairy_free', 'safe'], ['1 cup feta', 'dairy_free', 'flag'],
  ['1 cup mozzarella', 'dairy_free', 'flag'], ['1 cup ghee', 'dairy_free', 'flag'], ['1 cup whey protein', 'dairy_free', 'flag'], ['1 cup lactose', 'dairy_free', 'flag'],
  ['1 cup casein', 'dairy_free', 'flag'], ['1 cup buttermilk', 'dairy_free', 'flag'], ['1 cup cream of tartar', 'dairy_free', 'safe'], ['1 cup butter beans', 'dairy_free', 'safe'],
  ['1 cup dairy-free cheese', 'dairy_free', 'safe'], ['1 cup lactose free milk', 'dairy_free', 'safe'], ['1 cup condensed milk', 'dairy_free', 'flag'],
  ['1 cup goat cheese', 'dairy_free', 'flag'], ['1 cup paneer', 'dairy_free', 'flag'], ['1 cup ice cream', 'dairy_free', 'flag'], ['1 cup sorbet', 'dairy_free', 'safe'],
  ['1 cup white chocolate', 'dairy_free', 'maybe'], ['1 cup cake', 'dairy_free', 'maybe'], ['1 cup nutritional yeast', 'dairy_free', 'safe'], ['1 cup milk thistle tea', 'dairy_free', 'safe'],
  // Gluten-free
  ['2 cups flour', 'gluten_free', 'flag'], ['2 cups rice flour', 'gluten_free', 'safe'], ['2 cups almond flour', 'gluten_free', 'safe'], ['2 cups gram flour', 'gluten_free', 'safe'],
  ['2 cups besan', 'gluten_free', 'safe'], ['2 cups whole wheat flour', 'gluten_free', 'flag'], ['1 cup atta', 'gluten_free', 'flag'], ['1 cup semolina', 'gluten_free', 'flag'],
  ['1 cup rava', 'gluten_free', 'flag'], ['2 cups pasta', 'gluten_free', 'flag'], ['2 cups gluten-free pasta', 'gluten_free', 'safe'], ['2 cups rice noodles', 'gluten_free', 'safe'],
  ['2 cups glass noodles', 'gluten_free', 'safe'], ['2 cups soba noodles', 'gluten_free', 'flag'], ['1 cup couscous', 'gluten_free', 'flag'], ['2 slices bread', 'gluten_free', 'flag'],
  ['2 slices gluten free bread', 'gluten_free', 'safe'], ['1 tbsp soy sauce', 'gluten_free', 'flag'], ['1 tbsp tamari', 'gluten_free', 'maybe'], ['1 tbsp wheat-free soy sauce', 'gluten_free', 'safe'],
  ['1 cup panko', 'gluten_free', 'flag'], ['1 cup breadcrumbs', 'gluten_free', 'flag'], ['1 cup corn tortillas', 'gluten_free', 'safe'], ['1 cup flour tortillas', 'gluten_free', 'flag'],
  ['1 cup quinoa', 'gluten_free', 'safe'], ['1 cup barley', 'gluten_free', 'flag'], ['1 cup rye flour', 'gluten_free', 'flag'], ['1 cup oats', 'gluten_free', 'maybe'],
  ['1 cup certified gluten-free oats', 'gluten_free', 'safe'], ['1 cup shredded wheat cereal', 'gluten_free', 'flag'], ['1 tbsp malt vinegar', 'gluten_free', 'flag'],
  ['1 cup beer', 'gluten_free', 'flag'], ['1 cup rice', 'gluten_free', 'safe'], ['1 cup polenta', 'gluten_free', 'safe'], ['1 cup buckwheat groats', 'gluten_free', 'safe'],
  ['2 tbsp cornstarch', 'gluten_free', 'safe'], ['1 cup potato flour', 'gluten_free', 'safe'], ['1 cup potato bread', 'gluten_free', 'flag'], ['1 cup seitan', 'gluten_free', 'flag'],
  // Nut-free
  ['1 cup peanuts', 'nut_free', 'flag'], ['2 tbsp peanut butter', 'nut_free', 'flag'], ['1 cup almonds', 'nut_free', 'flag'], ['1 cup cashews', 'nut_free', 'flag'],
  ['1 cup walnut halves', 'nut_free', 'flag'], ['1 cup coconut milk', 'nut_free', 'safe'], ['1 tsp nutmeg', 'nut_free', 'safe'], ['1 cup butternut squash', 'nut_free', 'safe'],
  ['1 cup sunflower seeds', 'nut_free', 'safe'], ['2 tbsp pesto', 'nut_free', 'flag'], ['2 tbsp almond flour', 'nut_free', 'flag'], ['1 cup trail mix', 'nut_free', 'flag'],
  ['1 cup marzipan', 'nut_free', 'flag'], ['1 cup coconut flour', 'nut_free', 'safe'], ['1 cup pine nuts', 'nut_free', 'flag'], ['1 cup macadamia nuts', 'nut_free', 'flag'],
  ['1 cup nut-free spread', 'nut_free', 'safe'], ['1 cup granola', 'nut_free', 'maybe'], ['1 cup macarons', 'nut_free', 'maybe'], ['1 cup macaroons', 'nut_free', 'safe'],
  ['1 cup reese cups', 'nut_free', 'flag'], ['1 cup chickpeas', 'nut_free', 'safe'], ['1 cup water chestnuts', 'nut_free', 'safe'], ['1 cup doughnut', 'nut_free', 'safe'],
  // Soy-free
  ['1 tbsp soy sauce', 'soy_free', 'flag'], ['1 cup tofu', 'soy_free', 'flag'], ['1 cup tempeh', 'soy_free', 'flag'], ['1 cup edamame', 'soy_free', 'flag'],
  ['1 tbsp miso', 'soy_free', 'flag'], ['1 cup soy milk', 'soy_free', 'flag'], ['1 cup oat milk', 'soy_free', 'safe'], ['1 tbsp soy lecithin', 'soy_free', 'flag'],
  ['1 tbsp sunflower lecithin', 'soy_free', 'safe'], ['1 tbsp tamari', 'soy_free', 'flag'], ['2 tbsp hoisin sauce', 'soy_free', 'flag'], ['1 cup paneer', 'soy_free', 'safe'],
  ['1 cup chickpeas', 'soy_free', 'safe'], ['1 cup soybean oil', 'soy_free', 'flag'], ['1 cup soy-free butter', 'soy_free', 'safe'], ['1 cup teriyaki sauce', 'soy_free', 'flag'],
  ['1 cup natto', 'soy_free', 'flag'], ['1 cup chocolate', 'soy_free', 'maybe'], ['1 cup lentils', 'soy_free', 'safe'], ['1 tbsp coconut aminos', 'soy_free', 'safe'],
  // Shellfish-free
  ['1 cup shrimp', 'shellfish_free', 'flag'], ['2 crabs', 'shellfish_free', 'flag'], ['1 cup lobster', 'shellfish_free', 'flag'], ['1 cup clams', 'shellfish_free', 'flag'],
  ['1 cup mussels', 'shellfish_free', 'flag'], ['1 cup scallops', 'shellfish_free', 'flag'], ['1 cup squid', 'shellfish_free', 'flag'], ['1 cup octopus', 'shellfish_free', 'flag'],
  ['2 salmon fillets', 'shellfish_free', 'safe'], ['1 tbsp oyster sauce', 'shellfish_free', 'flag'], ['1 cup surimi', 'shellfish_free', 'flag'], ['1 cup chicken', 'shellfish_free', 'safe'],
  ['1 cup mushrooms', 'shellfish_free', 'safe'], ['1 cup curry paste', 'shellfish_free', 'maybe'], ['1 cup coconut milk', 'shellfish_free', 'safe'], ['1 cup prawns', 'shellfish_free', 'flag'],
  // No pork
  ['2 slices bacon', 'no_pork', 'flag'], ['1 cup ham', 'no_pork', 'flag'], ['1 cup pork belly', 'no_pork', 'flag'], ['1 cup sausage', 'no_pork', 'flag'],
  ['2 chicken sausages', 'no_pork', 'safe'], ['2 turkey bacon', 'no_pork', 'safe'], ['1 cup pepperoni', 'no_pork', 'flag'], ['1 cup salami', 'no_pork', 'flag'],
  ['1 cup beef', 'no_pork', 'safe'], ['1 cup chicken', 'no_pork', 'safe'], ['1 cup gelatin', 'no_pork', 'maybe'], ['1 cup marshmallows', 'no_pork', 'maybe'],
  ['1 cup tofu', 'no_pork', 'safe'], ['1 cup chorizo', 'no_pork', 'flag'], ['1 cup pulled pork', 'no_pork', 'flag'], ['1 tbsp lard', 'no_pork', 'flag'],
  // No beef
  ['2 cups beef stock', 'no_beef', 'flag'], ['1 cup steak', 'no_beef', 'flag'], ['1 cup ground beef', 'no_beef', 'flag'], ['1 cup beef mince', 'no_beef', 'flag'],
  ['1 cup chicken', 'no_beef', 'safe'], ['1 cup pork', 'no_beef', 'safe'], ['1 cup mushrooms', 'no_beef', 'safe'], ['1 cup gelatin', 'no_beef', 'maybe'],
  ['1 cup veal', 'no_beef', 'flag'], ['1 cup brisket', 'no_beef', 'flag'], ['1 cup tofu', 'no_beef', 'safe'], ['1 cup vegetable stock', 'no_beef', 'safe'],
  // Halal
  ['1 cup pork', 'halal', 'flag'], ['2 slices bacon', 'halal', 'flag'], ['1 cup beef', 'halal', 'safe'], ['1 cup chicken', 'halal', 'safe'],
  ['1 tbsp soy sauce', 'halal', 'safe'], ['1 cup wine', 'halal', 'flag'], ['1 tbsp mirin', 'halal', 'flag'], ['1 tbsp vanilla extract', 'halal', 'maybe'],
  ['1 cup gelatin', 'halal', 'flag'], ['1 cup marshmallows', 'halal', 'flag'], ['1 cup alcohol-free beer', 'halal', 'safe'], ['1 tsp vanilla essence', 'halal', 'maybe'],
  ['1 cup vinegar', 'halal', 'safe'], ['1 tbsp apple cider vinegar', 'halal', 'safe'], ['1 cup rum cake', 'halal', 'flag'], ['1 cup beer', 'halal', 'flag'],
  ['1 cup sake', 'halal', 'flag'], ['1 cup chicken stock', 'halal', 'safe'], ['1 cup lamb', 'halal', 'safe'], ['1 cup fish', 'halal', 'safe'],
  // Jain
  ['1 onion', 'jain', 'flag'], ['2 cloves garlic', 'jain', 'flag'], ['1 potato', 'jain', 'flag'], ['1 carrot', 'jain', 'flag'], ['1 tsp ginger', 'jain', 'flag'],
  ['1 tsp ginger powder', 'jain', 'safe'], ['1 tsp asafoetida', 'jain', 'safe'], ['1 cup rice', 'jain', 'safe'], ['1 cup lentils', 'jain', 'safe'],
  ['1 cup spinach', 'jain', 'safe'], ['1 cup mushrooms', 'jain', 'flag'], ['2 tbsp honey', 'jain', 'flag'], ['1 cup yogurt', 'jain', 'safe'],
  ['2 eggs', 'jain', 'flag'], ['1 cup chicken', 'jain', 'flag'], ['1 cup paneer', 'jain', 'safe'], ['1 cup tomato', 'jain', 'safe'],
  ['1 tsp cumin', 'jain', 'safe'], ['1 cup sweet potato', 'jain', 'flag'], ['1 cup spring onions', 'jain', 'flag'], ['1 tbsp tamarind', 'jain', 'safe'],
  // Audit regression rows: foods that used to be reported safe
  ['1 cup khoya', 'vegan', 'flag'], ['1 cup mawa', 'vegan', 'flag'], ['1 cup spam', 'vegan', 'flag'], ['1 cup spam', 'vegetarian', 'flag'],
  ['1 cup khoya', 'dairy_free', 'flag'], ['1 cup gulab jamun', 'dairy_free', 'maybe'], ['1 cup barfi', 'dairy_free', 'maybe'],
  ['1 cup chocolate mousse', 'eggless', 'maybe'], ['1 cup marshmallow fluff', 'eggless', 'maybe'], ['1 cup royal icing', 'eggless', 'maybe'],
  ['1 cup kaju', 'nut_free', 'flag'], ['1 cup badam', 'nut_free', 'flag'],
  ['1 cup rigatoni', 'gluten_free', 'flag'], ['1 cup capellini', 'gluten_free', 'flag'], ['1 cup cous cous', 'gluten_free', 'flag'],
  ['1 cup pie crust', 'gluten_free', 'flag'], ['1 cup pierogi', 'gluten_free', 'flag'], ['1 cup empanada', 'gluten_free', 'flag'],
  ['1 cup samosa', 'gluten_free', 'flag'], ['1 cup spring roll wrappers', 'gluten_free', 'flag'],
  ['1 cup spam', 'no_pork', 'flag'], ['1 cup spam', 'halal', 'flag'],
  // Custom avoids
  ['1 cup coconut', 'custom', 'flag'], ['1 cup coconut milk', 'custom', 'flag'], ['1 cup almonds', 'custom', 'safe'],
  // Empty / non-string safety
  ['', 'vegetarian', 'safe'], [null, 'vegan', 'safe'], [undefined, 'halal', 'safe'], [123, 'nut_free', 'safe'],
  // Allergen label safe handling
  ['1 cup gluten-free bread', 'gluten_free', 'safe'], ['1 cup dairy-free yogurt', 'dairy_free', 'safe'], ['2 tbsp egg-free mayonnaise', 'eggless', 'safe'],
  ['1 cup nut-free chocolate', 'nut_free', 'safe'], ['1 cup soy-free cheese', 'soy_free', 'safe']
];

const runCase = ([text, preset, expected]) => {
  if (preset === 'custom') diet.setDiet({ p: ['vegan'], c: [{ w: 'coconut', a: 'desiccated coconut' }], s: 1 });
  else diet.setDiet({ p: [preset], c: [], s: 0 });
  const r = diet.check(text);
  const got = !r ? 'safe' : r.maybe ? 'maybe' : 'flag';
  return { text, preset, expected, got, r };
};

test('diet and allergy checks reach at least 99% reliability on a labeled corpus', () => {
  const fails = [];
  for (const c of CORPUS) { const x = runCase(c); if (x.got !== x.expected) fails.push(x); }
  const acc = ((CORPUS.length - fails.length) / CORPUS.length) * 100;
  console.log(`diet corpus: ${CORPUS.length - fails.length}/${CORPUS.length} = ${acc.toFixed(2)}%`);
  if (fails.length) console.log('mismatches:\n' + fails.map(f => `${f.preset} | ${JSON.stringify(f.text)} expected ${f.expected} got ${f.got} (${f.r?.why})`).join('\n'));
  assert.ok(acc >= 99, `accuracy ${acc.toFixed(2)}% below 99%`);
});

test('strict mode blocks uncertain items only when a diet is active', () => {
  diet.setDiet({ p: ['vegan'], c: [], s: 1 });
  const u = diet.check('mystery powder', { uncertain: true });
  assert.ok(u && u.maybe);
  assert.equal(diet.strict(), true);
  diet.setDiet({ p: [], c: [], s: 1 });
  assert.equal(diet.strict(), false);
  assert.equal(diet.check('mystery powder', { uncertain: true }), null);
});

test('custom avoids allow Unicode, plurals and provide safe alternatives', () => {
  diet.setDiet({ p: [], c: [{ w: 'coconut', a: 'desiccated coconut' }, { w: 'मूंगफली', a: '' }], s: 1 });
  const r = diet.check('1 cup coconuts');
  assert.ok(r && r.alts.includes('desiccated coconut'));
  assert.ok(diet.check('1 cup मूंगफली'));
  assert.equal(diet.check('1 cup almonds'), null);
});

test('scan flags each offending line with its reason and handles junk input', () => {
  diet.setDiet({ p: ['vegetarian'], c: [], s: 1 });
  const bad = diet.scan(['1 onion', '2 chicken breasts', '1 cup chicken stock', null, '']);
  assert.equal(bad.length, 2);
  assert.match(bad[0].why, /vegetarian/);
  assert.ok(bad[0].alts.length > 0);
  assert.deepEqual(diet.scan(null), []);
  assert.deepEqual(diet.check('chicken', {}), diet.check('chicken'));
});

test('preset and custom-input sanitization drops junk', () => {
  diet.setDiet({ p: ['vegan', 'bogus', 'vegan'], c: [{ w: '<script>' }, { w: '!!!' }, { w: 'x'.repeat(60) }, { w: 'ok' }], s: 1 });
  const s = diet.get();
  assert.deepEqual(s.p, ['vegan']);
  assert.equal(s.c.length, 2);
  assert.equal(s.c[0].w, 'script');
  assert.equal(diet.strict(), true);
});

test('repeated checks with combined presets do not leak regex state', () => {
  diet.setDiet({ p: ['eggless', 'dairy_free'], c: [], s: 1 });
  const mayo = diet.check('1 tbsp mayo');
  assert.ok(mayo && /eggless/.test(mayo.why), 'mayo must be flagged for egg');
  const butter = diet.check('2 tbsp butter');
  assert.ok(butter && /dairy-free/.test(butter.why), 'butter must be flagged after an alternative-list check');
  for (let i = 0; i < 3; i++) {
    assert.ok(diet.check('1 cup milk'));
    assert.ok(diet.check('1 cup yogurt'));
    assert.ok(diet.check('2 tbsp butter'));
    assert.ok(diet.check('1 cup cream'));
    assert.equal(diet.check('1 cup oat milk'), null);
  }
});

test('new dairy, nut, gluten, pork and maybe items are flagged, and buttered/creamy words still count as dairy', () => {
  const got = (text, preset) => { diet.setDiet({ p: [preset], c: [], s: 0 }); const r = diet.check(text); return !r ? 'safe' : r.maybe ? 'maybe' : 'flag' };
  assert.equal(got('Khoya barfi', 'vegan'), 'flag');
  assert.equal(got('Mawa cake', 'dairy_free'), 'flag');
  assert.equal(got('Kaju curry', 'nut_free'), 'flag');
  assert.equal(got('Badam halwa', 'nut_free'), 'flag');
  assert.equal(got('Rigatoni', 'gluten_free'), 'flag');
  assert.equal(got('Spring roll wrappers', 'gluten_free'), 'flag');
  assert.equal(got('Spam musubi', 'halal'), 'flag');
  assert.equal(got('Chocolate mousse', 'eggless'), 'maybe');
  assert.equal(got('1 cup buttered toast', 'dairy_free'), 'flag');
  assert.equal(got('creamy tomato soup', 'dairy_free'), 'flag');
  assert.equal(got('1 cup butter beans', 'dairy_free'), 'safe');
  assert.equal(got('2 tbsp cocoa butter', 'dairy_free'), 'safe');
});
