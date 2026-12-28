// Trial loop 71: round 34 breaks C7 + quick C1/C2 -- a lapsed day spends the gym week like the unanswered day it was; the gym deadline sits under the habits.
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.TZ='America/New_York';
const html=readFileSync(new URL('../bth-operator-v2.html',import.meta.url),'utf8');
const mainSource=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
const source=mainSource.split("document.addEventListener('keydown'")[0];
function app(seed={}, instant='2026-11-16T21:00:00-05:00'){
  let now=+new Date(instant), seq=0, storage=new Map(Object.entries(seed).map(([k,v])=>[k,JSON.stringify(v)]));
  class Clock extends Date { constructor(...a){super(...(a.length?a:[now]));} static now(){return now;} }
  const elements=new Map();
  const el=id=>{if(!elements.has(id))elements.set(id,{innerHTML:'',textContent:'',value:'',style:{},classList:{add(){},remove(){},toggle(){}},querySelectorAll(){return[];}});return elements.get(id);};
  const c=vm.createContext({Date:Clock,console,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k),key:i=>[...storage.keys()][i],get length(){return storage.size;}},document:{getElementById:el,querySelectorAll:()=>[],querySelector:()=>null},setTimeout:()=>++seq,clearTimeout:()=>{},confirm:()=>true,window:{matchMedia:()=>({matches:false,addEventListener(){}})},Notification:{permission:'default'}});
  vm.runInContext(source,c);
  c.document.addEventListener=()=>{};c.document.body={};c.window.addEventListener=()=>{};c.navigator={};c.location={protocol:'file:'};c.setInterval=()=>{};c.MutationObserver=class{observe(){}};
  c.toast=msg=>{c.lastToast=msg;};c.renderToday=()=>{};c.renderWeek=()=>{};
  c.downloadFile=(name,body)=>{c.download={name,body};};
  return Object.assign(c,{clock:s=>now=+new Date(s)});
}
const text=h=>String(h).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
const go=(c,day)=>{c.clock(day+'T21:00:00-04:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;};
const ROUTINE={bth_cockpit_migrated_v1:true,bth_schedule_mine:true,bth_schedule:[{id:'wake',label:'Wake up',time:'07:00'},{id:'gym',label:'Gym',time:'18:00',days:[2,4,6]}]};
// Daily logs with every Tue/Thu/Sat session through Sat Jul 24, sick Jul 25-30 (marked off), Sat Jul 31 logged with
// no Training answer. base() stops there; away() then skips ten days (never opened) and is back on Wed Aug 11.
const BTH={habitsV:2,habits:{bthBlock:true}};
function base(){
  const c=app(ROUTINE,'2027-06-15T22:00:00-04:00');
  for(let d=new c.Date('2027-06-15T12:00:00');c.dateKey(d)<='2027-07-24';d.setDate(d.getDate()+1)){
    const day=c.ensureOperatorDay(c.dateKey(d));day.submitted=true;
    c.setLog(day.id,{habitsV:2,habits:{bthBlock:true},gym:[2,4,6].includes(d.getDay())});
  }
  c.setOffDays(['2027-07-25','2027-07-26','2027-07-27','2027-07-28','2027-07-29','2027-07-30'],true);
  go(c,'2027-07-31');c.setLog(c.activeLogKey,Object.assign({posted:true},BTH));
  const before=c.gymStreak();assert.equal(before,18);
  return {c,before};
}
function away(){
  const {c,before}=base();
  go(c,'2027-08-11');c.setLog(c.activeLogKey,Object.assign({},BTH));c.gapAsk(Object.keys(c.streakHold()));
  return {c,before};
}
const AWAY=['2027-08-01','2027-08-02','2027-08-03','2027-08-04','2027-08-05','2027-08-06','2027-08-07','2027-08-08','2027-08-09','2027-08-10'];
// He opens every day Aug 12-17 and logs BTH; trainOn = the gym days he trains.
function week(c,trainOn){for(const day of ['2027-08-12','2027-08-13','2027-08-14','2027-08-15','2027-08-16','2027-08-17']){go(c,day);c.setLog(c.activeLogKey,Object.assign({gym:trainOn.includes(day)},BTH));}}

test('V460 breaks C7: ten unanswered days spend Jul 31 week, so Gym restarts on the day he is back and the card offers the fix',()=>{
  const {c}=away(),hold=c.streakHold();
  for(const k of AWAY)assert.ok(hold[k],k+' is held for an answer');
  assert.equal(c.gapGymWeekDue('2027-07-31'),'2027-08-07');
  assert.equal(c.gymStreak(),0);
  assert.ok(c.gymCutRun().keys.includes('2027-07-31'),'the card names Jul 31: '+c.gymCutRun().keys);
  assert.notEqual(c.gymCutHtml(),'','the restart card is up');
});

test('V460b the answer is the same once the ten days lapse into days off on their own (no silent restore)',()=>{
  const {c}=away();week(c,[]);go(c,'2027-08-18');
  for(const k of AWAY)assert.ok(!c.getLog(k).off,k+' not yet off');
  assert.equal(c.gymStreak(),0);
  go(c,'2027-08-26');
  for(const k of AWAY)assert.ok(c.getLog(k).off&&c.getLog(k).offAuto,k+' lapsed into a day off');
  assert.equal(c.gapGymWeekDue('2027-07-31'),'2027-08-07','a lapsed day still spends the week');
  assert.equal(c.gymStreak(),0,'still restarted');
  // a day he marks off himself still pauses the week
  c.setOffDays(['2027-08-01'],true);c.setLog('2027-08-01',Object.assign({},c.getLog('2027-08-01'),{offAuto:false}));
  assert.equal(c.gapGymWeekDue('2027-07-31'),'2027-08-08','his own day off pauses it');
});

test('V460c sessions after he is back count the same before and after the lapse (was 3, then 21)',()=>{
  const {c}=away();week(c,['2027-08-12','2027-08-14','2027-08-17']);
  go(c,'2027-08-18');assert.equal(c.gymStreak(),3,'restarted, then three sessions');
  go(c,'2027-08-26');assert.ok(c.getLog('2027-08-05').offAuto,'lapsed');assert.equal(c.gymStreak(),3,'no jump to 21 after the lapse');
});

test('V461 quick C1: the gym deadline sits under the habits he ticks, and the printed rule names the gym exception',()=>{
  const {c,before}=base();go(c,'2027-08-04');c.setLog(c.activeLogKey,Object.assign({},BTH));
  const h=text(c.habitsHtml(c.getLog(c.activeLogKey)));
  assert.match(h,new RegExp('Gym '+before+' holds if you train by Sat'),h);
  assert.match(h,/A gym day with no session ends Gym once its week is up/);
  // not on a past day opened from the week (while today still has a deadline), and not on a day off
  const k=c.activeLogKey;c.activeLogKey='2027-07-23';assert.ok(!c.getLog('2027-07-23').off);assert.equal(c.gymDueHabitHtml(c.getLog('2027-07-23')),'');c.activeLogKey=k;
  assert.notEqual(c.gymDueHabitHtml(c.getLog(k)),'','today still shows it');
  assert.equal(c.gymDueHabitHtml({off:true}),'');
  c.toggleHabit('training');
  assert.doesNotMatch(text(c.habitsHtml(c.getLog(c.activeLogKey))),/holds if you train/,'gone once he trains today');
  assert.match(c.streakSpanHtml.toString(),/Gym is the one exception: a gym day with no session ends Gym once its week is up/);
});

test('V462 quick C2: the header habit count credits a finished BTH task like the Habits card',()=>{
  const c=app(Object.assign({},ROUTINE,{bth_hub_tasks_v1:{version:1,schema:2,tasks:[{id:'t1',title:'Film the drill',status:'done',source:'app',importance:'normal',date:'',addedAt:'2027-07-01T09:00:00-04:00',doneAt:'2027-07-02T10:00:00-04:00',fieldsAt:{},when:{start:'',end:''}}]}}),'2027-07-02T20:00:00-04:00');
  c.activeLogKey=c.OPERATOR_STATE.activeDayId;c.setLog(c.activeLogKey,{habitsV:2,gym:true});
  const el={textContent:''};c.document.getElementById=id=>id==='today-micro'?el:{innerHTML:'',textContent:'',style:{},classList:{add(){},remove(){},toggle(){}}};
  c.renderMicroSummary();
  const card=text(c.habitsHtml(c.getLog(c.activeLogKey))).match(/HABITS · (\d+)\/(\d+)/);
  assert.ok(card,'card count');
  assert.match(el.textContent,new RegExp(card[1]+'/'+card[2]+' habits'),el.textContent+' vs '+card[0]);
  assert.equal(card[1],'2','Training + the finished task');
});
