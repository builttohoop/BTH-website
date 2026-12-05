// Trial loop 10: lane B minor/polish fixes from TR-20261126-35. Real page script, fake clock.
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
const task=(id,extra={})=>({id,title:id,status:'open',importance:'normal',fieldsAt:{},...extra});

test('V80 ICS exports dated timed open tasks with individual alarms',()=>{
 const when={start:'2026-11-17T10:00:00-05:00',end:'2026-11-17T10:45:00-05:00'};
 const c=app(hub([task('dentist',{title:'Dentist',date:'2026-11-17',when}),task('accountant',{date:'2026-11-17',when:{start:'2026-11-17T16:00:00-05:00'},estimateMin:20}),task('untimed',{date:'2026-11-17'}),task('done',{date:'2026-11-17',when,status:'done'}),task('undated',{when}),task('lastweek',{date:'2026-11-09',when:{start:'2026-11-09T10:00:00-05:00'}})]));
 c.downloadICS();const events=c.download.body.split('BEGIN:VEVENT').slice(1),e=events.find(e=>e.includes('SUMMARY:Dentist'));
 assert.ok(e,'dated dentist must be exported');assert.match(e,/DTSTART:20261117T150000Z/);assert.match(e,/DTEND:20261117T154500Z/);assert.match(e,/BEGIN:VALARM[\s\S]*TRIGGER:PT0M/);assert.doesNotMatch(e,/RRULE/);
 const a=events.find(e=>e.includes('SUMMARY:accountant'));assert.ok(a);assert.match(a,/DTEND:20261117T212000Z/);
 for(const title of ['untimed','done','undated','lastweek'])assert.ok(!events.some(e=>e.includes('SUMMARY:'+title+'\r\n')),title);
 const uid=e.match(/UID:(.+)/)[1];c.downloadICS();assert.ok(c.download.body.includes('UID:'+uid),'stable UID');
});

test('V81 personal timed tasks inside BTH windows stay with other calendar items',()=>{
 const c=app(),date='2026-11-16',block={id:'b',title:'BTH deep work',start:date+'T16:00:00-05:00',end:date+'T19:00:00-05:00'};
 const tasks=[task('film',{date,when:{start:date+'T16:00:00-05:00'},estimateMin:30}),task('soccer',{title:'Kid soccer practice',date,when:{start:date+'T17:00:00-05:00'},estimateMin:30})];
 c.calCache=()=>({events:[block]});c.cockpitOpenBlock='b';const h=text(c.ckDayHtml(date,tasks));
 assert.match(h,/1 task · 30 of 180 min/);assert.ok(h.includes('Also on your calendar')&&h.indexOf('Kid soccer practice')>h.indexOf('Also on your calendar'),h);assert.equal((h.match(/Kid soccer practice/g)||[]).length,1);
 tasks[1].blockEventId='b';const linked=text(c.ckDayHtml(date,tasks));assert.match(linked,/1 task · 30 of 180 min/);assert.ok(linked.indexOf('Kid soccer practice')>linked.indexOf('Also on your calendar'));
});

test('V82 header and habits card share the due-today count',()=>{
 const c=app();c.activeLogKey=c.OPERATOR_STATE.activeDayId;
 for(const log of [{habitsV:2,habits:{bthBlock:true},gymDay:false,postDay:false},{habitsV:2,habits:{bthBlock:true},gymDay:true,postDay:false},{habitsV:2,habits:{bthBlock:true},gym:true,posted:true,gymDay:false,postDay:false}]){
 c.setLog(c.activeLogKey,log);vm.runInContext('('+source.match(/function renderMicroSummary\(\)\{[^\n]+/)[0]+')()',c);
 const count=text(c.habitsHtml(log)).match(/HABITS · (\d+\/\d+)/)[1];assert.equal(c.el('today-micro').textContent,count+' habits');
 }
});

test('V83 duplicate preview matches add refusal and allows distinct dates and done titles',()=>{
 const c=app(hub([task('copy',{title:'Draft sales page copy'}),task('dated',{title:'Film the drill',date:'2026-11-17'}),task('done',{title:'Read notes',status:'done'})]));
 c.qaPreview('draft sales page copy');assert.equal(c.el('qa-preview').textContent,'Already on your list');c.el('qa-input').value='draft sales page copy';assert.equal(c.quickAdd(),null);assert.equal(c.lastToast,'Already on your list');
 assert.equal(c.qaSummary(c.parseQuickAdd('Tue: film the drill')),'Already on your list');assert.match(c.qaSummary(c.parseQuickAdd('Wed: film the drill')),/Wed, Nov 18.*Tue, Nov 17 is still on your list/);assert.doesNotMatch(c.qaSummary(c.parseQuickAdd('read notes')),/Already on your list/);
});

test('V84 unanswered labels distinguish all pending days from days holding streaks',()=>{
 const c=app();c.gapPending=()=>({'2026-10-01':1,'2026-11-15':1});c.streakHold=()=>({'2026-11-15':1});c.lapseShown=()=>[];c.welcomeBackHtml=()=>'';c.todayHoldHtml=()=>'';c.streakIfMissedText=()=>'BTH 2 if they count as missed';c.awayGap=()=>[];
 assert.match(text(c.gapBannerHtml()),/2 days not answered/);assert.match(c.todayHoldText({}),/1 unanswered day still holding streaks/);
});