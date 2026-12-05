// Trial loop 82: Round 36 setup day is not graded. Real page script, fake clock.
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
const row=(c,h,k)=>text(h.split('DAY BREAKDOWN</div>')[1].split(c.formatDayLabel(k)+'</div>')[1].split('border-bottom:')[0].replace(/<[^>]*$/,''));
const FIRST='2027-05-05',NEXT='2027-05-06';
const FULL={habitsV:2,habits:{bthBlock:true},gym:true,posted:true,reading:true};
const seed={bth_cockpit_migrated_v1:true,bth_schedule_mine:true,bth_schedule:[{id:'gym',label:'Gym',time:'15:00',days:[0,1,2,3,4,5,6]}],bth_hub_tasks_v1:{version:1,schema:2,tasks:[{id:'setup',title:'BTH film a drill',status:'open',date:FIRST,addedAt:FIRST+'T21:00:00-04:00'}]}};
const go=(c,k)=>{c.clock(k+'T21:00:00-04:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;};
function week(first={}){
  const c=app(seed,FIRST+'T21:00:00-04:00');c.setLog(FIRST,first);
  for(const k of ['2027-05-06','2027-05-07','2027-05-08','2027-05-09']){go(c,k);c.setLog(k,JSON.parse(JSON.stringify(FULL)));}
  go(c,'2027-05-10');c.reviewOffset=-1;return c;
}
test('V598 untouched setup day is No data; four logged days alone grade the week, even a year later',()=>{
  const c=week();
  const check=()=>{const h=c.renderWeekReview(),g=c.weekGrade(c.weekKeys(c.reviewOffset),c.gapPending(),c.gapQuietGraded(),c.hubDoneDayMap());
    assert.equal(row(c,h,FIRST),'No data');assert.equal(row(c,h,'2027-05-03'),'No data');assert.equal(row(c,h,'2027-05-04'),'No data');
    assert.equal(c.dayState(FIRST),'');assert.equal(c.scoreDay(c.getLog(FIRST),FIRST),null);assert.equal(g.missedWk,0);assert.equal(g.pendWk,0);assert.equal(g.avg,100);assert.equal(g.grade,'A+');
    assert.match(text(h),/100\/100 AVG · 4 days logged/);assert.doesNotMatch(text(h),/Missed|\d+ missed|Missed days score 0/);
  };check();assert.equal(c.gymStreak(),4);assert.equal(c.readStreak(),4);assert.equal(c.bthStreak(),4);
  const visits=[];c.gymWalk((k,ok)=>{visits.push([k,ok]);});assert.ok(!visits.some(([k])=>k===FIRST));assert.ok(!c.gymCutKeys().includes(FIRST));
  go(c,'2028-05-10');c.reviewOffset=-53;check();
});
test('V599 logged and task-finished first days are graded; marked off stays off',()=>{
  const c=week(JSON.parse(JSON.stringify(FULL)));assert.equal(c.firstDayUntouched(FIRST),false);assert.match(row(c,c.renderWeekReview(),FIRST),/100\/100/);assert.match(text(c.renderWeekReview()),/5 days logged/);
  const d=week();d.hubEdit('setup',(s,i)=>{s.tasks[i].status='done';s.tasks[i].doneAt=FIRST+'T22:00:00-04:00';});
  assert.equal(d.firstDayUntouched(FIRST),false);assert.equal(d.gradeHasData(d.getLog(FIRST),FIRST),true);assert.match(row(d,d.renderWeekReview(),FIRST),/\d+\/100/);assert.match(text(d.renderWeekReview()),/5 days logged/);
  const off=week({off:true});assert.equal(off.dayState(FIRST),'off');assert.equal(row(off,off.renderWeekReview(),FIRST),'OFF');
});
test('V600 gap cards skip setup day; the second blank day is pending then missed',()=>{
  const c=app(seed,FIRST+'T21:00:00-04:00');go(c,NEXT);
  assert.equal(c.gapPending()[FIRST],undefined);assert.equal(c.todayHoldHtml(),'');assert.equal(c.welcomeBackHtml(),'');assert.equal(c.unansweredCounts().total,0);assert.ok(!c.unloggedDays(14).includes(FIRST));
  go(c,'2027-05-07');assert.equal(c.dayState(NEXT),'pending');assert.ok(c.gapPending()[NEXT]);assert.equal(c.gapPending()[FIRST],undefined);
  assert.match(c.todayHoldHtml(),/Thursday, May 6 is not answered/);assert.equal((c.load('bth_gap_asked')||{})[FIRST],undefined);
  assert.equal(c.holdMissed(),true);assert.equal(c.dayState(NEXT),'missed');assert.equal(c.dayState(FIRST),'');
  go(c,'2027-06-01');assert.equal(c.dayState(NEXT),'missed');assert.equal(c.dayState(FIRST),'');
});

test('V601 legacy history before the earliest kept day keeps it pending, on the gap card, then missed',()=>{
  const c=app(seed,FIRST+'T21:00:00-04:00');
  assert.equal(c.firstDayUntouched(FIRST),true);
  c.save('bth_d_2027-5-2',{reading:true});
  assert.equal(c.firstOperatorDate(),FIRST);assert.equal(c.findOperatorDay('2027-05-02'),null);
  assert.equal(c.firstDayUntouched(FIRST),false);go(c,NEXT);
  assert.equal(c.dayState(FIRST),'pending');assert.ok(c.gapPending()[FIRST]);assert.ok(c.unloggedDays(14).includes(FIRST));
  assert.match(c.todayHoldHtml(),/Wednesday, May 5 is not answered/);
  assert.equal(c.holdMissed(),true);assert.equal(c.dayState(FIRST),'missed');
  go(c,'2027-06-01');assert.equal(c.dayState(FIRST),'missed');
  for(const log of [{off:true},{stub:true}]){const d=app(seed,FIRST+'T21:00:00-04:00');d.save('bth_d_2027-05-02',log);assert.equal(d.firstDayUntouched(FIRST),false);}
  const d=app(seed,FIRST+'T21:00:00-04:00');d.save('bth_d_2027-05-02',{});assert.equal(d.firstDayUntouched(FIRST),true);
  d.hubEdit('setup',(s,i)=>{s.tasks[i].status='done';s.tasks[i].doneAt='2027-05-02T22:00:00-04:00';});assert.equal(d.firstDayUntouched(FIRST),false);
});
