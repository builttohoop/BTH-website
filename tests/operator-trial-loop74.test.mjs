// Trial loop 74: every unanswered banner has a reachable answer card.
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
  c.originalToday=c.renderToday;c.el=el;c.toast=msg=>{c.lastToast=msg;};c.renderToday=()=>{};c.renderWeek=()=>{};
  c.downloadFile=(name,body)=>{c.download={name,body};};
  return Object.assign(c,{clock:s=>now=+new Date(s)});
}
const text=h=>String(h).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
const go=(c,day)=>{c.clock(day+'T21:00:00-04:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;};

const plain=x=>JSON.parse(JSON.stringify(x));
function skipped(n){
  const c=app({bth_cockpit_migrated_v1:true},'2027-06-02T21:00:00-04:00');
  c.setLog('2027-06-02',{reading:true});
  go(c,c.ckAddDays('2027-06-02',n+1));c.gapSeen();
  return c;
}
// Unlike the stock harness's element factory, missing DOM ids must return null.
function mount(c,h){
  const nodes=new Map([...h.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],{scrollIntoView:opts=>{c.scrolled={id:m[1],...opts};}}]));
  c.document.getElementById=id=>nodes.get(id)||null;
}
function answerable(c,n,target){
  const keys=plain(c.gapOwedDays()),h=c.renderCockpitHtml(c.getLog(c.activeLogKey));
  assert.equal(keys.length,n);assert.equal(text(c.gapBannerHtml()),`${n} days not answered ↓`);
  assert.match(h,new RegExp(`id="${target}"`));
  assert.equal((h.match(/id="(?:welcome-back|today-hold)"/g)||[]).length,1);
  assert.deepEqual(Object.keys(plain(c.load('bth_gap_asked'))).sort(),keys,'the card asks about exactly the banner days');
  assert.equal(c.unansweredCounts().held,n);
  for(const k of keys)assert.equal(c.dayState(k),'pending',k+' stays out of the missed grade');
  mount(c,h);assert.equal(c.gapJump(),true);assert.deepEqual(c.scrolled,{id:target,behavior:'smooth',block:'center'});
  return h;
}
for(const n of [8,12])test(`V${n===8?490:491} ${n}-day skip stays answerable after the away card stops showing`,()=>{
  const c=skipped(n),first=plain(c.gapOwedDays());
  assert.equal(c.unansweredCounts().recent,7);
  assert.match(text(answerable(c,n,'welcome-back')),new RegExp(`${n} days not logged`));
  // He logs his return day, then reopens tomorrow. The whole earlier gap still holds,
  // but awayGap stops at the answered return day so welcomeBackHtml is now empty.
  const returned=c.dayLabelOf(c.activeLogKey);c.setLog(returned,{reading:true});
  go(c,c.ckAddDays(returned,1));c.gapSeen();
  assert.deepEqual(plain(c.awayGap()),[]);assert.equal(c.welcomeBackHtml(),'');assert.equal(c.lapseHtml(),'');
  assert.deepEqual(plain(c.gapOwedDays()),first);
  assert.notEqual(c.todayHoldHtml(),'');assert.equal(c.todayHoldHtml(true),'','legacy top flag suppresses the cockpit fallback');
  const h=answerable(c,n,'today-hold');
  assert.match(h,/class="card"[^>]*><div class="card-title">ANSWER TODAY/);
  assert.match(text(h),new RegExp(`${n-6} earlier days`));
  assert.match(h,/onclick="holdOff\(\)"/);assert.match(h,/onclick="holdMissed\(\)"/);
  assert.match(h,/onclick="catchUpDay\('/);
});
test('V492 nothing pending means no gold line or answer card',()=>{
  const c=app({bth_cockpit_migrated_v1:true},'2027-06-02T21:00:00-04:00');
  assert.equal(c.gapBannerHtml(),'');assert.equal(c.unansweredCounts().total,0);
  const h=c.renderCockpitHtml(c.getLog(c.activeLogKey));assert.doesNotMatch(h,/id="(?:gap-jump|welcome-back|today-hold)"/);
  mount(c,h);assert.equal(c.gapJump(),false);
});
test('V493 answering DAYS OFF clears every counted day, including days too old to log',()=>{
  const c=skipped(12);answerable(c,12,'welcome-back');const keys=plain(c.gapOwedDays());
  const returned=c.dayLabelOf(c.activeLogKey);c.setLog(returned,{reading:true});go(c,c.ckAddDays(returned,1));
  answerable(c,12,'today-hold');assert.equal(c.holdOff(),12);
  for(const k of keys)assert.equal(c.getLog(k).off,true,k);
  assert.equal(c.gapBannerHtml(),'');assert.equal(c.unansweredCounts().held,0);
  assert.doesNotMatch(c.renderCockpitHtml(c.getLog(c.activeLogKey)),/id="(?:gap-jump|welcome-back|today-hold)"/);
});
test('V494 expired asks become days off and are absent from the gold count',()=>{
  const c=skipped(8);answerable(c,8,'welcome-back');const keys=plain(c.gapOwedDays());
  const returned=c.dayLabelOf(c.activeLogKey);c.setLog(returned,{reading:true});
  // Explicit days off during this later absence create no new unanswered days.
  c.setOffRange(c.ckAddDays(returned,1),c.ckAddDays(returned,15));go(c,c.ckAddDays(returned,15));
  assert.equal(c.unansweredCounts().total,0);assert.equal(c.gapBannerHtml(),'');
  for(const k of keys){assert.equal(c.getLog(k).offAuto,true);assert.equal(c.dayState(k),'off');}
  const h=c.renderCockpitHtml(c.getLog(c.activeLogKey));assert.match(h,/id="gap-lapsed"/);
  mount(c,h);assert.equal(c.gapJump(),true);assert.equal(c.scrolled.id,'gap-lapsed');
});
test('V495 full Today renders one reachable fallback even if streak calculation is unavailable',()=>{
  const c=skipped(8);c.welcomeBackHtml();const returned=c.dayLabelOf(c.activeLogKey);
  c.setLog(returned,{reading:true});go(c,c.ckAddDays(returned,1));
  c.updateBests=()=>{throw new Error('streak calculation unavailable');};
  c.originalToday();const h=c.el('tab-today').innerHTML;
  assert.equal((h.match(/id="today-hold"/g)||[]).length,1);
  assert.ok(h.indexOf('id="today-hold"')<h.indexOf('id="health-log"'));
  assert.match(text(h),/8 days not answered ↓/);
  mount(c,h);assert.equal(c.gapJump(),true);assert.equal(c.scrolled.id,'today-hold');
});
test('V496 welcome card excludes a quiet day just as the gold count does',()=>{
  const c=skipped(8),quiet=c.gapOwedDays()[0];
  // Isolate the quiet-day policy from the card: awayGap still includes this date.
  c.gapQuietFn=()=>k=>k===quiet;c.save('bth_gap_asked',{});
  assert.equal(c.awayGap().length,8);assert.equal(c.unansweredCounts().total,7);
  const h=answerable(c,7,'welcome-back');assert.match(text(h),/7 days not logged/);
  assert.equal(c.load('bth_gap_asked')[quiet],undefined);
});
test('V497 with streaks working, full Today still shows the answer card once (not twice)',()=>{
  const c=skipped(8);c.welcomeBackHtml();const returned=c.dayLabelOf(c.activeLogKey);
  c.setLog(returned,{reading:true});go(c,c.ckAddDays(returned,1));
  c.originalToday();const h=c.el('tab-today').innerHTML;
  assert.match(h,/id="today-streaks"/);
  assert.equal((h.match(/id="today-hold"/g)||[]).length,1);
});
