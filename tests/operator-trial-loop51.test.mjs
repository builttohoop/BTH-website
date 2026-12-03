// Trial loop 51: round 28 leftovers (sample routine gym days, moved gym sessions, seen-but-empty days)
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



// Round 28 (quick C1, major): the sample routine card read "Gym Mon · Wed · Fri" while the calendar's gym events set
// the gym days. The card now names the days the habits and the grade use.
test('V365 the sample routine card names the gym days his calendar sets',()=>{
  const AT='2026-12-07T12:00:00-05:00',day=k=>new Date(k+'T12:00:00');
  const cal=events=>({pulledAt:1,events});
  // Monday has an event that is not gym, Tuesday and Saturday have gym events, Wednesday and Friday have none.
  const EVENTS=[{start:'2026-12-07T15:00:00-05:00',title:'Kid & family'},{start:'2026-12-08T15:00:00-05:00',title:'Gym · Legs'},{start:'2026-12-12T15:00:00-05:00',title:'Gym (short) · Upper'}];
  let c=app({bth_cal_cache_v1:cal(EVENTS)},AT);
  assert.equal(c.scheduleIsSample(),true);
  assert.equal(c.isGymDay(day('2026-12-07')),false);assert.equal(c.isGymDay(day('2026-12-12')),true);
  const line='Gym days this week come from your calendar, not this sample: Tue · Wed · Fri · Sat.';
  assert.equal(c.schedSampleGymText(),line);
  let h=c.renderScheduleHtml();
  assert.match(h,/id="sched-sample-gym"/);assert.ok(text(h).includes(line));
  assert.ok(h.indexOf('id="sched-sample"')<h.indexOf('id="sched-sample-gym"'),'directly under the sample notice');
  // A calendar that takes every gym day away says none.
  c=app({bth_cal_cache_v1:cal(['07','09','11'].map(d=>({start:'2026-12-'+d+'T15:00:00-05:00',title:'Kid & family'})))},AT);
  assert.equal(c.schedSampleGymText(),'Gym days this week come from your calendar, not this sample: none.');
  // The calendar agrees with the sample, or has nothing this week: no line.
  c=app({bth_cal_cache_v1:cal(['07','09','11'].map(d=>({start:'2026-12-'+d+'T15:00:00-05:00',title:'Gym · Legs'})))},AT);
  assert.equal(c.schedSampleGymText(),'');assert.doesNotMatch(c.renderScheduleHtml(),/sched-sample-gym/);
  c=app({},AT);
  assert.equal(c.schedSampleGymText(),'');assert.match(c.renderScheduleHtml(),/SAMPLE ROUTINE/);assert.doesNotMatch(c.renderScheduleHtml(),/sched-sample-gym/);
  // His own routine: the calendar no longer answers, so there is nothing to explain.
  c=app({bth_cal_cache_v1:cal(EVENTS),bth_schedule:[{id:'wake',label:'Wake',time:'07:00'},{id:'gym',label:'Gym · Legs',time:'17:00',days:[1,4]}]},AT);
  assert.equal(c.scheduleIsSample(),false);assert.equal(c.isGymDay(day('2026-12-12')),false);
  assert.equal(c.schedSampleGymText(),'');assert.doesNotMatch(c.renderScheduleHtml(),/sched-sample-gym|SAMPLE ROUTINE/);
});

// Round 28 (quick C10 "I trained Sunday. Zero."; breaks C2 "It says train today and it counts. I trained today. Still
// zero."): a session on a day the routine calls a rest day counts one toward Gym. Only a gym day can still end it.
const W366={habitsV:2,habits:{bthBlock:true},posted:true,reading:true};
const sched366=days=>({bth_cockpit_migrated_v1:true,bth_schedule_mine:true,bth_schedule:[{id:'wake',label:'Wake up',time:'07:00'},{id:'gym',label:'Gym',time:'17:00',days}]});
const fill366=(c,from,to,logOf)=>{for(let d=new c.Date(from+'T12:00:00');c.dateKey(d)<to;d.setDate(d.getDate()+1)){const k=c.dateKey(d),day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,plain(logOf(k,d.getDay())));}};
test('V366 a gym session on a rest day counts one toward the Gym streak',()=>{
  // Gym Mon/Wed/Fri. Mon Dec 7 to Thu Dec 10 logged: sessions Mon, Tue (a rest day) and Wed, none on Thursday (a rest day).
  let c=app(sched366([1,3,5]),'2026-12-07T21:00:00-05:00');
  fill366(c,'2026-12-07','2026-12-11',k=>({...W366,gym:k!=='2026-12-10'}));go(c,'2026-12-11');
  assert.equal(c.gymStreak(),3,'Mon, Tue and Wed: the Tuesday session counts, the Thursday rest day neither counts nor ends it');
  assert.match(c.todayStreakText(c.updateBests()),/^Streaks · BTH 4 · Gym 3 · Read 4/);
  assert.equal(c.gymCutHtml(),'');
  // No session on any rest day: the streak is the gym days, as before.
  c=app(sched366([1,3,5]),'2026-12-07T21:00:00-05:00');
  fill366(c,'2026-12-07','2026-12-11',(k,wd)=>({...W366,gym:[1,3,5].includes(wd)}));go(c,'2026-12-11');
  assert.equal(c.gymStreak(),2);
  // Today is a rest day too: the tick adds one at once, the untick takes it back.
  c=app(sched366([1,3,5]),'2026-12-07T21:00:00-05:00');
  fill366(c,'2026-12-07','2026-12-10',(k,wd)=>({...W366,gym:[1,3,5].includes(wd)}));go(c,'2026-12-10');
  assert.equal(c.gymStreak(),2);c.toggleField('gym');assert.equal(c.gymStreak(),3,'Thursday, a rest day: the session he ticks counts');
  c.toggleField('gym');assert.equal(c.gymStreak(),2);
});
test('V367 a gym day with no session still ends the Gym streak, and rest-day sessions after it start the new one',()=>{
  // Gym Mon/Thu. Mon Dec 7 trained, Thu Dec 10 logged with no session, Sun Dec 13 trained (a rest day, three days
  // later: too far to cover Thursday), Mon Dec 14 trained. He opens Tue Dec 15.
  const run=sessions=>{const c=app(sched366([1,4]),'2026-12-07T21:00:00-05:00');
    fill366(c,'2026-12-07','2026-12-15',k=>({...W366,gym:sessions.includes(k)}));go(c,'2026-12-15');return c;};
  let c=run(['2026-12-07','2026-12-13','2026-12-14']);
  assert.equal(c.gymStreak(),2,'Sunday and Monday: the missed Thursday ended the run before them');
  assert.equal(Array.from(c.gymCutKeys()).join(','),'2026-12-10');
  assert.match(text(c.gymCutHtml()),/^Gym restarted after Thu: a gym day with no session logged\. Trained that day, or was it a day off\? Either answer brings the streak back\./);
  assert.equal(c.gymBackfill('2026-12-10'),1);assert.equal(c.gymStreak(),4,'I TRAINED: Mon, Thu, Sun, Mon');
  // The same week with the rest-day session on Saturday, two days after Thursday: it covers Thursday, nothing ends.
  c=run(['2026-12-07','2026-12-12','2026-12-14']);
  assert.equal(c.gymStreak(),3);assert.equal(c.gymCutHtml(),'');
  // No rest-day session at all: Thursday ends it and only Monday Dec 14 is left.
  c=run(['2026-12-07','2026-12-14']);assert.equal(c.gymStreak(),1);
});
test('V368 breaks C2: back after a week away, the session he trains today counts',()=>{
  // Gym Tue/Thu/Sat, trained every gym day in May. Jun 1-3 not opened, Jun 4-6 marked off ahead. He opens Mon Jun 7.
  const c=app(sched366([2,4,6]),'2027-05-03T21:00:00-04:00');
  fill366(c,'2027-05-03','2027-06-01',(k,wd)=>({...W366,gym:[2,4,6].includes(wd)}));
  go(c,'2027-05-31');assert.equal(c.gymStreak(),12);assert.equal(c.setOffRange('2027-06-04','2027-06-06'),3);
  go(c,'2027-06-07');
  assert.equal(c.gymStreak(),12,'Tue Jun 1 and Thu Jun 3 still hold: he has until the same weekday this week');
  assert.match(c.todayStreakText(c.updateBests()),/Gym 12 · Read 29.*\(BTH 0 · Gym 0 · Read 0 if they count as missed\)/);
  c.toggleField('gym');
  assert.equal(c.gymStreak(),13,'Monday is a rest day: the session counts, and it covers last Tuesday and Thursday');
  assert.match(c.todayStreakText(c.updateBests()),/Gym 13 · Read 29.*\(BTH 0 · Gym 1 · Read 0 if they count as missed\)/,'even with the days away called missed, today counts one');
});

// Round 28 (nights C2 "52 straight? I barely touched this all summer"; change C3 "a streak means days in a row"): days
// off and days never answered do not end a streak, so the number can sit far above how often he showed up. The number
// stays; when the days between outnumber the days worked, one line under it says how far apart they are.
const SPAN369=(n,span)=>'BTH '+n+' is '+n+' days of BTH work in the last '+span+' days. Days off and days never answered do not end a streak, and they add nothing to it.';
const span369=(start,to,open,logOf)=>{const c=app({bth_cockpit_migrated_v1:true},start+'T21:00:00-05:00');fill366(c,start,to,logOf);go(c,open);return c;};
test('V369 a streak spread thin says how far apart its days are',()=>{
  // BTH work every Monday for eight weeks, every other day marked off. He opens Tue Nov 24 (the clocks changed Nov 1).
  let c=span369('2026-10-05','2026-11-24','2026-11-24',(k,wd)=>wd===1?W366:{off:true});
  assert.equal(c.bthStreak(),8);
  assert.equal(text(c.streakSpanHtml('x')),SPAN369(8,51),'Mon Oct 5 to Tue Nov 24 is 51 days');
  const today=c.originalToday();
  assert.match(today,/id="today-streaks"[^>]*>Streaks · BTH 8 · /,'the number itself is unchanged');
  assert.ok(today.includes('<div class="input-sub" id="streak-span"'),'Today carries the line under the streaks');
  assert.ok(today.indexOf('id="streak-span"')>today.indexOf('id="today-streaks"'));
  c.reviewOffset=-1;const review=c.renderWeekReview();
  assert.ok(review.includes('id="review-span"')&&text(review).includes(SPAN369(8,51)),'and so does the review card');
  // The oldest day of the run is a day off he did BTH work on: it counts, and the span starts there.
  c=span369('2026-10-05','2026-11-24','2026-11-24',(k,wd)=>k==='2026-10-05'?{...W366,off:true}:wd===1?W366:{off:true});
  assert.equal(text(c.streakSpanHtml('x')),SPAN369(8,51));
  // Six such Mondays: under a week of work says nothing.
  c=span369('2026-10-19','2026-11-24','2026-11-24',(k,wd)=>wd===1?W366:{off:true});
  assert.equal(c.bthStreak(),6);assert.equal(c.streakSpanHtml('x'),'');
  assert.ok(!c.originalToday().includes('streak-span'));
  // Every other day. Seven days of work in 15: the eight between outnumber them, so the line shows. In 14: seven and
  // seven, no line.
  const alt=k=>(+k.slice(8))%2===1?W366:{off:true};
  c=span369('2026-12-01','2026-12-15','2026-12-15',alt);assert.equal(text(c.streakSpanHtml('x')),SPAN369(7,15));
  c=span369('2026-12-01','2026-12-14','2026-12-14',alt);assert.equal(c.bthStreak(),7);assert.equal(c.streakSpanHtml('x'),'');
  // Every day for three weeks, weekends marked off: nothing to say.
  c=span369('2026-12-01','2026-12-22','2026-12-22',(k,wd)=>wd===0||wd===6?{off:true}:W366);
  assert.equal(c.bthStreak(),15);assert.equal(c.streakSpanHtml('x'),'');
  c.reviewOffset=-1;assert.ok(!c.renderWeekReview().includes('review-span'));
  // Ten days in a row, then 25 days never opened. Back on Jan 5 the streak is held at 10: the line counts the days away.
  c=span369('2026-12-01','2026-12-11','2026-12-11',()=>W366);
  assert.equal(c.streakSpanHtml('x'),'');
  go(c,'2027-01-05');
  assert.equal(c.bthStreak(),10);assert.equal(Object.keys(c.gapPending()).length,25);
  assert.equal(text(c.streakSpanHtml('x')),SPAN369(10,36));
});
