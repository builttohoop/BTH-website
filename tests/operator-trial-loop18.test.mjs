// Trial loop 18: a habit is asked on the night he does it; the CSV carries BTH hours (round 13, nights C1 + heavy C6). Real page script, fake clock.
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

// Round 13, nights C1: Post content at 02:00 with the pills on Tue/Thu/Sat and the day ending at 08:00. He does the
// post on Mon/Wed/Fri nights. The app asked for Content on Tue/Thu/Sat nights and told him "no post today" on the
// nights he posts. Stored days are operator days: the pills Tue/Thu/Sat at 02:00 are stored as Mon/Wed/Fri.
const NIGHTS={bth_opday_cutoff:'08:00',bth_schedule_mine:true,bth_schedule:[
  {id:'wake',label:'Wake up',time:'15:00'},
  {id:'gym',label:'Gym',time:'16:00',days:[1,3,5]},
  {id:'post',label:'Post content',time:'02:00',days:[1,3,5]},
  {id:'read',label:'Reading',time:'06:00'}]};
const D=(c,k)=>new c.Date(k+'T12:00:00-05:00');

test('V150 nights C1: a post at 2 AM is asked for on the night he does it',()=>{
  const c=app(NIGHTS,'2026-11-18T22:00:00-05:00');
  assert.deepEqual(plain(c.schedClockDays(c.getSchedule()[2])),[2,4,6],'the pills still read Tue Thu Sat');
  ['2026-11-16','2026-11-18','2026-11-20'].forEach(k=>assert.equal(c.isPostDay(D(c,k)),true,k+' night holds the post'));
  ['2026-11-17','2026-11-19','2026-11-21','2026-11-22'].forEach(k=>assert.equal(c.isPostDay(D(c,k)),false,k+' night has no post'));
});

test('V151 nights C1: Wednesday night does not say "no post today", before or after midnight',()=>{
  const c=app(NIGHTS,'2026-11-18T22:00:00-05:00');
  const card=()=>{c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;return text(c.habitsHtml({habitsV:2,habits:{}}));};
  assert.doesNotMatch(card(),/no post today/);
  c.clock('2026-11-19T02:10:00-05:00');assert.doesNotMatch(card(),/no post today/,'2:10 AM Thursday is still Wednesday night');
  c.clock('2026-11-19T22:00:00-05:00');assert.match(card(),/no post today/,'Thursday night has no post');
  // Wednesday night: BTH work, gym and the post make a full day. Without the post it is not full.
  const work={habitsV:2,habits:{bthBlock:true},gym:true};
  assert.equal(c.fullBthDay(work,D(c,'2026-11-18')),false);assert.equal(c.fullBthDay({...work,posted:true},D(c,'2026-11-18')),true);
  // Thursday night: no gym, no post. BTH work alone is a full day.
  assert.equal(c.fullBthDay({habitsV:2,habits:{bthBlock:true}},D(c,'2026-11-19')),true);
});

test('V152 an early riser keeps the clock day: wake 04:30, gym 05:00, day ends 06:00',()=>{
  const c=app({bth_opday_cutoff:'06:00',bth_schedule_mine:true,bth_schedule:[{id:'wake',label:'Wake up',time:'04:30'},{id:'gym',label:'Gym',time:'05:00',days:[0,2,4]}]},'2026-11-18T12:00:00-05:00');
  assert.deepEqual(plain(c.schedClockDays(c.getSchedule()[1])),[1,3,5],'pills read Mon Wed Fri');
  ['2026-11-16','2026-11-18','2026-11-20'].forEach(k=>assert.equal(c.isGymDay(D(c,k)),true,k+' asks for Training'));
  ['2026-11-17','2026-11-19','2026-11-22'].forEach(k=>assert.equal(c.isGymDay(D(c,k)),false,k+' is a rest day'));
});

test('V153 with no wake-up in the routine, only the last hour before the day end counts for the new day',()=>{
  const mk=time=>app({bth_opday_cutoff:'08:00',bth_schedule_mine:true,bth_schedule:[{id:'gym',label:'Gym',time,days:[1,3,5]}]},'2026-11-18T12:00:00-05:00');
  let c=mk('02:00');
  assert.equal(c.isGymDay(D(c,'2026-11-18')),true,'2 AM belongs to the night that holds it (stored Wed)');assert.equal(c.isGymDay(D(c,'2026-11-19')),false);
  c=mk('07:30');
  assert.equal(c.isGymDay(D(c,'2026-11-19')),true,'07:30 with the day ending 08:00 is the start of Thursday');assert.equal(c.isGymDay(D(c,'2026-11-18')),false);
  // A wake-up after the day end means 07:30 is the end of his night, not the start of his day.
  c=app({bth_opday_cutoff:'08:00',bth_schedule_mine:true,bth_schedule:[{id:'wake',label:'Wake up',time:'15:00'},{id:'gym',label:'Gym',time:'07:30',days:[1,3,5]}]},'2026-11-18T12:00:00-05:00');
  assert.equal(c.isGymDay(D(c,'2026-11-18')),true);assert.equal(c.isGymDay(D(c,'2026-11-19')),false);
});

test('V154 nights: the gym streak counts the nights he trains and does not break on the nights between',()=>{
  const sched=[{id:'wake',label:'Wake up',time:'15:00'},{id:'gym',label:'Gym',time:'03:00',days:[1,3,5]}];
  const c=app({bth_opday_cutoff:'08:00',bth_schedule_mine:true,bth_schedule:sched},'2026-11-16T22:00:00-05:00');
  // Mon, Wed, Fri nights: trained. Tue, Thu nights: logged, no gym (not gym nights).
  [['2026-11-16',true],['2026-11-17',false],['2026-11-18',true],['2026-11-19',false],['2026-11-20',true]].forEach(([k,gym])=>{
    c.clock(k+'T22:00:00-05:00');c.autoRollover();c.setLog(k,{habitsV:2,habits:{bthBlock:true},reading:true,...(gym?{gym:true}:{})});});
  c.clock('2026-11-21T22:00:00-05:00');c.autoRollover();
  assert.equal(c.gymStreak(),3,'three gym nights in a row, Tue and Thu do not break it');
  // Older logs carry no frozen gym-day answer: the streak then reads the routine, by the same rule.
  ['2026-11-16','2026-11-17','2026-11-18','2026-11-19','2026-11-20'].forEach(k=>{delete c.findOperatorDay(k).log.gymDay;});
  assert.equal(c.gymStreak(),3,'the same count from the routine alone');
});

// Round 13, heavy C6: EXPORT ALL DATA left out BTH hours and whether BTH work was done.
test('V155 heavy C6: the CSV day rows carry BTH hours and BTH work done',()=>{
  const c=app(hub([{id:'t',title:'Send the invoice',status:'done',doneAt:'2026-11-18T15:00:00-05:00',addedAt:'2026-11-17T10:00:00-05:00',fieldsAt:{}}]),'2026-11-16T21:00:00-05:00');
  c.setLog('2026-11-16',{habitsV:2,habits:{bthBlock:true},bthHrs:'3.5',reading:true});
  c.clock('2026-11-17T21:00:00-05:00');c.autoRollover();c.setLog('2026-11-17',{habitsV:2,habits:{},bthHrs:'',reading:true});
  c.clock('2026-11-18T21:00:00-05:00');c.autoRollover();c.setLog('2026-11-18',{habitsV:2,habits:{},reading:true});
  c.exportCSV();const rows=c.download.body.split('\n'),head=rows[0].split(',');
  assert.deepEqual(head.slice(-2),['bth_hours','bth_work_done']);
  assert.equal(head[0],'operator_day_id','older columns keep their place');assert.equal(head[head.length-3],'off');
  const row=k=>rows.find(r=>r.split(',')[1]===k).split(',');
  assert.deepEqual(row('2026-11-16').slice(-2),['3.5','1'],'hours and BTH work on the day he ticked it');
  assert.deepEqual(row('2026-11-17').slice(-2),['','0'],'no hours, no BTH work');
  assert.deepEqual(row('2026-11-18').slice(-2),['','1'],'a finished BTH task counts as BTH work, like the streak');
});
