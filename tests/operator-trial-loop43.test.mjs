// Trial loop 43: days off ahead are on the Off card in plain sight (round 27 heavy C2). Real page script, fake clock.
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



const START='2026-12-21';
// The Off card as drawn on Today.
const card=c=>{const h=c.originalToday(),i=h.indexOf('<div class="card" id="off-card"');assert.ok(i>=0,'the Off card is on Today');return h.slice(i,h.indexOf('</details>',i)+10);};
const fresh=()=>{const c=app(hub([]),START+'T21:00:00-05:00');c.activeLogKey=c.OPERATOR_STATE.activeDayId;return c;};

test('V336 days off ahead are on the Off card in plain sight, not inside the fold (round 27 heavy C2)',()=>{
  const c=fresh(),h=card(c),fold=h.indexOf('<details class="off-range"');
  assert.ok(fold>0,'the fold is still there for a missed day');
  // The card has a name, and the switch says which day it turns off.
  assert.match(h,/^<div class="card" id="off-card"><div class="card-title">Days off<\/div><label><input type="checkbox" data-keep onchange="toggleOffDay\(\)"> Today off \(sick \/ vacation \/ rest\)<\/label>/);
  // From, To and MARK OFF come before the fold, each with a word he can read.
  const open=h.slice(0,fold);
  assert.match(text(open),/Today off \(sick \/ vacation \/ rest\) Other days off, past or coming From To MARK OFF$/);
  assert.match(open,/<label class="input-sub"[^>]*>From<input type="date" id="off-from"[^>]*aria-label="Off from"/);
  assert.match(open,/<label class="input-sub"[^>]*>To<input type="date" id="off-to"[^>]*aria-label="Off to"/);
  assert.match(open,/<button class="btn-secondary" onclick="setOffRange\(\)">MARK OFF<\/button>/);
  // The fold now only holds the missed-day tools, and says so.
  const inside=h.slice(fold);
  assert.match(inside,/<summary class="input-sub" style="cursor:pointer;">Log a missed day<\/summary>/);
  assert.match(inside,/id="catch-up-date"/);assert.match(inside,/LOG IT/);
  assert.doesNotMatch(inside,/off-from|off-to|setOffRange/);assert.doesNotMatch(h,/Mark days off · log a missed day/);
});

test('V337 Christmas set off ahead from the card: two days saved, today is not turned off, and the card says what is coming',()=>{
  const c=fresh();c.originalToday();
  c.el('off-from').value='2026-12-25';c.el('off-to').value='2026-12-26';
  assert.equal(c.setOffRange(),2);assert.equal([...c.offPlanned()].join(),'2026-12-25,2026-12-26');
  assert.equal(!!c.getLog(c.activeLogKey).off,false,'today stays a working day');
  const h=card(c);assert.match(text(h),/Days off coming: 2 \(/);assert.doesNotMatch(h,/data-keep checked/);
  assert.ok(h.indexOf('id="off-planned"')<h.indexOf('id="off-other"'),'the coming days are named above the boxes');
  // One box filled is one day. No box filled asks for the dates.
  const d=fresh();d.originalToday();d.el('off-from').value='2026-12-31';d.el('off-to').value='';
  assert.equal(d.setOffRange(),1);assert.equal([...d.offPlanned()].join(),'2026-12-31');
  const e=fresh();e.originalToday();e.el('off-from').value='';e.el('off-to').value='';
  assert.equal(e.setOffRange(),0);assert.equal(e.lastToast,'Pick the dates first');
});

test('V338 a day he is only looking at says "This day off" and has no boxes; the fold names the days with no log',()=>{
  {
    const c=fresh(),first=c.OPERATOR_STATE.activeDayId;c.setLog(first,plain({habitsV:2,habits:{bthBlock:true},gym:true}));
    go(c,'2026-12-22');c.activeLogKey=first;
    const h=c.originalToday(),i=h.indexOf('<div class="card" id="off-card"'),part=h.slice(i,i+400);
    assert.match(part,/^<div class="card" id="off-card"><label><input type="checkbox" data-keep onchange="toggleOffDay\(\)"> This day off \(sick \/ vacation \/ rest\)<\/label><\/div>/);
    assert.doesNotMatch(h,/id="off-from"|Other days off, past or coming/);
  }
  {
    // Three days opened and left empty: the fold line counts them, and MARK THEM OFF is inside it.
    const c=fresh();for(const d of ['2026-12-22','2026-12-23','2026-12-24','2026-12-25'])go(c,d);
    const n=c.unloggedDays(14).length;assert.ok(n>=1,'the walk leaves days with no log');
    const h=c.offRangeHtml(),fold=h.indexOf('<details class="off-range"');
    assert.ok(h.slice(fold).includes('<summary class="input-sub" style="cursor:pointer;">Log a missed day · '+n+' with no log</summary>'));
    assert.match(h.slice(fold),/id="unlogged-off"/);assert.doesNotMatch(h.slice(0,fold),/unlogged-off/);
    assert.ok(h.indexOf('id="off-from"')<fold);
  }
});
