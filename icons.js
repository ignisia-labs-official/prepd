// Local Lucide icons (lucide-static 0.469.0, ISC license), vendored in icons/. No runtime CDN fetch.
const U=n=>`icons/${n}.svg`;
const N={spark:'sparkles',clock:'clock',basket:'shopping-basket',sun:'sun',plate:'utensils',moon:'moon',list:'list-checks',cloud:'cloud',receipt:'receipt',edit:'pencil',check:'circle-check',phone:'smartphone',calendar:'calendar-days',key:'key-round',cart:'shopping-cart',bag:'shopping-bag',bell:'bell',lock:'lock'};
export const ic=(n,s=18,c='')=>{const u=`url(${U(N[n]||n)})`;return `<span class="ico${c?' '+c:''}" aria-hidden="true" style="display:inline-block;width:${s}px;height:${s}px;flex:none;background:currentColor;-webkit-mask:${u} center/contain no-repeat;mask:${u} center/contain no-repeat"></span>`};
export const ib=(n,t)=>t;
const EMO=[[/potato|aloo/,'🥔'],[/onion|shallot|scallion/,'🧅'],[/tomato/,'🍅'],[/garlic/,'🧄'],[/ginger/,'🫚'],[/chil+i|capsicum|jalape/,'🌶️'],[/carrot/,'🥕'],[/cauliflower|broccoli|gobi/,'🥦'],[/spinach|palak|kale|lettuce|cabbage|coriander|cilantro|mint|basil|parsley|curry leaf|curry leaves|methi/,'🥬'],[/cucumber|zucchini|courgette/,'🥒'],[/eggplant|brinjal|aubergine|baingan/,'🍆'],[/corn/,'🌽'],[/mushroom/,'🍄'],[/peas|bean|lentil|\bdal\b|chana|rajma|chickpea|moong|toor|urad/,'🫘'],[/rice|poha/,'🍚'],[/atta|flour|maida|besan|semolina|rava|bread|roti|naan/,'🌾'],[/pasta|noodle|spaghetti/,'🍝'],[/milk|cream/,'🥛'],[/curd|yogh?urt|dahi/,'🥣'],[/paneer|cheese/,'🧀'],[/butter|ghee/,'🧈'],[/\beggs?\b/,'🥚'],[/chicken|turkey/,'🍗'],[/beef|mutton|lamb|pork|meat|bacon/,'🥩'],[/fish|salmon|tuna|prawn|shrimp/,'🐟'],[/\boil\b/,'🫒'],[/sugar|jaggery|honey/,'🍯'],[/\bsalt\b/,'🧂'],[/lemon|lime/,'🍋'],[/apple/,'🍎'],[/banana/,'🍌'],[/mango/,'🥭'],[/coconut/,'🥥'],[/nut|almond|cashew|peanut|walnut/,'🥜'],[/\btea\b|coffee/,'☕'],[/cumin|jeera|turmeric|haldi|masala|spice|cardamom|cinnamon|clove|mustard|pepper|powder|seed/,'🌶️']];
export function badge(n,fb='plate'){
  const s=String(n).toLowerCase();let e=fb==='bag'?'🛍️':'🥘';
  for(const [r,x] of EMO)if(r.test(s)){e=x;break}
  return `<span class="em sm" style="font-size:1.3rem">${e}</span>`;
}
