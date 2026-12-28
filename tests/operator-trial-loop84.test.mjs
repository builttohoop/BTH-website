// Trial loop 84: Round 37 quick C2, finished BTH task days are answered.
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.TZ='America/New_York';
const html=readFileSync(new URL('../bth-operator-v2.html',import.meta.url),'utf8');
const mainSource=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
const source=mainSource.split("document.addEventListener('keydown'")[0];
function app(seed={}, instant='2026-11-16T21:00:00-05:00'){
  let now=+new Date(instant), seq=0, storage=new Map(Object.entries(seed).map(([k,v])=>[k,JSON.stringify(v)]));
  class Clock extends Date { constructor(...a){super(...(a.length?a:[now]));} static now(){return now;} }
  const elements=new Map();
  const el=id=>{if(!elements.has(id))elements.set(id,{innerHTML:'',textContent:'',value:'',style:{},classList:{add(){},remove(){},toggle(){}},querySelectorAll(){return[];}});return elements.get(id);};
  const c=vm.createContext({Date:Clock,console,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k),key:i=>[...storage.keys()][i],get length(){return storage.size;}},document:{getElementById:el,querySelectorAll:()=>[],querySelector:()=>null},setTimeout:()=>++seq,clearTimeout:()=>{},confirm:()=>true,window:{matchMedia:()=>({matches:false,addEventListener(){}})},Notification:{permission:'default'}});
  vm.runInContext(source,c);
  c.document.addEventListener=()=>{};c.document.body={};c.window.addEventListener=()=>{};c.navigator={};c.location={protocol:'file:'};c.setInterval=()=>{};c.MutationObserver=class{observe(){}};
  c.toast=msg=>{c.lastToast=msg;};c.renderToday=()=>{};c.renderWeek=()=>{};
  c.downloadFile=(name,body)=>{c.download={name,body};};
  return Object.assign(c,{clock:s=>now=+new Date(s)});
}
const text=h=>String(h).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
const go=(c,day)=>{c.clock(day+'T21:00:00-04:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;};


const K='2026-12-10',plain=x=>JSON.parse(JSON.stringify(x));
const open=(c,k)=>{c.clock(k+'T21:00:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;};
const row=(c,k)=>text(c.renderWeekReview().split('DAY BREAKDOWN</div>')[1].split(c.formatDayLabel(k)+'</div>')[1].split('border-bottom:')[0]);
function setup(task=true){
  const c=app({bth_cockpit_migrated_v1:true},'2026-12-07T21:00:00-05:00');
  for(const k of ['2026-12-07','2026-12-08','2026-12-09']){open(c,k);c.setLog(k,{sleep:'8',habitsV:2,habits:{bthBlock:true}});}
  open(c,K);
  if(task)c.save(c.HUB_KEY,{version:1,schema:2,tasks:[{id:'done',title:'Film the drill',status:'done',source:'app',importance:'normal',date:K,addedAt:K+'T15:00:00-05:00',doneAt:K+'T20:00:00-05:00',fieldsAt:{}}]});
  return c;
}
test('V610 a task-only day is answered the next day and absent from gap prompts',()=>{
  const c=setup();open(c,'2026-12-11');
  assert.ok(c.hubDoneDayMap()[K]);assert.equal(c.hasLogData(c.getLog(K)),false);
  assert.equal(c.gapPending()[K],undefined);assert.equal(c.unansweredCounts().total,0);
  assert.ok(!c.unloggedDays(14).includes(K));assert.ok(!c.awayGap().includes(K));
  assert.equal(c.todayHoldHtml(),'');assert.equal(c.welcomeBackHtml(),'');assert.equal(c.gapBannerHtml(),'');
  assert.equal(c.dayState(K),'');assert.match(row(c,K),/\d+\/100.*BTH/);
});
test('V611 an old ask cannot lapse a finished task day or change its REVIEW grade',()=>{
  const c=setup();open(c,'2026-12-11');const before=row(c,K),score=c.scoreDay(c.getLog(K),K);
  // An ask saved before completion must be safe too.
  c.save('bth_gap_asked',{[K]:'2026-12-11'});
  open(c,'2026-12-26');c.gapPending();c.gapSweep([],c.todayKey());
  assert.ok(!c.getLog(K).off);assert.ok(!c.getLog(K).offAuto);
  assert.ok(!c.gapLapsed().includes(K));assert.equal(c.scoreDay(c.getLog(K),K),score);
  c.reviewOffset=-2;assert.equal(row(c,K),before);assert.equal(c.dayState(K),'');
  assert.doesNotMatch(c.lapseHtml(),/Dec 10/);
});
test('V612 DAYS OFF spanning a finished task day saves only the two blank days',()=>{
  const c=setup();open(c,'2026-12-13');const score=c.scoreDay(c.getLog(K),K);
  const card=c.welcomeBackHtml()||c.todayHoldHtml();
  assert.match(card,/DAYS OFF/);assert.doesNotMatch(card,/Dec 10/);
  assert.deepEqual(Object.keys(c.gapPending()).sort(),['2026-12-11','2026-12-12']);
  c.confirm=()=>{assert.fail('the gap tap needs no confirmation');};
  const action=card.match(/onclick="((?:gapOff|holdOff)\([^"]*)"/)[1];
  assert.equal(vm.runInContext(action,c),2);assert.equal(c.lastToast,'2 off days saved');
  for(const k of ['2026-12-11','2026-12-12'])assert.equal(c.getLog(k).off,true);
  assert.ok(!c.getLog(K).off);assert.equal(c.scoreDay(c.getLog(K),K),score);
  assert.match(row(c,K),/\d+\/100.*BTH/);
});
test('V613 a blank day is still asked about then lapses into an automatic day off',()=>{
  const c=setup(false);open(c,'2026-12-11');
  assert.equal(c.gapPending()[K],1);assert.match(c.welcomeBackHtml()||c.todayHoldHtml(),/Thursday, Dec 10/);
  assert.equal(c.load('bth_gap_asked')[K],'2026-12-11');
  open(c,'2026-12-26');c.gapPending();
  assert.equal(c.getLog(K).off,true);assert.equal(c.getLog(K).offAuto,true);
  assert.equal(c.dayState(K),'off');assert.ok(c.gapLapsed().includes(K));
});
test('V614 a stale per-day gap off action skips a completed task; the day log can still mark it off',()=>{
  const c=setup();open(c,'2026-12-11');
  const score=c.scoreDay(c.getLog(K),K);
  assert.equal(c.setOffDays([K],true),0);assert.ok(!c.getLog(K).off);
  assert.equal(c.scoreDay(c.getLog(K),K),score);
  c.activeLogKey=c.findOperatorDay(K).id;c.toggleOffDay();
  assert.equal(c.getLog(K).off,true);assert.equal(c.dayState(K),'off');
  open(c,'2026-12-26');c.gapPending();assert.equal(c.getLog(K).off,true);
});
test('V615 a ledger-only finished day and an ask held before completion stay answered',()=>{
  const c=setup(false);open(c,'2026-12-11');assert.equal(c.gapPending()[K],1);c.todayHoldHtml();
  c.save('bth_done_ledger',{removedFromRecentList:K});
  assert.equal(c.gapPending()[K],undefined);assert.ok(!c.unloggedDays(14).includes(K));
  assert.ok(!c.awayGap().includes(K));assert.equal(c.todayHoldHtml(),'');
  assert.equal(c.gapUnanswered(K,'',{},'2026-12-11'),false);
  assert.equal(c.setOffDays([K],true),0);open(c,'2026-12-26');c.gapPending();assert.ok(!c.getLog(K).off);
});
