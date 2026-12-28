// Trial loop 14: lane E routine editor holds rows until DONE. Real page script, fake clock.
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

const routine=[
 {id:'lunch',label:'Lunch',time:'13:00'},
 {id:'wake',label:'Wake',time:'08:00'},
 {id:'work',label:'Work',time:'10:00'},
 {id:'gym',label:'Gym',time:'17:00'},
 {id:'dinner',label:'Dinner',time:'19:00'},
 {id:'walk',label:'Walk',time:'20:00'},
 {id:'read',label:'Reading',time:'22:00',days:[0,1,2,3,4,5,6]},
 {id:'sleep',label:'Lights out',time:'23:00'}
];
function rows(c){
 return c.renderScheduleHtml().split('<div class="sched-edit"').slice(1).map(h=>({
  idx:Number(h.match(/data-sched-index="(\d+)"/)[1]),
  name:h.match(/aria-label="Item name"[^>]*value="([^"]*)"/)[1],html:h
 }));
}
const order=c=>rows(c).map(r=>r.idx);
function editor(items=routine){
 const c=app({bth_schedule:items,bth_schedule_mine:true});
 c.schedRerender=()=>{c.editorHtml=c.renderScheduleHtml();};
 c.schedSetEditing(true);return c;
}
function tap(c,row,pattern){const handler=row.html.match(pattern)[1];vm.runInContext(handler,c);}
function ownHandlers(c){
 for(const row of rows(c)){
  assert.equal(row.name,c.getSchedule()[row.idx].label);
  for(const fn of ['schedRename','schedRemove','updateSchedTime','schedWeekOnly','schedToggleDay'])
   assert.match(row.html,new RegExp(fn+'\\('+row.idx+'(?:,|\\))'));
  assert.match(row.html,new RegExp('data-sidx="'+row.idx+'"'));
 }
}

test('V110 repeated Saturday taps after moving Lights out hit Lights out, never Reading',()=>{
 const c=editor(),before=order(c),reading=JSON.stringify(c.getSchedule()[6].days);
 const last=rows(c).at(-1);c.updateSchedTime(last.idx,'07:00');
 tap(c,rows(c).at(-1),/onclick="(schedToggleDay\(\d+,6\))"/);
 assert.equal(c.schedOnClockDay(c.getSchedule()[last.idx],6),false);
 tap(c,rows(c).at(-1),/onclick="(schedToggleDay\(\d+,6\))"/);
 assert.equal(c.schedOnClockDay(c.getSchedule()[last.idx],6),true);
 assert.equal(JSON.stringify(c.getSchedule()[6].days),reading);
 assert.deepEqual(order(c),before);ownHandlers(c);
});

test('V111 rename, THIS WEEK ONLY and a second time change preserve editor positions',()=>{
 const c=editor(),before=order(c),idx=rows(c).at(-1).idx;c.updateSchedTime(idx,'08:01');
 c.schedRename(idx,'Bed');c.schedRerender();assert.deepEqual(order(c),before);ownHandlers(c);
 tap(c,rows(c).at(-1),/onclick="(schedWeekOnly\(\d+\))"/);
 assert.ok(c.getSchedule()[idx].until);assert.deepEqual(order(c),before);
 c.updateSchedTime(idx,'09:00');assert.deepEqual(order(c),before);ownHandlers(c);
});

test('V112 ADD stays at bottom and removal plus renderToday preserves remaining positions',()=>{
 const c=editor(),before=order(c);c.schedAdd();
 assert.deepEqual(order(c),[...before,8]);
 c.updateSchedTime(8,'07:00');assert.deepEqual(order(c),[...before,8]);
 c.renderToday=()=>{c.fullToday=c.originalToday();};
 tap(c,rows(c)[2],/onclick="(schedRemove\(\d+\))"/);
 assert.match(c.fullToday,/sched-edit/);
 assert.deepEqual(order(c),[...before,8].filter(i=>i!==0).map(i=>i>0?i-1:i));
 ownHandlers(c);
});

test('V113 DONE restores time order and reopening freezes a fresh order without saving view state',()=>{
 // Round 30 (change C1): Lights out at 08:01 is after the 06:00 day end, so DONE asks to move it. This test is about
 // order, so it answers no and the day end stays 06:00.
 const c=editor(),before=order(c);c.confirm=()=>false;c.updateSchedTime(7,'08:01');
 assert.deepEqual(order(c),before);
 const saved=c.localStorage.getItem('bth_schedule');c.schedSetEditing(false);
 assert.equal(c.localStorage.getItem('bth_schedule'),saved);
 const readOnly=[...c.renderScheduleHtml().matchAll(/data-sidx="(\d+)"/g)].map(m=>Number(m[1]));
 assert.deepEqual(readOnly,[1,7,2,0,3,4,5,6]);
 c.schedSetEditing(true);assert.deepEqual(order(c),readOnly);
 c.updateSchedTime(7,'23:30');assert.deepEqual(order(c),readOnly);ownHandlers(c);
});

test('V114 legacy duplicate labels survive fresh objects, rename, removal and a full Today render',()=>{
 const items=routine.map(({id,...item})=>({...item,label:'Same'})),c=editor(items),before=order(c);
 assert.notEqual(c.getSchedule()[0],c.getSchedule()[0]);
 c.updateSchedTime(7,'08:01');c.schedRename(7,'Same again');
 assert.deepEqual(order(c),before);ownHandlers(c);
 c.schedRemove(1);c.originalToday();
 assert.deepEqual(order(c),before.filter(i=>i!==1).map(i=>i>1?i-1:i));ownHandlers(c);
 assert.ok(c.getSchedule().every(i=>!('id' in i)));
});

test('V115 editor explains held rows and DONE time ordering',()=>{
 const c=editor(),h=c.renderScheduleHtml();
 assert.match(h,/Rows hold their place while you edit\. DONE puts them in time order\./);
 assert.doesNotMatch(h,/The list runs in time order from when your operator day starts\./);
});

