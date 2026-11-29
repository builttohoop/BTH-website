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

test('V170 G1 Today nav keeps late logging from another tab, exits on Today, and flushes edits',()=>{
  const c=app(),nav=[c.el('nav-today'),c.el('nav-train')];nav.forEach(b=>b.setAttribute=()=>{});
  const tabs=['today','train'].map(n=>c.el('tab-'+n));let active=tabs[0];
  tabs.forEach((t,i)=>{t.id='tab-'+['today','train'][i];t.classList={add:()=>{active=t;},remove:()=>{}};});
  c.document.querySelectorAll=q=>q==='.nav-btn'?nav:q==='.tab'?tabs:[];
  c.document.querySelector=q=>q==='.tab.active'?active:null;
  const today=c.OPERATOR_STATE.activeDayId;
  for(const other of [false,true]){
    c.switchToYesterday();const past=c.activeLogKey;assert.notEqual(past,today);
    if(other)c.switchTab('train',nav[1]);
    c.lateLog=true;c.catchUp=past;c.db('sleep','8');assert.equal(c.editableDay(),true);
    c.switchTab('today',nav[0]);
    if(other){
      assert.equal(c.activeLogKey,past);assert.equal(c.lateLog,true);assert.equal(c.catchUp,past);
      assert.equal(c.getLog(past).sleep,'8');assert.notEqual(c.getLog(today).sleep,'8');
      c.switchTab('today',nav[0]);
      assert.equal(c.lastToast,'Back to today. Sun, Nov 15 keeps what you saved.');
    }
    assert.equal(c.activeLogKey,today);assert.equal(c.lateLog,false);assert.equal(c.catchUp,'');
    assert.equal(c.getLog(past).sleep,'8');assert.notEqual(c.getLog(today).sleep,'8');
  }
});

test('V171 G2 long lapse card gives count and endpoints; small batches keep their dates',()=>{
  const c=app();c.setLog(c.OPERATOR_STATE.activeDayId,FULL);
  const keys=Array.from({length:30},(_,i)=>'2026-10-'+String(i+1).padStart(2,'0'));
  for(const k of keys){const day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,{off:true,offAuto:true});}
  c.save('bth_gap_lapsed',keys);assert.equal(c.gapLapsed().length,30);
  const h=text(c.lapseHtml());assert.match(h,/30 days between Oct 1 and Oct 30 were never answered/);
  assert.doesNotMatch(h,/Oct 15/);assert.ok(c.gymCutKey(),'round 20: a gym day after the lapse ended Gym, so the card says so');assert.match(h,/Those days end no streak; Gym restarted for another reason, shown under your streaks\. Those days are left out of the week grade\./);
  assert.match(c.lapseHtml(),/>OK<\/button>/);assert.match(c.lapseHtml(),/>THEY WERE MISSED<\/button>/);
  const few=[keys[0],keys[2],keys[4]];c.save('bth_gap_lapsed',few);
  assert.ok(text(c.lapseHtml()).includes(c.gapWhenText(few)+' were never answered'));
});

test('V172 G3 only a live empty block suggests the first visible running-list row, escaped',()=>{
  const tasks=[{id:'a',title:'Edit the reel',status:'open',importance:'normal',date:'2026-11-15',addedAt:'2026-11-14T10:00:00-05:00',fieldsAt:{}},{id:'b',title:'Email <leads> & follow up',status:'open',importance:'money',date:'2026-11-15',addedAt:'2026-11-14T11:00:00-05:00',fieldsAt:{}}];
  const c=app(hub(tasks)),day=c.dayLabelOf(c.OPERATOR_STATE.activeDayId);
  c.calCache=()=>({events:[{id:'bth',title:'BTH deep work',start:day+'T20:00:00-05:00',end:day+'T22:00:00-05:00'}]});c.cockpitOpenBlock='bth';
  const first=c.rankView().shown[0];assert.equal(first.id,'b');
  assert.match(c.rankListHtml(),/ck-rank-n">1<\/span><span class="ck-rank-title">Email &lt;leads&gt; &amp; follow up/);
  assert.ok(c.ckDayHtml(day,c.hubLoad().tasks).includes('Nothing placed here. Start with: '+c.esc(first.title)+'.'));
  assert.doesNotMatch(c.ckDayHtml(day,c.hubLoad().tasks),/Email <leads>/);
  c.clock(day+'T23:00:00-05:00');c.autoRollover();
  assert.match(c.ckDayHtml(day,c.hubLoad().tasks),/Nothing in this block yet\. Add a task below and name the day\./);
  c.clock(day+'T21:00:00-05:00');c.autoRollover();
  c.save('bth_hub_tasks_v1',{version:1,schema:2,tasks:[{...tasks[0],status:'done'}, {id:'p',title:'Pick up the kids',status:'open',importance:'normal',fieldsAt:{}}]});
  assert.match(c.ckDayHtml(day,c.hubLoad().tasks),/Nothing in this block yet\. Add a task below and name the day\./);
});

test('V173 G4 past day names its weekday and never offers routine editing, with or without a snapshot',()=>{
  const c=app();assert.match(c.originalToday(),/>LOGGED TODAY<\/div>/);assert.match(c.originalToday(),/>EDIT ROUTINE<\/button>/);
  c.switchToYesterday();const past=c.activeLogKey,weekday=c.formatDate(c.operatorDate(past)).split(',')[0].toUpperCase();
  for(const editing of [false,true]){
    c.schedEditing=editing;const h=c.originalToday();
    assert.ok(h.includes('>LOGGED '+weekday+'</div>'));assert.doesNotMatch(h,/LOGGED TODAY|EDIT ROUTINE/);
    assert.match(h,/The routine this day had\. Change your routine on today\./);
  }
  c.schedSnapAt=()=>({sched:c.getSchedule()});assert.doesNotMatch(c.originalToday(),/EDIT ROUTINE/);
  c.schedSnapAt=()=>null;c.schedEditing=false;c.returnToToday();
  assert.match(c.originalToday(),/>LOGGED TODAY<\/div>/);assert.match(c.originalToday(),/>EDIT ROUTINE<\/button>/);
});

// Round 13, breaks C6: "Monday morning I want last week's grade, not a blank page." The page already has a
// LAST WEEK button, so the empty week quotes last week's grade instead of adding a second button.
test('V174 G5 the empty current week shows the grade last week got, with one way to get there',()=>{
  const c=app({},'2026-11-09T21:00:00-05:00');c.setLog(c.OPERATOR_STATE.activeDayId,FULL);
  go(c,'2026-11-10');c.setLog(c.OPERATOR_STATE.activeDayId,FULL);
  go(c,'2026-11-16');c.reviewOffset=0;
  const h=c.renderWeekReview();assert.match(h,/No grade yet/);
  c.reviewOffset=-1;const last=c.renderWeekReview();c.reviewOffset=0;
  const avg=last.match(/class="grade-score">(\d+)\/100/)[1],letter=text(last.match(/class="grade-letter"[^>]*>(.*?)<\/div>/)[1]);
  assert.ok(text(h).includes('Last week: '+letter+' · '+avg+'/100'),text(h).slice(0,260));
  assert.equal((h.match(/reviewShift\(-1\)/g)||[]).length,1,'one LAST WEEK control on the page, not two');
  assert.doesNotMatch(last,/Last week:/,'a graded past week does not quote the week before it');
  // A week later he pages back to the empty week of Nov 16: it has no grade, and it does not quote Nov 9's.
  go(c,'2026-11-23');c.reviewOffset=-1;
  const empty=c.renderWeekReview();assert.match(empty,/No grade for this week/);
  assert.doesNotMatch(empty,/Last week:/,'an empty past week does not quote the week before it');
});

test('V175 G5 no last-week line when that week has no grade, or when this is his first week',()=>{
  const c=app({},'2026-11-09T21:00:00-05:00');c.setLog(c.OPERATOR_STATE.activeDayId,{off:true});c.reviewOffset=0;
  assert.doesNotMatch(c.renderWeekReview(),/Last week:/,'first week: there is no last week');
  go(c,'2026-11-16');c.setLog(c.OPERATOR_STATE.activeDayId,FULL);c.reviewOffset=0;
  const h=c.renderWeekReview();assert.match(h,/No grade yet/);assert.doesNotMatch(h,/Last week:/,'last week was one day off: no grade to quote');
});

test('V176 G2 the long days-off card names the first and last day by date, whatever order they were kept in',()=>{
  const c=app();c.setLog(c.OPERATOR_STATE.activeDayId,FULL);
  const keys=Array.from({length:9},(_,i)=>'2026-10-'+String(i+1).padStart(2,'0'));
  for(const k of keys){const day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,{off:true,offAuto:true});}
  c.save('bth_gap_lapsed',keys.slice().reverse());
  assert.match(text(c.lapseHtml()),/9 days between Oct 1 and Oct 9 were never answered/);
});
