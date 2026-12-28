// Trial loop 59: round 30 breaks C2, opened empty days hold. Real page script, fake clock.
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
const text=h=>String(h).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
const row=(c,h,k)=>text(h.split('DAY BREAKDOWN</div>')[1].split(c.formatDayLabel(k)+'</div>')[1].split('border-bottom:')[0]);
const FULL={habitsV:2,habits:{bthBlock:true},gym:true,reading:true,posted:true};
const open=(c,k)=>{c.clock(k+'T21:00:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;};
function christmas(){
  const c=app({bth_cockpit_migrated_v1:true,bth_seen_days:['2026-12-24']},'2026-12-03T21:00:00-05:00');
  for(let n=3;n<=23;n++){const k='2026-12-'+String(n).padStart(2,'0');c.ensureOperatorDay(k).submitted=true;c.setLog(k,plain(FULL));}
  open(c,'2026-12-26');return c;
}
test('V436 round 30 breaks C2: Christmas Eve opened empty holds like unopened Christmas Day',()=>{
  const c=christmas();
  assert.equal(c.bthStreak(),21);assert.equal(c.readStreak(),21);assert.equal(c.gymStreak(),21);
  assert.deepEqual(Object.keys(c.gapPending()).sort(),['2026-12-24','2026-12-25']);
  assert.equal(c.bthCutKey(),null);assert.equal(c.bthCutHtml(),'');assert.doesNotMatch(c.originalToday(),/opened with nothing logged/);
  assert.equal(c.unansweredCounts().total,2);assert.equal(c.unansweredCounts().held,2);assert.equal(c.unansweredCounts().recent,2);
  assert.match(text(c.gapBannerHtml()),/^2 days not answered/);
  assert.match(c.todayStreakText(c.updateBests()),/2 unanswered days still holding streaks/);
  const d=christmas();d.setLog('2026-12-26',{sleep:'8'});assert.match(text(d.offRangeHtml()),/2 days not answered/);assert.match(text(d.gapBannerHtml()),/^2 days not answered/);assert.match(d.todayStreakText(d.updateBests()),/2 unanswered days still holding streaks/);
  c.todayHoldHtml();assert.equal(c.load('bth_gap_asked')['2026-12-24'],'2026-12-26');assert.equal(c.load('bth_gap_asked')['2026-12-25'],'2026-12-26');
  open(c,'2026-12-27');const h=c.renderWeekReview();
  assert.match(row(c,h,'2026-12-24'),/Not answered/i);assert.doesNotMatch(row(c,h,'2026-12-24'),/Missed/);assert.doesNotMatch(text(h),/1 missed|Missed days score 0/);
  assert.equal(c.weekGrade(c.weekKeys(0),c.gapPending(),c.gapQuietGraded(),c.hubDoneDayMap()).missedWk,0);
  open(c,'2027-01-09');assert.equal(c.dayState('2026-12-24'),'pending');
  open(c,'2027-01-10');c.gapPending();for(const k of ['2026-12-24','2026-12-25']){assert.equal(c.getLog(k).offAuto,true);assert.equal(c.dayState(k),'off');}
  assert.equal(c.bthStreak(),21);assert.equal(c.gymStreak(),21);assert.equal(c.readStreak(),21);
});
test('V437 round 30 breaks C2: MISSED is an answer and cuts the held run',()=>{
  const c=christmas();assert.equal(c.gapMissed('2026-12-24'),true);assert.equal(c.bthStreak(),0);assert.equal(c.readStreak(),0);assert.equal(c.gymStreak(),21,'the existing gym session grace still applies');
  assert.ok(!c.gapPending()['2026-12-24']);assert.equal(c.dayState('2026-12-24'),'missed');
  open(c,'2026-12-27');const h=c.renderWeekReview();assert.match(row(c,h,'2026-12-24'),/Missed/);assert.match(text(h),/1 missed/);
});
test('V438 round 30 breaks C2: list-only opens are not asked; one prior log within seven days is enough',()=>{
  for(const daysBack of [null,7,8]){
    const c=app({bth_cockpit_migrated_v1:true,bth_seen_days:['2026-12-24']},'2026-12-24T21:00:00-05:00');
    if(daysBack)c.setLog('2026-12-'+(24-daysBack),{sleep:'8'});
    open(c,'2026-12-25');assert.equal(!!c.gapPending()['2026-12-24'],daysBack===7);assert.equal(!!c.gapActive()['2026-12-24'],daysBack!==7);
  }
});
test('V439 round 30 breaks C2: any log data and explicit off keep their existing scoring',()=>{
  for(const log of [{sleep:'8'},{habitsV:2,habits:{bthBlock:false}},{bthHrs:'0'},{off:true},FULL]){
    const c=christmas();c.setLog('2026-12-24',plain(log));assert.ok(!c.gapPending()['2026-12-24']);
    open(c,'2026-12-27');const h=c.renderWeekReview();assert.doesNotMatch(row(c,h,'2026-12-24'),/Not answered/i);
    if(log.off){assert.equal(c.dayState('2026-12-24'),'off');assert.equal(c.bthStreak(),21);}
    else {assert.equal(c.dayState('2026-12-24'),'');assert.ok(row(c,h,'2026-12-24').includes(c.scoreDay(c.getLog('2026-12-24'),'2026-12-24')+'/100'));}
    if(log.bthHrs==='0'||log.habits?.bthBlock===false){assert.equal(c.bthStreak(),0);assert.match(c.bthCutHtml(),/logged with no BTH work/);}
  }
});
