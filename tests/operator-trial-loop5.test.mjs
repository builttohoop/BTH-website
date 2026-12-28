// Trial loop 5: fixes from the round-2 year trials (TR-20261124-06..10). Real page script, fake clock.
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

test('Q1 a day word is read only where it names a day, and the rest of the title stays whole',()=>{
  const c=app();
  const rows=[
    ['Sat: film the night-shift recap',{date:'2026-11-21'},/night-shift/],
    ['Mon: schedule Jan 1 promo email $',{date:'2026-11-23',importance:'money'},/^Schedule Jan 1 promo email$/],
    ['Wed: auto-reply on',{date:'2026-11-18'},/^Auto-reply on$/],
    ['money: July 4 weekend recap post',{date:null,importance:'money'},/^July 4 weekend recap post$/],
    ['call mom fri morning',{date:'2026-11-20',blockHint:'morning'},/^Call mom$/],
    ['Sat night: plan the week',{date:'2026-11-21',blockHint:'evening'},/plan the week/i],
    ['review the 2nd draft of the email',{date:null},/2nd draft/],
    ['send recap on Dec 3',{date:'2026-12-03'},/^Send recap$/],
    ['schedule Jan 1 promo email',{date:null},/Jan 1 promo/],
    ['plan the weekend',{date:null},/weekend/],
    ['call the bank tomorrow morning about the fee',{date:'2026-11-17',blockHint:'morning'},/^Call the bank about the fee$/],
  ];
  for(const [text,want,title] of rows){const got=plain(c.parseQuickAdd(text));
    for(const k of Object.keys(want))assert.deepEqual(got[k],want[k],`"${text}" -> ${k}: got ${JSON.stringify(got[k])}`);
    assert.match(got.title,title,`"${text}" -> title ${JSON.stringify(got.title)}`);}
});

test('Q2 a time with no day lands on the next time it comes round, across the 6 AM split',()=>{
  const c=app({},'2026-11-17T00:20:00-05:00');// 00:20 Tuesday = still Monday's operator day
  assert.equal(c.qaDate(c.parseQuickAdd('call the bank at 9am')),'2026-11-17','9 AM Monday has passed, so Tuesday');
  assert.equal(c.qaDate(c.parseQuickAdd('call the bank at 2am')),'2026-11-16','2 AM tonight is still this operator day');
});

test('R1 clear asks, hides finished tasks, and keeps each day record',()=>{
  const c=app(hub([{id:'aaa',title:'Film the drill',status:'done',doneAt:'2026-11-16T09:00:00-05:00'},{id:'bbb',title:'Still open',status:'open'}]));
  let asked=0;c.confirm=()=>{asked++;return false;};
  assert.equal(c.hubClearDone(),0,'a no on the confirm clears nothing');assert.equal(asked,1);
  c.confirm=()=>true;assert.equal(c.hubClearDone(),1);
  assert.equal(c.hubLoad().tasks.length,2,'the finished task stays in the store');
  assert.deepEqual(Array.from(c.hubVisible(c.hubLoad()),t=>t.id),['bbb']);
  assert.match(c.doneOnDayHtml('2026-11-16'),/Film the drill/,'the day still lists it');
  assert.equal(c.hubClearDone(),0,'nothing new to clear the second time');
});

test('R2 OLD has BRING ALL BACK and REMOVE ALL OLD, and money work never turns old',()=>{
  const seed=()=>hub([
    {id:'old-a',title:'Old one',status:'open',date:'2026-11-01',fieldsAt:{}},
    {id:'old-b',title:'Old two',status:'open',date:'2026-11-02',fieldsAt:{}},
    {id:'cash',title:'Invoice',status:'open',date:'2026-11-01',importance:'money',fieldsAt:{}},
    {id:'new-a',title:'Fresh',status:'open',fieldsAt:{}}]);
  const c=app(seed());
  assert.deepEqual(Array.from(c.rankView().old,t=>t.id).sort(),['old-a','old-b']);
  c.cockpitShowOld=true;assert.match(c.rankListHtml(),/BRING ALL BACK[\s\S]*REMOVE ALL OLD/);
  assert.equal(c.rankBringAllBack(),2);assert.equal(c.rankView().old.length,0);
  const back=c.hubLoad().tasks.find(t=>t.id==='old-a');assert.equal(back.date,'');assert.equal(back.status,'open');
  const d=app(seed());assert.equal(d.rankRemoveAllOld(),2);
  assert.deepEqual(Array.from(d.hubLoad().tasks,t=>t.id).sort(),['cash','new-a']);
});

test('O1 coming days off turn off on their own day',()=>{
  const c=app();c.setLog('2026-11-16',{sleep:'7'});
  c.setOffRange('2026-11-18','2026-11-19');assert.deepEqual([...c.offPlanned()],['2026-11-18','2026-11-19']);
  c.clock('2026-11-18T21:00:00-05:00');c.autoRollover();
  assert.equal(c.getLog('2026-11-18').off,true,'the planned day opens as a day off');
  assert.ok(!c.getLog('2026-11-17')||!c.getLog('2026-11-17').off,'an unplanned day is not off');
  assert.deepEqual([...c.offPlanned()],['2026-11-19'],'used dates leave the plan');
});

test('O2 an opened day with nothing logged counts as away; one missed day asks only after a streak',()=>{
  const c=app();['2026-11-13','2026-11-14','2026-11-15'].forEach(k=>c.setLog(k,{sleep:'7'}));
  c.clock('2026-11-17T21:00:00-05:00');c.autoRollover();
  assert.deepEqual([...c.awayGap()],['2026-11-16'],'Monday was opened but never logged');
  assert.match(c.welcomeBackHtml(),/\(1 day\)\. Was it a day off\?/);
  const d=app();d.clock('2026-11-17T21:00:00-05:00');d.autoRollover();
  assert.equal(d.welcomeBackHtml(),'','no streak behind one missed day, so no card');
});

test('O3 answers no longer silence the card (round 3): three NO, MISSED answers and a streak-backed gap still asks',()=>{
  const c=app({bth_gap_missed:3});['2026-11-13','2026-11-14','2026-11-15'].forEach(k=>c.setLog(k,{sleep:'7'}));
  c.clock('2026-11-17T21:00:00-05:00');c.autoRollover();
  assert.equal(c.awayGap().length,1);assert.match(c.welcomeBackHtml(),/NOT LOGGED/);
  c.dismissGap('2026-11-16');assert.equal(c.welcomeBackHtml(),'','the answered gap stays answered');
});

test('O4 a missed day in the last 7 can be logged; older ones are refused',()=>{
  const c=app();c.clock('2026-11-20T21:00:00-05:00');c.autoRollover();
  assert.equal(c.catchUpDay('2026-11-15'),true);assert.equal(c.editableDay(),true,'the caught-up day takes input');
  c.returnToToday();
  assert.equal(c.catchUpDay('2026-11-10'),false);assert.match(c.lastToast,/last 7/);
});

test('P1 BTH hours reach the week, typed or from finished tasks',()=>{
  const c=app(hub([{id:'aaa',title:'Film',status:'open',estimateMin:90}]));
  const m=c.TW.minimums.find(x=>x.src==='tyweek:bth');assert.ok(m,'the BTH deep work minimum exists');
  c.hubDone('aaa');assert.equal(c.twRead(0).hours[0][m.id],1.5,'90 finished minutes = 1.5 h on Monday');
  c.twBridgeIn('bthHrs','4','2026-11-16');assert.equal(c.twRead(0).hours[0][m.id],4,'a typed value wins');
});
