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


test('V311 the week review names the late pile its grade leaves out (round 26 heavy C3)',()=>{
  const at='2026-11-19T21:00:00-05:00';
  const task=(id,days,extra={})=>{const d=new Date('2026-11-19T12:00:00-05:00');d.setDate(d.getDate()-days);return {id,title:'BTH work '+id,date:d.toISOString().slice(0,10),status:'open',source:'app',importance:'normal',...extra};};
  const graded=tasks=>{const c=app(hub(tasks),at);for(const k of ['2026-11-16','2026-11-17','2026-11-18']){const d=c.ensureOperatorDay(k);d.submitted=true;c.setLog(d.id,{sleep:'8',energy:'7',water:'8',working:true,posted:true,filmed:true,edited:true,engaged:true,planned:true,recovery:true,gym:true});}return c;};
  const line=h=>h.match(/<div class="input-sub" id="review-list-late"[^>]*>(.*?)<\/div>/)?.[1];
  const grade=h=>({letter:h.match(/class="grade-letter"[^>]*>(.*?)<\/div>/)[1],avg:Number(h.match(/class="grade-score">(\d+)\/100/)[1])});
  const tasks=Array.from({length:12},(_,i)=>task('old'+i,i<5?21+i:8+i));
  tasks.push(task('fresh1',0),task('fresh2',-1),task('money',30,{importance:'money'}),task('personal',30,{title:'Dentist appointment'}));
  const c=graded(tasks),h=c.renderWeekReview(),empty=graded([]).renderWeekReview();
  assert.equal(c.rankView().old.length,12);
  assert.equal(c.rankView().oldBehind.length,8);
  assert.equal(line(h),'This grade is your habits, not your list. 12 tasks are more than a week late, 5 of them 3+ weeks. 8 wait under OLD on Today.');
  assert.equal(grade(h).letter,grade(empty).letter);assert.equal(grade(h).avg,grade(empty).avg);
  assert.match(h,/id="review-list-late" style="margin-top:6px;line-height:1.5;"/);
  assert.ok(h.indexOf('review-list-late')>h.indexOf('class="grade-score"'));assert.ok(h.indexOf('review-list-late')<h.indexOf('class="grade-breakdown"'));
  const bounds=graded([task('six',6),task('seven',7),task('twenty',20),task('twentyone',21)]),old=bounds.rankView().old;
  assert.equal(old.length,2);assert.equal(old.some(t=>t.id==='six'),false);assert.equal(old.some(t=>t.id==='seven'),false,'rankView keeps exactly 7 days late out of OLD; preserve its existing boundary');
  assert.equal(line(bounds.renderWeekReview()),'This grade is your habits, not your list. 2 tasks are more than a week late, 1 of them 3+ weeks. 1 waits under OLD on Today.');
  const one=graded([task('one',8)]);
  assert.equal(one.rankView().oldBehind.length,0);
  assert.equal(line(one.renderWeekReview()),'This grade is your habits, not your list. 1 task is more than a week late. It is on your list on Today.');
  // every old task is 3+ weeks late: one number, and all of them wait under OLD
  const allDead=graded([task('d1',21),task('d2',40),task('d3',300),task('new',0)]);assert.equal(allDead.rankView().oldBehind.length,3);
  assert.equal(line(allDead.renderWeekReview()),'This grade is your habits, not your list. 3 tasks are 3+ weeks late. They are under OLD on Today.');
  const oneDead=graded([task('d1',21),task('new',0)]);
  assert.equal(line(oneDead.renderWeekReview()),'This grade is your habits, not your list. 1 task is 3+ weeks late. It is under OLD on Today.');
  // old work that all sits on the first screen: nothing is said to be under OLD
  const few=graded([task('a',8),task('b',9),task('new',0)]);assert.equal(few.rankView().oldBehind.length,0);
  assert.equal(line(few.renderWeekReview()),'This grade is your habits, not your list. 2 tasks are more than a week late. They are on your list on Today.');
  assert.doesNotMatch(empty,/review-list-late/);assert.doesNotMatch(graded([task('six',6),task('new',0)]).renderWeekReview(),/review-list-late/);
  const noGrade=app(hub(tasks),at);const ng=noGrade.renderWeekReview();assert.match(ng,/No grade yet/);
  assert.equal(line(ng),'Your list: 12 tasks are more than a week late, 5 of them 3+ weeks. 8 wait under OLD on Today.');
  const day=noGrade.ensureOperatorDay('2026-11-18');day.submitted=true;noGrade.setLog(day.id,{sleep:'8'});
  assert.equal(line(noGrade.renderWeekReview()),line(ng));
  c.reviewOffset=-1;assert.doesNotMatch(c.renderWeekReview(),/review-list-late/);
  noGrade.reviewOffset=-1;assert.doesNotMatch(noGrade.renderWeekReview(),/review-list-late/);
});
