// Trial loop 58: round 30 majors (change C1, the save asks about a bedtime after the day end). Real page script, fake clock.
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

const text=h=>String(h).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
const NIGHT=()=>[{id:'wake',label:'Wake up',time:'15:00'},{id:'read',label:'Read before bed',time:'06:30'},{id:'sleep',label:'Lights out',time:'07:00'}];

test('V433 round 30 change C1: saving a night routine whose bedtime is after the day end asks to move it, once per bedtime',()=>{
  const c=app({bth_cockpit_migrated_v1:true,bth_schedule:NIGHT()},'2027-05-02T20:10:00-04:00'),asked=[];c.confirm=m=>{asked.push(m);return true;};
  c.schedSetEditing(true);c.schedSetEditing(false);
  assert.equal(asked.length,1);
  assert.equal(asked[0],'Your day ends at 06:00, before Lights out (07:00). Anything you log between 06:00 and 07:00 would count toward the next day. End your day at 08:00 instead?');
  assert.equal(c.cutoffTime(),'08:00');assert.match(c.lastToast,/^Schedule saved ✓ · your day now ends at 08:00/);
  // Tue 06:40 after the Monday night shift: the reading tick counts for Monday.
  c.clock('2027-05-04T06:40:00-04:00');c.autoRollover();assert.equal(c.dateKey(c.opDate()),'2027-05-03');
  c.schedSetEditing(true);c.schedSetEditing(false);assert.equal(asked.length,1,'nothing to ask once the day end fits');
  // A no is remembered for that bedtime; a new bedtime asks again.
  const d=app({bth_cockpit_migrated_v1:true,bth_schedule:NIGHT()},'2027-05-02T20:10:00-04:00'),dq=[];d.confirm=m=>{dq.push(m);return false;};
  d.schedSetEditing(true);d.schedSetEditing(false);assert.equal(dq.length,1);assert.equal(d.cutoffTime(),'06:00');assert.equal(d.lastToast,'Schedule saved ✓');
  d.schedSetEditing(true);d.schedSetEditing(false);assert.equal(dq.length,1,'a no is not asked again');
  const s2=d.getSchedule();s2[2].time='07:30';d.save('bth_schedule',s2);d.schedSetEditing(true);d.schedSetEditing(false);
  assert.equal(dq.length,2);assert.match(dq[1],/before Lights out \(07:30\).*End your day at 08:30 instead\?$/);
  // The card's button moves the day end and says so.
  assert.match(d.schedEarlyHint(d.getSchedule()),/onclick="schedEarlyFix\('08:30'\)"/);
  d.confirm=()=>true;d.toasts=0;d.schedEarlyFix('08:30');assert.equal(d.cutoffTime(),'08:30');assert.equal(d.lastToast,'Your day now ends at 08:30');
  // The early-wake card's button goes through schedEarlyFix too.
  const w=app({bth_cockpit_migrated_v1:true,bth_schedule:[{id:'wake',label:'Wake up',time:'04:30'},{id:'gym',label:'Gym',time:'05:00'}]},'2027-05-02T20:10:00-04:00');
  assert.match(w.schedEarlyHint(w.getSchedule()),/counts toward the night before\.<button[^>]*onclick="schedEarlyFix\('03:30'\)">END MY DAY AT 03:30</);
  // A bedtime before the day end asks nothing.
  const e=app({bth_cockpit_migrated_v1:true,bth_schedule:[{id:'wake',label:'Wake up',time:'07:00'},{id:'sleep',label:'Lights out',time:'23:00'}]},'2027-05-02T20:10:00-04:00'),eq=[];e.confirm=m=>{eq.push(m);return true;};
  e.schedSetEditing(true);e.schedSetEditing(false);assert.equal(eq.length,0);assert.equal(e.cutoffTime(),'06:00');
});

const plain=o=>JSON.parse(JSON.stringify(o));
const WEEK=[{id:'gym',label:'Gym',time:'06:00',days:[1,3,5]},{id:'post',label:'Post content',time:'17:00',days:[1,2,3,4,5]}];
const row=(c,h,k)=>{const body=h.split('DAY BREAKDOWN</div>')[1];return text(body.split(c.formatDayLabel(k)+'</div>')[1].split('border-bottom:')[0]);};

test('V434 round 30 quick C6: the review names a missed habit on the day row and in the points line, under Habits',()=>{
  const c=app({bth_cockpit_migrated_v1:true,bth_schedule:plain(WEEK),bth_schedule_mine:true},'2026-12-13T21:00:00-05:00');
  // Launch Monday: BTH work done, 6 hours, gym, but the Content chip left off on a post day.
  c.setLog('2026-12-07',plain({habitsV:2,habits:{bthBlock:true},bthHrs:'6',gym:true,posted:false,sleep:'8'}));
  c.setLog('2026-12-08',plain({habitsV:2,habits:{bthBlock:true},posted:true,sleep:'8'}));
  c.setLog('2026-12-13',plain({habitsV:2,habits:{},sleep:'8'}));
  assert.deepEqual(plain(c.habitMisses(c.getLog('2026-12-07'),'2026-12-07')),['Content']);
  assert.deepEqual(plain(c.habitMisses(c.getLog('2026-12-08'),'2026-12-08')),[]);
  assert.deepEqual(plain(c.habitMisses({gym:true,posted:true,filmed:true},'2026-12-09')),[],'an old six-box day names no habits');
  // Saturday is neither a post day nor a gym day: nothing is missed with only BTH work done.
  assert.deepEqual(plain(c.habitMisses(plain({habitsV:2,habits:{bthBlock:true},posted:false}),'2026-12-12')),[]);
  const h=c.renderWeekReview();
  assert.match(row(c,h,'2026-12-07'),/^B\+ 86\/100 GYM BTH no Content </);
  assert.doesNotMatch(row(c,h,'2026-12-08'),/ no /);
  assert.doesNotMatch(row(c,h,'2026-12-13'),/ no /,'today is still open');
  assert.match(text(h),/Avg points per logged day: Sleep 20\/20 · Energy —\/10 · Habits \d+\/30 \(Content not done Mon\) · Gym/);
  assert.doesNotMatch(h,/· BTH \d+\/30/);
});
