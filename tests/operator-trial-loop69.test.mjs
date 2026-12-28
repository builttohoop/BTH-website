// Trial loop 69: unanswered Training on a logged gym day shares the blank-day week.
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
const go=(c,day)=>{c.clock(day+'T21:00:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;};



const ROUTINE={bth_cockpit_migrated_v1:true,bth_schedule_mine:true,bth_schedule:[{id:'wake',label:'Wake up',time:'07:00'},{id:'gym',label:'Gym',time:'18:00',days:[2,4,6]}]};
function weekend(log={posted:true}){
  const c=app(ROUTINE,'2027-06-15T22:00:00-04:00');
  for(let d=new c.Date('2027-06-15T12:00:00');c.dateKey(d)<='2027-07-24';d.setDate(d.getDate()+1)){
    const day=c.ensureOperatorDay(c.dateKey(d));day.submitted=true;
    c.setLog(day.id,{habitsV:2,habits:{bthBlock:true},gym:[2,4,6].includes(d.getDay())});
  }
  // The last session is seven days before July 31, outside its six-day preceding coverage.
  // Sick days preserve the earlier 18 sessions without covering July 31 themselves.
  c.setOffDays(['2027-07-25','2027-07-26','2027-07-27','2027-07-28','2027-07-29','2027-07-30'],true);
  go(c,'2027-07-31');if(log)c.setLog(c.activeLogKey,log);
  assert.equal(c.gymStreak(),18);return c;
}
const originalToday=c=>{vm.runInContext('('+source.match(/function renderToday\(\)\{[\s\S]*?\n\}/)[0]+')()',c);return c.document.getElementById('tab-today').innerHTML;};
test('V457 Content-only July 31 holds Gym 18 until the same Saturday as a blank day',()=>{
  const c=weekend();assert.equal(c.gymAskHtml(),'','in-progress July 31 is not asked');
  for(const day of ['2027-08-02','2027-08-05']){
    go(c,day);assert.equal(c.gymStreak(),18);assert.equal(c.gapGymWeekDue('2027-07-31'),'2027-08-07');
    assert.equal(c.gymDueText(),' · Gym holds if you train by Sat');assert.equal(c.gapGymDueLabel('2027-07-31'),'by Sat, Aug 7');assert.equal(c.gymCutHtml(),'');
  }
  go(c,'2027-08-06');c.toggleHabit('training');assert.equal(c.gymStreak(),19,'18 earlier sessions plus August 6');
  go(c,'2027-08-08');assert.equal(c.gymStreak(),19);assert.equal(c.gymCutHtml(),'');assert.equal(c.gymAskHtml(),'');
});
test('V457b no session by August 7 resets August 8 and names July 31',()=>{
  const c=weekend();go(c,'2027-08-07');assert.equal(c.gymStreak(),18);assert.equal(c.gymDueText(),' · Gym holds if you train today');
  go(c,'2027-08-08');assert.equal(c.gymStreak(),0);assert.match(text(c.gymCutHtml()),/Gym restarted after Sat, Jul 31: a gym day with no session logged/);
  assert.equal(c.gymAskHtml(),'','expired holds are not asked');
});
test('V457c Today asks the ended day with real backfill and day-off buttons',()=>{
  let c=weekend();go(c,'2027-08-02');const h=originalToday(c);
  assert.match(text(h),/Did you train Sat, Jul 31\?/);
  assert.match(h,/id="gym-ask-yes" style="min-height:40px;" onclick="gymBackfill\('2027-07-31'\)">I TRAINED/);
  assert.match(h,/id="gym-ask-off" style="min-height:40px;" onclick="bthCutOff\('2027-07-31'\)">DAY OFF/);
  assert.equal(c.gymBackfill('2027-07-31'),1);assert.equal(c.getLog('2027-07-31').gym,true);assert.equal(c.gymStreak(),19);assert.equal(c.gymAskHtml(),'');
  assert.equal(c.gymBackfill('2027-08-01'),0,'unasked rest day is refused');
  c=weekend();go(c,'2027-08-02');assert.equal(c.bthCutOff('2027-07-31'),1);assert.equal(c.getLog('2027-07-31').off,true);assert.equal(c.gymStreak(),18);assert.equal(c.gymAskHtml(),'');
});
test('V457d logged-day REVIEW and Today share the counted-week due date, including off days',()=>{
  const c=weekend();go(c,'2027-08-02');c.reviewOffset=-1;
  assert.match(text(c.renderWeekReview()),/Sat's gym session is still open: train by Sat, Aug 7, or LOG IT if you did/);
  assert.equal(c.gapGymWeekDue('2027-07-31'),'2027-08-07');assert.match(c.gymDueText(),/by Sat/);
  c.setOffDays(['2027-08-03','2027-08-04'],true);assert.equal(c.gapGymWeekDue('2027-07-31'),'2027-08-09');
  assert.match(c.gymDueText(),/by Mon/);assert.match(text(c.renderWeekReview()),/train by Mon, Aug 9/);
  go(c,'2027-08-09');assert.equal(c.gymStreak(),18);assert.match(c.gymDueText(),/train today/);
  go(c,'2027-08-10');assert.equal(c.gymStreak(),0);assert.match(text(c.gymCutHtml()),/Sat, Jul 31/);
});
const NIGHT={bth_cockpit_migrated_v1:true,bth_schedule_mine:true,bth_opday_cutoff:'09:00',bth_schedule:[{id:'wake',label:'Wake up',time:'15:00'},{id:'gym',label:'Gym',time:'20:00',days:[6,0]},{id:'sleep',label:'Lights out',time:'07:00'}]};
function blankWeekend(){
  const c=app(NIGHT,'2027-05-22T21:00:00-04:00');
  for(let d=new c.Date('2027-05-22T12:00:00');c.dateKey(d)<='2027-06-25';d.setDate(d.getDate()+1)){
    const k=c.dateKey(d),day=c.ensureOperatorDay(k);day.submitted=true;
    c.setLog(day.id,{habitsV:2,habits:{bthBlock:true},reading:true,gym:[6,0].includes(d.getDay())&&k<'2027-06-20'});
  }
  go(c,'2027-06-30');assert.equal(c.gymStreak(),9);assert.equal(c.gymDueText(),' · Gym holds if you train by Sat');
  for(const k of ['2027-06-30','2027-07-01','2027-07-02']){go(c,k);c.toggleHabit('bthBlock');}return c;
}

test('V457e blank-day control keeps the existing quiet week hold, coverage and reset',()=>{
  let c=blankWeekend();assert.equal(c.gymAskHtml(),'');assert.equal(c.gapGymWeekDue('2027-06-26'),'2027-07-03');
  go(c,'2027-07-03');assert.equal(c.gymStreak(),9);assert.equal(c.gymDueText(),' · Gym holds if you train today');
  c.toggleHabit('bthBlock');go(c,'2027-07-04');assert.equal(c.gymStreak(),0);assert.match(text(c.gymCutHtml()),/Sat, Jun 26/);
  c=blankWeekend();go(c,'2027-07-03');c.toggleHabit('training');go(c,'2027-07-04');assert.equal(c.gapGymWeek('2027-06-26'),true,'the deadline session covers the blank day under the existing week rule');
});
test('V457f false Training is an unticked toggle, not a distinct explicit NO answer',()=>{
  const c=weekend({posted:true,gym:false});go(c,'2027-08-05');assert.equal(c.gymStreak(),18);assert.match(c.gymAskHtml(),/gym-ask-yes/);
  c.gymBackfill('2027-07-31');assert.equal(c.gymStreak(),19);
});
test('V457g multiple ended days use one question and answer every named day',()=>{
  let c=weekend();go(c,'2027-08-03');c.setLog(c.activeLogKey,{sleep:7,energy:3});go(c,'2027-08-05');
  let h=c.gymAskHtml();assert.match(text(h),/Did you train on Sat, Jul 31 and Tue, Aug 3\? I TRAINED BOTH BOTH DAYS OFF/);
  assert.match(h,/gymBackfill\('2027-07-31,2027-08-03'\)/);assert.equal((h.match(/id="gym-ask"/g)||[]).length,1);
  assert.equal(c.gymBackfill('2027-07-31,2027-08-03'),2);assert.equal(c.gymStreak(),20);
  c=weekend();for(const k of ['2027-08-03','2027-08-05']){go(c,k);c.setLog(c.activeLogKey,{posted:true});}go(c,'2027-08-06');
  h=c.gymAskHtml();assert.match(text(h),/Did you train these 3 days\? I TRAINED ALL 3 3 DAYS OFF/);
  assert.match(h,/bthCutOff\('2027-07-31,2027-08-03,2027-08-05'\)/);
  assert.equal(c.bthCutOff(c.gymAskKeys().join(',')),3);assert.equal(c.gymStreak(),18);assert.equal(c.gymAskHtml(),'');
});
test('V457h partial streak refresh inserts and removes the open question',()=>{
  const c=weekend();go(c,'2027-08-02');originalToday(c);const get=c.document.getElementById;let ask=null;
  c.document.getElementById=id=>id==='gym-ask'?ask:id==='gym-cut'?null:get(id);
  get('today-streaks').insertAdjacentHTML=(where,h)=>{assert.equal(where,'afterend');assert.match(h,/id="gym-ask"/);ask={outerHTML:h};};
  c.refreshTodayStreaks();assert.match(text(ask.outerHTML),/Did you train Sat, Jul 31/);
  c.gymBackfill('2027-07-31');c.refreshTodayStreaks();assert.equal(ask.outerHTML,'');assert.match(get('today-streaks').textContent,/Gym 19/);
});
test('V457i task activity without other log data gets the week hold and question',()=>{
  const c=weekend(null);c.save('bth_hub_tasks_v1',{version:1,schema:2,tasks:[{id:'aw-task',status:'done',doneAt:'2027-07-31T22:00:00-04:00',title:'Content task'}]});
  go(c,'2027-08-05');assert.ok(c.gapTaskActive()['2027-07-31']);assert.equal(c.gymStreak(),18);assert.equal(c.gymDueText(),' · Gym holds if you train by Sat');
  assert.match(text(c.gymAskHtml()),/Sat, Jul 31/);assert.equal(c.gymBackfill('2027-07-31'),1);assert.equal(c.gymStreak(),19);assert.equal(c.getLog('2027-07-31').gymBack,true);
});
