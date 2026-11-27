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

test('V196 L1 six scattered unanswered days use one date and keep all four buttons; two days keep the old text',()=>{
  const c=app({},'2026-11-12T21:00:00-05:00'),gaps=['2026-11-13','2026-11-15','2026-11-17','2026-11-19','2026-11-24','2026-11-25'];
  for(let d=1;d<=12;d++)c.setLog('2026-11-'+String(d).padStart(2,'0'),{...FULL});
  for(let d=14;d<=26;d++){
    const day='2026-11-'+String(d).padStart(2,'0');if(gaps.includes(day))continue;
    go(c,day);if(d<26)c.setLog(c.OPERATOR_STATE.activeDayId,{...FULL});
  }
  const h=c.welcomeBackHtml(),copy=text(h.match(/<div class="input-sub"[^>]*>([\s\S]*?)<\/div>/)[1]);
  assert.deepEqual(Object.keys(plain(c.gapPending())).sort(),gaps);
  assert.equal(copy,'6 days not logged since Friday, Nov 13. Were they days off? Days off skip grades and streaks. Only the last 7 days can still be logged.');
  for(const day of gaps.slice(1))assert.ok(!copy.includes(c.formatDate(c.operatorDate(day))),day);
  assert.doesNotMatch(h,/before this time away/);
  assert.deepEqual([...h.matchAll(/<button[^>]*onclick="([^"]*)"[^>]*>(.*?)<\/button>/g)].map(m=>[m[1],text(m[2])]),[
    ['gapOff()','YES, ALL 6 DAYS OFF'],['gapOff(1)','ONLY THE 2 DAYS AWAY'],["catchUpDay('2026-11-19')",'LOG THEM · THU FIRST'],["dismissGap('2026-11-25')",'NO, MISSED']
  ]);
  const d=app({},'2026-11-12T21:00:00-05:00');d.setLog(d.OPERATOR_STATE.activeDayId,{...FULL});go(d,'2026-11-15');
  assert.match(text(d.welcomeBackHtml()),/^NOT LOGGED Friday, Nov 13 – Saturday, Nov 14 \(2 days\)\. Were they days off\? Days off skip grades and streaks\. YES, DAYS OFF LOG THEM · FRI FIRST NO, MISSED$/);
});

test('V197 L2 night-worker bedtime hint offers one cutoff fix, with wake-up taking priority',()=>{
  const sched=[{id:'wake',label:'Wake up',time:'15:00'},{id:'sleep',label:'Lights out',time:'08:00'}],c=app({bth_schedule:sched});
  let h=c.schedEarlyHint(c.getSchedule());
  assert.match(h,/id="sched-early"/);
  assert.equal(text(h),'Lights out (08:00) is after your day ends at 06:00, so it lists first. END MY DAY AT 09:00');
  assert.equal((h.match(/END MY DAY AT/g)||[]).length,1);assert.match(h,/onclick="setOpCutoff\('09:00'\)"/);
  vm.runInContext(h.match(/onclick="([^"]+)"/)[1],c);assert.equal(c.cutoffTime(),'09:00');assert.equal(c.schedEarlyHint(c.getSchedule()),'');
  const w=app({bth_schedule:[{...sched[0],time:'04:30'},sched[1]]});h=w.schedEarlyHint(w.getSchedule());
  assert.match(text(h),/Your day ends at 06:00, after Wake up \(04:30\)/);assert.doesNotMatch(h,/Lights out/);assert.equal((h.match(/END MY DAY AT/g)||[]).length,1);
  const early=app({bth_schedule:[sched[0],{...sched[1],time:'05:00'}]});assert.equal(early.schedEarlyHint(early.getSchedule()),'');
  const sample=app();assert.equal(sample.schedEarlyHint(sample.getSchedule()),'');
  for(const time of ['06:00','12:00','23:00'])assert.equal(c.schedEarlyHint([{...sched[1],time}]),'');
  const other=app({bth_schedule:[sched[0],{id:'food',label:'Breakfast',time:'08:00'}]});assert.equal(other.schedEarlyHint(other.getSchedule()),'','only a bedtime row gets the hint');
  const latest=app({bth_schedule:[sched[0],sched[1],{id:'bed',label:'Bedtime',time:'09:30'}]});
  assert.equal(text(latest.schedEarlyHint(latest.getSchedule())),'Bedtime (09:30) is after your day ends at 06:00, so it lists first. END MY DAY AT 10:30');
});

test('V198 L3 streaks and each logged-today input occupy a full flex row',()=>{
  assert.match(html,/#today-streaks,#tab-today \.amber-logged > \.input-row\{flex:0 0 100%;width:100%;min-width:0;\}/);
  const c=app({bth_schedule:[{id:'read',label:'Reading',time:'20:00'},{id:'work',label:'Work',time:'22:00'},{id:'gym',label:'Gym',time:'17:00'}]});
  c.activeLogKey=c.OPERATOR_STATE.activeDayId;
  const card=c.originalToday().split('<div class="card amber-logged">')[1].split('<div class="card"')[0];
  assert.match(card,/id="today-streaks"/);
  for(const key of ['reading','working','gym']){
    const rows=(card.match(/<div[^>]+role="button"[^>]*>/g)||[]).filter(tag=>tag.includes("toggleField('"+key+"')"));
    assert.equal(rows.length,1);assert.match(rows[0],/class="input-row"/);assert.match(rows[0],/display:flex;justify-content:space-between;/);
  }
});
