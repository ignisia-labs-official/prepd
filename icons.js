const P={
sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
plate:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/>',
moon:'<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
spark:'<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>',
clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
leaf:'<path d="M20 4C10 4 5 9 5 15c0 2 .5 3 1 4 1-6 5-10 11-12"/><path d="M5 19c2-4 5-7 9-9"/>',
fruit:'<path d="M12 7c-4-2-7 1-7 5 0 4 3 8 5 8 1 0 1-.5 2-.5s1 .5 2 .5c2 0 5-4 5-8 0-4-3-7-7-5z"/><path d="M12 7c0-2 1-3 3-4"/>',
wheat:'<path d="M12 21V8M12 8c-2-1-3-3-3-5 2 0 3 2 3 5zM12 8c2-1 3-3 3-5-2 0-3 2-3 5zM12 14c-2-1-4-1-5-3 2 0 4 1 5 3zM12 14c2-1 4-1 5-3-2 0-4 1-5 3z"/>',
drop:'<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/>',
egg:'<path d="M12 3c-4 0-7 6-7 11a7 7 0 0 0 14 0c0-5-3-11-7-11z"/>',
meat:'<circle cx="15" cy="9" r="5.5"/><path d="M11 13l-6 6M4 17l3 3"/>',
fish:'<path d="M3 12c3-5 9-6 13-3l5-3v12l-5-3c-4 3-10 2-13-3z"/><circle cx="8" cy="11" r=".6"/>',
jar:'<path d="M8 4h8v3H8zM6 7h12v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1z"/><path d="M6 12h12"/>',
beans:'<path d="M7 8c0-3 4-4 6-2s1 6-2 8-6 2-6-1 0-3 2-5z"/><path d="M15 11c3 0 5 3 3 6s-6 3-7 1"/>',
nut:'<path d="M12 3c-3 3-6 6-6 10a6 6 0 0 0 12 0c0-4-3-7-6-10z"/><path d="M12 8v8"/>',
bread:'<path d="M5 11a4 4 0 0 1 3-6h8a4 4 0 0 1 3 6v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z"/>',
cup:'<path d="M5 8h11v6a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5z"/><path d="M16 10h2a2 2 0 0 1 0 4h-2M8 3v2M12 3v2"/>',
cube:'<path d="M12 3l8 4v10l-8 4-8-4V7z"/><path d="M4 7l8 4 8-4M12 11v10"/>',
bag:'<path d="M6 8h12l1 12H5z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
basket:'<path d="M4 10h16l-2 9H6z"/><path d="M8 10l3-6M16 10l-3-6"/>',
list:'<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
cart:'<path d="M3 4h2l2 12h11l2-8H6"/><circle cx="9" cy="20" r="1"/><circle cx="17" cy="20" r="1"/>',
receipt:'<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
edit:'<path d="M4 20h4L19 9l-4-4L4 16z"/>',
check:'<path d="M5 12.5l4.5 4.5L19 7"/>',
cloud:'<path d="M7 18a4 4 0 0 1 0-8 5 5 0 0 1 9.6-1A4.5 4.5 0 0 1 17 18z"/>',
phone:'<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>',
calendar:'<path d="M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"/>',
bell:'<path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15zM10 21h4"/>',
key:'<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3"/>',
lock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'
};
export const ic=(n,s=18,c='')=>`<svg class="ico${c?' '+c:''}" viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]||P.plate}</svg>`;
export const ib=(n,t)=>ic(n,15,'bi')+t;
const F=[
[/milk|cream|curd|yogh?urt|dahi|paneer|cheese|butter|ghee/,'drop','#4aa3df'],
[/\beggs?\b/,'egg','#f5b83d'],
[/chicken|turkey|beef|mutton|lamb|pork|meat|bacon|sausage|\bham\b/,'meat','#d6336c'],
[/fish|salmon|tuna|prawn|shrimp|crab/,'fish','#3b8fd9'],
[/atta|flour|maida|besan|semolina|rava|sooji|oats|poha|rice|pasta|noodle|spaghetti|cereal|cornflakes/,'wheat','#d9a441'],
[/bread|roti|naan|\bbuns?\b|pav|tortilla|chapati|paratha/,'bread','#c98a3a'],
[/peas|bean|lentil|\bdal\b|chana|rajma|chickpea|moong|toor|urad/,'beans','#8d5a3c'],
[/nut|almond|cashew|peanut|walnut|pistachio|raisin/,'nut','#a9744f'],
[/apple|banana|mango|lemon|lime|orange|grape|berry|papaya|guava|pomegranate|pear|melon|pineapple|coconut|fruit/,'fruit','#ff9f43'],
[/sugar|jaggery|honey|chocolate|biscuit|cookie|jam\b/,'cube','#e8579a'],
[/\btea\b|coffee|juice|soda|cola/,'cup','#7a5af8'],
[/\boil\b|vinegar|sauce|ketchup/,'drop','#c9a227'],
[/potato|onion|tomato|garlic|ginger|carrot|cauliflower|broccoli|spinach|palak|kale|lettuce|cabbage|coriander|cilantro|mint|basil|parsley|curry leaf|curry leaves|methi|cucumber|zucchini|eggplant|brinjal|capsicum|bell pepper|corn|mushroom|okra|bhindi|gourd|pumpkin|radish|beet|veg|gobi|aloo|leaves/,'leaf','#2fb36b'],
[/salt|pepper|masala|spice|powder|cumin|jeera|turmeric|haldi|cardamom|cinnamon|clove|mustard|seed|chil+i/,'jar','#ff4d3d']];
export function badge(n,fb='plate'){
  const s=String(n).toLowerCase();
  for(const [r,i,c] of F)if(r.test(s))return `<span class="em sm" style="--c:${c}">${ic(i,22)}</span>`;
  return `<span class="em sm" style="--c:${fb==='bag'?'#8d7276':'#ff4d3d'}">${ic(fb,22)}</span>`;
}
