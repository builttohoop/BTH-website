// Trial loop 19: Today stays fast after a year of logs (round 13, nights C8). Real page script, fake clock.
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

// Round 13, nights C8: after a year Today took 222-275 ms to draw and a tab change about a second. One Today render
// worked out the held days 10 times and his skip pattern 17 times, each a walk over the whole history.
const yearOld=()=>{
  const tasks=[];
  for(let i=0;i<55;i++)tasks.push({id:'o'+i,title:'Open task '+i,status:'open',importance:i%9===0?'money':'normal',addedAt:'2027-10-'+String(1+(i%28)).padStart(2,'0')+'T10:00:00-04:00',fieldsAt:{}});
  for(let i=0;i<600;i++){const d=new Date('2026-12-01T15:00:00-05:00');d.setDate(d.getDate()+Math.floor(i*0.58));tasks.push({id:'d'+i,title:'Done task '+i,status:'done',doneAt:d.toISOString(),addedAt:d.toISOString(),fieldsAt:{}});}
  const c=app(hub(tasks),'2026-11-30T21:00:00-05:00');
  for(let d=new Date('2026-11-30T12:00:00-05:00');d<new Date('2027-11-20T00:00:00-05:00');d.setDate(d.getDate()+1)){
    const k=d.toLocaleDateString('en-CA');c.clock(k+'T21:00:00-05:00');c.autoRollover();
    if(d.getDay()===2||d.getDay()===4)continue;
    c.setLog(k,{...FULL,sleep:'7',energy:'4',bthHrs:'2'});
  }
  c.clock('2027-11-20T21:00:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;
  return c;
};
const reads=(c,fn)=>{const ls=c.localStorage,get=ls.getItem;let n=0;ls.getItem=k=>{n++;return get(k);};try{fn();}finally{ls.getItem=get;}return n;};

test('V160 nights C8: a Today render on a year of logs reads storage a few thousand times, not 44,000',()=>{
  const c=yearOld();c.originalToday();
  const n=reads(c,()=>c.originalToday());
  assert.ok(n<8000,'one Today render made '+n+' storage reads (was about 44,000)');
  // The week review walked the finished tasks once per day row.
  const src=source.match(/function renderWeekReview\(\)\{[\s\S]*?\n\}/)[0];
  const m=reads(c,()=>vm.runInContext('('+src+')()',c));
  assert.ok(m<12000,'one week review render made '+m+' storage reads');
});

test('V161 nights C8: a kept answer is dropped the moment something is saved',()=>{
  const c=app({},'2026-11-30T21:00:00-05:00');
  for(const k of ['2026-11-30','2026-12-01','2026-12-02','2026-12-03']){c.clock(k+'T21:00:00-05:00');c.autoRollover();c.setLog(k,FULL);}
  // He skips Dec 4 and 5 and opens Dec 6: the two days are held.
  go(c,'2026-12-06');
  assert.deepEqual(Object.keys(c.gapPending()).sort(),['2026-12-04','2026-12-05']);
  assert.equal(c.gapPending(),c.gapPending(),'asked twice with nothing saved between: the same answer, worked out once');
  assert.equal(c.gapQuietFn(),c.gapQuietFn());
  const before=c.updateBests().cur.bth;
  // Marking them off is a save: the next ask sees it at once, in the same minute.
  c.setOffRange('2026-12-04','2026-12-05');
  assert.deepEqual(Object.keys(c.gapPending()),[],'no days held after he answers');
  assert.equal(c.updateBests().cur.bth,before,'days off keep the streak');
  // A finished task is a save too: the day map picks it up.
  assert.equal(c.hubDoneDayMap()['2026-12-06'],undefined);
  c.save('bth_hub_tasks_v1',{version:1,schema:2,tasks:[{id:'x',title:'Film the drill',status:'done',doneAt:'2026-12-06T21:00:30-05:00',addedAt:'2026-12-06T20:00:00-05:00',fieldsAt:{}}]});
  assert.equal(c.hubDoneDayMap()['2026-12-06'],1);
});

test('V162 nights C8: a kept answer is dropped when the clock moves on, with nothing saved',()=>{
  const c=app({},'2026-11-30T21:00:00-05:00');
  for(const k of ['2026-11-30','2026-12-01','2026-12-02','2026-12-03']){c.clock(k+'T21:00:00-05:00');c.autoRollover();c.setLog(k,FULL);}
  go(c,'2026-12-06');
  const a=c.gapPending(),q=c.gapQuietFn();
  c.clock('2026-12-06T21:01:00-05:00');
  assert.notEqual(c.gapPending(),a,'a minute later the held days are worked out again');
  assert.notEqual(c.gapQuietFn(),q);
  assert.deepEqual(Object.keys(c.gapPending()).sort(),['2026-12-04','2026-12-05']);
});

// Round 13, nights C4: "RUNNING LIST · 21", 16 rows on screen, then "SHOW ALL 15" and "OLD · 3 more".
// The numbers under the list now say how many more rows each link opens, so they add up to the title.
test('V163 nights C4: rows on screen plus the two "more" counts equal the list title',()=>{
  const tasks=[];
  for(let i=0;i<15;i++)tasks.push({id:'f'+i,title:'Fresh job '+i,status:'open',importance:'normal',addedAt:'2026-10-'+String(1+i).padStart(2,'0')+'T10:00:00-04:00',fieldsAt:{}});
  for(let i=0;i<6;i++)tasks.push({id:'x'+i,title:'Old job '+i,status:'open',importance:'normal',date:'2026-11-0'+(1+i),addedAt:'2026-10-20T10:00:00-04:00',fieldsAt:{}});
  const c=app(hub(tasks),'2026-11-30T21:00:00-05:00');
  const v=c.rankView(),h=text(c.rankListHtml());
  const title=+h.match(/RUNNING LIST · (\d+)/)[1],all=h.match(/SHOW ALL · (\d+) more/),old=h.match(/OLD · (\d+) more/);
  assert.equal(title,21);
  assert.ok(all&&old,'both links show: '+h.slice(-200));
  assert.equal(v.shown.length+(+all[1])+(+old[1]),title,'rows on screen + SHOW ALL more + OLD more = the title');
  assert.doesNotMatch(h,/SHOW ALL \d/,'the old label counted every fresh row, shown or not');
});

// Round 13, breaks C2: "I trained Monday. Changing my schedule shouldn't erase that."
test('V164 breaks C2: gym logged today still counts after he moves his gym days the same day',()=>{
  const sched=days=>[{id:'wake',label:'Wake up',time:'11:30'},{id:'gym',label:'Gym',time:'14:30',days},{id:'post',label:'Post content',time:'17:00',days}];
  const c=app({bth_schedule_mine:true,bth_schedule:sched([1,3,5])},'2026-11-16T21:00:00-05:00');
  const today=c.OPERATOR_STATE.activeDayId,mon=new Date('2026-11-16T12:00:00-05:00');
  assert.equal(c.isGymDay(mon),true);
  assert.equal(c.toggleHabit('training'),true);assert.equal(c.toggleHabit('content'),true);
  assert.equal(c.gymStreak(),1);
  // Same night: gym and posts move to Tue/Thu/Sat.
  c.save('bth_schedule',sched([2,4,6]));
  assert.equal(c.isGymDay(mon),false,'the routine no longer has Monday');
  assert.equal(c.gymStreak(),1,'the gym he logged today still counts');
  assert.equal(c.getLog(today).gymDay,true);assert.equal(c.getLog(today).postDay,true);
  assert.doesNotMatch(text(c.habitsHtml(c.getLog(today))),/rest day|no post today/i,'the habits card still shows both as done, not as a day without them');
  assert.equal(c.fullBthDay({...c.getLog(today),habits:{bthBlock:true}},today),true);
  // Unticking hands the day back to the routine: Monday is now a rest day with no post.
  c.toggleHabit('training');c.toggleHabit('content');
  assert.equal(c.getLog(today).gymDay,undefined);assert.equal(c.getLog(today).postDay,undefined);
  assert.equal(c.gymStreak(),0);
  assert.match(text(c.habitsHtml(c.getLog(today))),/rest day/i);
});

test('V165 breaks C2: a tick on a day the routine does not ask for pins nothing',()=>{
  const c=app({bth_schedule_mine:true,bth_schedule:[{id:'wake',label:'Wake up',time:'11:30'},{id:'gym',label:'Gym',time:'14:30',days:[1,3,5]}]},'2026-11-17T21:00:00-05:00');
  const today=c.OPERATOR_STATE.activeDayId;
  c.toggleField('gym');
  assert.equal(c.getLog(today).gym,true);assert.equal(c.getLog(today).gymDay,undefined,'Tuesday is not a gym day: nothing is pinned');
  assert.equal(c.gymStreak(),0,'extra gym on a rest day does not start a streak (unchanged)');
});
