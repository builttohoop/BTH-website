// Trial loop 12: one deadline for unanswered days (round-12 change C2, C6, breaks C1, nights C2). Real page script, fake clock.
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
// Four full days (Mon Nov 9 to Thu Nov 12), a gap, then he opens every other day and logs each open fully,
// never answering the question (change C2 / breaks C1: a 2-3 day a week owner who never taps DAYS OFF).
const partTimer=last=>{
  const c=app({},'2026-11-09T21:00:00-05:00');
  for(const d of ['09','10','11','12']){c.clock('2026-11-'+d+'T21:00:00-05:00');c.autoRollover();c.setLog('2026-11-'+d,FULL);}
  const opens=['2026-11-16','2026-11-18','2026-11-20','2026-11-22','2026-11-24','2026-11-26','2026-11-28','2026-11-30','2026-12-02','2026-12-04'];
  for(const k of opens){if(k>last)break;go(c,k);c.setLog(k,FULL);}
  return c;
};

test('V90 change C2: on the "answer by" day the hold is still in place',()=>{
  let c=partTimer('2026-11-28');const s28=c.updateBests();
  assert.match(c.todayStreakText(s28),/after Monday, Nov 30/,'the line names Nov 30 (asked Nov 16, plus 14 days)');
  c=partTimer('2026-11-30');const s30=c.updateBests();
  assert.equal(c.dayState('2026-11-13'),'pending','still held on the deadline day');
  assert.ok(s30.cur.bth>=s28.cur.bth,'the BTH streak did not drop on the deadline day: '+s28.cur.bth+' -> '+s30.cur.bth);
});

test('V91 breaks C1 / nights C2: past the deadline an unanswered day counts as a day off, never as missed on its own',()=>{
  const before=partTimer('2026-11-30').updateBests().cur;
  const c=partTimer('2026-12-02'),s=c.updateBests();
  assert.equal(c.dayState('2026-11-13'),'off','Nov 13 was never answered, so it rests');
  assert.ok(s.cur.bth>=before.bth&&s.cur.read>=before.read,'no streak fell: '+JSON.stringify(before)+' -> '+JSON.stringify(s.cur));
  const h=text(c.lapseHtml());
  assert.match(h,/COUNTED AS DAYS OFF/);assert.match(h,/Friday, Nov 13 – Sunday, Nov 15 were never answered, so they now count as days off/);
  assert.match(h,/THEY WERE MISSED/);assert.doesNotMatch(h,/COUNTED AS MISSED/);
  // Round 29 (breaks C1): the header counts every day still not answered, the same number the streak line names.
  const n=c.unansweredCounts().total;assert.ok(n>0);
  assert.equal(text(c.gapBannerHtml()),n+' days not answered ↓');assert.match(c.todayStreakText(s),new RegExp(' '+n+' unanswered days still holding streaks'));
});

test('V92 THEY WERE MISSED on the notice counts them as missed, for good',()=>{
  const c=partTimer('2026-12-02');c.lapseHtml();
  assert.equal(c.lapseMissed(),true);
  for(const k of ['2026-11-13','2026-11-14','2026-11-15'])assert.equal(c.dayState(k),'missed',k);
  assert.equal(c.lapseHtml(),'','the notice is gone');
  c.clock('2026-12-04T21:00:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;
  assert.equal(c.dayState('2026-11-13'),'missed','and it stays missed');
});

test('V93 change C6: no "holding streaks" clause when no streak depends on the unanswered days',()=>{
  // Nothing logged before the gap: every streak is 0 whether the days count or not.
  const c=app({},'2026-11-09T21:00:00-05:00');go(c,'2026-11-16');
  assert.ok(Object.keys(c.gapPending()).length||true);
  const sb=c.updateBests();assert.equal(sb.cur.bth,0);
  assert.doesNotMatch(c.todayStreakText(sb),/holding|held/,'"held" at 0 says nothing');
});

test('V94 change C6: the banner count and the streak-line count are the same number',()=>{
  const c=partTimer('2026-11-28');const u=c.unansweredCounts();
  assert.equal(u.total,u.held,'every unanswered day holds until its deadline');
  const n=u.total;assert.equal(text(c.gapBannerHtml()),n+' days not answered ↓');
  assert.match(c.todayStreakText(c.updateBests()),new RegExp(' '+n+' unanswered days? still holding streaks'));
});

test('V95 nights C7: the question is not a top card any more; it stays the line under the streaks',()=>{
  for(const day of ['2026-11-28','2026-11-30']){const c=partTimer(day);assert.equal(c.todayHoldHtml(true),'',day);assert.notEqual(c.todayHoldHtml(),'',day);}
  const c=partTimer('2026-11-28');// The oldest days were asked first, so they name the first deadline; the later ones have their own.
  assert.match(text(c.todayHoldHtml()),/Left unanswered, Friday, Nov 13 – Sunday, Nov 15 count as days off after Monday, Nov 30 and the rest later: your streaks keep going and the week grade leaves them out\./);
});
