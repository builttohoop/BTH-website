// Trial loop 42: a typed time that is taken or runs past the block is drawn outside the block (round 27 heavy C1). Real page script, fake clock.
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


const DAY='2026-12-04', NOW=DAY+'T17:00:00-05:00';
const iso=time=>DAY+'T'+time+':00-05:00';
const block={id:'deep',title:'BTH deep work',kind:'block',date:DAY,start:iso('15:00'),end:iso('18:00')};
const task=(id,start,end,extra={})=>({id,title:'BTH '+id,date:DAY,status:'open',source:'app',importance:'normal',estimateMin:30,when:{start:iso(start),end:end?iso(end):''},...extra});
const seed=tasks=>({...hub(tasks),bth_cal_cache_v1:{events:[block],pulledAt:NOW}});
const ids=tasks=>tasks.map(t=>t.id).join(',');

test('V330 refused typed time stays outside the full block, NOW and day count stay honest',()=>{
  const tasks=['15:00','15:30','16:00','16:30','16:45','17:15'].map((s,i)=>task('placed-'+i,s,null,{blockEventId:'deep'}));
  tasks.unshift(task('call','17:00',null,{title:'Call the editor'}));
  const c=app(seed(tasks),NOW),before=JSON.stringify(c.hubLoad().tasks),ag=c.dayAgenda(DAY,c.calCache().events,c.hubLoad().tasks);
  assert.equal(ag.blocks[0].tasks.length,6);assert.equal(ids(ag.loose),'call');assert.equal(ag.clash.call,'taken');
  const h=c.ckDayHtml(DAY,c.hubLoad().tasks),parts=h.split('Outside a block');
  assert.match(text(parts[0]),/6 tasks · 180 of 180 min/);assert.doesNotMatch(parts[0],/Call the editor/);
  assert.match(text(parts[1]),/5:00 PM · TIME TAKEN Call the editor/);assert.doesNotMatch(c.ckNowHtml(),/Call the editor/);
  assert.match(c.ckNowHtml(),/BTH placed-4/);assert.match(text(c.ckWeekHtml(c.hubLoad().tasks)),/7 tasks/);
  assert.match(c.originalToday(),/Call the editor/,'running list retains the task');
  c.reminderTick();assert.match(c.lastToast,/Call the editor/,'reminder uses the typed time');
  c.downloadICS();assert.match(c.download.body,/SUMMARY:Call the editor/);assert.match(c.download.body.split('UID:bth-schedule-task-call@built-to-hoop.com')[1].split('END:VEVENT')[0],/DTSTART:20261204T220000Z/);
  assert.equal(JSON.stringify(c.hubLoad().tasks),before,'agenda and renders do not mutate tasks');
});

test('V331 unplaced tasks fit beside placed tasks and done tasks never occupy a slot',()=>{
  {
    const c=app(seed([task('fit','15:30','16:00'),task('placed','15:00','15:30',{blockEventId:'deep'})]),NOW);
    const ag=c.dayAgenda(DAY,c.calCache().events,c.hubLoad().tasks);
    assert.equal(ids(ag.blocks[0].tasks),'placed,fit');assert.equal(ag.loose.length,0);assert.equal(Object.keys(ag.clash).length,0);
    assert.match(text(c.ckDayHtml(DAY,c.hubLoad().tasks)),/2 tasks · 60 of 180 min/);
  }
  {
    const c=app(seed([task('fit','15:30',null),task('done','15:30','16:00',{blockEventId:'deep',status:'done'})]),NOW);
    const ag=c.dayAgenda(DAY,c.calCache().events,c.hubLoad().tasks);
    assert.equal(ag.blocks[0].tasks.length,2);assert.equal(ag.loose.length,0);
    assert.match(text(c.ckDayHtml(DAY,c.hubLoad().tasks)),/1 task · 30 of 180 min/);
  }
  {
    const c=app(seed([task('done','15:30',null,{status:'done'}),task('fit','15:30',null)]),NOW);
    assert.equal(c.dayAgenda(DAY,c.calCache().events,c.hubLoad().tasks).blocks[0].tasks.length,2);
  }
});

test('V332 inferred placement is deterministic and distinguishes occupied time from block end',()=>{
  {
    const c=app(seed([task('z','16:00',null),task('a','16:00',null),task('late','17:45',null)]),NOW);
    const ag=c.dayAgenda(DAY,c.calCache().events,c.hubLoad().tasks);
    assert.equal(ids(ag.blocks[0].tasks),'a');assert.equal(ids(ag.loose),'z,late');assert.equal(ag.clash.z,'taken');assert.equal(ag.clash.late,'full');
    const h=text(c.ckDayHtml(DAY,c.hubLoad().tasks).split('Outside a block')[1]);
    assert.match(h,/4:00 PM · TIME TAKEN BTH z/);assert.match(h,/5:45 PM · PAST BLOCK END BTH late/);
  }
  {
    const c=app(seed([task('later','16:15',null),task('earlier','16:00','16:00'),task('edge','17:30','18:00')]),NOW);
    const ag=c.dayAgenda(DAY,c.calCache().events,c.hubLoad().tasks);
    assert.equal(ids(ag.blocks[0].tasks),'earlier,edge');assert.equal(ag.clash.later,'taken','invalid end falls back to estimate');
  }
  {
    const c=app(seed([task('long','17:30','17:00',{estimateMin:45})]),NOW);
    assert.equal(c.dayAgenda(DAY,c.calCache().events,c.hubLoad().tasks).clash.long,'full');
  }
});

test('V333 server overlaps remain visible and personal timed tasks keep their calendar section',()=>{
  const c=app(seed([task('server-b','16:00','16:30',{blockEventId:'deep'}),task('personal','16:00','16:30',{title:'Dentist appointment'}),task('server-a','16:00','16:30',{blockEventId:'deep'}),task('personal-linked','16:00','16:30',{title:'Pick up the kids',blockEventId:'deep'})]),NOW);
  const ag=c.dayAgenda(DAY,c.calCache().events,c.hubLoad().tasks);
  assert.equal(ids(ag.blocks[0].tasks),'server-b,server-a');assert.equal(ag.loose.length,2);assert.equal(Object.keys(ag.clash).length,0);
  const h=c.ckDayHtml(DAY,c.hubLoad().tasks),parts=h.split('Also on your calendar');
  assert.match(text(parts[0]),/2 tasks · 60 of 180 min/);assert.doesNotMatch(parts[0],/Dentist appointment|Pick up the kids/);
  assert.match(parts[1],/Dentist appointment/);assert.match(parts[1],/Pick up the kids/);
  assert.match(c.ckNowHtml(),/BTH server-a/);assert.match(c.ckNowHtml(),/BTH server-b/);assert.doesNotMatch(c.ckNowHtml(),/Dentist appointment|Pick up the kids/);
});

test('V334 a finished task is never pushed out of its block, and the task saved first holds a shared time (round 27 heavy C1, review)',()=>{
  {
    // The finished task sorts after the open one (same start, later id). It still stays in the block, with no tag.
    const c=app(seed([task('a-open','16:00',null),task('z-done','16:00',null,{status:'done',title:'Sent the invoice'})]),NOW);
    const ag=c.dayAgenda(DAY,c.calCache().events,c.hubLoad().tasks);
    assert.equal(ids(ag.blocks[0].tasks),'a-open,z-done');assert.equal(ag.loose.length,0);assert.equal(Object.keys(ag.clash).length,0);
    const h=c.ckDayHtml(DAY,c.hubLoad().tasks);assert.doesNotMatch(h,/TIME TAKEN|PAST BLOCK END|Outside a block/);
    assert.match(text(h),/1 task · 30 of 180 min/);
  }
  {
    // A finished task whose time ran past the block end stays in the block too.
    const c=app(seed([task('late-done','17:45',null,{status:'done'})]),NOW),ag=c.dayAgenda(DAY,c.calCache().events,c.hubLoad().tasks);
    assert.equal(ids(ag.blocks[0].tasks),'late-done');assert.equal(Object.keys(ag.clash).length,0);
    // Control: the same task still open is outside, tagged BLOCK FULL.
    const d=app(seed([task('late-open','17:45',null)]),NOW);assert.equal(d.dayAgenda(DAY,d.calCache().events,d.hubLoad().tasks).clash['late-open'],'full');
  }
  {
    // Same typed time, neither placed: the one saved first is in the block, whatever its id.
    const c=app(seed([task('a-second','16:00',null,{addedAt:'2026-12-03T12:00:00.000Z'}),task('z-first','16:00',null,{addedAt:'2026-12-01T12:00:00.000Z'})]),NOW);
    const ag=c.dayAgenda(DAY,c.calCache().events,c.hubLoad().tasks);
    assert.equal(ids(ag.blocks[0].tasks),'z-first');assert.equal(ids(ag.loose),'a-second');assert.equal(ag.clash['a-second'],'taken');
    // An earlier start still goes first, even when it was saved later.
    const d=app(seed([task('early','15:45',null,{addedAt:'2026-12-03T12:00:00.000Z'}),task('later','16:00',null,{addedAt:'2026-12-01T12:00:00.000Z'})]),NOW);
    const dg=d.dayAgenda(DAY,d.calCache().events,d.hubLoad().tasks);assert.equal(ids(dg.blocks[0].tasks),'early');assert.equal(dg.clash.later,'taken');
  }
});

test('V335 edges of a typed time: back to back fits, a long placed task holds its whole time, and a start at the block end is not in the block',()=>{
  {
    // He ends exactly when the placed task starts: that time is free.
    const c=app(seed([task('before','15:30',null),task('placed','16:00','16:30',{blockEventId:'deep'})]),NOW),ag=c.dayAgenda(DAY,c.calCache().events,c.hubLoad().tasks);
    assert.equal(ids(ag.blocks[0].tasks),'before,placed');assert.equal(Object.keys(ag.clash).length,0);
  }
  {
    // A placed task that runs an hour holds the whole hour, whatever its estimate says.
    const c=app(seed([task('mid','15:30',null),task('long','15:00','16:00',{blockEventId:'deep',estimateMin:30})]),NOW),ag=c.dayAgenda(DAY,c.calCache().events,c.hubLoad().tasks);
    assert.equal(ids(ag.blocks[0].tasks),'long');assert.equal(ag.clash.mid,'taken');
  }
  {
    // A time at the block end is after the block: outside, with its plain time and no reason.
    const c=app(seed([task('after','18:00',null,{title:'Call the editor'})]),NOW),ag=c.dayAgenda(DAY,c.calCache().events,c.hubLoad().tasks);
    assert.equal(ag.blocks[0].tasks.length,0);assert.equal(ids(ag.loose),'after');assert.equal(Object.keys(ag.clash).length,0);
    const h=text(c.ckDayHtml(DAY,c.hubLoad().tasks).split('Outside a block')[1]);
    assert.match(h,/^\s*6:00 PM Call the editor/);assert.doesNotMatch(h,/TIME TAKEN|PAST BLOCK END/);
  }
});
