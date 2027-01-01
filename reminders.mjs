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
// Latest plan event timestamp. Event lists are arrays; older data may hold a single number.
export function lastPlanAt(h){
  const ev=isObj(h)&&isObj(h.ev)?h.ev:{},raw=Array.isArray(ev.plan)?ev.plan:[ev.plan];
  let last=0;
  for(const v of raw){const n=numTs(v);if(Number.isFinite(n)&&n>last)last=n}
  return last;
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
  const wd=weekdayOf(n,tz),today=dateKey(n,tz);
  if(wd<0||!usualDays(h,n,tz).includes(wd))return no('not a usual day');
  const lastPlan=lastPlanAt(h);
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
// --- Push reminder rules (shared by the Worker scheduler and the app) ---
export const PUSH_DEFAULT_MINUTE=1080,PUSH_SLOT_OFFSETS=[0,5,10,15,20,25],PUSH_MAX_WEEK=3,PUSH_SUMMARY_MAX_AGE=48*HOUR,PUSH_DORMANT_AFTER=30*DAY;
const pClamp=(v,lo,hi,def)=>{const n=Number(v);return Number.isFinite(n)?Math.min(hi,Math.max(lo,Math.trunc(n))):def};
export function pushDays(v){
  let a=v;if(typeof v==='string'){try{a=JSON.parse(v)}catch{return null}}
  if(!Array.isArray(a))return null;
  const out=[...new Set(a.map(Number).filter(x=>Number.isInteger(x)&&x>=0&&x<=6))].sort((x,y)=>x-y);
  return out.length?out:null;
}
export function pushSlotMinute(ownerKey,base=PUSH_DEFAULT_MINUTE){
  const s=String(ownerKey??'');let h=2166136261;
  for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}
  const b=pClamp(base,0,1439,PUSH_DEFAULT_MINUTE);
  return (b+PUSH_SLOT_OFFSETS[(h>>>0)%PUSH_SLOT_OFFSETS.length])%1440;
}
function pushTz(tz){
  const s=String(tz??'').trim().slice(0,60);
  if(!s)return 'UTC';
  try{new Intl.DateTimeFormat('en',{timeZone:s});return s}catch{return 'UTC'}
}
function zonedParts(ts,tz){
  const p=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(ts)).map(x=>[x.type,x.value]));
  return {y:+p.year,mo:+p.month,d:+p.day,h:+p.hour===24?0:+p.hour,mi:+p.minute};
}
function localDayUtc(date,h,m,tz){
  const m0=/^(\d{4})-(\d{2})-(\d{2})$/.exec(date);if(!m0)return NaN;
  const y=+m0[1],mo=+m0[2],d=+m0[3],want=Date.UTC(y,mo-1,d,h,m),tzv=pushTz(tz);
  let ts=want;const seenTs=[];
  for(let i=0;i<6;i++){
    const p=zonedParts(ts,tzv),seen=Date.UTC(p.y,p.mo-1,p.d,p.h,p.mi);
    if(seen===want)return ts;
    const next=ts-(seen-want);
    // A spring-forward gap has no exact local time. Pick the later valid instant.
    if(seenTs.includes(next))return Math.max(ts,next);
    seenTs.push(ts);ts=next;
  }
  return ts;
}
export function nextReminderAt({now,tz,days,localMinute=PUSH_DEFAULT_MINUTE}={}){
  const n=numTs(now);if(!Number.isFinite(n))return null;
  const allowed=pushDays(days)||[0,6],tzv=pushTz(tz),min=pClamp(localMinute,0,1439,PUSH_DEFAULT_MINUTE),h=Math.floor(min/60),mi=min%60;
  const today=dateKey(n,tzv);if(!today)return null;
  for(let i=0;i<15;i++){
    const date=addDaysKey(today,i);if(!date)continue;
    const wd=new Date(Date.UTC(+date.slice(0,4),+date.slice(5,7)-1,+date.slice(8,10))).getUTCDay();
    if(!allowed.includes(wd))continue;
    const ts=localDayUtc(date,h,mi,tzv);
    if(Number.isFinite(ts)&&ts>n)return ts;
  }
  return null;
}
export function decidePush({now,tz,days,maxPerWeek=PUSH_MAX_WEEK,sent=[],ignored=0,counted=0,lastOpen=0,lastPlan=0,useFirst=0,upcoming3=0,hasData=false,kitchen=true,hasRecipes=true,summaryAt=0,guest=false}={}){
  const n=numTs(now);if(!Number.isFinite(n))return no('invalid time');
  const tzv=pushTz(tz),today=dateKey(n,tzv),wd=weekdayOf(n,tzv),allowed=pushDays(days);
  if(!today||wd<0||!allowed)return no('no reminder days');
  if(!allowed.includes(wd))return no('not a usual day');
  const cap=pClamp(maxPerWeek,1,7,PUSH_MAX_WEEK);
  const list=(Array.isArray(sent)?sent:[]).map(numTs).filter(Number.isFinite).filter(t=>n-t<30*DAY).sort((a,b)=>a-b);
  if(list.some(t=>dateKey(t,tzv)===today))return no('already sent today');
  if(list.filter(t=>n-t<7*DAY).length>=cap)return no('weekly limit');
  const settled=settleIgnored({sent:list,ignored,counted},lastOpen,n);
  const last=list[list.length-1];
  if(settled.ignored>=2&&last!==undefined&&n-last<14*DAY)return no('backing off after ignored reminders');
  const open=numTs(lastOpen);
  if(Number.isFinite(open)&&open>0&&n-open>=PUSH_DORMANT_AFTER)return no('dormant');
  const plan=numTs(lastPlan);
  if(last!==undefined&&Number.isFinite(plan)&&plan>last&&n-plan<7*DAY)return no('they planned after the last reminder');
  if(guest){
    const at=numTs(summaryAt);
    if(!Number.isFinite(at)||at<=0||n-at>PUSH_SUMMARY_MAX_AGE)return no('stale guest summary');
  }
  if(!hasData)return no('no data');
  if(!kitchen)return no('kitchen off');
  const use=pClamp(useFirst,0,100000,0),up=pClamp(upcoming3,0,100000,0);
  if(kitchen&&hasRecipes&&use>0)return {send:true,kind:'use_first',useFirst:use,upcoming3:up,ignored:settled.ignored,counted:settled.counted};
  if(up<3)return {send:true,kind:'plan',useFirst:use,upcoming3:up,ignored:settled.ignored,counted:settled.counted};
  return no('nothing useful');
}
