// Habit learning and reminder rules, shared by the app (in-app nudge) and the server (push reminders).
// Pure functions only: no browser or Node APIs, so the same file runs in both places.
export const HOUR=36e5,DAY=864e5;
const NAMES=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'],LONG=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const PRIOR=[1.5,0,0,0,0,0,1.5];
const numTs=v=>{
  if(typeof v==='number')return Number.isFinite(v)?v:NaN;
  if(typeof v==='string'&&v.trim()!==''){const n=+v;return Number.isFinite(n)?n:NaN}
  return NaN;
};
const isObj=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
function parts(ts,tz){
  const n=numTs(ts);
  if(!Number.isFinite(n))return {date:'',wd:-1};
  const d=new Date(n);
  if(Number.isNaN(d.getTime()))return {date:'',wd:-1};
  try{
    const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:(typeof tz==='string'&&tz.trim())||undefined,year:'numeric',month:'2-digit',day:'2-digit',weekday:'short'});
    const p=Object.fromEntries(fmt.formatToParts(d).map(x=>[x.type,x.value]));
    const wd=NAMES.indexOf(p.weekday);
    if(!p.year||!p.month||!p.day||wd<0)throw new RangeError('bad date parts');
    return {date:`${p.year}-${p.month}-${p.day}`,wd};
  }catch{
    return {date:d.toISOString().slice(0,10),wd:d.getUTCDay()};
  }
}
export const dateKey=(ts,tz)=>parts(ts,tz).date;
export const weekdayOf=(ts,tz)=>parts(ts,tz).wd;
// Calendar-day arithmetic on YYYY-MM-DD keys. Unlike adding 24h to a timestamp, this never
// repeats or skips a day when a time zone changes its clocks.
export function addDaysKey(date,n){
  const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date??''));
  if(!m)return '';
  const y=+m[1],mo=+m[2],day=+m[3];
  if(mo<1||mo>12||day<1||day>31)return '';
  const d=new Date(Date.UTC(y,mo-1,day));
  if(d.getUTCFullYear()!==y||d.getUTCMonth()!==mo-1||d.getUTCDate()!==day)return '';
  const delta=Number.isFinite(+n)?Math.trunc(+n):0;
  d.setUTCDate(d.getUTCDate()+delta);
  return d.toISOString().slice(0,10);
}
export function addEvent(h,kind,ts,tz){
  if(!isObj(h))return h;
  const t=numTs(ts);if(!Number.isFinite(t))return h;
  if(!isObj(h.ev))h.ev={};
  const ev=h.ev;
  const prev=Array.isArray(ev[kind])?ev[kind].map(numTs).filter(Number.isFinite):[];
  const last=prev[prev.length-1];
  if(last!==undefined&&dateKey(last,tz)===dateKey(t,tz)){ev[kind]=prev;return h}
  prev.push(t);if(prev.length>60)prev.splice(0,prev.length-60);ev[kind]=prev;return h;
}
export function dayWeights(h,now,tz){
  const w=PRIOR.slice();
  const n=numTs(now);if(!Number.isFinite(n))return w;
  const ev=isObj(h)&&isObj(h.ev)?h.ev:{};
  for(const k of ['grocery','checkin','plan']){
    const list=Array.isArray(ev[k])?ev[k]:[];
    for(const raw of list){
      const t=numTs(raw);if(!Number.isFinite(t))continue;
      const age=(n-t)/(7*DAY);if(age<0||age>16)continue;
      const wd=weekdayOf(t,tz);if(wd<0)continue;
      w[wd]+=Math.pow(.9,age);
    }
  }
  return w;
}
export function usualDays(h,now,tz){
  const w=dayWeights(h,now,tz),max=Math.max(...w);
  return w.map((v,d)=>[d,v]).filter(([,v])=>v>=Math.max(1.5,max*.6)).sort((a,b)=>b[1]-a[1]).slice(0,2).map(x=>x[0]);
}
export const dayLabel=days=>Array.isArray(days)?days.map(d=>NAMES[d]).filter(Boolean).join(' & '):'';
export const dayName=wd=>LONG[wd]||'';
const no=why=>({send:false,why});
export function decide({h,now,tz,upcoming3=0,pantryCount=0,mode='push',dismissedDate=null}={}){
  const n=numTs(now);if(!Number.isFinite(n))return no('invalid time');
  h=isObj(h)?h:{};
  tz=(typeof tz==='string'&&tz.trim())||(typeof h.tz==='string'&&h.tz.trim())||undefined;
  const rem=isObj(h.rem)?h.rem:{};
  const ev=isObj(h.ev)?h.ev:{};
  const wd=weekdayOf(n,tz),today=dateKey(n,tz);
  if(wd<0||!usualDays(h,n,tz).includes(wd))return no('not a usual day');
  const planTimes=(Array.isArray(ev.plan)?ev.plan:[]).map(numTs).filter(Number.isFinite);
  const lastPlan=planTimes.length?Math.max(...planTimes):0;
  if(lastPlan&&n-lastPlan<24*HOUR)return no('planned recently');
  const u=Number.isFinite(+upcoming3)?Math.max(0,+upcoming3):0;
  const pantry=Number.isFinite(+pantryCount)?Math.max(0,+pantryCount):0;
  const lastCheckin=numTs(h.lastCheckin);
  const planNeeded=u<3,checkNeeded=pantry>0&&(!Number.isFinite(lastCheckin)||n-lastCheckin>7*DAY);
  if(!planNeeded&&!checkNeeded)return no('nothing to remind about');
  if(mode==='app'){if(dismissedDate===today)return no('dismissed today')}
  else{
    const sent=(Array.isArray(rem.sent)?rem.sent:[]).map(numTs).filter(Number.isFinite).filter(t=>n-t<30*DAY).sort((a,b)=>a-b);
    const last=sent[sent.length-1];
    if(sent.some(t=>dateKey(t,tz)===today))return no('already sent today');
    if(last!==undefined&&n-last<3*DAY)return no('too soon after the last one');
    if(sent.filter(t=>n-t<7*DAY).length>=2)return no('weekly limit');
    const ignored=Number.isFinite(+rem.ignored)?Math.max(0,+rem.ignored):0;
    if(ignored>=2&&last!==undefined&&n-last<14*DAY)return no('backing off after ignored reminders');
    if(last!==undefined&&lastPlan>last&&n-last<7*DAY)return no('they planned after the last reminder');
  }
  const type=planNeeded&&checkNeeded?'both':planNeeded?'plan':'checkin';
  return {send:true,type,
    title:type==='checkin'?'Pantry check':'Plan your week',
    body:type==='plan'?'Pick a few meals and your grocery list builds itself.':type==='checkin'?'A quick look keeps your pantry and grocery list right.':'Pick a few meals, then give your pantry a quick check.',
    url:type==='checkin'?'./#checkin':'./#plan'};
}
export function settleIgnored(state,lastOpen,now){
  state=isObj(state)?state:{};
  const n=numTs(now);
  let ignored=Number.isFinite(+state.ignored)?Math.max(0,Math.trunc(+state.ignored)):0;
  let counted=numTs(state.counted);if(!Number.isFinite(counted))counted=0;
  if(!Number.isFinite(n))return {ignored,counted};
  const sent=(Array.isArray(state.sent)?state.sent:[]).map(numTs).filter(Number.isFinite).sort((a,b)=>a-b);
  const last=sent[sent.length-1];
  const open=numTs(lastOpen);
  if(last!==undefined&&last!==counted&&n-last>24*HOUR){
    ignored=Number.isFinite(open)&&open>last?0:ignored+1;
    counted=last;
  }
  return {ignored,counted};
}
