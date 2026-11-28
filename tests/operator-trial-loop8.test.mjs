// Trial loop 8: fixes from the round-8 year trials (TR-20261126-16..20). Real page script, fake clock.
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
const FULL={habitsV:2,habits:{bthBlock:true},gym:true,posted:true};


// Build a daily logger from `from` up to (not including) `to`; skip = keys left empty.
function daily(c,from,to,skip=[]){const d=new c.Date(from+'T12:00:00');while(c.dateKey(d)<to){const k=c.dateKey(d),day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,skip.includes(k)?{}:{habitsV:2,habits:{bthBlock:true},reading:true});d.setDate(d.getDate()+1);}}
// One open of the app on day k at 9 PM: roll the day over and draw the Today cards that ask.
function openOn(c,k){c.clock(k+'T21:00:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;c.lapseHtml();c.welcomeBackHtml();c.todayHoldHtml();c.todayHoldHtml(true);}
function logToday(c){const id=c.OPERATOR_STATE.activeDayId;c.setLog(id,{habitsV:2,habits:{bthBlock:true},reading:true});}
const nextKey=(c,k,n=1)=>{const d=new c.Date(k+'T12:00:00');d.setDate(d.getDate()+n);return c.dateKey(d);};

// quick C10: a day he had Today on screen is a day he was here. It is never asked about.
test('V38 a day he opened the app is not asked about; for a daily logger it still ends the streak',()=>{
  const c=app({bth_seen_days:['2026-11-18']},'2026-11-23T21:00:00-05:00');
  daily(c,'2026-11-02','2026-11-23',['2026-11-18','2026-11-19']);c.activeLogKey=c.OPERATOR_STATE.activeDayId;
  const p=Object.keys(plain(c.gapPending()));
  assert.ok(!p.includes('2026-11-18'),'the opened day is not a question');assert.ok(p.includes('2026-11-19'),'the closed day still is');
  assert.equal(c.readStreak(),3,'Nov 20-22, the held Nov 19 stepped over, then the opened-but-empty Nov 18 ends it');
  // gapSeen notes today once, and never while the page is hidden.
  const e=app({},'2026-11-23T21:00:00-05:00');e.autoRollover();
  e.document.hidden=true;assert.equal(e.gapSeen(),false);assert.deepEqual(plain(e.gapSeenDays()),[]);
  e.document.hidden=false;assert.equal(e.gapSeen(),true);assert.equal(e.gapSeen(),false);assert.deepEqual(plain(e.gapSeenDays()),['2026-11-23']);
});

// quick C2, breaks C2, nights C9/C11, heavy C1: days left unanswered count down, then a notice says they now count.
// Round 12 (change C2, nights C2/C7, breaks C1): the old open countdown, the ANSWER TODAY top card and the
// COUNTED AS MISSED lapse are gone. One date, 14 days from the ask; then the days count as days off on their own.
test('V39 the hold runs to a date 14 days after the ask, never moves to the top, then the days count as days off',()=>{
  const c=app(undefined,'2026-11-13T21:00:00-05:00');
  daily(c,'2026-10-20','2026-11-13',['2026-11-10','2026-11-11']);
  let k='2026-11-13';openOn(c,k);logToday(c);
  let h=text(c.todayHoldHtml());
  assert.match(h,/are not answered\. Left unanswered, they count as days off after Friday, Nov 27: your streaks keep going, but they score 0 in the week grade\./);
  assert.equal(c.todayHoldHtml(true),'','never a top card');
  const held=c.readStreak();
  while(k<'2026-11-27'){k=nextKey(c,k);openOn(c,k);logToday(c);}
  assert.notEqual(c.todayHoldHtml(),'','on the deadline day it is still the line under the list');assert.equal(c.todayHoldHtml(true),'');
  assert.doesNotMatch(c.gapBannerHtml(),/Answer today/);assert.equal(c.dayState('2026-11-10'),'pending');
  k=nextKey(c,k);openOn(c,k);logToday(c);
  assert.equal(c.todayHoldHtml(true)+c.todayHoldHtml(),'','spent: no more hold line');
  const L=text(c.lapseHtml());
  assert.ok(c.gymCutKey(),'round 20: the daily fixture has an unlogged gym day, so Gym restarted and the card says so');
  assert.match(L,/^COUNTED AS DAYS OFF .*were never answered, so they now count as days off\. Those days end no streak; Gym restarted for another reason, shown under your streaks\. Those days score 0 in the week grade\. Days off\? Mark them off below\. If you missed them, say so\. OK THEY WERE MISSED$/);
  assert.match(c.gapBannerHtml(),/2 days now count as days off/);
  assert.equal(c.dayState('2026-11-10'),'off');assert.equal(c.getLog('2026-11-10').offAuto,true);
  assert.ok(c.readStreak()>held,'the streak was not broken: '+held+' -> '+c.readStreak());
  // OK clears the notice; the days stay off.
  c.lapseOk();assert.equal(c.lapseHtml(),'');assert.equal(c.dayState('2026-11-11'),'off');
  // THEY WERE MISSED is his answer, and it counts them as missed.
  const e=app(undefined,'2026-11-13T21:00:00-05:00');daily(e,'2026-10-20','2026-11-13',['2026-11-10']);
  let j='2026-11-13';while(j<='2026-11-28'){openOn(e,j);logToday(e);j=nextKey(e,j);}
  assert.match(e.lapseHtml(),/COUNTED AS DAYS OFF/);assert.equal(e.lapseMissed(),true);assert.equal(e.lapseHtml(),'');assert.equal(e.dayState('2026-11-10'),'missed');
});

// nights C9, heavy C2: DAYS OFF on the return card covers every day the app is holding.
test('V40 DAYS OFF on the welcome-back card covers the held days too and keeps the streak',()=>{
  const c=app(undefined,'2026-11-13T21:00:00-05:00');
  daily(c,'2026-10-20','2026-11-13',['2026-11-08']);
  openOn(c,'2026-11-13');logToday(c);
  // then away for a week
  openOn(c,'2026-11-21');
  assert.match(c.welcomeBackHtml(),/welcome-back/);
  const p=Object.keys(plain(c.gapPending())).sort();assert.ok(p.includes('2026-11-08')&&p.includes('2026-11-20'),p.join());
  const n=c.gapOff();assert.ok(n>=8,'saved '+n);
  assert.equal(c.getLog('2026-11-08').off,true,'the held day from before the trip is covered');
  assert.deepEqual(plain(c.gapPending()),{});
  assert.ok(c.readStreak()>=20,'nothing was lost: '+c.readStreak());
});

// heavy C1: "best" is only a streak that the unanswered days cannot take away; Today says what it drops to.
test('V41 a held streak shows what it drops to if the days count as missed, and best does not take the held value',()=>{
  const c=app(undefined,'2026-11-23T21:00:00-05:00');
  daily(c,'2026-11-02','2026-11-23',['2026-11-18','2026-11-19','2026-11-20']);c.activeLogKey=c.OPERATOR_STATE.activeDayId;
  const sb=c.updateBests();
  assert.equal(sb.held,true);assert.ok(sb.cur.read>sb.firm.read,JSON.stringify(plain(sb)));
  assert.equal(sb.best.read,sb.firm.read,'best never takes the held '+sb.cur.read);
  assert.match(c.todayStreakText(sb),new RegExp('3 unanswered days still holding streaks \\(BTH '+sb.firm.bth+' · Read '+sb.firm.read+' if they count as missed\\) · left unanswered, the oldest count as days off after Monday, Dec 7 \\(score 0\\)$'));
  c.holdOff();const sb2=c.updateBests();assert.equal(sb2.held,false);assert.equal(sb2.best.read,sb2.cur.read,'answered as days off: now it is a real streak');
});

// heavy C2: marking days off does not use up the six weeks the skip pattern is read from.
test('V42 a part-timer who marks two weeks off keeps a quiet weekend quiet',()=>{
  const c=app(undefined,'2026-11-23T21:00:00-05:00');
  const d=new c.Date('2026-09-28T12:00:00');
  while(c.dateKey(d)<'2026-11-23'){const k=c.dateKey(d),w=d.getDay();const day=c.ensureOperatorDay(k);day.submitted=true;
    const off=k>='2026-11-02'&&k<='2026-11-15';c.setLog(day.id,off?{off:true}:[1,3,5].includes(w)?{habitsV:2,habits:{bthBlock:true},reading:true}:{});d.setDate(d.getDate()+1);}
  c.activeLogKey=c.OPERATOR_STATE.activeDayId;
  assert.deepEqual(plain(c.gapPending()),{},'Sat and Sun after the time off are still his normal gap');
  assert.match(String(c.readStreak()),/^\d+$/);assert.ok(c.readStreak()>=10,'the run steps over the weekends and the time off: '+c.readStreak());
});

// quick C3: a personal task finished is not BTH work.
test('V43 a personal task done does not count as BTH work, and its toast says Done',()=>{
  const c=app(hub([{id:'p1',title:'Kid recital',status:'open',importance:'normal',addedAt:'2026-11-10T10:00:00-05:00',fieldsAt:{}},{id:'b1',title:'Edit the reel',status:'open',importance:'normal',addedAt:'2026-11-10T10:00:00-05:00',fieldsAt:{}}]));
  c.hubDone('p1');assert.equal(c.lastToast,'Done');assert.deepEqual(plain(c.hubDoneDayMap()),{});
  c.hubDone('b1');assert.equal(c.lastToast,'BTH task done');assert.deepEqual(plain(c.hubDoneDayMap()),{'2026-11-16':1});
});

// quick C4, breaks C8: a day with a BTH task finished is not Missed in the review.
test('V44 dayState: a day with only a BTH task finished is not missed',()=>{
  const c=app(hub([{id:'b1',title:'Edit the reel',status:'done',doneAt:'2026-11-05T15:00:00-05:00',importance:'normal',addedAt:'2026-11-10T10:00:00-05:00',fieldsAt:{}}]));
  c.ensureOperatorDay('2026-11-01').submitted=true;const day=c.ensureOperatorDay('2026-11-05');day.submitted=true;c.setLog(day.id,{});
  const day2=c.ensureOperatorDay('2026-11-06');day2.submitted=true;c.setLog(day2.id,{});
  assert.equal(c.dayState('2026-11-05'),'');assert.equal(c.dayState('2026-11-06'),'missed');
});

// The return card and the lapse notice sit under the running list (money stays on the first screen); a one-line
// banner at the top points to them.
test('V45 the gap banner sits above the running list and names what is waiting',()=>{
  const c=app(undefined,'2026-11-13T21:00:00-05:00');
  daily(c,'2026-10-20','2026-11-13');openOn(c,'2026-11-13');logToday(c);
  assert.equal(c.gapBannerHtml(),'','nothing waiting: no banner');
  openOn(c,'2026-11-21');
  assert.match(c.gapBannerHtml(),/id="gap-jump"[^>]*onclick="gapJump\(\)">7 days not logged · were they days off\? ↓</);
  const src=c.renderCockpitHtml?String(c.renderCockpitHtml):'';
  assert.match(src,/gapBannerHtml\(\)\+ckNowHtml\(\)\+rankListHtml\(\)\+lapseHtml\(\)\+welcomeBackHtml\(\)\+todayHoldHtml\(true\)/);
});
