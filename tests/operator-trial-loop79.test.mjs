// Trial loop 79: Round 36 nights C1/C2, an answered miss stays missed. Real page script, fake clock.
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
const text=h=>String(h).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
const ROUTINE={bth_cockpit_migrated_v1:true,bth_schedule_mine:true,bth_schedule:[{id:'wake',label:'Wake up',time:'07:00'},{id:'gym',label:'Gym',time:'18:00',days:[2,4,6]}]};
const WORK={habitsV:2,habits:{bthBlock:true},reading:true};
const go=(c,k)=>{c.clock(k+'T21:00:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;};
function logRun(c,from,to){for(let k=from;k<=to;k=c.ckAddDays(k,1)){go(c,k);c.setLog(k,{...plain(WORK),gym:c.gapGymPlanned(k)});c.updateBests();}}
function december(answer=true){
  const c=app(ROUTINE,'2026-12-03T21:00:00-05:00');
  logRun(c,'2026-12-03','2026-12-09');assert.equal(c.setOffRange('2026-12-24','2026-12-26'),3);
  logRun(c,'2026-12-10','2026-12-18');assert.equal(c.gymStreak(),7);
  go(c,'2026-12-20');assert.match(text(c.welcomeBackHtml()),/Saturday, Dec 19 \(1 day\).*Was it a day off/);
  if(answer){let ask='';c.confirm=m=>{ask=m;return true;};assert.equal(c.gapMissed('2026-12-19'),true);
    assert.equal(ask,'Count 1 day as missed? Streaks become BTH 0 · Gym 0 · Read 0.');
    assert.equal(c.lastToast,'1 day counted as missed. BTH 0 · Gym 0 · Read 0.');}
  return c;
}
function afterReturn(c){c.setLog('2026-12-20',{habitsV:2,habits:{bthBlock:true}});
  for(const k of ['2026-12-21','2026-12-22','2026-12-23']){go(c,k);c.setLog(k,{...plain(WORK),gym:k==='2026-12-22'});c.updateBests();}}
function summer(answer=true){
  const c=app(ROUTINE,'2027-06-17T21:00:00-04:00');logRun(c,'2027-06-17','2027-07-03');
  c.setOffRange('2027-08-05','2027-08-07');go(c,'2027-07-27');assert.match(c.welcomeBackHtml(),/23 days not logged/);
  if(answer){assert.equal(c.gapMissed('2027-07-26'),true);assert.equal(c.lastToast,'23 days counted as missed. BTH 0 · Gym 0 · Read 0.');}
  return c;
}
test('V550 Dec 19 NO MISSED stays cut when Christmas arrives; current and best never rejoin',()=>{
  const c=december();assert.equal(c.gymStreak(),0);afterReturn(c);
  assert.deepEqual(plain(c.streaksNow()),{bth:4,gym:1,read:3});
  for(const k of ['2026-12-25','2026-12-27']){go(c,k);assert.equal(c.gapGymWeekPaused('2026-12-19'),true);
    assert.equal(c.gymStreak(),1,k);assert.equal(c.updateBests().best.gym,7,'earned best is seven, never phantom eight');
    assert.match(c.todayStreakText(c.updateBests()),/BTH 4 · Gym 1 · Read 3/);
    assert.doesNotMatch(text(c.renderWeekReview()),/8 GYM best 8/);}
});
test('V551 August booked days nine days after a 23-day MISSED answer cannot restore Gym',()=>{
  const c=summer();c.setLog('2027-07-27',plain(WORK));
  for(let k='2027-07-28';k<='2027-08-04';k=c.ckAddDays(k,1)){go(c,k);c.setLog(k,plain(WORK));}
  go(c,'2027-08-05');assert.equal(c.gapGymWeekPaused('2027-07-31'),true);assert.equal(c.gymStreak(),0);
  go(c,'2027-08-09');assert.equal(c.gymStreak(),0);
});
test('V552 NO MISSED removes all nine answered restart days immediately and for thirteen days',()=>{
  const c=summer();assert.deepEqual(plain(c.gymCutKeys()),[]);assert.equal(c.gymCutHtml(),'');
  assert.equal(c.gymBackfill('2027-07-06,2027-07-24'),0,'stale restart actions cannot undo the answer');
  for(let i=0;i<13;i++){const k=c.ckAddDays('2027-07-27',i);go(c,k);c.setLog(k,{...plain(WORK),gym:c.gapGymPlanned(k)});
    assert.equal(c.gymCutHtml(),'',k);}
});
test('V553 unanswered days still get the same nine-day restart card and correction buttons',()=>{
  const c=app(ROUTINE,'2027-06-17T21:00:00-04:00');logRun(c,'2027-06-17','2027-07-03');
  go(c,'2027-07-27');c.setLog('2027-07-27',plain(WORK));logRun(c,'2027-07-28','2027-08-03');go(c,'2027-08-04');
  const run=c.gymCutRun();assert.equal(run.keys.length,9);assert.equal(run.bounded,true);
  const h=c.gymCutHtml();assert.match(text(h),/Gym restarted: 9 gym days with no session/);
  assert.match(h,/I TRAINED ALL 9/);assert.match(h,/9 DAYS OFF/);assert.match(h,/Either answer brings the streak back/);
});
test('V554 DAY OFF on the same Saturday preserves seven sessions across Christmas',()=>{
  const c=december(false);assert.equal(c.gapOff(),1);afterReturn(c);go(c,'2026-12-25');assert.equal(c.gymStreak(),8);
  go(c,'2026-12-27');assert.equal(c.gymStreak(),8);
});
test('V555 a logged gym day still holds for its week and for booked days off',()=>{
  const c=december(false);c.setLog('2026-12-19',plain(WORK));
  assert.equal(c.gymStreak(),7);assert.equal(c.gapGymWeekShut('2026-12-19'),false);
  afterReturn(c);go(c,'2026-12-25');assert.equal(c.gymStreak(),8);
});
test('V556 late-log Training still corrects a NO MISSED day and restores the prior run',()=>{
  const c=december();assert.equal(c.catchUpDay('2026-12-19'),true);
  c.setLog(c.activeLogKey,{...plain(WORK),gym:true});assert.equal(c.gymStreak(),8);
  afterReturn(c);go(c,'2026-12-25');assert.equal(c.gymStreak(),9);
});
test('V557 mixed restart candidates stop at MISSED and offer only later unanswered days',()=>{
  const c=december();c.setLog('2026-12-20',plain(WORK));go(c,'2026-12-23');c.setLog('2026-12-23',plain(WORK));
  const run=c.streakFirm(c.gymCutRun);assert.deepEqual(plain(run.keys),['2026-12-22']);assert.equal(run.bounded,false);
  const h=c.streakFirm(c.gymCutHtml);assert.doesNotMatch(h,/2026-12-19|Either answer brings the streak back/);
  assert.match(h,/I TRAINED/);
});
test('V558 automatic lapse is Off, not MISSED, and does not pause another gym day week',()=>{
  const c=summer(false);logRun(c,'2027-07-27','2027-08-10');go(c,'2027-08-11');c.gapPending();
  assert.equal(c.gapFloor(),'');assert.equal(c.getLog('2027-07-06').offAuto,true);
  assert.equal(c.dayState('2027-07-06'),'off');
  assert.equal(c.gapGymWeekDue('2027-07-03'),'2027-07-10','auto-off days still spend the week');
  assert.equal(c.gapGymWeekPaused('2027-07-03'),false);
  const before=c.gymStreak();assert.ok(before>7,'the lapse already skips the unanswered days as Off');
  c.setOffRange('2027-08-12','2027-08-14');go(c,'2027-08-13');assert.equal(c.gymStreak(),before);
});
test('V559 booked days still pause an unanswered blank gym day with no MISSED answer',()=>{
  const c=december(false);afterReturn(c);go(c,'2026-12-25');
  assert.equal(c.gapFloor(),'');assert.equal(c.gapGymWeekPaused('2026-12-19'),true);
  assert.equal(c.gymStreak(),8,'the existing pause exemption is unchanged for days never answered');
});
test('V560 a task day is answered; a MISSED answer on the blank day after it is still final',()=>{
  const c=app(ROUTINE,'2026-12-03T21:00:00-05:00');
  logRun(c,'2026-12-03','2026-12-16');
  // Thu Dec 17 (a gym day): no log, but he finished a task that day. Round 37 (quick C2): that answers the day,
  // so the card asks only about Sat Dec 19. Dec 17 still has no gym logged, so it still ends the Gym run.
  go(c,'2026-12-17');c.save('bth_hub_tasks_v1',{version:1,schema:2,tasks:[{id:'t17',title:'Film the drill',status:'done',importance:'normal',date:'2026-12-17',addedAt:'2026-12-17T15:00:00-05:00',doneAt:'2026-12-17T15:00:00-05:00',fieldsAt:{}}]});
  go(c,'2026-12-18');c.setLog('2026-12-18',plain(WORK));c.updateBests();c.setOffRange('2026-12-24','2026-12-26');
  go(c,'2026-12-20');assert.equal(c.gapTaskActive()['2026-12-17'],true);
  assert.deepEqual(Object.keys(plain(c.gapPending())).sort(),['2026-12-19']);
  c.confirm=()=>true;assert.equal(c.gapMissed('2026-12-19'),true);
  assert.equal(c.lastToast,'1 day counted as missed. BTH 0 · Gym 0 · Read 0.');
  // He corrects Saturday. Thursday had no gym, so the run before it does not come back.
  assert.equal(c.catchUpDay('2026-12-19'),true);c.setLog(c.activeLogKey,{...plain(WORK),gym:true});
  assert.equal(c.gymStreak(),1);
  go(c,'2026-12-25');assert.equal(c.gymStreak(),1,'a booked day off in that week does not bring Thursday back');
});
test('V561 quiet days he was never asked about are not turned into misses by a later answer',()=>{
  // He logs Tuesdays and Saturdays only; Thursday is a gym day he skips every week, and the app never asks.
  const c=app(ROUTINE,'2026-10-20T21:00:00-04:00');
  for(let k='2026-10-20';k<='2026-12-15';k=c.ckAddDays(k,1)){const w=new Date(k+'T12:00:00').getDay();
    if(w===2||w===6){go(c,k);c.setLog(k,{...plain(WORK),gym:true});c.updateBests();}}
  assert.equal(c.gapQuietFn()('2026-12-10'),true);assert.equal(c.gymStreak(),12);
  go(c,'2026-12-22');
  assert.deepEqual(Object.keys(plain(c.gapPending())).sort(),['2026-12-16','2026-12-17','2026-12-18','2026-12-19','2026-12-20','2026-12-21']);
  c.confirm=()=>true;assert.equal(c.gapMissed('2026-12-21'),true);assert.equal(c.gymStreak(),0);
  // He late-logs the two gym days in that stretch: the run stands as it did, plus those two.
  for(const k of ['2026-12-17','2026-12-19']){assert.equal(c.catchUpDay(k),true);c.setLog(c.activeLogKey,{...plain(WORK),gym:true});}
  go(c,'2026-12-22');assert.equal(c.gymStreak(),14,'the earlier quiet Thursdays keep the rule they had');
});
test('V562 a MISSED answer for a later blank day leaves an earlier logged gym day on its own rule',()=>{
  const c=app(ROUTINE,'2026-12-03T21:00:00-05:00');
  logRun(c,'2026-12-03','2026-12-18');
  // Sat Dec 19 (a gym day): he logged the day, with no session. Sun Dec 20: nothing at all.
  go(c,'2026-12-19');c.setLog('2026-12-19',plain(WORK));c.updateBests();
  go(c,'2026-12-21');assert.deepEqual(Object.keys(plain(c.gapPending())),['2026-12-20']);
  const before=c.gymStreak();assert.equal(before,7);
  c.confirm=()=>true;assert.equal(c.gapMissed('2026-12-20'),true);
  assert.equal(c.gymStreak(),before,'Sunday is not a gym day, and Saturday was logged, so Gym reads as it did');
});
