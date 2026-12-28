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

test('V213 P1 open list offers SHOW FEWER once and folded list counts hidden rows',()=>{
  const tasks=Array.from({length:14},(_,i)=>({id:'hub-fold-'+i,title:'Launch draft '+i,status:'open',source:'claude',addedAt:'2026-11-15T12:00:00-05:00'})),c=app(hub(tasks));
  c.activeLogKey=c.OPERATOR_STATE.activeDayId;c.cockpitShowAll=true;
  const open=c.originalToday();assert.equal((open.match(/>SHOW FEWER<\/button>/g)||[]).length,1);assert.doesNotMatch(open,/SHOW TOP 7/);
  c.cockpitShowAll=false;const folded=c.originalToday();assert.match(folded,/>SHOW ALL · [1-9]\d* more<\/button>/);assert.doesNotMatch(folded,/>SHOW FEWER<\/button>/);
});

test('V214 P2 day-end changes preserve completed and added history across two changes',()=>{
  const old={id:'hub-old',title:'Launch old',status:'done',source:'app',doneAt:'2026-11-10T04:30:00-05:00',addedAt:'2026-11-09T04:30:00-05:00'},c=app({bth_opday_cutoff:'06:00',...hub([old,{id:'hub-new',title:'Launch new',status:'open',source:'claude'}])});
  const ms=+new c.Date(old.doneAt);assert.equal(c.opDayKeyAt(ms,[]),c.dateKey(c.opDate(new c.Date(ms))));
  const snapshot=()=>plain({before:c.hubDoneOn('2026-11-09'),after:c.hubDoneOn('2026-11-10'),map:c.hubDoneDayMap(),active:c.gapTaskActive()});
  const before=snapshot();assert.equal(before.before.length,1);assert.equal(before.after.length,0);assert.equal(before.map['2026-11-09'],1);assert.equal(before.active['2026-11-08'],true);
  c.setOpCutoff('03:00');assert.equal(c.cutoffTime(),'03:00');assert.deepEqual(snapshot(),before);
  // With no list passed the helper reads the saved history; a list passed in is used as given.
  assert.equal(c.opDayKeyAt(ms),'2026-11-09');assert.equal(c.opDayKeyAt(ms,[]),'2026-11-10');
  c.clock('2026-11-17T04:30:00-05:00');c.autoRollover();c.hubDone('hub-new');
  assert.equal(c.hubDoneOn('2026-11-17')[0].id,'hub-new');assert.equal(c.hubDoneDayMap()['2026-11-17'],1);assert.equal(c.gapTaskActive()['2026-11-17'],true);
  go(c,'2026-11-18');const second=snapshot();c.setOpCutoff('05:00');assert.equal(c.cutoffTime(),'05:00');assert.deepEqual(snapshot(),second);
  assert.equal(c.hubDoneOn('2026-11-17')[0].id,'hub-new');assert.equal(c.hubDoneDayMap()['2026-11-17'],1);assert.equal(c.gapTaskActive()['2026-11-17'],true);assert.equal(c.opDayKeyAt(ms),'2026-11-09');
  c.clock('2026-11-19T04:30:00-05:00');c.autoRollover();assert.equal(c.opDayKeyAt(+new c.Date()),'2026-11-18');
});

test('V215 P3a quick add reads week offsets without changing day offsets or ordinary titles',()=>{
  const c=app(),today=c.OPERATOR_STATE.activeDayId,plus=n=>{const d=c.operatorDate(today);d.setDate(d.getDate()+n);return c.dateKey(d);};
  for(const [input,n,title] of [['in 2 weeks: plan the spring launch',14,'Plan the spring launch'],['plan the shoot in 3 weeks',21,'Plan the shoot'],['in a week: plan the launch',7,'Plan the launch'],['plan the launch in 1 week',7,'Plan the launch']]){
    const p=c.parseQuickAdd(input,+new c.Date());assert.equal(p.date,plus(n));assert.equal(p.title,title);assert.equal(p.dayRel,null);
  }
  const days=c.parseQuickAdd('plan the shoot in 3 days',+new c.Date());assert.equal(days.date,plus(3));assert.equal(days.dayRel,3);assert.equal(days.title,'Plan the shoot');
  const ordinary=c.parseQuickAdd('3 weeks of content plan',+new c.Date());assert.equal(ordinary.date,null);assert.equal(ordinary.title,'3 weeks of content plan');
});

test('V216 P3b impossible dates explain the attempted year and preserve unsaved input',()=>{
  const c=app({},'2027-01-16T21:00:00-05:00');
  for(const [input,bad,year] of [['Feb 29: quarterly review','Feb 29',2027],['4/31: call the printer','4/31',2027],['february 29 2029: quarterly review','Feb 29',2029],['4/31/28: call the printer','4/31',2028]]){
    const p=c.parseQuickAdd(input,+new c.Date());assert.equal(p.badDate,bad);assert.equal(p.date,null);
    const stored=c.localStorage.getItem(c.HUB_KEY);c.qaText=input;c.el('qa-input').value=input;assert.equal(c.quickAdd(),null);assert.equal(c.lastToast,'No '+bad+' in '+year+'. Fix the date and add it again.');assert.equal(c.el('qa-input').value,input);assert.equal(c.qaText,input);assert.equal(c.localStorage.getItem(c.HUB_KEY),stored);
  }
  const locked=c.parseQuickAdd('Mon: schedule Feb 30 promo',+new c.Date());assert.equal(locked.badDate,null);assert.equal(locked.title,'Schedule Feb 30 promo');assert.ok(locked.date);
  c.el('qa-input').value='Feb 28: quarterly review';assert.equal(c.quickAdd().date,'2027-02-28');
  c.clock('2028-01-16T21:00:00-05:00');c.autoRollover();c.el('qa-input').value='Feb 29: quarterly review';assert.equal(c.quickAdd().date,'2028-02-29');
  c.clock('2028-03-16T21:00:00-04:00');c.autoRollover();c.el('qa-input').value='2/29: leap review';assert.equal(c.quickAdd(),null);assert.equal(c.lastToast,'No 2/29 in 2029. Fix the date and add it again.');
  // Once the month has gone by, a date missing from this year is looked for in the next one.
  const nov27=app({},'2027-11-16T21:00:00-05:00');for(const input of ['Feb 29: quarterly review','2/29: quarterly review']){const p=nov27.parseQuickAdd(input,+new nov27.Date());assert.equal(p.badDate,null);assert.equal(p.date,'2028-02-29');}
  const nov26=app();for(const [input,bad] of [['Feb 29: quarterly review','Feb 29'],['2/29: quarterly review','2/29']]){nov26.el('qa-input').value=input;assert.equal(nov26.quickAdd(),null);assert.equal(nov26.lastToast,'No '+bad+' in 2027. Fix the date and add it again.');}
  // Same month, a later day that does not exist stays in this year; an earlier one rolls over.
  const late=nov26.parseQuickAdd('Nov 31: wrap the month',+new nov26.Date());assert.equal(late.badDate,'Nov 31');nov26.el('qa-input').value='11/31: wrap the month';nov26.quickAdd();assert.equal(nov26.lastToast,'No 11/31 in 2026. Fix the date and add it again.');
  // A day already read wins; a second date that does not exist is not a reason to refuse.
  for(const input of ['tomorrow film the drill Feb 30','tomorrow film the drill 2/30']){const two=nov26.parseQuickAdd(input,+new nov26.Date());assert.equal(two.badDate,null);assert.equal(two.date,'2026-11-17');}
  // A typed year is taken as typed: a past date stays in that year, and a missing one names that year.
  for(const input of ['Jan 5 2027: file the report','1/5/27: file the report'])assert.equal(nov27.parseQuickAdd(input,+new nov27.Date()).date,'2027-01-05');
  for(const [input,bad] of [['Feb 29 2027: file the report','Feb 29'],['2/29/27: file the report','2/29']]){const p=nov27.parseQuickAdd(input,+new nov27.Date());assert.equal(p.badDate,bad);assert.equal(p.badDateYear,2027);assert.equal(p.date,null);}
  // The toast stays up long enough to read.
  let ms=0;nov26.toast=(m,t)=>{ms=t;};nov26.el('qa-input').value='Feb 30: x';nov26.quickAdd();assert.equal(ms,3600);
});
