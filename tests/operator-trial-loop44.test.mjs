// Trial loop 44: round 27 minors, heavy C6 (gym points line) and breaks C2 (late money task).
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



// Round 27 (heavy C6, minor): he logged only the rest days of a week whose gym days are Mon, Wed and Fri. One review
// card said "3 gym days with no session" and, under it, "Gym —/20 (no gym days)". The points line now counts a gym
// day with no session: it scores 0 of 20 there and is in the "N of M trained" count.
const REST44={habitsV:2,habits:{bthBlock:true},posted:true,reading:true,sleep:'7',energy:'6'};
function gymWeek(log,monday){
  const c=app({},'2027-05-15T21:00:00-04:00');
  for(let d=new c.Date('2027-02-01T12:00:00');c.dateKey(d)<'2027-05-15';d.setDate(d.getDate()+1)){const k=c.dateKey(d),day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,k==='2027-05-03'&&monday?plain(monday):[1,3,5].includes(d.getDay())?plain(log.gymDay||{}):plain(log.rest));}
  go(c,'2027-05-15');c.reviewOffset=-1;return text(c.renderWeekReview());
}
const points=w=>w.match(/Avg points per logged day: (.*?) THAT WEEK/)[1];
test('V339 heavy C6 the gym points line counts the gym days he never opened',()=>{
  const w=gymWeek({rest:REST44});
  assert.match(w,/May 3 – May 9/);
  assert.match(w,/· 3 gym days with no session/);
  assert.match(points(w),/Gym 0\/20 on gym days \(0 of 3 trained\)/);
  assert.doesNotMatch(w,/no gym days|Gym —\/20/);
  // he trained Monday and left Wed and Fri blank: a session within six days holds an unopened gym day (round 21),
  // so those two are not graded, and the points line counts only the day he trained. Nothing is added. Round 32
  // (heavy C1): Wed and Fri are planned gym days he left blank, not his usual skips, so the review names them so.
  const one=gymWeek({rest:REST44},{...REST44,gym:true});
  assert.doesNotMatch(one,/gym days? with no session/);
  assert.match(one,/· 2 gym days left blank, held, not graded/);assert.doesNotMatch(one,/usual skips?, not graded/);
  assert.match(points(one),/Gym 20\/20 on gym days \(1 of 1 trained\)/);
  // he logged Monday without training and never opened Wed or Fri: the logged day's 10 is averaged over all three
  const mix=gymWeek({rest:REST44},REST44);
  assert.match(mix,/· 2 gym days with no session/);
  assert.match(points(mix),/Gym 3\/20 on gym days \(0 of 3 trained\)/);
  // control: every gym day logged and trained, nothing missed: the line is as it was
  const all=gymWeek({rest:REST44,gymDay:{...REST44,gym:true}});
  assert.doesNotMatch(all,/gym days? with no session/);
  assert.match(points(all),/Gym 20\/20 on gym days \(3 of 3 trained\)/);
  // control: gym days logged but not trained were already counted (10 of 20 each, the logged-day rule); not counted twice
  const none=gymWeek({rest:REST44,gymDay:REST44});
  assert.doesNotMatch(none,/gym days? with no session/);
  assert.match(points(none),/Gym 10\/20 on gym days \(0 of 3 trained\)/);
});

// Round 27 (breaks C2, minor): "Pay the editor invoice $300" sat 9 days late beside "Call the editor". Today showed
// both as late, but the money row said only LATE with no day count, and the week review said "1 task is more than a
// week late". A late money task now says how late it is and is counted in the review line.
const AT44='2026-11-19T21:00:00-05:00';
const late44=(id,days,extra={})=>{const d=new Date('2026-11-19T12:00:00-05:00');d.setDate(d.getDate()-days);return {id,title:'BTH work '+id,date:d.toISOString().slice(0,10),status:'open',source:'app',importance:'normal',...extra};};
test('V340 breaks C2 a money task more than a week late says how many days',()=>{
  const c=app(hub([late44('bill',9,{importance:'money'}),late44('call',9),late44('week',7,{importance:'money'}),late44('fresh',1,{importance:'money'}),late44('due',0,{importance:'money'}),late44('paid',9,{importance:'money',status:'done'})]),AT44);
  const tags=id=>text(c.rankTagsHtml(c.hubFind(id)));
  assert.match(tags('bill'),/MONEY/);assert.match(tags('bill'),/LATE · 9 DAYS/);
  assert.match(tags('call'),/LATE · 9 DAYS/,'an ordinary task is as it was');
  assert.match(tags('week'),/LATE/);assert.doesNotMatch(tags('week'),/DAYS/,'exactly a week late: LATE, no count yet, like an ordinary task');
  assert.match(tags('fresh'),/LATE/);assert.doesNotMatch(tags('fresh'),/DAYS/);
  assert.doesNotMatch(tags('due'),/LATE/);
  assert.doesNotMatch(tags('paid'),/LATE/,'a paid bill is not late');
  assert.equal(c.rankOldBy(c.hubFind('bill'),c.ckToday()),0,'a money task still never goes under OLD');
  assert.equal(c.rankView().old.some(t=>t.id==='bill'),false);
});
test('V341 breaks C2 the week review counts a late money task with the others',()=>{
  const line=h=>h.match(/<div class="input-sub" id="review-list-late"[^>]*>(.*?)<\/div>/)?.[1];
  const c=app(hub([late44('bill',9,{importance:'money'}),late44('call',9)]),AT44);
  assert.equal(line(c.renderWeekReview()),'Your list: 2 tasks are more than a week late. They are on your list on Today.');
  const only=app(hub([late44('bill',30,{importance:'money'})]),AT44);
  assert.equal(line(only.renderWeekReview()),'Your list: 1 task is 3+ weeks late. It is on your list on Today.');
  // controls: a money task a week late or less, a paid one, and a personal one add nothing
  const ctl=app(hub([late44('week',7,{importance:'money'}),late44('paid',30,{importance:'money',status:'done'}),late44('own',30,{title:'Dentist appointment'})]),AT44);
  assert.doesNotMatch(ctl.renderWeekReview(),/review-list-late/);
});
