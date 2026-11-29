// Trial loop 16: days that lapse to days off stay in his skip pattern (round 13, change C1 + breaks C1). Real page script, fake clock.
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.TZ='America/New_York';
const html=readFileSync(new URL('../bth-operator-v2.html',import.meta.url),'utf8');
const mainSource=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
const source=mainSource.split("document.addEventListener('keydown'")[0];
function app(seed={}, instant='2026-11-16T21:00:00-05:00'){
  let now=+new Date(instant), seq=0, timers=new Map(), storage=new Map(Object.entries(seed).map(([k,v])=>[k,JSON.stringify(v)]));
  class Clock extends Date { constructor(...a){super(...(a.length?a:[now]));} static now(){return now;} }
  const elements=new Map();
  const el=id=>{if(!elements.has(id))elements.set(id,{innerHTML:'',textContent:'',value:'',style:{},classList:{add(){},remove(){},toggle(){}},querySelectorAll(){return[];}});return elements.get(id);};
  const c=vm.createContext({Date:Clock,console,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),key:i=>[...storage.keys()][i],get length(){return storage.size;}},document:{getElementById:el,querySelectorAll:()=>[],querySelector:()=>null},setTimeout:fn=>{timers.set(++seq,fn);return seq;},clearTimeout:id=>timers.delete(id),confirm:()=>true,window:{matchMedia:()=>({matches:false}),navigator:{}},Notification:class{static permission='granted';constructor(){c.shown++;}},shown:0});
  vm.runInContext(source,c);c.window.Notification=c.Notification;
  c.document.addEventListener=()=>{};c.document.body={};c.window.addEventListener=()=>{};c.navigator={};c.location={protocol:'file:'};c.setInterval=()=>{};c.MutationObserver=class{observe(){}};
  c.toast=msg=>{c.lastToast=msg;c.toasts=(c.toasts||0)+1;};c.renderToday=()=>{};c.renderWeek=()=>{};c.renderNutrition=()=>{};c.renderMicroSummary=()=>{};c.twRefreshSum=()=>{};c.schedRerender=()=>{};
  c.downloadFile=(name,body)=>{c.download={name,body};};
  return Object.assign(c,{clock:s=>now=+new Date(s),el,originalToday:()=>{vm.runInContext('('+source.match(/function renderToday\(\)\{[\s\S]*?\n\}/)[0]+')()',c);return c.el('tab-today').innerHTML;}});
}

const plain=o=>JSON.parse(JSON.stringify(o));
const hub=tasks=>({bth_cockpit_migrated_v1:true,bth_hub_tasks_v1:{version:1,schema:2,tasks}});
const text=h=>String(h).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
const FULL={habitsV:2,habits:{bthBlock:true},gym:true,posted:true,reading:true};
const go=(c,day)=>{c.clock(day+'T21:00:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;c.welcomeBackHtml();c.todayHoldHtml();c.todayHoldHtml(true);};

const ASKED=['2026-11-18','2026-11-19','2026-11-20'];
const week=c=>{c.reviewOffset=0;while(c.weekKeys(c.reviewOffset)[0]>'2026-11-16')c.reviewOffset--;return c.renderWeekReview();};
const grade=h=>({avg:Number(h.match(/class="grade-score">(\d+)\/100/)[1]),letter:text(h.match(/class="grade-letter"[^>]*>(.*?)<\/div>/)[1])});
const owner=()=>{
  const c=app();c.setLog(c.OPERATOR_STATE.activeDayId,FULL);
  go(c,'2026-11-17');c.setLog(c.OPERATOR_STATE.activeDayId,FULL);
  c.setOffRange('2026-11-21','2026-11-22');go(c,'2026-11-23');
  for(const k of ASKED)assert.equal(c.dayState(k),'pending',k+' was asked');
  return c;
};
const lapse=c=>{go(c,'2026-12-08');for(const k of ASKED){assert.equal(c.getLog(k).off,true);assert.equal(c.getLog(k).offAuto,true,k+' lapsed through gapSweep');}};

// Round 21 (breaks C9): a lapsed day is a day off for the grade too, so only an answered MISSED scores 0.
test('V140 answering MISSED scores the three asked days 0; letting them lapse leaves them out of the grade',()=>{
  const honest=owner(),ignoring=owner();honest.dismissGap(ASKED.at(-1));
  for(const k of ASKED)assert.equal(honest.dayState(k),'missed');
  go(honest,'2026-12-08');lapse(ignoring);
  const a=grade(week(honest)),b=grade(week(ignoring));
  assert.equal(a.avg,Math.round((honest.scoreDay(FULL,'2026-11-16')+honest.scoreDay(FULL,'2026-11-17'))/5));
  assert.equal(a.letter,'F');assert.equal(b.avg,Math.round((honest.scoreDay(FULL,'2026-11-16')+honest.scoreDay(FULL,'2026-11-17'))/2));
  assert.ok(b.avg>a.avg);
});

test('V141 pending days warn that they score 0 if left, while the average still excludes them',()=>{
  const c=owner(),h=week(c);assert.match(text(h),/3 not answered yet/);
  assert.equal(grade(h).avg,Math.round((c.scoreDay(FULL,'2026-11-16')+c.scoreDay(FULL,'2026-11-17'))/2));
});

test('V142 lapsed days say counted as days off in the grade line and each day row',()=>{
  const c=owner();lapse(c);const h=week(c),w=text(h);
  assert.match(w,/3 left unanswered, counted as days off/);assert.doesNotMatch(w,/3 not answered yet/);
  assert.equal((w.match(/Not answered · day off, streak kept/g)||[]).length,3);
  assert.match(w,/Avg points per logged day:/);assert.doesNotMatch(w,/score 0/,'nothing was answered MISSED, so nothing scores 0');
});

test('V143 chosen days off remain excluded from the grade and keep their OFF row',()=>{
  const c=owner();assert.equal(c.setOffRange(ASKED[0],ASKED.at(-1)),3);
  const h=week(c);assert.equal(grade(h).avg,Math.round((c.scoreDay(FULL,'2026-11-16')+c.scoreDay(FULL,'2026-11-17'))/2));
  assert.equal((h.match(/<span>OFF<\/span>/g)||[]).length,5);assert.doesNotMatch(text(h),/left unanswered|score 0|not answered yet/);
});

test('V144 usual skips still are not graded as zero',()=>{
  const c=app({},'2027-05-12T21:00:00-04:00');
  for(let d=new c.Date('2027-02-01T12:00:00');c.dateKey(d)<'2027-05-12';d.setDate(d.getDate()+1)){
    const k=c.dateKey(d),day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,[1,3,5].includes(d.getDay())?FULL:{});
  }
  go(c,'2027-05-12');c.reviewOffset=-1;const h=c.renderWeekReview(),w=text(h);
  assert.match(w,/usual skips?, not graded/);assert.match(w,/Your usual skip · streak kept, not graded/);
  assert.doesNotMatch(w,/\d missed|left unanswered|days score 0/);
  const scores=c.weekKeys(-1).map(k=>c.scoreDay(c.getLog(k),k)).filter(s=>s!==null);
  assert.equal(grade(h).avg,Math.round(scores.reduce((a,b)=>a+b,0)/scores.length));
});

test('V145 the lapse card explains zero scores and the lapse keeps streaks',()=>{
  const c=owner();c.setOffRange('2026-11-23','2026-12-07');const before=plain(c.updateBests().cur);lapse(c);
  assert.match(text(c.lapseHtml()),/Your streaks keep going\. Those days are left out of the week grade\./);
  assert.ok(c.gapLapsed().length>=3);const after=plain(c.updateBests().cur);
  for(const key of ['bth','gym','read'])assert.equal(after[key],before[key],key+' kept');
});

test('V146 fewer than two logged days and five lapsed days show no grade, not five days off',()=>{
  const c=app();c.setLog(c.OPERATOR_STATE.activeDayId,FULL);c.setOffRange('2026-11-22','2026-11-22');go(c,'2026-11-23');
  for(let d=17;d<=21;d++)assert.equal(c.dayState('2026-11-'+d),'pending');
  go(c,'2026-12-08');for(let d=17;d<=21;d++)assert.equal(c.getLog('2026-11-'+d).offAuto,true);
  const h=week(c),w=text(h);assert.match(w,/No grade for this week/);assert.doesNotMatch(w,/5 days off|6 days off|\/100 AVG/);
});

// Round 17 (breaks C1): "You gave me an A+, then three weeks later you made it an F behind my back." The empty week
// quoted last week's grade without the days still waiting on an answer, which later lapse and score 0.
test('V244 the Last week quote says how many days are not answered yet and that they score 0 if left',()=>{
  const c=owner();c.reviewOffset=0;let h=text(c.renderWeekReview());
  assert.match(h,/Last week: \S+ · \d+\/100 · 3 not answered yet/,h.slice(0,300));
  c.dismissGap(ASKED.at(-1));c.reviewOffset=0;h=text(c.renderWeekReview());
  assert.match(h,/Last week: \S+ · \d+\/100/);assert.doesNotMatch(h,/not answered yet/,'answered: no warning');
});
