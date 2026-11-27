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

function tabs(c){
  const names=['today','train','nutrition'],pages=names.map(n=>c.el('tab-'+n)),nav=names.map(n=>c.el('nav-'+n));let active=pages[0];
  pages.forEach((p,i)=>{p.id='tab-'+names[i];p.classList={add:()=>{active=p;},remove:()=>{}};});
  nav.forEach(b=>b.setAttribute=()=>{});
  c.document.querySelectorAll=q=>q==='.tab'?pages:q==='.nav-btn'?nav:[];
  c.document.querySelector=q=>q==='.tab.active'?active:null;
  c.renderTrain=()=>{};
  return name=>c.switchTab(name,nav[names.indexOf(name)]);
}

test('V230 T1 catch-up survives Nutrition; Today on Today exits with a saved-day toast',()=>{
  const c=app(hub([])),tab=tabs(c),today=c.OPERATOR_STATE.activeDayId,key='2026-11-14';
  assert.equal(c.catchUpDay(key),true);const past=c.activeLogKey;
  c.db('sleep','8');c.flushFieldSaves();tab('nutrition');tab('today');
  assert.equal(c.activeLogKey,past);assert.equal(c.lateLog,true);assert.equal(c.catchUp,past);
  assert.equal(c.getLog(past).sleep,'8');assert.notEqual(c.getLog(today).sleep,'8');
  assert.match(text(c.originalToday()),/Logging to Saturday, Nov 14 , not today/);
  c.toggleField('gym');assert.equal(c.getLog(past).gym,true);assert.notEqual(c.getLog(today).gym,true);
  tab('today');assert.equal(c.activeLogKey,today);assert.equal(c.lateLog,false);assert.equal(c.catchUp,'');
  assert.deepEqual(plain(c.catchUpWalk),[]);
  assert.equal(c.lastToast,'Back to today. Sat, Nov 14 keeps what you saved.');assert.ok(c.lastToast.length<60);
});

test('V231 T1 VIEW YESTERDAY still exits to today from Train without a saved-day toast',()=>{
  const c=app(hub([])),tab=tabs(c),today=c.OPERATOR_STATE.activeDayId;
  c.switchToYesterday();assert.notEqual(c.activeLogKey,today);assert.equal(c.lateLog,false);assert.equal(c.catchUp,'');
  tab('train');tab('today');assert.equal(c.activeLogKey,today);assert.equal(c.lateLog,false);assert.equal(c.catchUp,'');
  assert.doesNotMatch(c.lastToast||'',/keeps what you saved/);
});

test('V232 T2 marking lapsed days off removes their zero grades and keeps other lapses',()=>{
  const c=app(hub([])),good=['2026-11-16','2026-11-17','2026-11-21','2026-11-22'],marked=['2026-11-18','2026-11-19','2026-11-20'],other='2026-11-15';
  for(const k of good)c.setLog(c.ensureOperatorDay(k).id,{...FULL,sleep:'8',protein:'160'});
  for(const k of [...marked,other]){const d=c.ensureOperatorDay(k);d.submitted=true;c.setLog(d.id,{off:true,offAuto:true});}
  go(c,'2026-11-23');c.reviewOffset=-1;c.save('bth_gap_lapsed',[...marked,other]);c.save('bth_gap_lapsed_seen',['2026-11-23']);
  const keys=c.weekKeys(-1),grade=()=>c.weekGrade(keys,c.gapPending(),c.gapQuietFn(),c.hubDoneDayMap());
  const sum=good.reduce((n,k)=>n+c.scoreDay(c.getLog(k),k),0);
  assert.equal(grade().avg,Math.round(sum/7));assert.match(c.renderWeekReview(),/3 left unanswered, score 0/);
  assert.equal(c.setOffDays(marked,true),3);assert.equal(c.lastToast,'3 off days saved');
  for(const k of marked){const l=c.getLog(k);assert.equal(l.off,true);assert.equal(l.offAfter,true);assert.equal(Object.hasOwn(l,'offAuto'),false);}
  assert.deepEqual(plain(c.load('bth_gap_lapsed')),[other]);assert.deepEqual(plain(c.load('bth_gap_lapsed_seen')),['2026-11-23']);assert.equal(c.getLog(other).offAuto,true);
  const h=c.renderWeekReview();assert.doesNotMatch(h,/left unanswered|Not answered · streak kept, score 0/);assert.equal((h.match(/<span>OFF<\/span>/g)||[]).length,3);
  assert.equal(grade().avg,Math.round(sum/4));assert.match(h,new RegExp('>'+Math.round(sum/4)+'/100 AVG'));
  assert.equal(c.setOffDays([other],true),1);assert.deepEqual(plain(c.load('bth_gap_lapsed')),[]);assert.deepEqual(plain(c.load('bth_gap_lapsed_seen')),[]);assert.equal(c.lapseHtml(),'');
});

test('V233 T3 waiting strips, streak line and lapse card explain zero grades and real days off',()=>{
  for(const n of [1,3]){
    const c=app(hub([]),'2026-11-09T21:00:00-05:00');
    for(const k of ['2026-11-09','2026-11-10','2026-11-11','2026-11-12']){go(c,k);c.setLog(c.OPERATOR_STATE.activeDayId,{...FULL});}
    go(c,n===1?'2026-11-14':'2026-11-16');const keys=Object.keys(c.gapPending()).sort();assert.equal(keys.length,n);c.gapAsk(keys);
    const due=c.formatDate(c.operatorDate(c.gapDueOf(keys)));
    assert.equal(c.gapLeftText(keys),'Left unanswered, '+(n===1?'it counts as a day':'they count as days')+' off after '+due+': your streaks keep going, but '+(n===1?'it scores':'they score')+' 0 in the week grade.');
    assert.ok(c.todayHoldText(c.updateBests()).endsWith('count as days off after '+due+' (score 0)'));
    for(const k of keys){const d=c.ensureOperatorDay(k);d.submitted=true;c.setLog(d.id,{off:true,offAuto:true});}
    c.save('bth_gap_lapsed',keys);
    const sentence=n===1?'That day scores 0 in the week grade. Day off? Mark it off below. If you missed it':'Those days score 0 in the week grade. Days off? Mark them off below. If you missed them';
    assert.ok(text(c.lapseHtml()).includes(sentence));
    const today=c.originalToday();assert.ok(today.indexOf('id="gap-lapsed"')>=0);assert.ok(today.indexOf('Mark days off · log a missed day')>today.indexOf('id="gap-lapsed"'));
  }
});

test('V234 T2 MARK OFF over a range turns lapsed days into real days off and leaves plain days plain',()=>{
  const c=app(hub([])),good=['2026-11-16','2026-11-17','2026-11-21','2026-11-22'],marked=['2026-11-18','2026-11-19','2026-11-20'],other='2026-11-15';
  for(const k of good)c.setLog(c.ensureOperatorDay(k).id,{...FULL,sleep:'8',protein:'160'});
  for(const k of [...marked,other]){const d=c.ensureOperatorDay(k);d.submitted=true;c.setLog(d.id,{off:true,offAuto:true});}
  go(c,'2026-11-23');c.reviewOffset=-1;c.save('bth_gap_lapsed',[...marked,other]);c.save('bth_gap_lapsed_seen',['2026-11-23']);
  assert.match(c.renderWeekReview(),/3 left unanswered, score 0/);
  assert.equal(c.setOffRange('2026-11-17','2026-11-20'),4);assert.equal(c.lastToast,'4 off days saved');
  for(const k of marked){const l=c.getLog(k);assert.equal(l.off,true);assert.equal(l.offAfter,true);assert.equal(Object.hasOwn(l,'offAuto'),false);}
  const plainDay=c.getLog('2026-11-17');assert.equal(plainDay.off,true);assert.equal(Object.hasOwn(plainDay,'offAfter'),false);assert.equal(plainDay.gym,true);
  assert.deepEqual(plain(c.load('bth_gap_lapsed')),[other]);assert.deepEqual(plain(c.load('bth_gap_lapsed_seen')),['2026-11-23']);assert.equal(c.getLog(other).offAuto,true);
  const h=c.renderWeekReview();assert.doesNotMatch(h,/left unanswered|Not answered · streak kept, score 0/);assert.equal((h.match(/<span>OFF<\/span>/g)||[]).length,4);
  assert.equal(c.setOffRange(other,other),1);assert.deepEqual(plain(c.load('bth_gap_lapsed')),[]);assert.deepEqual(plain(c.load('bth_gap_lapsed_seen')),[]);assert.equal(c.lapseHtml(),'');
});

test('V235 T1 LOG TO after a night submit survives a trip to another tab, Today on Today exits with the toast',()=>{
  const c=app(hub([]),'2026-12-31T22:00:00-05:00'),closed=c.activeLogKey;c.submitOperatorDay();const next=c.OPERATOR_STATE.activeDayId;assert.notEqual(next,closed);
  c.clock('2026-12-31T23:30:00-05:00');
  const nav=[c.el('nav-today'),c.el('nav-train')];nav.forEach(b=>b.setAttribute=()=>{});
  const tabs=['today','train'].map(n=>c.el('tab-'+n));let active=tabs[0];
  tabs.forEach((t,i)=>{t.id='tab-'+['today','train'][i];t.classList={add:()=>{active=t;},remove:()=>{}};});
  c.document.querySelectorAll=q=>q==='.nav-btn'?nav:q==='.tab'?tabs:[];c.document.querySelector=q=>q==='.tab.active'?active:null;
  assert.equal(c.logToClosedDay(),true);assert.equal(c.catchUp,'');assert.equal(c.lateLog,true);
  c.switchTab('train',nav[1]);c.switchTab('today',nav[0]);
  assert.equal(c.activeLogKey,closed);assert.equal(c.lateLog,true);assert.match(c.originalToday(),/id="late-banner"/);
  c.toggleField('reading');assert.equal(c.OPERATOR_STATE.days[closed].log.reading,true);assert.notEqual((c.OPERATOR_STATE.days[next].log||{}).reading,true);
  c.switchTab('today',nav[0]);assert.equal(c.activeLogKey,next);assert.equal(c.lateLog,false);assert.equal(c.lastToast,'Back to today. Thu, Dec 31 keeps what you saved.');
});
