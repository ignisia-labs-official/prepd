// A second opinion on the ingredient engine's guesses: spots results that look wrong for the line.
import {engine} from './engine.js';
const PREP=new Set(['minced','mince','chopped','diced','sliced','grated','crushed','ground','fresh','finely','roughly','small','large','medium','whole','boneless','skinless','cooked','raw','dried','frozen','canned','tinned','packed','heaping','level','cups','cup','tbsp','tsp','tablespoon','tablespoons','teaspoon','teaspoons','of','and','or','the','for','taste','pinch','dash','clove','cloves','pieces','piece','pcs','inch','handful','few','some','about','optional','plus','extra']);
const stem=w=>w.replace(/(ies|es|s)$/,'');
const near=(a,b)=>{const x=stem(a),y=stem(b);return x===y||(Math.min(x.length,y.length)>=4&&(x.startsWith(y)||y.startsWith(x)))};
// True when the name the engine chose shares nothing with what the line says (and the engine itself would not map the
// line's words to that name). Such rows are shown with a "Check this" flag.
export function suspect(line,name){
  const nm=String(name).toLowerCase().replace(/\(.*?\)/g,' ').trim();
  const nw=nm.split(/[^a-z]+/).filter(w=>w.length>2&&!['powder','whole','leaves','leaf','seeds','seed','paste'].includes(w));
  const lw=String(line).toLowerCase().split(/[^a-z]+/).filter(w=>w.length>2&&!PREP.has(w));
  if(!lw.length||!nw.length)return false;
  if(nw.some(w=>lw.some(l=>near(l,w))))return false;
  const first=nm.split(' ')[0];
  const known=l=>{try{
    const g=engine()?.getIngredient(l);if(!g)return false;
    const gn=String(g.name||'').toLowerCase();
    return gn.includes(first)||gn.split(/[^a-z]+/).some(w=>w&&near(w,first));
  }catch{return false}};
  if(lw.some(known))return false;
  // Multi-word aliases can map to a different word ("gram flour" -> "Besan"): check word pairs/triples too.
  for(let i=0;i<lw.length;i++)for(let n=2;n<=3&&i+n<=lw.length;n++)if(known(lw.slice(i,i+n).join(' ')))return false;
  return true;
}