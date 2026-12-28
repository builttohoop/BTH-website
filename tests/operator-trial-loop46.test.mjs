// Trial loop 46: Codex review of the round 27 fixes, the wrong twin moved and pinned, and MARK OFF with only To.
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



// Codex review of the round 27 fixes (lane AF), finding 2: two open tasks share a title, one on Tuesday and one on
// Thursday. "urgent thu: fix the checkout link" moved Tuesday's task to Thursday and pinned it. Thursday's own task
// stayed unpinned: two Thursday twins, and Tuesday's work gone. The task already on the day he typed is the one.
const AT46='2026-12-07T21:00:00-05:00',TITLE46='Fix the checkout link';
const mk46=(id,date,extra={})=>({id,title:TITLE46,date,status:'open',source:'app',importance:'normal',estimateMin:30,...extra});
const two46=()=>app(hub([mk46('first','2026-12-08'),mk46('target','2026-12-10')]),AT46);
const add46=(c,line)=>{c.el('qa-input').value=line;const r=c.quickAdd();return r?plain(r):r;};
const open46=c=>c.hubLoad().tasks.filter(t=>t.status!=='done').length;
test('V345 an urgent retype with a day pins the task already on that day, not its twin on another day',()=>{
  const c=two46();
  assert.match(c.qaSummary(c.parseQuickAdd('urgent thu: fix the checkout link')),/Already on your list · goes on top for 14 days/);
  const got=add46(c,'urgent thu: fix the checkout link');
  assert.equal(got.id,'target');
  assert.equal(c.hubFind('first').date,'2026-12-08','Tuesday keeps its task');
  assert.equal(c.hubFind('target').date,'2026-12-10');
  assert.equal(c.rankPinned(c.hubFind('target'),c.Date.now()),true);
  assert.equal(c.rankPinned(c.hubFind('first'),c.Date.now()),false);
  assert.equal(open46(c),2,'no third task');
  assert.equal(c.lastToast,'Already on your list · now on top for 14 days');
  // the twin order in storage does not decide it
  const r=app(hub([mk46('target','2026-12-10'),mk46('first','2026-12-08')]),AT46);
  assert.equal(add46(r,'urgent tue: fix the checkout link').id,'first');
  assert.equal(r.rankPinned(r.hubFind('target'),r.Date.now()),false);
  // control: one task only, on another day: the urgent retype still moves it and pins it (round 27)
  const one=app(hub([mk46('first','2026-12-08')]),AT46);
  const moved=add46(one,'urgent thu: fix the checkout link');
  assert.notEqual(moved.id,'first');assert.equal(moved.date,'2026-12-10');assert.equal(one.hubFind('first').date,'2026-12-08');
  assert.equal(one.rankPinned(one.hubFind(moved.id),one.Date.now()),true);
  assert.equal(open46(one),2);
});
test('V346 a plain retype with a day leaves a twin on another day alone',()=>{
  const c=two46();
  assert.equal(add46(c,'thu: fix the checkout link'),null);
  assert.equal(c.lastToast,'Already on your list');
  assert.equal(c.hubFind('first').date,'2026-12-08');assert.equal(open46(c),2);
  // a new time on that day goes to the task on that day
  const t=two46(),got=add46(t,'thu: fix the checkout link at 5pm');
  assert.equal(got.id,'target');
  assert.equal(new Date(t.hubFind('target').when.start).getHours(),17);
  assert.equal(t.hubFind('first').date,'2026-12-08');
  assert.equal(t.hubFind('first').when&&t.hubFind('first').when.start||'','');
  assert.equal(open46(t),2);
  // the same time typed again is an exact repeat, not a move of the other one
  assert.equal(add46(t,'thu: fix the checkout link at 5pm'),null);
  assert.equal(t.hubFind('first').date,'2026-12-08');
  // controls: one task on another day still moves (round 21), and a late one retyped with no day comes to today (round 23)
  const one=app(hub([mk46('first','2026-12-08')]),AT46);
  assert.equal(add46(one,'thu: fix the checkout link').date,'2026-12-10');assert.equal(open46(one),2);assert.equal(one.hubFind('first').date,'2026-12-08');
  // a different task already on that day is not a twin: the move still happens and the other task is untouched
  const other=app(hub([mk46('first','2026-12-08'),{...mk46('else','2026-12-10'),title:'Email the leads'}]),AT46);
  assert.notEqual(add46(other,'thu: fix the checkout link').id,'first');assert.equal(other.hubFind('first').date,'2026-12-08');
  assert.equal(other.hubFind('else').title,'Email the leads');assert.equal(other.hubFind('else').date,'2026-12-10');assert.equal(open46(other),3);
  // and a new time typed for it does not land on the other task
  const timed=app(hub([mk46('first','2026-12-08'),{...mk46('else','2026-12-10'),title:'Email the leads'}]),AT46);
  assert.notEqual(add46(timed,'thu: fix the checkout link at 5pm').id,'first');assert.equal(timed.hubFind('first').date,'2026-12-08');
  assert.equal(timed.hubFind('else').when&&timed.hubFind('else').when.start||'','');assert.equal(open46(timed),3);
  // a finished one on that day is not "already there": the open one still moves to it
  const done=app(hub([mk46('first','2026-12-08'),mk46('fin','2026-12-10',{status:'done'})]),AT46);
  assert.notEqual(add46(done,'thu: fix the checkout link').id,'first');assert.equal(done.hubFind('first').date,'2026-12-08');assert.equal(done.hubFind('fin').status,'done');
  const late=app(hub([mk46('old','2026-12-01')]),AT46);
  assert.equal(add46(late,'fix the checkout link').date,late.ckToday());assert.equal(open46(late),1);
  // a late twin and one already on today: today's is the repeat, the late one is not dragged onto it
  const both=app(hub([mk46('old','2026-12-01'),mk46('now','2026-12-07')]),AT46);
  assert.equal(both.ckToday(),'2026-12-07');
  assert.equal(add46(both,'fix the checkout link'),null);
  assert.equal(both.hubFind('old').date,'2026-12-01');
});

// Finding 3: MARK OFF with a date only in To said "Pick the dates first". One date in either box marks that day.
test('V347 one date in To alone marks that one day off',()=>{
  const off=(from,to)=>{const c=app(hub([]),'2026-12-21T21:00:00-05:00');c.activeLogKey=c.OPERATOR_STATE.activeDayId;c.originalToday();c.el('off-from').value=from;c.el('off-to').value=to;c.lastToast='';const n=c.setOffRange();return {n,days:c.offPlanned().join(','),toast:c.lastToast};};
  const to=off('','2026-12-25');
  assert.equal(to.n,1);assert.equal(to.days,'2026-12-25');assert.doesNotMatch(to.toast,/Pick the dates first/);
  const from=off('2026-12-25','');
  assert.equal(from.n,1);assert.equal(from.days,'2026-12-25');
  const range=off('2026-12-26','2026-12-24');
  assert.equal(range.n,3);assert.equal(range.days,'2026-12-24,2026-12-25,2026-12-26');
  const none=off('','');
  assert.equal(none.n,0);assert.equal(none.days,'');assert.equal(none.toast,'Pick the dates first');
});
