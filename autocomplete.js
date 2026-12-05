// Grocery autocomplete: tapping a suggestion for something already ticked off
// moves it back onto the list instead of leaving the user with a duplicate.
// Everything else is left to app.js — this only takes over that one tap.
import {db} from './db.js';
const lk=s=>String(s||'').trim().toLowerCase();
const listOf=i=>i.listId||'main';
const activeList=()=>document.querySelector('#lsel')?.value||'main';
let done=new Set(),open=new Set(),loading=null;
// Kept in memory so the tap can be claimed synchronously; refreshed whenever
// an add sheet opens, which is the only place these chips exist.
function refresh(){
  if(loading)return loading;
  loading=db.groceryList.toArray().then(rows=>{
    done=new Set();open=new Set();
    for(const i of rows){
      const k=listOf(i)+'\n'+lk(i.name);
      if(i.checked)done.add(k);else open.add(k);
    }
  }).catch(()=>{}).finally(()=>{loading=null});
  return loading;
}
refresh();
new MutationObserver(ms=>{
  for(const m of ms)for(const n of m.addedNodes){
    if(n.nodeType===1&&(n.matches?.('.sheet')||n.querySelector?.('.sheet')))refresh();
  }
}).observe(document.body,{childList:true,subtree:true});
document.addEventListener('click',e=>{
  const chip=e.target.closest?.('[data-gp]');
  if(!chip||!chip.closest('.sheet'))return;
  const list=activeList(),k=list+'\n'+lk(chip.dataset.gp);
  if(!done.has(k)||open.has(k))return; // not ticked off, or already open: let app.js fill the form
  e.preventDefault();e.stopPropagation();
  done.delete(k);open.add(k);
  revive(chip.dataset.gp,list);
},true);
async function revive(name,list){
  const rows=await db.groceryList.toArray();
  const hit=rows
    .filter(i=>i.checked&&listOf(i)===list&&lk(i.name)===lk(name))
    .sort((a,b)=>(b.doneAt||0)-(a.doneAt||0))[0];
  if(hit)await db.groceryList.update(hit.id,{checked:0,doneAt:null});
  const sheet=document.querySelector('.sheet.on');
  sheet?.querySelector('.x')?.click();
  toast(`${name} moved back onto your list`);
  // app.js repaints the current tab on visibilitychange; reuse that instead of
  // reaching into its render function.
  document.dispatchEvent(new Event('visibilitychange'));
}
function toast(msg){
  const t=document.createElement('div');
  t.className='toast on';t.textContent=msg;document.body.append(t);
  setTimeout(()=>{t.classList.remove('on');setTimeout(()=>t.remove(),300)},1900);
}
