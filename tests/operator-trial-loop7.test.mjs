// Trial loop 7: fixes from the round-4 year trials (TR-20261125-06..10). Real page script, fake clock.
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

test('V1 a dollar amount makes a task money; "pay" does too; "paid ads" does not',()=>{
  const c=app(),imp=s=>c.parseQuickAdd(s).importance;
  for(const s of ['pay the editor $150','send $40 to the ref','$200 sponsor deposit follow up','pay the editor for October','Refund Marcus $27','chase the $ 90 invoice','paying the ref Friday'])assert.equal(imp(s),'money',s);
  assert.equal(c.parseQuickAdd('pay the editor $150').title,'Pay the editor $150','the amount stays in the title');
  for(const s of ['Post the paid ads recap','review paid traffic numbers','plan the paid social test','email the leads','film the drill','payback drill video'])assert.equal(imp(s),'normal',s);
  assert.equal(imp('they paid the invoice'),'money','"paid" on its own is still a payment word');
  assert.equal(imp('someday: buy the $20 cones'),'low','an explicit low marker wins over an amount');
});

test('V2 a task due today or late is on the first screen, even behind seven money rows',()=>{
  const tasks=[];
  for(let i=0;i<8;i++)tasks.push({id:'m'+i,title:'Money '+i,status:'open',importance:'money',addedAt:'2026-11-0'+(i+1)+'T10:00:00-05:00',fieldsAt:{}});
  tasks.push({id:'today',title:'Go live with the launch',status:'open',date:'2026-11-16',addedAt:'2026-08-01T10:00:00-04:00',fieldsAt:{}});
  tasks.push({id:'late',title:'Renew the domain',status:'open',date:'2026-11-13',addedAt:'2026-08-01T10:00:00-04:00',fieldsAt:{}});
  tasks.push({id:'later',title:'Next week thing',status:'open',date:'2026-11-20',addedAt:'2026-08-01T10:00:00-04:00',fieldsAt:{}});
  tasks.push({id:'none',title:'No day thing',status:'open',addedAt:'2026-11-02T10:00:00-05:00',fieldsAt:{}});
  tasks.push({id:'gone',title:'Long gone',status:'open',date:'2026-11-01',addedAt:'2026-08-01T10:00:00-04:00',fieldsAt:{}});
  const c=app(hub(tasks)),v=c.rankView(),ids=Array.from(v.shown,t=>t.id);
  assert.deepEqual(ids.slice(0,7),['m0','m1','m2','m3','m4','m5','m6'],'the rank is unchanged: money first');
  assert.ok(ids.includes('today'),'due today shows without SHOW ALL');assert.ok(ids.includes('late'),'three days late shows too');
  assert.ok(ids.includes('later')&&ids.includes('none'),'round 11 (breaks C10): money does not use up the top 7, so the next plain work shows too');
  assert.ok(ids.includes('m7'),'round 5 (breaks C1): the eighth money row is on the first screen too');
  assert.ok(ids.includes('gone'),'the three most recently due OLD rows remain visible');
  assert.equal(v.hidden,0,'every fresh row fits: 8 money plus 4 plain');
  const h=text(c.rankListHtml());assert.match(h,/Go live with the launch/);assert.match(h,/Renew the domain .*LATE/);assert.doesNotMatch(h,/SHOW ALL/);
  c.clock('2026-11-17T21:00:00-05:00');
  assert.ok(Array.from(c.rankView().shown,t=>t.id).includes('today'),'the next night it is late and still on screen');
});

test('V3 a row moved between dated rows stays between them on the days after',()=>{
  const A='2026-08-01T10:00:00-04:00',tasks=[
    {id:'d1',title:'Due tomorrow',status:'open',date:'2026-11-17',addedAt:A,fieldsAt:{}},
    {id:'d2',title:'Due in three days',status:'open',date:'2026-11-19',addedAt:A,fieldsAt:{}},
    {id:'d3',title:'Due next week',status:'open',date:'2026-11-24',addedAt:A,fieldsAt:{}},
    {id:'u1',title:'No day one',status:'open',addedAt:'2026-11-01T10:00:00-05:00',fieldsAt:{}},
    {id:'u2',title:'No day two',status:'open',addedAt:'2026-11-02T10:00:00-05:00',fieldsAt:{}}];
  const c=app(hub(tasks)),order=()=>Array.from(c.rankView().shown,t=>t.id);
  assert.deepEqual(order(),['d1','d2','d3','u1','u2']);
  assert.equal(c.rankStep('u2',-1),true);assert.equal(c.rankStep('u2',-1),true);assert.equal(c.rankStep('u2',-1),true);
  assert.deepEqual(order(),['d1','u2','d2','d3','u1'],'three MOVE UPs put it between the first two dated rows');
  for(const day of ['2026-11-17','2026-11-18','2026-11-19','2026-11-22','2026-11-25','2026-11-29']){
    c.clock(day+'T21:00:00-05:00');const old=new Set(Array.from(c.rankView().old,t=>t.id)),o=order().filter(id=>['d1','u2','d2','d3'].includes(id)&&!old.has(id));
    assert.deepEqual(o,['d1','u2','d2','d3'].filter(id=>o.includes(id)),'on '+day+' the pinned row is still where it was put');
    if(day<'2026-11-30')assert.ok(c.rankPinned(c.hubLoad().tasks.find(t=>t.id==='u2'),c.Date.now()),'still pinned on '+day);
  }
  // The order of dated rows by themselves has not changed: sooner first, no day last, late work on top.
  const k=(t,at)=>c.rankKey(t,+new Date(at));
  const a={id:'a',status:'open',date:'2026-11-10',addedAt:A},b={id:'b',status:'open',date:'2026-11-16',addedAt:A},n={id:'n',status:'open',addedAt:A},m={id:'m',status:'open',importance:'money',addedAt:'2026-11-10T10:00:00-05:00'};
  const at='2026-11-16T21:00:00-05:00';
  assert.ok(k(m,at)<k(a,at)&&k(a,at)<k(b,at)&&k(b,at)<k(n,at),'money, then six days late, then due today, then no day');
  assert.equal(k(b,at),k(b,'2026-11-20T21:00:00-05:00'),'a key does not move with the clock');
  const at18='2026-11-18T21:00:00-05:00';assert.ok(c.rankIsOld(a,+new Date(at18)),'more than a week late is OLD');
  assert.ok(k(a,at18)>k(b,at18)&&k(a,at18)<k(n,at18),'round 20 (change C2): OLD ranks under fresh dated work and over no-day work');
  const older={id:'o',status:'open',date:'2026-10-01',addedAt:A};
  assert.ok(k(a,'2026-11-25T21:00:00-05:00')<k(older,'2026-11-25T21:00:00-05:00'),'in OLD, the most recently due is first');
});


// A night worker whose day ends at 09:00 (the change persona). The clock is Thu 2026-11-19 02:04, so the
// operator day is still Wednesday the 18th.
const NIGHT={bth_opday_cutoff:'09:00'};
test('V4 a typed clock time means one instant, worked out from how the day was named',()=>{
  const c=app(NIGHT,'2026-11-19T02:04:00-05:00');
  assert.equal(c.cutoffMinutes(),540,'the fixture really ends the day at 09:00');
  const plan=s=>{const p=c.parseQuickAdd(s),d=c.qaDate(p),w=p.time?c.qaWhen(d,p.time,30):null;return[d,w&&w.start];};
  // no day / today: the next time the clock reads that time
  assert.deepEqual(plan('pick up the uniform at 4pm'),['2026-11-19','2026-11-19T16:00:00-05:00']);
  assert.deepEqual(plan('today: pick up the uniform at 4pm'),['2026-11-19','2026-11-19T16:00:00-05:00'],'was ten hours in the past');
  assert.deepEqual(plan('today call the supplier at 3am'),['2026-11-18','2026-11-19T03:00:00-05:00'],'56 minutes from now, still Wednesday\'s day');
  assert.deepEqual(plan('tonight: stretch at 1am'),['2026-11-19','2026-11-20T01:00:00-05:00'],'1 AM has passed, so it is the next one');
  // tomorrow / in N days: operator days on; a time before the day end counts from the clock's date
  assert.deepEqual(plan('tomorrow: pay the phone bill at 6pm'),['2026-11-19','2026-11-19T18:00:00-05:00']);
  assert.deepEqual(plan('tomorrow call the supplier at 3am'),['2026-11-19','2026-11-20T03:00:00-05:00']);
  assert.deepEqual(plan('in 2 days film at 10pm'),['2026-11-20','2026-11-20T22:00:00-05:00']);
  // A weekday or date names an operator day; early times are the following calendar morning.
  assert.deepEqual(plan('Thu: call the supplier at 3am'),['2026-11-19','2026-11-20T03:00:00-05:00'],'Thursday 3 AM ends Thursday operator day');
  assert.deepEqual(plan('Fri: call the supplier at 3am'),['2026-11-20','2026-11-21T03:00:00-05:00']);
  assert.deepEqual(plan('Thu: stretch at 1am'),['2026-11-19','2026-11-20T01:00:00-05:00'],'Thursday operator day has not reached its early morning yet');
  assert.deepEqual(plan('Wed: film at 4pm'),['2026-11-25','2026-11-25T16:00:00-05:00']);
  assert.deepEqual(plan('Nov 21: film at 4am'),['2026-11-21','2026-11-22T04:00:00-05:00']);
  assert.deepEqual(plan('next Tue film at 10am'),['2026-11-24','2026-11-24T10:00:00-05:00']);
  // no time: the day words are unchanged
  assert.deepEqual(plan('today film the drill'),['2026-11-18',null]);assert.deepEqual(plan('tomorrow film the drill'),['2026-11-19',null]);
  assert.deepEqual(plan('Thu film the drill'),['2026-11-19',null]);assert.deepEqual(plan('film the drill'),[c.ckToday(),null]);
  // The preview names the operator day, matching the row and move box. Round 20 (nights C2): a time after midnight
  // shows its own calendar morning and whose night it is.
  assert.equal(c.qaSummary(c.parseQuickAdd('Fri: call the supplier at 3am')),'Call the supplier → Sat, Nov 21 · 3:00 AM (Fri night) · 30 min');
  assert.ok(c.qaSummary(c.parseQuickAdd('today call the supplier at 3am')).includes('→ Thu, Nov 19 · 3:00 AM (Wed night) · '));
  // Default 06:00 end: Friday 5 AM ends Friday operator day on Saturday morning.
  const d=app({},'2026-11-16T21:00:00-05:00'),dp=s=>{const p=d.parseQuickAdd(s),k=d.qaDate(p);return[k,p.time?d.qaWhen(k,p.time,30).start:null];};
  assert.deepEqual(dp('Fri: open the gym at 5am'),['2026-11-20','2026-11-21T05:00:00-05:00']);
  assert.deepEqual(dp('tomorrow call the bank at 9am'),['2026-11-17','2026-11-17T09:00:00-05:00']);
  assert.deepEqual(dp('today call the bank at 9am'),['2026-11-17','2026-11-17T09:00:00-05:00'],'9 AM has passed today, so it is the next one');
  assert.deepEqual(dp('call the bank at 9am'),['2026-11-17','2026-11-17T09:00:00-05:00']);
});

test('V5 a typed task lands on the instant its row names, is not LATE before its time, and the Worker gets the same day',()=>{
  const c=app(NIGHT,'2026-11-19T02:04:00-05:00');
  c.el('qa-input').value='Fri: call the supplier at 3am';const t=c.quickAdd();
  assert.equal(t.date,'2026-11-20','it belongs to Friday operator day');assert.equal(t.when.start,'2026-11-21T03:00:00-05:00');
  let h=text(c.rankListHtml());assert.match(h,/Call the supplier .*Sat, Nov 21 3:00 AM · Fri night/);assert.doesNotMatch(h,/LATE/);
  c.el('qa-input').value='today: pick up the uniform at 4pm';const u=c.quickAdd();
  assert.equal(u.when.start,'2026-11-19T16:00:00-05:00');assert.doesNotMatch(text(c.rankListHtml()),/LATE/,'nothing typed for later today is late');
  // A time still ahead is never LATE, even on a row whose day reads as past.
  const v=app(hub([{id:'x',title:'Ahead',status:'open',date:'2026-11-15',when:{start:'2026-11-16T23:00:00-05:00',end:'2026-11-16T23:30:00-05:00'},addedAt:'2026-11-10T10:00:00-05:00',fieldsAt:{}},
    {id:'y',title:'Behind',status:'open',date:'2026-11-15',addedAt:'2026-11-10T10:00:00-05:00',fieldsAt:{}}]));
  h=text(v.rankListHtml());assert.doesNotMatch(h,/Ahead[^≡]*LATE/);assert.match(h,/Behind[^≡]*LATE/);
});

test('V6 the three newest tasks stay on the first screen; money due far out waits with the rest',()=>{
  const tasks=[];
  for(let i=0;i<9;i++)tasks.push({id:'o'+i,title:'Old no-day '+i,status:'open',addedAt:'2026-10-2'+i+'T10:00:00-04:00',fieldsAt:{}});
  tasks.push({id:'n1',title:'Reply to the gym owner',status:'open',addedAt:'2026-11-12T10:00:00-05:00',fieldsAt:{}});
  tasks.push({id:'n2',title:'Newer',status:'open',addedAt:'2026-11-13T10:00:00-05:00',fieldsAt:{}});
  tasks.push({id:'n3',title:'Newest',status:'open',addedAt:'2026-11-14T10:00:00-05:00',fieldsAt:{}});
  tasks.push({id:'n0',title:'Fourth newest',status:'open',addedAt:'2026-11-11T10:00:00-05:00',fieldsAt:{}});
  const c=app(hub(tasks)),ids=()=>Array.from(c.rankView().shown,t=>t.id);
  assert.deepEqual(ids(),['o0','o1','o2','o3','o4','o5','o6','n0','n1','n2','n3'],'top seven by rank, then everything from the last 7 days in its ranked place (round 10: was the three newest)');
  c.clock('2026-11-27T21:00:00-05:00');assert.deepEqual(ids(),['o0','o1','o2','o3','o4','o5','o6','n3'],'two weeks on only the one still inside 14 days shows');
  c.clock('2026-11-29T21:00:00-05:00');assert.deepEqual(ids(),['o0','o1','o2','o3','o4','o5','o6']);
  // Money
  const A='2026-08-01T10:00:00-04:00',at=s=>+new Date(s),k=(t,s)=>c.rankKey(t,at(s));
  const sale={id:'s',status:'open',importance:'money',date:'2026-12-20',addedAt:A},bill={id:'b',status:'open',importance:'money',date:'2026-11-25',addedAt:A},
    soon={id:'n',status:'open',date:'2026-11-18',addedAt:A},loose={id:'l',status:'open',importance:'money',addedAt:'2026-11-10T10:00:00-05:00'},none={id:'u',status:'open',addedAt:A};
  const now='2026-11-16T21:00:00-05:00';
  assert.ok(k(bill,now)<k(soon,now),'money due inside two weeks is still first');assert.ok(k(loose,now)<k(soon,now),'money with no day is still first');
  assert.ok(k(soon,now)<k(none,now)&&k(none,now)<k(sale,now),'round 16 (nights C6): money due in five weeks waits below the list');
  assert.ok(k(soon,'2026-11-20T21:00:00-05:00')<k(sale,'2026-11-20T21:00:00-05:00')&&k(sale,'2026-11-20T21:00:00-05:00')<k(none,'2026-11-20T21:00:00-05:00'),'30 days out it ranks by its day, with normal work');
  assert.ok(k(sale,'2026-12-05T21:00:00-05:00')>1000,'15 days out: still waiting');
  assert.ok(k(sale,'2026-12-06T21:00:00-05:00')<1000,'14 days out: money again');
  assert.ok(k(sale,'2027-01-10T21:00:00-05:00')<1000,'and money does not go OLD');
  assert.ok(c.rankMoneyIdle(sale,at('2027-03-01T21:00:00-05:00'))&&k(sale,'2027-03-01T21:00:00-05:00')<10000,'round 6: 71 quiet days past its day it asks STILL OWED?, still not OLD');
  assert.match(text(app(hub([{...sale,title:'Plan the holiday sale',fieldsAt:{}}])).rankListHtml()),/Plan the holiday sale .*MONEY/,'it keeps its MONEY tag while it waits');
});

test('V7 no room and nothing to choose is one line, not a sheet; a typed time keeps its time',()=>{
  const c=app();
  c.placeNoRoom('nope',{reason:'no_block',suggestion:null},{date:'2026-11-20'});
  assert.equal(c.lastToast,"No free BTH block in the next 14 days. It's on your list.");assert.doesNotMatch(c.rankListHtml()+String(c.placeSheetHtml()),/role="dialog"/);
  const d=app(hub([{id:'t1',title:'Call the bank',status:'open',date:'2026-11-17',when:{start:'2026-11-17T09:00:00-05:00',end:'2026-11-17T09:30:00-05:00'},addedAt:'2026-11-16T20:00:00-05:00',fieldsAt:{}}]));
  d.placeNoRoom('t1',{reason:'no_block',suggestion:{blockId:'b',blockTitle:'BTH block',date:'2026-11-18',start:'2026-11-18T10:00:00-05:00'}},{date:'2026-11-17',time:'09:00'});
  assert.equal(d.lastToast,'Kept at Tue, Nov 17 9:00 AM on your list. No BTH block covers that time.');assert.equal(String(d.placeSheetHtml()),'','no button that would move a time he typed');
  d.placeNoRoom('t1',{reason:'block_full',suggestion:{blockId:'b',blockTitle:'BTH block',date:'2026-11-18',start:'2026-11-18T10:00:00-05:00'}},{date:'2026-11-17'});
  assert.match(String(d.placeSheetHtml()),/PUT IT IN BTH BLOCK · Wed, Nov 18 10:00 AM/,'a real choice still gets the sheet');
});


test('V8 amounts owed stay money while the launch ad budget is a limit',()=>{
  const c=app();
  assert.equal(c.parseQuickAdd('$500 launch ad budget check').importance,'normal');
  for(const s of ['Order the banner $120','Pay the editor $200','Mon Nov 1: renew the app store fee $99'])assert.equal(c.parseQuickAdd(s).importance,'money',s);
});

// Four full days (Mon 9 to Thu 12), then nothing until he opens the app again on `open`.
const afterGap=open=>{
  const c=app({},'2026-11-09T21:00:00-05:00');
  for(const d of ['09','10','11','12']){c.clock('2026-11-'+d+'T21:00:00-05:00');c.autoRollover();c.setLog('2026-11-'+d,{...FULL,reading:true});}
  c.clock(open+'T21:00:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;return c;
};
test('V9 "ask me first, then count": an unanswered gap holds the streak and does not read Missed',()=>{
  let c=afterGap('2026-11-16');
  assert.deepEqual([...c.awayGap()],['2026-11-13','2026-11-14','2026-11-15']);
  assert.deepEqual(Object.keys(plain(c.gapPending())),['2026-11-13','2026-11-14','2026-11-15']);
  let s=c.updateBests();assert.equal(s.cur.bth,4,'the BTH streak is held');assert.equal(s.cur.read,4);assert.equal(s.cur.gym,4,'four sessions in a row (round 28: the two on rest days count), held too');
  assert.match(c.todayStreakText(s),/^Streaks · BTH 4 · Gym 4 · Read 4 · 3 unanswered days still holding streaks \(BTH 0 · Gym 0 · Read 0 if they count as missed\) · left unanswered, the oldest count as days off after Monday, Nov 30$/);
  assert.equal(c.dayState('2026-11-14'),'pending');
  assert.equal(c.reviewShift(-1),true);let w=text(c.renderWeekReview());
  assert.match(w,/Not answered yet/);assert.doesNotMatch(w,/Missed/);assert.match(w,/THAT WEEK — BTH PIPELINE/);assert.match(w,/STREAKS · AS OF TODAY/);
  assert.match(c.renderWeekReview(),/aria-label="[^"]*not answered yet/);
  // He says NO, MISSED: now they count.
  c.dismissGap('2026-11-15');s=c.updateBests();
  assert.equal(s.cur.bth,0);assert.equal(s.cur.read,0);assert.equal(c.dayState('2026-11-14'),'missed');
  w=text(c.renderWeekReview());assert.match(w,/Missed/);assert.doesNotMatch(w,/Not answered yet/);assert.doesNotMatch(w,/Gym day, no session/,'a day he called missed is plain Missed (round 17)');
  assert.doesNotMatch(c.todayStreakText(s),/held/);
  // He says YES, DAYS OFF: the streak carries on as if the gap were not there.
  c=afterGap('2026-11-16');assert.equal(c.gapOff(),3);s=c.updateBests();assert.equal(s.cur.bth,4);assert.doesNotMatch(c.todayStreakText(s),/held/);
  // Round 5: he logs today without answering a short gap. The card steps aside, but the days stay not answered
  // (held) and the line under the streaks still asks.
  c=afterGap('2026-11-16');c.setLog('2026-11-16',{sleep:'7'});assert.equal(Object.keys(plain(c.gapPending())).length,3);
  assert.equal(c.updateBests().cur.bth,4);assert.equal(c.dayState('2026-11-14'),'pending');assert.equal(c.welcomeBackHtml(),'');
  assert.match(text(c.todayHoldHtml()),/Nov 13.*Nov 15.*are not answered\. Left unanswered, they count as days off after Monday, Nov 30: your streaks keep going and the week grade leaves them out\..*LOG .* FIRST DAYS OFF MISSED/);
  // A week or more away is still asked about after he logs today, so it is still held.
  c=afterGap('2026-11-21');c.setLog('2026-11-21',{sleep:'7'});
  assert.equal(c.awayGap().length,8);assert.equal(Object.keys(plain(c.gapPending())).length,8);assert.equal(c.updateBests().cur.read,4);
  assert.match(c.todayStreakText(c.updateBests()),/8 unanswered days still holding streaks \(BTH 0 · Gym 0 · Read 0 if they count as missed\) · left unanswered, the oldest count as days off after Saturday, Dec 5$/);
  // One day: singular.
  c=afterGap('2026-11-14');assert.match(c.todayStreakText(c.updateBests()),/1 unanswered day still holding streaks \(BTH 0 · Gym 0 · Read 0 if they count as missed\) · left unanswered, the oldest count as days off after Saturday, Nov 28$/);
});

test('V10 the gap card says where LOG THEM starts and what is too old; the quiet line can log too',()=>{
  let c=afterGap('2026-11-16'),h=c.welcomeBackHtml();
  assert.match(h,/onclick="catchUpDay\('2026-11-13'\)">LOG THEM · FRI FIRST</);assert.doesNotMatch(text(h),/Only the last 7 days/);
  c=afterGap('2026-11-23');h=c.welcomeBackHtml();
  assert.match(text(h),/10 days not logged since Friday, Nov 13\. Were they days off\? Days off skip grades and streaks\. Only the last 7 days can still be logged\./);
  assert.match(h,/onclick="catchUpDay\('2026-11-16'\)">LOG THEM · MON FIRST</);
  c=afterGap('2026-11-14');assert.match(c.welcomeBackHtml(),/>LOG IT</);
  // Once today has a log the card retires and the quiet line carries both choices.
  c=afterGap('2026-11-16');c.setLog('2026-11-16',{sleep:'7'});assert.equal(c.welcomeBackHtml(),'');h=c.offRangeHtml();
  assert.match(text(h),/3 days not answered · mark them off · log Fri/);assert.match(h,/id="gap-line"[\s\S]*onclick="catchUpDay\('2026-11-13'\)"/);
});

test('V11 day pills: every day shows seven lit, one tap drops one day, the last day off pauses it (round 22 heavy C3)',()=>{
  const c=app({bth_schedule:[{id:'read',label:'Reading',time:'20:30'},{id:'gym',label:'Gym',time:'17:00',days:[6]}]});
  c.schedEditing=true;let h=c.renderScheduleHtml();
  assert.equal((h.match(/class="sched-day on"/g)||[]).length,8,'seven for the every-day item, one for Saturday gym');
  assert.equal(c.schedToggleDay(0,0),true);assert.deepEqual(plain(c.getSchedule()[0].days),[1,2,3,4,5,6],'tapping Sunday on an every-day item leaves the other six');
  assert.equal(c.schedToggleDay(0,0),true);assert.equal(c.getSchedule()[0].days,undefined,'all seven is every day again');
  assert.equal(c.schedToggleDay(1,6),true);assert.equal(c.lastToast,'Gym is paused: on no day until you tap one.');
  assert.equal(c.getSchedule()[1].paused,true,'saved as paused now');assert.deepEqual(plain(c.getSchedule()[1].days),[6],'its last day is kept for when he taps one back');
  h=c.renderScheduleHtml();assert.equal((h.match(/class="sched-day on"/g)||[]).length,7,'Gym shows no day lit');assert.match(h,/Paused: on no day\. Tap a day to bring it back/);
  assert.equal(c.schedToggleDay(1,0),true);assert.deepEqual(plain(c.getSchedule()[1].days),[0],'the next tap is the new day');assert.equal(c.getSchedule()[1].paused,undefined,'and it is back');
  assert.equal(c.schedToggleDay(1,0),true);c.schedSetEditing(false);
  assert.equal(c.getSchedule()[1].paused,true,'DONE with no day picked leaves it paused');assert.match(c.lastToast,/Gym is paused: on no day until you pick one/);assert.doesNotMatch(c.lastToast,/kept/);
});

test('V12 a routine time cannot be saved blank; a routine he saved is his even when it matches the sample',()=>{
  const c=app();
  assert.equal(c.updateSchedTime(1,''),false);assert.equal(c.lastToast,'A routine item needs a time. Kept 06:00.');assert.equal(c.getSchedule()[1].time,'06:00');
  assert.equal(c.updateSchedTime(1,'17:00'),true);assert.equal(c.getSchedule()[1].time,'17:00');
  const d=app({bth_schedule:plain(app().starterSchedule())});
  assert.equal(d.scheduleIsSample(),true,'untouched, it is still the sample');
  d.schedSetEditing(true);assert.equal(d.scheduleIsSample(),true);d.schedSetEditing(false);
  assert.equal(d.scheduleIsSample(),false,'DONE makes it his');assert.equal(d.lastToast,'Schedule saved ✓');
  d.schedReset();assert.equal(d.scheduleIsSample(),true,'a reset is the sample again');
});

test('V13 small truths: an all-day task shows no 12:00 AM, the sync line counts what is waiting, a rest day by the routine says so',()=>{
  const c=app(hub([{id:'a',title:'Renew the domain',status:'open',date:'2026-11-18',when:{start:'2026-11-18T00:00:00',end:'2026-11-18T23:59:00'},addedAt:'2026-11-16T10:00:00-05:00',fieldsAt:{}},
    {id:'b',title:'Call the bank',status:'open',date:'2026-11-18',when:{start:'2026-11-18T09:00:00-05:00',end:'2026-11-18T09:30:00-05:00'},addedAt:'2026-11-16T10:00:00-05:00',fieldsAt:{}}]));
  const h=text(c.rankListHtml());assert.match(h,/Renew the domain .*Wed, Nov 18/);assert.doesNotMatch(h,/12:00 AM/);assert.match(h,/Call the bank .*Wed, Nov 18 9:00 AM/);
  c.save('bth_hub_sync_v1',{key:'k'});const on=!!c.hubSyncKey();
  if(on){c.hubSyncState='ok';assert.match(text(c.hubSyncLine()),/^Synced ·/);c.save(c.OUTBOX_KEY,{items:[{},{}]});assert.match(text(c.hubSyncLine()),/^2 waiting to sync ·/);}
  assert.ok(on,'the fixture turned sync on');
  // Tue Nov 17 is not a gym day on a Mon/Wed/Fri routine he saved; the box was never ticked either way.
  const r=app({bth_schedule:plain(app().starterSchedule()),bth_schedule_mine:true},'2026-11-17T21:00:00-05:00');
  r.setLog('2026-11-17',{habitsV:2});r.activeLogKey='2026-11-17';
  assert.match(r.todayStreakText({cur:{bth:0,gym:0,read:0}}),/BTH work done, BTH hours logged or a BTH task finished$/);
  r.setLog('2026-11-17',{habitsV:2,gymDay:true,habits:{bthBlock:true}});assert.doesNotMatch(r.todayStreakText({cur:{bth:1,gym:0,read:0}}),/BTH counts a day/,'the hint goes once today counts');
});

test('V14 week review: a week of days off says so; reminders due together show together',()=>{
  const c=afterGap('2026-11-23');c.setOffRange('2026-11-16','2026-11-22');c.reviewShift(-1);
  const w=text(c.renderWeekReview());assert.match(w,/No grade this week/);assert.match(w,/7 days off\. A grade needs 2 logged days\./);assert.doesNotMatch(w,/Log at least 2 days/);
  // Gym and Post content both at 17:00, opened at 17:02 with no notification permission.
  const r=app({bth_schedule:[{id:'gym',label:'Gym',time:'17:00'},{id:'post',label:'Post content',time:'17:00'}],bth_schedule_mine:true},'2026-11-16T17:02:00-05:00');
  r.notify=()=>false;r.lastToast='';r.reminderTick();
  assert.equal(r.lastToast,'Gym — started 2 min ago. · Post content — started 2 min ago.');
  r.lastToast='';r.reminderTick();assert.equal(r.lastToast,'','once per open app');
});

test('V15 a long list: a task due today still makes the first screen under late and upcoming money',()=>{
  const t=[],at='2026-07-01T10:00:00-04:00';
  ['2026-11-10','2026-11-11','2026-11-12'].forEach((d,i)=>t.push({id:'late'+i,title:'Pay invoice $'+(200+i),status:'open',date:d,when:{start:d+'T09:00:00-05:00',end:d+'T09:30:00-05:00'},importance:'money',addedAt:at,fieldsAt:{}}));
  ['2026-11-18','2026-11-19','2026-11-19','2026-11-20'].forEach((d,i)=>t.push({id:'soon'+i,title:'Refund order $'+(50+i),status:'open',date:d,when:{start:d+'T10:00:00-05:00',end:d+'T10:30:00-05:00'},importance:'money',addedAt:at,fieldsAt:{}}));
  for(let i=0;i<60;i++)t.push({id:'n'+i,title:'Normal task '+i,status:'open',addedAt:'2026-0'+(1+i%8)+'-1'+(i%9)+'T10:00:00-05:00',fieldsAt:{}});
  for(let i=0;i<7;i++){const d='2026-11-2'+(i+1);t.push({id:'d'+i,title:'Later task '+i,status:'open',date:d,when:{start:d+'T11:00:00-05:00',end:d+'T11:30:00-05:00'},addedAt:at,fieldsAt:{}});}
  t.push({id:'dom',title:'Renew the domain',status:'open',date:'2026-11-16',when:{start:'2026-11-16T00:00:00',end:'2026-11-16T23:59:00'},addedAt:'2025-12-02T10:00:00-05:00',fieldsAt:{}});
  assert.equal(t.length,75);
  const c=app(hub(t));c.cockpitShowAll=false;
  const ids=[...c.rankView().shown].map(x=>x.id);
  assert.ok(ids.includes('dom'),'the task typed for today is on the first screen');
  ['late0','late1','late2'].forEach(id=>assert.ok(ids.includes(id),'late work stays on the first screen'));
  assert.ok(ids.length<20,'the first screen is still short: '+ids.length);
  assert.match(text(c.rankListHtml()),/Renew the domain/);
});

test('V16 a routine changed after a calendar export says the phone copy is old, until he exports again',()=>{
  const c=app({bth_schedule:plain(app().starterSchedule()),bth_schedule_mine:true});
  assert.equal(c.icsStale(),false,'never exported: nothing to warn about');
  c.schedSetEditing(false);assert.equal(c.lastToast,'Schedule saved ✓');
  assert.equal(c.downloadICS(),true);assert.equal(c.icsStale(),false);
  c.schedSetEditing(false);assert.equal(c.lastToast,'Schedule saved ✓','saved with no change: no warning');
  const s=plain(c.getSchedule());s[0].time='06:15';c.save('bth_schedule',s);
  c.schedSetEditing(false);assert.match(c.lastToast,/^Schedule saved ✓ · your phone calendar still has the old routine\. Tap CALENDAR \(\.ICS\) on the Claude tab/);
  assert.equal(c.icsStale(),true);
  c.renderClaude();assert.match(text(c.el('tab-claude').innerHTML),/Your routine changed since your last calendar file/);
  assert.equal(c.downloadICS(),true);assert.equal(c.icsStale(),false);
  c.renderClaude();assert.doesNotMatch(text(c.el('tab-claude').innerHTML),/Your routine changed/);
});

test('V17 removals name what goes and ask first; the workout creator keeps the name and type',()=>{
  const c=app();let asked='';
  c.goalsSave([{id:'goal-subs',title:'Hit 100 subs',target:100,current:10,unit:'subs'}]);
  c.confirm=m=>{asked=m;return false;};assert.equal(c.goalRemove('goal-subs'),false);assert.equal(asked,'Remove the goal "Hit 100 subs"?');
  assert.equal(c.goalsLoad().goals.length,1);
  c.save('bth_custom_workouts',[{name:'Leg day',type:'lower',exercises:[]}]);
  asked='';assert.equal(c.deleteCustomWorkout(0),false);assert.match(asked,/^Delete the workout "Leg day"\? This cannot be undone\.$/);
  assert.equal(c.load('bth_custom_workouts').length,1);
  c.confirm=()=>true;c.deleteCustomWorkout(0);assert.equal(c.load('bth_custom_workouts').length,0);
  c.trainView='create';c.el('creator-name').value='Hill sprints';c.el('creator-type').value='lower';c.el('ex-name').value='Sprint';
  c.addCreatorEx();assert.equal(c.creatorDraft.name,'Hill sprints');assert.equal(c.creatorDraft.type,'lower');
  c.el('creator-name').value='';c.el('creator-type').value='';c.renderTrain();
  assert.equal(c.el('creator-name').value,'Hill sprints','the name comes back after a redraw');assert.equal(c.el('creator-type').value,'lower');
});

test('V18 days he did not answer stay asked about after he logs today, until he answers or a week passes',()=>{
  // MISSED from the line under the streaks counts them.
  let c=afterGap('2026-11-16');c.setLog('2026-11-16',{sleep:'7'});
  assert.equal(c.holdMissed(),true);assert.deepEqual(plain(c.gapPending()),{});assert.equal(c.dayState('2026-11-14'),'missed');
  assert.equal(c.updateBests().cur.bth,0);assert.equal(c.todayHoldHtml(),'');
  // DAYS OFF from the same line keeps the streak.
  c=afterGap('2026-11-16');c.setLog('2026-11-16',{sleep:'7'});assert.equal(c.holdOff(),3);
  assert.deepEqual(plain(c.gapPending()),{});assert.equal(c.updateBests().cur.bth,4);assert.equal(c.todayHoldHtml(),'');
  // Sick week (quick C3): he logs Friday from the line, comes back to today, and Sat and Sun are still asked about.
  c=afterGap('2026-11-16');c.setLog('2026-11-16',{sleep:'7'});
  assert.equal(c.catchUpDay('2026-11-13'),true);c.setLog(c.activeLogKey,{...FULL,reading:true});c.returnToToday();
  const left=Object.keys(plain(c.gapPending())).sort();assert.deepEqual(left,['2026-11-14','2026-11-15']);
  const h=text(c.todayHoldHtml()||c.welcomeBackHtml());assert.match(h,/Nov 14/);assert.match(h,/Nov 15/);
  // Left alone for more than a week while he logs every day: the old days count as missed, as the line said.
  c=afterGap('2026-11-16');c.setLog('2026-11-16',{sleep:'7'});
  for(let d=17;d<=24;d++){c.clock('2026-11-'+d+'T21:00:00-05:00');c.autoRollover();c.setLog('2026-11-'+d,{sleep:'7'});}
  c.activeLogKey=c.OPERATOR_STATE.activeDayId;
  assert.deepEqual(plain(c.gapPending()),{});assert.equal(c.dayState('2026-11-14'),'missed');assert.equal(c.todayHoldHtml(),'');
});

test('V19 the Sunday review counts today once today has a log (quick C4)',()=>{
  const c=app({},'2026-11-14T21:00:00-05:00');c.autoRollover();c.setLog('2026-11-14',{...FULL,reading:true});
  c.clock('2026-11-15T21:00:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;
  const before=text(c.renderWeekReview());
  c.setLog('2026-11-15',{...FULL,reading:true});
  const after=text(c.renderWeekReview());
  assert.match(before,/No grade yet/,'Sunday with nothing logged yet: one day, no grade');
  assert.doesNotMatch(after,/No grade yet/,'two logged days, today one of them: graded');
});

test('V20 a routine time saves what the field shows; a past day keeps the routine it had (quick C1, change C1+C2)',()=>{
  const c=app({},'2026-11-16T21:00:00-05:00');c.autoRollover();c.setLog('2026-11-16',{sleep:'7'});
  c.clock('2026-11-17T21:00:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;
  const was=c.getSchedule()[2].time;assert.equal(was,'08:00');
  assert.match(c.renderScheduleHtml(),/data-sidx="2" onfocus="schedTimeFocus\(this\)" onblur="schedTimeBlur\(this,event\)"/,'the field saves on blur');
  // Typed digit by digit, only the half-typed value fired a change; leaving the field saves the final one.
  const field={value:'08:45',getAttribute:k=>k==='data-sidx'?'2':null};
  assert.equal(c.schedTimeBlur(field),true);assert.equal(c.getSchedule()[2].time,'08:45');
  // A half-typed or blank field is put back to the saved time.
  const bad={value:'0',getAttribute:()=>'2'};assert.equal(c.schedTimeBlur(bad),false);assert.equal(bad.value,'08:45');
  // DONE saves every field it can see, even one that never lost focus.
  const open={value:'09:15',getAttribute:()=>'2'};c.document.querySelectorAll=sel=>sel.indexOf('sched-time')>=0?[open]:[];
  c.schedSetEditing(true);c.schedSetEditing(false);assert.equal(c.getSchedule()[2].time,'09:15');
  c.document.querySelectorAll=()=>[];
  // Yesterday was drawn with the routine it had, read-only.
  const y=c.findOperatorDay('2026-11-16');assert.equal(c.schedSnap(y.id)[2].time,was,'Monday kept the old work time');
  // A day first opened after the change (a catch-up of Sunday) still draws the routine it had.
  assert.equal(c.catchUpDay('2026-11-15'),true);assert.equal(c.schedSnap(c.activeLogKey)[2].time,was);c.returnToToday();
  // A second change the same day does not move the line: the history still holds the routine that ran until yesterday.
  assert.equal(c.updateSchedTime(2,'10:00'),true);assert.equal(c.schedSnap(y.id)[2].time,was);assert.equal(c.load('bth_sched_hist').length,1);
  assert.equal(c.updateSchedTime(2,'09:15'),true);
  c.activeLogKey=y.id;const past=c.renderScheduleHtml();
  assert.match(past,/id="sched-past"/);assert.match(past,/disabled/);assert.doesNotMatch(past,/EDIT ROUTINE/);assert.match(past,new RegExp('value="'+was+'"'));
  c.activeLogKey=c.OPERATOR_STATE.activeDayId;const now=c.renderScheduleHtml();
  assert.match(now,/EDIT ROUTINE/);assert.match(now,/value="09:15"/);assert.doesNotMatch(now,/sched-past/);
});

test('V21 typing a routine time key by key stores quietly and confirms once he leaves the field (heavy C1)',()=>{
  const c=app({},'2026-11-17T21:00:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;
  assert.equal(c.getSchedule()[2].time,'08:00');
  const field={value:'08:00',getAttribute:k=>k==='data-sidx'?'2':null};
  c.schedTimeFocus(field);assert.equal(field._schedOrig,'08:00');
  // Chrome fires a change on every segment: blank, then 12:00, 08:01, 08:15. None of them redraws or toasts.
  c.lastToast='';
  assert.equal(c.updateSchedTime(2,'',field),false);
  for(const v of ['12:00','08:01','08:15'])assert.equal(c.updateSchedTime(2,v,field),true);
  assert.equal(c.lastToast,'','no toast while typing');assert.equal(c.getSchedule()[2].time,'08:15');
  // Leaving the field confirms once.
  field.value='08:15';assert.equal(c.schedTimeBlur(field),true);assert.match(c.lastToast,/Schedule updated/);assert.equal(field._schedOrig,null);
  // Focus and leave with no change: nothing happens.
  c.lastToast='';c.schedTimeFocus(field);assert.equal(c.schedTimeBlur(field),false);assert.equal(c.lastToast,'');
  // He starts typing, then clears the field and leaves: the time he had before goes back.
  c.schedTimeFocus(field);assert.equal(c.updateSchedTime(2,'12:15',field),true);field.value='';
  c.schedTimeBlur(field);assert.equal(field.value,'08:15');assert.equal(c.getSchedule()[2].time,'08:15');
  // A change with no field (a script, a test) still confirms at once.
  c.lastToast='';assert.equal(c.updateSchedTime(2,'08:30'),true);assert.match(c.lastToast,/Schedule updated/);
});

test('V22 Content is owed only on the routine post days, like Training on gym days (heavy C2)',()=>{
  const sched=[{id:'post',label:'Post content',time:'23:00',days:[1,3,6]},{id:'gym',label:'Gym · Legs',time:'14:30',days:[1,4]},{id:'read',label:'Reading',time:'21:00'}];
  const c=app({bth_schedule:sched,bth_schedule_mine:true},'2026-11-17T21:00:00-05:00');
  const D=k=>new c.Date(k+'T12:00:00-05:00'),work={habitsV:2,habits:{bthBlock:true}};
  assert.equal(c.isPostDay(D('2026-11-16')),true,'Monday is a post day');assert.equal(c.isPostDay(D('2026-11-17')),false,'Tuesday is not');
  // Tue: no gym, no post. BTH work alone is a full day.
  assert.equal(c.fullBthDay(work,D('2026-11-17')),true);
  // Mon: gym and post both owed.
  assert.equal(c.fullBthDay({...work,gym:true},D('2026-11-16')),false);assert.equal(c.fullBthDay({...work,gym:true,posted:true},D('2026-11-16')),true);
  // Wed: post owed, gym is not. Thu: gym owed, post is not.
  assert.equal(c.fullBthDay(work,D('2026-11-18')),false);assert.equal(c.fullBthDay({...work,posted:true},D('2026-11-18')),true);
  assert.equal(c.fullBthDay({...work,gym:true},D('2026-11-19')),true);
  // A frozen answer wins over the routine.
  assert.equal(c.fullBthDay({...work,postDay:true},D('2026-11-17')),false);
  // Today (Tue): the habit card counts 1 of 1 and labels Content.
  c.activeLogKey='2026-11-17';c.setLog('2026-11-17',{habitsV:2,gymDay:false,habits:{bthBlock:true}});
  const h=text(c.habitsHtml(c.getLog('2026-11-17')));assert.match(h,/HABITS · 1\/1/);assert.match(h,/Content \(no post today\)/);assert.match(h,/FULL BTH DAY/);
  assert.doesNotMatch(c.todayStreakText({cur:{bth:0,gym:0,read:0}}),/BTH counts a day/,'BTH work ticked: today already counts');
  // Posting anyway on a no-post day still counts and shows as done.
  c.setLog('2026-11-17',{habitsV:2,gymDay:false,habits:{bthBlock:true},posted:true});assert.match(text(c.habitsHtml(c.getLog('2026-11-17'))),/HABITS · 2\/2 .*✓ Content FULL BTH DAY/);
  // The closed day keeps its answer: a no-post day is stamped false, a post day gets no new field.
  const w=app({bth_schedule:sched,bth_schedule_mine:true},'2026-11-18T21:00:00-05:00');
  w.setLog('2026-11-18',{habitsV:2});w.activeLogKey='2026-11-18';assert.match(w.todayStreakText({cur:{bth:0,gym:0,read:0}}),/BTH work done, BTH hours logged or a BTH task finished$/);
  const t=app({bth_schedule:sched,bth_schedule_mine:true},'2026-11-19T21:00:00-05:00');
  t.setLog('2026-11-19',{habitsV:2});t.activeLogKey='2026-11-19';assert.match(t.todayStreakText({cur:{bth:0,gym:0,read:0}}),/BTH work done, BTH hours logged or a BTH task finished$/);
  // No post item in the routine: Content is owed every day, as before.
  const n=app({bth_schedule:[{id:'gym',label:'Gym',time:'17:00',days:[1]}],bth_schedule_mine:true},'2026-11-17T21:00:00-05:00');
  assert.equal(n.isPostDay(D('2026-11-17')),true);assert.equal(n.fullBthDay(work,D('2026-11-17')),false);
});

test('V23 a task with a time reminds at that time, once; done or untimed tasks do not (heavy C3, nights C10)',()=>{
  const at='2026-11-16T10:00:00-05:00',T=(id,start,extra)=>Object.assign({id,title:'Call '+id,status:'open',addedAt:at,fieldsAt:{},date:'2026-11-16',when:{start,end:''}},extra);
  const c=app({...hub([T('editor','2026-11-16T15:00:00-05:00'),T('bank','2026-11-16T15:00:00-05:00',{status:'done'}),T('ref','',{}),T('late','2026-11-16T14:00:00-05:00')]),bth_schedule:[{id:'read',label:'Reading',time:'21:00'}],bth_schedule_mine:true},'2026-11-16T14:59:00-05:00');
  c.notify=()=>false;c.lastToast='';c.reminderTick();assert.equal(c.lastToast,'','nothing before the time; 14:00 is over 15 minutes past');
  c.clock('2026-11-16T15:03:00-05:00');c.reminderTick();assert.equal(c.lastToast,'Call editor — started 3 min ago.');
  c.lastToast='';c.reminderTick();assert.equal(c.lastToast,'','once per open app');
  // With notifications on it fires once and is remembered.
  const n=app(hub([T('film','2026-11-16T15:00:00-05:00')]),'2026-11-16T15:01:00-05:00');let sent=[];n.notify=(a,b,k)=>{sent.push(b);return true;};
  n.reminderTick();n.reminderTick();assert.deepEqual(sent,['Call film — starts now.']);
});

test('V24 days the app asked about stay in the question for 7 days from the ask, whatever he logs in between (nights C1, C2)',()=>{
  // C1: 12 days sick. He logs one of them through LOG THEM; the older five stay on the card.
  let c=afterGap('2026-11-25'),h=text(c.welcomeBackHtml());assert.match(h,/12 days not logged since Friday, Nov 13\./);
  c.setLog('2026-11-18',{sleep:'7'});h=text(c.welcomeBackHtml());
  assert.match(h,/11 of the last 12 days not logged\. Were they days off\?.*Only the last 7 days can still be logged\./);
  assert.equal(c.dayState('2026-11-14'),'pending');
  assert.equal(c.gapOff(),11);for(const k of ['2026-11-13','2026-11-17','2026-11-24'])assert.equal(c.getLog(k).off,true,k);assert.equal(c.welcomeBackHtml(),'');
  // C2: a 7-day gap he does not answer. He logs today and the day closes; next day the question is still there, all 7 days.
  c=afterGap('2026-11-20');assert.match(text(c.welcomeBackHtml()),/7 days not logged since Friday, Nov 13\./);c.setLog('2026-11-20',{...FULL,reading:true});
  c.clock('2026-11-21T21:00:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;
  assert.deepEqual(Object.keys(plain(c.gapPending())).sort(),['2026-11-13','2026-11-14','2026-11-15','2026-11-16','2026-11-17','2026-11-18','2026-11-19']);
  assert.equal(c.dayState('2026-11-13'),'pending');assert.match(c.todayStreakText(c.updateBests()),/7 unanswered days still holding streaks \(BTH 1 · Gym 1 · Read 1 if they count as missed\) · left unanswered, the oldest count as days off after Friday, Dec 4$/);
  // heavy round 7 C5: the line starts where the button starts; the day too old to log is a count.
  assert.match(text(c.todayHoldHtml()),/^Saturday, Nov 14 – Thursday, Nov 19 and 1 earlier day are not answered\..*LOG SAT FIRST/);
  // MISSED answers it for good.
  assert.equal(c.holdMissed(),true);assert.deepEqual(Object.keys(plain(c.gapPending())),[]);assert.equal(c.dayState('2026-11-13'),'missed');
  // Round 12: left alone, the ask runs out 14 days after it was first asked (asked Nov 20, held through Dec 4),
  // and then the days count as days off by themselves, never as missed.
  c=afterGap('2026-11-20');c.welcomeBackHtml();c.setLog('2026-11-20',{...FULL,reading:true});
  for(let i=21;i<=34;i++){const k=new Date(Date.UTC(2026,10,i)).toISOString().slice(0,10);c.clock(k+'T21:00:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;c.gapPending();c.setLog(k,{...FULL,reading:true});}
  c.activeLogKey=c.OPERATOR_STATE.activeDayId;assert.ok(Object.keys(plain(c.gapPending())).includes('2026-11-13'),'still held on Dec 4');
  c.clock('2026-12-05T21:00:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;
  assert.deepEqual(Object.keys(plain(c.gapPending())),[]);assert.equal(c.dayState('2026-11-13'),'off');
});

test('V25 round-5 minors: money words, trailing due, empty workouts, hours note, past-week wording, duplicate adds',()=>{
  const c=app(hub([])),p=t=>c.parseQuickAdd(t);
  // Money: $0 and sales-page work are not money; real amounts and sales numbers are.
  for(const t of ['film the $0 promo','write the sales page','fix the sales copy','record the sales video'])assert.equal(p(t).importance,'normal',t);
  for(const t of ['pay $40 for the gym','$5 tip','$0.50 fee','review sales numbers Wed'])assert.equal(p(t).importance,'money',t);
  // Title: no leftover "due".
  assert.equal(p('Pay the quarterly tax estimate due Jan 15').title,'Pay the quarterly tax estimate');
  // Workout: a typed, un-added exercise is saved with the workout; an empty workout is refused.
  c.el('creator-name').value='Leg day';c.saveCreatorWorkout();assert.equal(c.lastToast,'Add at least one exercise');assert.equal((c.load('bth_custom_workouts')||[]).length,0);
  c.el('ex-name').value='Split squat';c.el('ex-sets').value='4';c.el('creator-name').value='Leg day';c.saveCreatorWorkout();
  const w=plain(c.load('bth_custom_workouts'));assert.equal(w.length,1);assert.deepEqual(w[0].exercises.map(e=>[e.name,e.sets]),[['Split squat','4']]);
  // Hours worked says where it fills from.
  assert.match(text(c.twWeekHtml()),/Hours worked\s*Type your hours here\. Week A 60, Week B 48\./);
  // A finished week with one logged day says so.
  const r=app();r.clock('2026-11-24T21:00:00-05:00');r.autoRollover();r.reviewOffset=-1;
  assert.match(text(r.renderWeekReview()),/No grade for this week\s*(Only 1 day logged\. A grade needs 2\.|No days logged\.)/);
  // The same open task on the same day is not added twice; a different day is fine.
  c.el('qa-input').value='call the editor';assert.ok(c.quickAdd());c.el('qa-input').value='Call the  editor';assert.equal(c.quickAdd(),null);assert.equal(c.lastToast,'Already on your list');
  // Round 8 (breaks C1): the same task with a day typed sets that day on the one already listed, no twin.
  c.el('qa-input').value='Fri: call the editor';assert.ok(c.quickAdd());assert.match(c.lastToast,/^Already on your list · now set for Fri/);
  const ed=plain(c.hubLoad().tasks).filter(t=>/call the editor/i.test(t.title));assert.equal(ed.length,1);assert.equal(ed[0].date,c.qaDate(c.parseQuickAdd('Fri: x')));
});

test('V26 round-6 quick C1: the NOT LOGGED card sits under the running list, so late money stays on the first screen',()=>{
  const c=afterGap('2026-11-16'),h=c.renderCockpitHtml(c.getLog(c.OPERATOR_STATE.activeDayId));
  const log=c.getLog(c.OPERATOR_STATE.activeDayId),add=h.indexOf(c.rankListHtml().slice(0,60)),card=h.indexOf('id="welcome-back"'),hab=h.indexOf(c.habitsHtml(log).slice(0,60));
  assert.ok(add>=0&&card>0&&hab>0,'list, card and habits all render');
  assert.ok(add<card,'running list comes before the card');assert.ok(card<hab,'card comes before habits');
  assert.equal(h.split('id="welcome-back"').length-1,1,'the card renders once');
});

test('V27 round-6 change C1: a later day end reopens the day the old one closed, and the night log moves back to it',()=>{
  const c=app({},'2026-11-16T21:00:00-05:00'),mon=c.OPERATOR_STATE.activeDayId;
  c.clock('2026-11-17T07:05:00-05:00');c.autoRollover();
  const tue=c.OPERATOR_STATE.activeDayId;assert.notEqual(tue,mon,'06:00 closed Monday by itself');
  c.getLog(tue).water=6;c.getLog(tue).hours=1;c.persistOperator();
  c.clock('2026-11-17T07:10:00-05:00');let asked='';c.confirm=m=>{asked=m;return true;};c.setOpCutoff('10:00');
  assert.match(asked,/still Monday/,'it says which day it is');
  assert.equal(c.OPERATOR_STATE.activeDayId,mon,'Monday is open again');
  assert.equal(c.getLog(mon).water,6);assert.equal(c.getLog(mon).hours,1);
  assert.equal(c.OPERATOR_STATE.days[tue],undefined,'the early Tuesday is gone');
  c.clock('2026-11-17T10:01:00-05:00');c.autoRollover();
  const tue2=c.OPERATOR_STATE.activeDayId;assert.notEqual(tue2,mon);
  c.clock('2026-11-18T07:15:00-05:00');c.autoRollover();assert.equal(c.OPERATOR_STATE.activeDayId,tue2,'07:15 Wednesday is still Tuesday');
  c.getLog(tue2).water=7;c.persistOperator();
  assert.equal(c.getLog(mon).water,6,'Monday night is not written over');
  c.confirm=()=>false;c.clock('2026-11-18T07:20:00-05:00');
});

test('V28 round-6 change C2: HABITS on the open day skips Training on a rest day, like the streak line',()=>{
  const c=app({},'2026-11-17T21:00:00-05:00'),log={habitsV:2,habits:{}};
  c.isGymDay=()=>false;const h=text(c.habitsHtml(log));
  assert.match(h,/HABITS · 0\/2/);assert.match(h,/\(rest day\)/);
  c.isGymDay=()=>true;assert.match(text(c.habitsHtml(log)),/HABITS · 0\/3/);
  assert.match(text(c.habitsHtml({habitsV:2,habits:{},gymDay:false,gym:true})),/HABITS · 1\/3/,'a workout on a rest day still counts');
});

test('V29 round-6 breaks C1: the hold line names each run of unanswered days, never a range over a logged day',()=>{
  const c=afterGap('2026-11-21');c.setLog('2026-11-21',{sleep:'7'});c.setLog('2026-11-16',{...FULL});
  const keys=Object.keys(plain(c.gapPending())).sort();assert.ok(!keys.includes('2026-11-16'),'the logged day is answered');assert.ok(keys.length>3);
  const h=text(c.todayHoldHtml());
  assert.doesNotMatch(h,/Nov 1[34] – [^,]*Nov 20/,'no range runs over Nov 16');
  assert.match(h,/Nov 14 – Sunday, Nov 15, Tuesday, Nov 17 – Friday, Nov 20 are not answered/);
});

test('V30 round-6 breaks C14: money untouched for 30 days asks STILL OWED? and waits behind normal work; STILL OWED puts it back',()=>{
  const mk=(id,x={})=>({id,title:id,when:{start:'',end:''},steps:[],links:[],status:'open',importance:'normal',rankOverride:null,fieldsAt:{},source:'app',estimateMin:30,addedAt:'2026-11-20T12:00:00Z',...x});
  const c=app(hub([mk('thumb',{importance:'money',addedAt:'2026-01-10T12:00:00Z'}),mk('invoice',{importance:'money',date:'2026-10-01',addedAt:'2026-09-01T12:00:00Z'}),
    mk('fresh',{importance:'money',addedAt:'2026-11-10T12:00:00Z'}),mk('soon',{importance:'money',date:'2026-11-30',addedAt:'2026-01-01T12:00:00Z'}),
    mk('plan',{date:'2026-11-27'}),mk('film'),mk('chore',{importance:'low'})]),'2026-11-26T21:00:00-05:00');
  const order=()=>plain(c.rankTasks(c.hubLoad().tasks,c.Date.now())).map(x=>x.id);
  assert.deepEqual(order(),['soon','fresh','plan','film','thumb','invoice','chore']);
  const tags=id=>text(c.rankTagsHtml(c.hubFind(id)));
  assert.match(tags('thumb'),/STILL OWED\?/);assert.doesNotMatch(tags('thumb'),/MONEY/);assert.match(tags('fresh'),/MONEY/);assert.match(tags('soon'),/MONEY/);
  c.rankOwed('thumb');assert.ok(c.hubFind('thumb').fieldsAt.owed);
  assert.deepEqual(order().slice(0,3).sort(),['fresh','soon','thumb'],'STILL OWED: money again');
  c.clock('2026-12-27T21:00:00-05:00');assert.equal(order().indexOf('thumb')>order().indexOf('film'),true,'30 more quiet days: it waits again');
  assert.deepEqual(plain(c.hubFieldsAt({owed:'2026-11-26T12:00:00Z',x:'2026-11-26T12:00:00Z'})),{owed:'2026-11-26T12:00:00Z'});
});

test('V31 four routine times typed one after another with Tab all save; the card re-sorts once he leaves it (heavy round 6 C1)',()=>{
  const c=app({},'2026-11-17T21:00:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;
  let redraws=0;c.schedRerender=()=>{redraws++;};
  const f=i=>({value:c.getSchedule()[i].time,getAttribute:k=>k==='data-sidx'?String(i):null});
  const fields=[0,1,2,3].map(f),outside={};
  c.el('sched-card').contains=x=>fields.includes(x);
  const want=['04:30','09:45','13:10','23:55'];
  for(let i=0;i<4;i++){
    const fl=fields[i];c.schedTimeFocus(fl);
    // typed key by key: only the change events fire while he is in the field
    assert.equal(c.updateSchedTime(i,want[i],fl),true);fl.value=want[i];
    // Tab moves focus to the next field in the card (the last one leaves the card)
    c.lastToast='';assert.equal(c.schedTimeBlur(fl,{relatedTarget:i<3?fields[i+1]:outside}),true);
    assert.match(c.lastToast,/Schedule updated/,'each field still confirms');
    assert.equal(redraws,i<3?0:1,i<3?'no redraw while he is still in the card, so the next field survives':'one redraw when he leaves');
  }
  assert.deepEqual([0,1,2,3].map(i=>c.getSchedule()[i].time),want,'every typed time saved');
  // a field left for a spot outside the card with no change still flushes a held re-sort
  const g=f(4);c.schedTimeFocus(g);c.updateSchedTime(4,'05:05',g);g.value='05:05';
  c.schedTimeBlur(g,{relatedTarget:fields[0]});assert.equal(redraws,1);
  c.schedTimeFocus(fields[0]);c.schedTimeBlur(fields[0],{relatedTarget:null});assert.equal(redraws,2,'leaving the card draws the held order');
  // DONE draws it too
  c.schedTimeFocus(g);c.updateSchedTime(4,'05:10',g);g.value='05:10';c.schedTimeBlur(g,{relatedTarget:fields[1]});
  // round 26 (heavy C2): DONE redraws all of Today, the routine card with it
  let full=0;c.renderToday=()=>{full++;};c.schedSetEditing(false);assert.ok(full>=1);assert.equal(c.getSchedule()[4].time,'05:10');
});

test('V32 kid time and food prep stay on their day, out of BTH blocks; work still goes in a block (heavy round 6 C2)',()=>{
  const c=app(hub([]),'2026-11-30T21:00:00-05:00');const placed=[];c.placeTask=id=>{placed.push(id);return Promise.resolve(true);};
  const add=line=>{c.el('qa-input').value=line;c.lastToast='';return c.quickAdd();};
  for(const line of ['Wed: kid time park','Wed: kid time movie night','Thu: food prep turkey bowls','Tue: food prep','dentist at 3pm','Sat: family dinner']){
    const t=add(line);assert.ok(t,line);assert.ok(t.date,line+' keeps its day');
    assert.match(c.lastToast,/Personal, so it stays out of your BTH blocks/,line);
    assert.doesNotMatch(c.rankTagsHtml(c.hubFind(t.id)),/NEEDS A BLOCK/,line+' is not asked to be placed');
  }
  assert.equal(placed.length,0,'no personal item was sent to a BTH block');
  assert.match(c.rankTagsHtml(c.hubLoad().tasks.find(x=>/dentist/i.test(x.title))),/3:00 PM|3 PM|3:00/,'a timed one shows its time');
  for(const line of ['Wed: film the drill','Thu: edit the family testimonial for BTH','Fri: invoice the school camp $300','email the leads'])assert.ok(add(line),line);
  assert.equal(placed.length,4,'BTH work, money and anything naming BTH still go in a block');
  assert.equal(c.ckPersonal({title:'Season recap video'}),false);assert.equal(c.ckPersonal({title:'Pick up the kids'}),true);
});

test('V33 launch day: months-old money from last fall waits as STILL OWED?; the launch and a fresh dispute lead (heavy round 6 C3)',()=>{
  const old=[...Array(11)].map((_,i)=>({id:'old-'+i,title:'Old invoice '+i+' $'+(50+i),status:'open',importance:'money',date:'2026-12-'+String(1+i).padStart(2,'0'),when:{start:'',end:''},addedAt:'2026-11-27T10:00:00-05:00',fieldsAt:{place:'2026-11-27T15:00:00Z'},steps:[],links:[],source:'app',estimateMin:30,rankOverride:null}));
  const mk=(id,x)=>Object.assign({id,title:id,status:'open',importance:'normal',when:{start:'',end:''},addedAt:'2027-06-08T10:00:00-04:00',fieldsAt:{},steps:[],links:[],source:'app',estimateMin:30,rankOverride:null},x);
  const fresh=[mk('dispute',{title:'urgent Stripe dispute $97',importance:'money'}),mk('launch-email',{date:'2027-06-10'}),mk('launch-post',{date:'2027-06-10'}),mk('launch-page',{date:'2027-06-10'})];
  const c=app(hub([...old,...fresh]),'2027-06-10T09:00:00-04:00');
  const order=[...c.rankTasks(c.hubLoad().tasks,c.Date.now()).map(t=>t.id)];
  assert.equal(order[0],'dispute','the fresh money is first');
  assert.deepEqual(order.slice(1,4).sort(),['launch-email','launch-page','launch-post'],'the launch is next');
  assert.ok(order.slice(4).every(id=>id.startsWith('old-')),'last fall\'s money waits behind them');
  assert.match(c.rankTagsHtml(c.hubFind('old-0')),/STILL OWED\?/);
});

test('V34 catch-up says it is not today, steps to the next missed day, and BACK TO TODAY puts the log on today (change round 7 C2)',()=>{
  const c=afterGap('2026-11-16');const open=c.OPERATOR_STATE.activeDayId;
  assert.equal(c.catchUpDay('2026-11-13'),true);
  let h=c.originalToday();
  assert.match(h,/id="late-banner"/);assert.match(text(h),/Logging to .*Nov 13.*, not today/);
  assert.match(h,/id="late-next"[^>]*onclick="catchUpDay\('2026-11-14'\)"/,'NEXT opens the next missed day');
  assert.match(h,/id="late-back"[^>]*>BACK TO TODAY</);
  c.db('sleep','9');c.flushFieldSaves();
  assert.match(c.lastToast,/Saved to .*Nov 13.*, not today/,'the first save on a past day says where it went');
  assert.equal(c.getLog('2026-11-13').sleep,'9');
  assert.equal(c.catchUpDay('2026-11-14'),true);assert.match(c.originalToday(),/id="late-next"[^>]*catchUpDay\('2026-11-15'\)/);
  assert.equal(c.catchUpDay('2026-11-15'),true);assert.doesNotMatch(c.originalToday(),/id="late-next"/,'the last missed day has no NEXT');
  c.returnToToday();c.lastToast='';c.db('sleep','8');c.flushFieldSaves();
  assert.equal(c.getLog(open).sleep,'8','back on today the sleep saves to today');
  assert.doesNotMatch(c.lastToast||'',/not today/);
});

test('V35 the weekly grade counts a missed day as 0 and says so; a day not answered yet is left out (nights round 7 C1)',()=>{
  const c=afterGap('2026-11-16');
  const per=['09','10','11','12'].map(d=>c.scoreDay(c.getLog('2026-11-'+d),'2026-11-'+d));
  const sum=per.reduce((a,b)=>a+b,0);
  assert.equal(c.reviewShift(-1),true);
  let w=text(c.renderWeekReview());
  assert.match(w,new RegExp(Math.round(sum/4)+'/100 AVG · 4 days logged · 3 not answered yet'),'held days are not graded yet');
  c.dismissGap('2026-11-15');
  w=text(c.renderWeekReview());
  assert.match(w,new RegExp(Math.round(sum/7)+'/100 AVG · 4 days logged · 3 missed'),'missed days pull the grade down');
  assert.doesNotMatch(w,/not answered yet/);
  assert.match(w,/Missed days score 0\. Avg points per logged day:/,'the points line says it is per logged day, so it does not read against the grade');
  // Days off are not graded at all.
  const d=afterGap('2026-11-16');d.gapOff();assert.equal(d.reviewShift(-1),true);
  const w2=text(d.renderWeekReview());assert.match(w2,new RegExp(Math.round(sum/4)+'/100 AVG · 4 days logged'));assert.doesNotMatch(w2,/missed|not answered/);
});

test('V36 held days stay held while the app is closed; the ask runs out 14 days after it was first asked (breaks round 7 C5, round 12)',()=>{
  const c=afterGap('2026-11-16');assert.match(text(c.welcomeBackHtml()),/Were they days off\?/);
  c.setLog('2026-11-16',{...FULL,reading:true});
  // Vacation: the app stays closed for two weeks.
  c.clock('2026-11-30T21:00:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;
  let p=Object.keys(plain(c.gapPending()));
  assert.ok(p.includes('2026-11-13'),'Nov 13 is still not answered after 2 weeks closed');
  assert.equal(c.dayState('2026-11-13'),'pending');
  // DAYS OFF still covers the old held days.
  const d=afterGap('2026-11-16');d.welcomeBackHtml();d.setLog('2026-11-16',{...FULL,reading:true});
  d.clock('2026-11-30T21:00:00-05:00');d.autoRollover();d.activeLogKey=d.OPERATOR_STATE.activeDayId;
  d.holdOff();assert.equal(d.getLog('2026-11-13').off,true);assert.equal(d.getLog('2026-11-15').off,true);
  // Round 12: the deadline is a date, 14 days from the first ask (Nov 16 -> Nov 30), opens or not. From Dec 1
  // the old days count as days off by themselves, never as missed.
  c.clock('2026-12-01T21:00:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;
  assert.ok(!Object.keys(plain(c.gapPending())).includes('2026-11-13'),'Dec 1: no longer held');
  assert.equal(c.dayState('2026-11-13'),'off');
});

// Round 7, quick C1: Gym moved 06:00 -> 05:45 (before the 06:00 day end) and switched Mon/Wed/Fri to Tue/Thu/Sat
// one pill at a time. Friday used to stick (the last old day could not go), and the HABITS card asked for Training
// the night before each gym day.
test('V12 a gym time before the day end keeps the days he picked, and the swap does not keep an old day',()=>{
  const c=app({bth_schedule:[{id:'gym',label:'Gym',time:'06:00',days:[1,3,5]}],bth_schedule_mine:true});
  c.schedEditing=true;c.updateSchedTime(0,'05:45');
  assert.deepEqual(plain(c.schedClockDays(c.getSchedule()[0])),[1,3,5],'moving the time keeps Mon Wed Fri on the pills');
  [1,3,5,2,4,6].forEach(d=>assert.equal(c.schedToggleDay(0,d),true));
  c.schedSetEditing(false);
  assert.deepEqual(plain(c.schedClockDays(c.getSchedule()[0])),[2,4,6],'the pills read Tue Thu Sat, no Friday');
  assert.equal(c.isGymDay(new c.Date('2026-12-12T10:00:00')),true,'Sat Dec 12 asks for Training');
  assert.equal(c.isGymDay(new c.Date('2026-12-15T16:30:00')),true,'Tue Dec 15 asks for Training');
  assert.equal(c.isGymDay(new c.Date('2026-12-16T12:00:00')),false,'Wed Dec 16 is a rest day');
  assert.equal(c.isGymDay(new c.Date('2026-12-11T12:00:00')),false,'Fri Dec 11 is a rest day');
  c.schedEditing=true;c.updateSchedTime(0,'05:45');c.schedSetEditing(false);c.schedEditing=true;c.updateSchedTime(0,'05:40');c.schedSetEditing(false);
  assert.deepEqual(plain(c.schedClockDays(c.getSchedule()[0])),[2,4,6],'saving again never adds a day');
});

// Round 7, breaks C4 + quick C5: "BTH" means BTH work. A 10-day run with Friday as BTH work only (no gym, no post)
// reset the BTH streak to 0 while the review still counted Friday as a BTH day. Now both count the same thing.
test('V13b the BTH streak and the review BTH days count BTH work or a finished BTH task, and agree',()=>{
  const c=app(undefined,'2026-11-21T12:00:00-05:00');
  const work={habitsV:2,habits:{bthBlock:true}};
  for(let i=1;i<=10;i++){const d=new c.Date('2026-11-21T12:00:00');d.setDate(d.getDate()-i);const k=c.dateKey(d);const day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,i===1?{...work}:{...work,gym:true,posted:true});}
  assert.equal(c.bthStreak(),10,'Friday with BTH work only keeps the run');
  // A day with no box ticked but a BTH task finished counts too.
  const d11=c.ensureOperatorDay('2026-11-10');d11.submitted=true;c.setLog(d11.id,{habitsV:2,gym:true});
  assert.equal(c.bthWorkDay(c.getLog('2026-11-10'),'2026-11-10',{}),false,'gym only is not BTH work');
  assert.equal(c.bthWorkDay(c.getLog('2026-11-10'),'2026-11-10',{'2026-11-10':1}),true,'a finished BTH task is');
  assert.equal(c.bthWorkDay({habitsV:2,off:true,habits:{bthBlock:true}},'2026-11-10',{}),false,'a day off never counts');
  // Legacy days keep the six-box rule.
  assert.equal(c.bthWorkDay({posted:true},'2026-11-09',{}),false);
  // Today: the rule shows until today counts, then it goes.
  c.setLog(c.activeLogKey,{habitsV:2});assert.match(c.todayStreakText({cur:{bth:10,gym:0,read:0}}),/BTH counts a day with BTH work done, BTH hours logged or a BTH task finished$/);
  c.setLog(c.activeLogKey,{...work});assert.doesNotMatch(c.todayStreakText({cur:{bth:11,gym:0,read:0}}),/BTH counts a day/);
});

// Round 7 (quick C2, change C1, breaks C6, heavy C6, nights C3): a 2-3 day a week user was asked about the days in
// between on every open and his streaks sat "held" for months. His normal gaps are now quiet; a daily logger's
// rare skip is still asked about.
test('V37 a part-time pattern: normal gaps are not asked about and do not break a streak; a daily logger is still asked',()=>{
  // Opens Mon, Wed, Fri for eight weeks (Sep 28 - Nov 20), reads each time; today is Mon Nov 23.
  const c=app(undefined,'2026-11-23T21:00:00-05:00');
  const d=new c.Date('2026-09-28T12:00:00');
  while(c.dateKey(d)<'2026-11-23'){const k=c.dateKey(d),w=d.getDay();const day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,[1,3,5].includes(w)?{habitsV:2,habits:{bthBlock:true},reading:true}:{});d.setDate(d.getDate()+1);}
  c.activeLogKey=c.OPERATOR_STATE.activeDayId;
  assert.deepEqual(plain(c.gapPending()),{},'Sat and Sun are his normal gap: nothing to answer');
  assert.equal(c.todayHoldHtml(),'');assert.doesNotMatch(c.todayStreakText(c.updateBests()),/unanswered days? still holding streaks/);
  // His normal gap needs two weekends on record (the longest gap is set aside), so Oct 10-11 still ended the run;
  // from Oct 12 every weekend is quiet: six weeks x 3 days.
  assert.equal(c.readStreak(),18,'reading on every day he opens keeps the run');
  // Round 32 (heavy r31 C5): Oct 3-4 and Oct 10-11 are past the catch-up week, never logged and never answered, so
  // they do not end the BTH run (the rule printed under it): all 8 weeks x 3 days count. Read keeps its own rule.
  assert.equal(c.bthStreak(),24,'BTH work on every day he opens keeps the run');
  assert.equal(c.dayState('2026-11-21'),'missed','the grade still counts a quiet day as 0');
  // A gap longer than his normal one is asked about, and holds the streak until he answers.
  for(const k of ['2026-11-16','2026-11-18','2026-11-20'])c.setLog(c.ensureOperatorDay(k).id,{});
  const p=Object.keys(plain(c.gapPending())).sort();assert.equal(p[0],'2026-11-14');assert.equal(p[p.length-1],'2026-11-22');
  assert.match(c.todayStreakText(c.updateBests()),/9 unanswered days still holding streaks \(BTH 0 · Read 0 if they count as missed\) · left unanswered, the oldest count as days off after Monday, Dec 7$/);
  // A daily logger who skips one day (two rare skips before it) is asked, as before.
  const e=app(undefined,'2026-11-23T21:00:00-05:00');const g=new e.Date('2026-10-05T12:00:00');
  while(e.dateKey(g)<'2026-11-23'){const k=e.dateKey(g),day=e.ensureOperatorDay(k);day.submitted=true;e.setLog(day.id,['2026-10-20','2026-11-04','2026-11-19'].includes(k)?{}:{reading:true});g.setDate(g.getDate()+1);}
  e.activeLogKey=e.OPERATOR_STATE.activeDayId;
  assert.deepEqual(Object.keys(plain(e.gapPending())),['2026-11-19'],'the one skipped day this week is asked about');
  assert.equal(e.readStreak(),17,'held: the skip is stepped over until he answers (Nov 5 - Nov 22, less Nov 19)');
  e.holdMissed();assert.equal(e.readStreak(),3);assert.equal(e.dayState('2026-11-19'),'missed');
});
