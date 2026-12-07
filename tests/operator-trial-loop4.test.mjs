// Trial loop 4: fixes from the five year trials (TR-20261124-01..05). Real page script, fake clock.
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
const CUSTOM=[{id:'read',label:'Read',time:'21:00'}];

test('Y1 a day the cutoff closed by itself stays loggable for 6 hours, then the button goes',()=>{
  const c=app();const mon=c.OPERATOR_STATE.activeDayId;
  c.clock('2026-11-17T06:30:00-05:00');c.autoRollover();
  assert.notEqual(c.OPERATOR_STATE.activeDayId,mon);assert.equal(c.lateLogDayId(),mon);
  const h=c.originalToday();assert.match(h,/yesterday closed itself at 06:00/);assert.match(h,/LOG TO MON/);assert.doesNotMatch(h,/Tomorrow · opens/);
  c.clock('2026-11-17T12:30:00-05:00');assert.equal(c.lateLogDayId(),null);
});

test('Y2 an open day gets one nudge 30 minutes before the cutoff',()=>{
  const c=app({bth_schedule:CUSTOM},'2026-11-17T05:40:00-05:00');c.reminderTick();
  assert.match(c.lastToast,/Day closes at 06:00/);const n=c.toasts;c.reminderTick();assert.equal(c.toasts,n,'once');
  const early=app({bth_schedule:CUSTOM},'2026-11-17T05:00:00-05:00');early.reminderTick();assert.equal(early.lastToast,undefined);
});

test('Y3 a viewed day lists what the running list finished that day',()=>{
  const c=app({bth_cockpit_migrated_v1:true,bth_hub_tasks_v1:{version:1,schema:2,tasks:[
    {id:'a',title:'Film the drill',status:'done',doneAt:'2026-11-16T02:00:00-05:00'},
    {id:'b',title:'Email leads',status:'done',doneAt:'2026-11-16T09:00:00-05:00'},
    {id:'c',title:'Still open',status:'open'}]}});
  assert.deepEqual(Array.from(c.hubDoneOn('2026-11-15'),t=>t.title),['Film the drill'],'02:00 belongs to the day before the cutoff');
  assert.match(c.doneOnDayHtml('2026-11-16'),/Email leads/);
  assert.match(c.doneOnDayHtml('2026-11-14'),/Nothing on the running list/);
  c.switchToYesterday();const h=c.originalToday();assert.match(h,/DONE THIS DAY/);assert.match(h,/Film the drill/);
});

test('Y4 back after days away: one offer to mark them off, gone once answered',()=>{
  const c=app();c.setLog('2026-11-16',{sleep:'7'});c.clock('2026-11-20T21:00:00-05:00');c.autoRollover();
  assert.deepEqual([...c.awayGap()],['2026-11-17','2026-11-18','2026-11-19']);
  assert.match(c.welcomeBackHtml(),/\(3 days\)\. Were they days off\?/);assert.match(c.originalToday(),/NOT LOGGED/);assert.doesNotMatch(c.welcomeBackHtml(),/Away|count as missed/);
  c.setOffRange('2026-11-17','2026-11-19');assert.equal(c.welcomeBackHtml(),'');assert.equal(c.getLog('2026-11-18').off,true);
  const d=app();d.setLog('2026-11-16',{sleep:'7'});d.clock('2026-11-20T21:00:00-05:00');d.autoRollover();d.dismissGap('2026-11-17_2026-11-19');assert.equal(d.welcomeBackHtml(),'');
  const one=app();one.setLog('2026-11-16',{sleep:'7'});one.clock('2026-11-18T21:00:00-05:00');one.autoRollover();assert.equal(one.welcomeBackHtml(),'','one missed day is not an absence');
});

test('Y5 the untouched sample routine is labeled, stays quiet, and yields gym days to the Calendar',()=>{
  const c=app({},'2026-11-16T20:31:00-05:00');assert.equal(c.scheduleIsSample(),true);
  c.reminderTick();assert.equal(c.lastToast,undefined,'no Reading reminder from the sample');
  assert.match(c.renderScheduleHtml(),/SAMPLE ROUTINE/);
  c.save('bth_cal_cache_v1',{pulledAt:'x',events:[{id:'g',title:'Gym · Legs',start:'2026-11-17T11:30:00-05:00',end:'2026-11-17T13:00:00-05:00'},{id:'k',title:'Kid & family',start:'2026-11-18T17:00:00-05:00',end:'2026-11-18T18:00:00-05:00'}]});
  assert.equal(c.isGymDay(new c.Date('2026-11-17T12:00:00')),true);assert.equal(c.isGymDay(new c.Date('2026-11-18T12:00:00')),false);
  c.confirm=()=>false;c.download=null;assert.equal(c.downloadICS(),false);assert.equal(c.download,null);
  const own=app({bth_schedule:[{id:'gym',label:'Gym',time:'21:00',days:[3]}]});own.save('bth_cal_cache_v1',{pulledAt:'x',events:[{id:'g',title:'Gym',start:'2026-11-17T11:30:00-05:00'}]});
  assert.equal(own.scheduleIsSample(),false);assert.equal(own.isGymDay(new own.Date('2026-11-17T12:00:00')),false,'an edited routine keeps the say');
});

test('Y6 without notification permission a reminder banner shows once and still marks nothing',()=>{
  const c=app({bth_schedule:CUSTOM},'2026-11-16T21:01:00-05:00');c.reminderTick();assert.match(c.lastToast,/Read/);const n=c.toasts;
  c.clock('2026-11-16T21:02:00-05:00');c.reminderTick();assert.equal(c.toasts,n);assert.equal(Object.keys(c.OPERATOR_STATE.reminders.fired).length,0);
});

test('Y7 the routine editor has no arrows and offers THIS WEEK ONLY, which ends after Sunday',()=>{
  const c=app({bth_schedule:[{id:'dent',label:'Dentist',time:'10:00',days:[3]},...CUSTOM]});c.schedEditing=true;
  let h=c.renderScheduleHtml();assert.doesNotMatch(h,/[↑↓]/);assert.doesNotMatch(h,/reorder/);assert.match(h,/THIS WEEK ONLY/);
  c.schedWeekOnly(0);assert.equal(c.getSchedule()[0].until,'2026-11-22');
  assert.equal(c.schedLive(c.getSchedule()[0],'2026-11-22'),true);assert.equal(c.schedLive(c.getSchedule()[0],'2026-11-23'),false);
  c.schedWeekOnly(0);assert.equal(c.getSchedule()[0].until,undefined);
  const r=app({bth_schedule:[{id:'read',label:'Read',time:'21:00',until:'2026-11-22'}]},'2026-11-23T21:01:00-05:00');r.reminderTick();assert.equal(r.lastToast,undefined);
});

test('Y8 calendar export: one-week items end, removed items cancel, timed This Week goals ride along, SEQUENCE only moves on change',()=>{
  const c=app({bth_schedule:[{id:'dent',label:'Dentist',time:'10:00',days:[3],until:'2026-11-22'},{id:'read',label:'Read',time:'21:00'}]});
  c.TW.goals=[{id:'g1',label:'Stretch',days:[0,2],time:'19:00'},{id:'g2',label:'read',days:[0],time:'20:00'}];
  c.downloadICS();let b=c.download.body;
  assert.match(b,/BYDAY=WE;UNTIL=20261122T235900/);assert.match(b,/UID:bth-schedule-week-g1@/);assert.match(b,/BYDAY=MO,WE\r\nSUMMARY:Stretch/);
  assert.doesNotMatch(b,/week-g2/,'a goal named like a routine item is not exported twice');assert.match(b,/SEQUENCE:1/);
  c.downloadICS();assert.match(c.download.body,/SEQUENCE:1/,'same export, same sequence');
  c.save('bth_schedule',[{id:'read',label:'Read',time:'21:00'}]);c.downloadICS();b=c.download.body;
  assert.match(b,/SEQUENCE:2/);assert.match(b,/UID:bth-schedule-dent@built-to-hoop.com\r\nSEQUENCE:2[\s\S]*?STATUS:CANCELLED/);assert.match(c.lastToast,/1 removed item/);
});

test('Y9 This Week plans one week ahead; a Sunday edit leaves the closing week alone',()=>{
  const c=app({},'2026-11-22T21:00:00-05:00');c.TW.goals=[{id:'g',label:'Old',days:[0]}];c.twWeek(0,true);
  c.twEditGoal('g','label','New');c.twOffset=0;assert.equal(c.twGoalsFor(0)[0].label,'Old');c.twOffset=1;assert.equal(c.twGoalsFor(0)[0].label,'New');
  const m=app();m.twOffset=0;m.twShift(1);assert.equal(m.twOffset,1);m.twShift(1);assert.equal(m.twOffset,1);assert.match(m.twWeekNavHtml(),/Next week" onclick="twShift\(1\)" disabled/);
  const s=app();s.twSetView('setup');assert.ok(s.TW.weeks[s.twWeekKey(0)],'opening setup locks this week first');
});

test('Y10 a This Week goal named like a routine item shows the routine time',()=>{
  const c=app({bth_schedule:[{id:'r',label:'Reading',time:'20:30'}]});c.TW.goals=[{id:'g',label:'reading ',days:[0],time:'21:00'},{id:'h',label:'Stretch',days:[0],time:'19:00'}];
  assert.equal(c.twGoalTime(c.TW.goals[0]),'20:30');assert.equal(c.twGoalTime(c.TW.goals[1]),'19:00');
  assert.match(c.twSetupHtml(),/aria-label="Time follows your routine" value="20:30" disabled/);
});

test('Y11 capture first: the add box and ranked list sit above the schedule',()=>{
  const c=app({bth_cockpit_migrated_v1:true});const h=c.renderCockpitHtml(c.getLog(c.activeLogKey));
  const add=h.indexOf(c.quickAddHtml().slice(0,60)),sched=h.indexOf(c.timelineHtml().slice(0,60));
  assert.ok(add>=0&&sched>add);
});
