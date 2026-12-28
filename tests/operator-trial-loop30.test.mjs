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
test('V217 Q1 removing a goal keeps totals, logging, entries and one set-goal card',()=>{
  const c=app();c.el('tw-money-goal').value='500';c.twSetMoneyGoal();
  for(const [amt,note] of [['27','Membership'],['97','Program']]){c.el('tw-amt').value=amt;c.el('tw-note').value=note;c.twAddMoney();}
  c.twClearMoneyGoal();const h=c.twMoneyHtml();
  for(const pattern of [/SET YOUR MONEY GOAL/,/Previous week/,/Next week/,/\$124/,/no goal set/,/LOG MONEY/,/Membership/,/Program/,/\$27\.00/,/\$97\.00/])assert.match(h,pattern);
  assert.equal((h.match(/SAVE GOAL/g)||[]).length,1);assert.doesNotMatch(h,/Edit goal|tw-bar|>Cancel<|Remove money goal/);
  assert.ok(h.indexOf('SET YOUR MONEY GOAL')<h.indexOf('tw-weeknav'));
  // Explicit editing can always be cancelled even when no goal exists.
  c.twMoneyEdit(true);assert.match(c.twMoneyHtml(),/>Cancel</);assert.doesNotMatch(c.twMoneyHtml(),/LOG MONEY|Remove money goal/);c.twMoneyEdit(false);assert.match(c.twMoneyHtml(),/LOG MONEY/);
  c.el('tw-money-goal').value='400';c.twSetMoneyGoal();assert.equal(c.twMoneyEditing,false);assert.doesNotMatch(c.twMoneyHtml(),/tw-money-goal/);
});

test('V218 Q1 a past week without a goal keeps navigation and entries without a goal form',()=>{
  const c=app(),past=c.twWeek(-1,true);past.money.push({id:'old-money',amt:124,note:'Past entries',opDate:'2026-11-12'});assert.equal(past.snapshot.moneyGoal,null);
  c.el('tw-money-goal').value='300';c.twSetMoneyGoal();c.twOffset=-1;const h=c.twMoneyHtml();
  for(const pattern of [/Previous week/,/Next week/,/Past entries/,/\$124/,/no goal that week/,/LOG MONEY/])assert.match(h,pattern);
  assert.doesNotMatch(h,/tw-money-goal|SAVE GOAL|Edit goal|tw-bar/);c.twShift(-1);assert.equal(c.twOffset,-2);assert.match(c.twMoneyHtml(),/Previous week/);assert.equal(c.TW.moneyGoal,300);
});

test('V219 Q1 editing belongs to this week and navigation resets it',()=>{
  const c=app();c.el('tw-money-goal').value='500';c.twSetMoneyGoal();
  c.twMoneyEdit(true);assert.match(c.twMoneyHtml(),/EDIT MONEY GOAL/);assert.doesNotMatch(c.twMoneyHtml(),/LOG MONEY/);c.twShift(-1);assert.equal(c.twMoneyEditing,false);assert.doesNotMatch(c.twMoneyHtml(),/tw-money-goal/);
  c.twShift(1);c.twMoneyEdit(true);c.twMoneyEdit(false);const h=c.twMoneyHtml();assert.match(h,/of \$500/);assert.match(h,/tw-bar-fill/);assert.equal((h.match(/Edit goal/g)||[]).length,1);assert.doesNotMatch(h,/tw-money-goal/);
  const old=c.twWeek(-2,true);old.snapshot.moneyGoal=500;c.twOffset=-2;assert.match(c.twMoneyHtml(),/of \$500/);assert.match(c.twMoneyHtml(),/tw-bar-fill/);assert.doesNotMatch(c.twMoneyHtml(),/Edit goal/);
});

test('V220 Q2 missed lapsed days ask with exact future streaks and cancel leaves all data alone',()=>{
  const c=app(),L=['2026-11-10','2026-11-11'];
  for(let d=1;d<=16;d++){const k='2026-11-'+String(d).padStart(2,'0'),day=c.ensureOperatorDay(k);day.submitted=k!==c.OPERATOR_STATE.activeDayId;c.setLog(day.id,L.includes(k)?{off:true,offAuto:true}:{...FULL,gymDay:true});}
  c.save('bth_gap_lapsed',L);c.save('bth_gap_lapsed_seen',['2026-11-16']);c.save('bth_gap_floor','2026-10-31');
  c.activeLogKey=c.OPERATOR_STATE.activeDayId;assert.match(c.originalToday(),/COUNTED AS DAYS OFF/);
  const before=plain(c.streaksNow()),state=JSON.stringify(c.OPERATOR_STATE),keys=['bth_gap_lapsed','bth_gap_lapsed_seen','bth_gap_floor',c.OPERATOR_STATE_KEY],stored=keys.map(k=>c.localStorage.getItem(k));
  const storage=()=>Object.fromEntries(Array.from({length:c.localStorage.length},(_,i)=>{const k=c.localStorage.key(i);return[k,c.localStorage.getItem(k)];})),all=storage(),version=c.KEEP_V,cache=c.KEEP;
  const asked=[];c.confirm=m=>{asked.push(m);return false;};assert.equal(c.lapseMissed(),false);
  assert.match(asked[0],/^Count \d+ days? as missed\? Streaks become BTH \d+ · Gym \d+ · Read \d+\.$/);
  assert.deepEqual(keys.map(k=>c.localStorage.getItem(k)),stored);assert.deepEqual(storage(),all);assert.equal(JSON.stringify(c.OPERATOR_STATE),state);assert.equal(c.KEEP_V,version);assert.equal(c.KEEP,cache);assert.deepEqual(plain(c.streaksNow()),before);assert.equal(c.lastToast,undefined);
  for(const k of L){assert.equal(c.getLog(k).off,true);assert.equal(c.getLog(k).offAuto,true);}assert.match(c.originalToday(),/COUNTED AS DAYS OFF/);
  for(let i=0;i<8;i++){c.save('bth_probe',i);assert.deepEqual(plain(c.streaksNow()),before,'no preview number is served from the cache after '+(i+1)+' later saves');}
  let duration;c.toast=(msg,ms)=>{c.lastToast=msg;duration=ms;};c.confirm=m=>{asked.push(m);return true;};assert.equal(c.lapseMissed(),true);
  for(const k of L){assert.equal(Object.hasOwn(c.getLog(k),'off'),false);assert.equal(Object.hasOwn(c.getLog(k),'offAuto'),false);}
  const now=c.streaksNow(),numbers='BTH '+now.bth+' · Gym '+now.gym+' · Read '+now.read+'.';assert.ok(now.bth<before.bth);assert.ok(now.gym<before.gym);assert.ok(now.read<before.read);
  assert.equal(asked[0],'Count 2 days as missed? Streaks become '+numbers);assert.equal(asked[1],asked[0]);assert.equal(c.lastToast,'2 days counted as missed. '+numbers);assert.equal(duration,3600);assert.doesNotMatch(c.originalToday(),/COUNTED AS DAYS OFF/);
  assert.deepEqual(plain(c.load('bth_gap_lapsed')),[]);assert.deepEqual(plain(c.load('bth_gap_lapsed_seen')),[]);assert.equal(c.load('bth_gap_floor'),L[1]);
});

test('V221 Q2 singular lapsed day asks once and an empty lapse does not ask',()=>{
  const c=app(),k='2026-11-15',day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,{off:true,offAuto:true});c.save('bth_gap_lapsed',[k]);
  const asked=[];c.confirm=m=>{asked.push(m);return true;};assert.equal(c.lapseMissed(),true);assert.match(asked[0],/^Count 1 day as missed\?/);assert.match(c.lastToast,/^1 day counted as missed\./);
  assert.equal(c.lapseMissed(),false);assert.equal(asked.length,1);assert.deepEqual(plain(c.load('bth_gap_lapsed')),[]);assert.deepEqual(plain(c.load('bth_gap_lapsed_seen')),[]);
});
