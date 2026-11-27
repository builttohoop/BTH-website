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

test('V208 O1 first money save closes the form and preserves past snapshots',()=>{
  const c=app();c.twWeek(0,true);const old=c.twWeek(-1,true);assert.equal(old.snapshot.moneyGoal,null);
  assert.match(c.twMoneyHtml(),/SAVE GOAL/);
  c.el('tw-money-goal').focus=()=>{};
  for(const value of ['0','']){c.el('tw-money-goal').value=value;c.twSetMoneyGoal();assert.equal(c.lastToast,'Enter a goal above $0');assert.match(c.twMoneyHtml(),/SAVE GOAL/);}
  c.el('tw-money-goal').value='500';c.twSetMoneyGoal();assert.doesNotMatch(c.twMoneyHtml(),/SAVE GOAL/);assert.match(text(c.twMoneyHtml()),/\$0 of \$500 · \$500 to go/);
  c.twMoneyEdit(true);assert.match(c.twMoneyHtml(),/SAVE GOAL/);c.twMoneyEdit(false);assert.doesNotMatch(c.twMoneyHtml(),/SAVE GOAL/);
  assert.equal(old.snapshot.moneyGoal,null);c.twOffset=-1;assert.doesNotMatch(c.twMoneyHtml(),/SAVE GOAL/);assert.match(c.twMoneyHtml(),/no goal that week/);
  const sun=app({},'2026-11-22T21:00:00-05:00');sun.twWeek(0,true);sun.el('tw-money-goal').value='500';sun.twSetMoneyGoal();assert.doesNotMatch(sun.twMoneyHtml(),/SAVE GOAL/);
  // On a Sunday an edit or a removal still reaches this week; a past week keeps the goal it had.
  const prev=sun.twWeek(-1,true);prev.snapshot.moneyGoal=300;
  sun.twMoneyEdit(true);sun.el('tw-money-goal').value='1000';sun.twSetMoneyGoal();assert.match(text(sun.twMoneyHtml()),/of \$1,?000/);assert.equal(sun.twWeek(0,false).snapshot.moneyGoal,1000);
  sun.twClearMoneyGoal();assert.equal(sun.lastToast,'Money goal removed');assert.match(sun.twMoneyHtml(),/SAVE GOAL/);assert.equal(sun.twWeek(0,false).snapshot.moneyGoal,null);assert.equal(prev.snapshot.moneyGoal,300);
  // Saying no to the question leaves the goal alone.
  const no=app();no.twWeek(0,true);no.el('tw-money-goal').value='500';no.twSetMoneyGoal();no.confirm=()=>false;no.twClearMoneyGoal();assert.doesNotMatch(no.twMoneyHtml(),/SAVE GOAL/);assert.equal(no.TW.moneyGoal,500);
});

test('V209 O2 a protein save updates that day in THIS WEEK at once',()=>{
  const c=app({},'2026-11-18T21:00:00-05:00');c.activeLogKey=c.OPERATOR_STATE.activeDayId;
  const today=c.dayLabelOf(c.activeLogKey),goal=c.getGoals().protein,F='nutrition-protein-fill-',V='nutrition-protein-value-';assert.equal(today,'2026-11-18');
  const render=()=>vm.runInContext('('+source.match(/function renderNutrition\(\)\{[\s\S]*?\n\}/)[0]+')()',c);
  render();const first=c.el('tab-nutrition').innerHTML;assert.equal((first.match(/id="nutrition-protein-fill-/g)||[]).length,7);assert.equal((first.match(/id="nutrition-protein-value-/g)||[]).length,7);
  for(const value of ['170','0','',String(goal),String(goal+40),'170']){
    c.dbNut('protein',value,'protein-bar','bar-gold',goal);c.flushFieldSaves();const expected=c.nutritionProtein(value,goal);
    assert.equal(c.el(V+today).textContent,+value?value+'g':'—');assert.equal(c.el(F+today).style.width,expected.pct+'%');
    // The bar turns gold at the goal and back again without a re-render.
    assert.equal(c.el(F+today).style.background,+value>=goal?'var(--gold)':'');
    render();assert.ok(c.el('tab-nutrition').innerHTML.includes('id="'+F+today+'" style="width:'+expected.pct+'%;'+(+value>=goal?'background:var(--gold)':'')+'"'));assert.ok(c.el('tab-nutrition').innerHTML.includes('id="'+V+today+'">'+expected.text+'<'));
  }
  c.el(V+today).textContent='keep';c.el(F+today).style.width='keep';
  c.dbNut('carbs','80','carbs-bar','bar-blue',100);c.flushFieldSaves();assert.equal(c.el(V+today).textContent,'keep');assert.equal(c.el(F+today).style.width,'keep');
  // Protein logged late for Tuesday lands on Tuesday's row, not on today's.
  assert.equal(c.catchUpDay('2026-11-17'),true);c.dbNut('protein','150','protein-bar','bar-gold',goal);c.flushFieldSaves();
  assert.equal(c.el(V+'2026-11-17').textContent,'150g');assert.equal(c.el(F+'2026-11-17').style.width,c.nutritionProtein('150',goal).pct+'%');assert.equal(c.el(V+today).textContent,'keep');assert.equal(c.el(F+today).style.width,'keep');
});

test('V210 O3 off range confirmation handles one day and future ranges',()=>{
  const cases=[['2026-11-25','2026-11-25','Mark Wednesday, Nov 25 off? Off days skip grades and streaks.'],['2026-11-27','2026-11-27','Mark Friday, Nov 27 off? It turns off when that day comes. Off days skip grades and streaks.'],['2026-11-22','2026-11-26','Mark 5 days off? Off days skip grades and streaks.'],['2026-11-27','2026-12-01','Mark 5 days off? They turn off as each day comes. Off days skip grades and streaks.'],['2026-11-25','2026-11-29','Mark 5 days off? 3 are still to come and turn off as each day comes. Off days skip grades and streaks.']];
  for(const [from,to,expected] of cases){const c=app({},'2026-11-26T21:00:00-05:00');c.confirm=m=>{c.asked=m;return true;};c.setOffRange(from,to);assert.equal(c.asked,expected);}
});

test('V211 O4 catch-up remembers promised days after the first full log',()=>{
  const c=app({},'2026-10-21T21:00:00-04:00');c.setLog(c.OPERATOR_STATE.activeDayId,{...FULL});go(c,'2026-11-01');
  const days=Object.keys(c.gapPending()).filter(c.catchUpOk).sort();assert.equal(days.length,7);assert.equal(days[0],'2026-10-25');
  c.catchUpDay(days[0]);c.setLog(c.activeLogKey,{...FULL});assert.equal(c.catchUpNext(days[0]),days[1]);
  for(let i=1;i<days.length;i++){c.catchUpDay(days[i]);c.setLog(c.activeLogKey,{...FULL});assert.equal(c.catchUpNext(days[i]),days[i+1]||'');}
  c.returnToToday();assert.deepEqual(plain(c.catchUpWalk),[]);assert.equal(c.catchUpNext(days[0]),Object.keys(c.gapPending()).sort().filter(k=>k>days[0]&&c.catchUpOk(k))[0]||'');
  c.catchUpDay(days[0]);c.catchUpWalk=days;c.setLog(days[1],{off:true});assert.equal(c.catchUpNext(days[0]),days[2]);
  go(c,'2026-11-02');assert.deepEqual(plain(c.catchUpWalk),[]);
  // Round 14, quick C15: once the first day has a log, the days after it can stop being asked about (a
  // short gap is not a question). The list made at the first tap still offers them, in date order.
  const w=app({},'2026-10-21T21:00:00-04:00');w.setLog(w.OPERATOR_STATE.activeDayId,{...FULL});go(w,'2026-11-01');
  const all=Object.keys(w.gapPending()).filter(w.catchUpOk).sort();assert.equal(all.length,7);
  // With no list yet, NEXT falls back to the days still asked about, and never offers the open day.
  assert.equal(w.catchUpNext(all[0]),all[1]);assert.equal(w.catchUpNext(all[6]),'');
  const real=w.gapPending;w.gapPending=()=>({[all[1]]:1,[all[4]]:1});
  w.catchUpDay(all[2]);assert.deepEqual(plain(w.catchUpWalk),[all[1],all[2],all[4]]);
  w.gapPending=()=>({});assert.equal(w.catchUpNext(all[2]),all[4]);
  // Opening another day mid-walk keeps the list, so NEXT still leads back to the day he opened first.
  w.catchUpDay(all[1]);assert.deepEqual(plain(w.catchUpWalk),[all[1],all[2],all[4]]);assert.equal(w.catchUpNext(all[1]),all[2]);
  // A day that is not in the last 7 is never offered, even if it is on the list.
  w.catchUpWalk=['2026-11-05'];assert.equal(w.catchUpNext(all[6]),'');w.gapPending=real;
  // A later day end that reopens yesterday is also a way out of the walk.
  const r=app({},'2026-11-16T21:00:00-05:00');r.clock('2026-11-17T07:00:00-05:00');r.autoRollover();assert.equal(r.dayLabelOf(r.OPERATOR_STATE.activeDayId),'2026-11-17');
  r.catchUpWalk=['2026-11-12'];r.setOpCutoff('09:00');assert.equal(r.dayLabelOf(r.OPERATOR_STATE.activeDayId),'2026-11-16');assert.deepEqual(plain(r.catchUpWalk),[]);
  // Each way out of the walk drops the list: the Today tab, VIEW YESTERDAY, and LOG TO the day just closed.
  c.document.querySelector=q=>q==='.tab.active'?{id:'tab-today'}:null;
  for(const leave of [()=>{c.activeLogKey='2026-11-01';c.switchTab('today',c.el('nav-today'));},()=>c.switchToYesterday(),()=>{c.clock('2026-11-03T07:00:00-05:00');c.autoRollover();assert.ok(c.lateLogDayId());c.catchUpWalk=['2026-10-30'];assert.equal(c.logToClosedDay(),true);}]){c.catchUpWalk=['2026-10-30'];leave();assert.deepEqual(plain(c.catchUpWalk),[]);}
});

test('V212 O5 past Sunday momentum uses its week and Today uses the new week',()=>{
  // Week A asks for 1 read, week B for 4: a past week is graded against its own target, not this week's.
  const c=app({},'2026-11-15T21:00:00-05:00');c.TW.anchor={date:'2026-11-09',week:'A'};c.TW.minimums=[{id:'read',label:'Read',target:1,targets:{A:1,B:4},unit:'days'}];const w=c.twWeek(0,true);w.checks[6]={read:true};c.twSave();
  go(c,'2026-11-16');c.activeLogKey='2026-11-15';const past=c.twWeekStats(c.twRead(-1),-1).pct,now=c.twWeekStats(c.twRead(0),0).pct;assert.equal(past,100);assert.notEqual(c.twWeekStats(c.twRead(-1),0).pct,100);assert.notEqual(past,now);assert.match(c.amberTodayHero(),new RegExp('>'+past+'%<'));
  c.returnToToday();assert.match(c.amberTodayHero(),new RegExp('>'+now+'%<'));
});
