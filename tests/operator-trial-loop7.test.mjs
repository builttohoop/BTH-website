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
  for(let i=0;i<8;i++)tasks.push({id:'m'+i,title:'Money '+i,status:'open',importance:'money',addedAt:'2026-10-0'+(i+1)+'T10:00:00-04:00',fieldsAt:{}});
  tasks.push({id:'today',title:'Go live with the launch',status:'open',date:'2026-11-16',addedAt:'2026-08-01T10:00:00-04:00',fieldsAt:{}});
  tasks.push({id:'late',title:'Renew the domain',status:'open',date:'2026-11-13',addedAt:'2026-08-01T10:00:00-04:00',fieldsAt:{}});
  tasks.push({id:'later',title:'Next week thing',status:'open',date:'2026-11-20',addedAt:'2026-08-01T10:00:00-04:00',fieldsAt:{}});
  tasks.push({id:'none',title:'No day thing',status:'open',addedAt:'2026-08-01T10:00:00-04:00',fieldsAt:{}});
  tasks.push({id:'gone',title:'Long gone',status:'open',date:'2026-11-01',addedAt:'2026-08-01T10:00:00-04:00',fieldsAt:{}});
  const c=app(hub(tasks)),v=c.rankView(),ids=Array.from(v.shown,t=>t.id);
  assert.deepEqual(ids.slice(0,7),['m0','m1','m2','m3','m4','m5','m6'],'the rank is unchanged: money first');
  assert.ok(ids.includes('today'),'due today shows without SHOW ALL');assert.ok(ids.includes('late'),'three days late shows too');
  assert.ok(!ids.includes('later')&&!ids.includes('none')&&!ids.includes('m7'),'future, undated and the eighth money row stay behind SHOW ALL');
  assert.ok(!ids.includes('gone'),'over a week late is OLD, behind its own toggle');
  assert.equal(v.hidden,3,'SHOW ALL still counts what is hidden');
  const h=text(c.rankListHtml());assert.match(h,/Go live with the launch/);assert.match(h,/Renew the domain .*LATE/);assert.match(h,/SHOW ALL 12/);
  c.clock('2026-11-17T21:00:00-05:00');
  assert.ok(Array.from(c.rankView().shown,t=>t.id).includes('today'),'the next night it is late and still on screen');
});

test('V3 a row moved between dated rows stays between them on the days after',()=>{
  const A='2026-08-01T10:00:00-04:00',tasks=[
    {id:'d1',title:'Due tomorrow',status:'open',date:'2026-11-17',addedAt:A,fieldsAt:{}},
    {id:'d2',title:'Due in three days',status:'open',date:'2026-11-19',addedAt:A,fieldsAt:{}},
    {id:'d3',title:'Due next week',status:'open',date:'2026-11-24',addedAt:A,fieldsAt:{}},
    {id:'u1',title:'No day one',status:'open',addedAt:A,fieldsAt:{}},
    {id:'u2',title:'No day two',status:'open',addedAt:'2026-08-02T10:00:00-04:00',fieldsAt:{}}];
  const c=app(hub(tasks)),order=()=>Array.from(c.rankView().shown,t=>t.id);
  assert.deepEqual(order(),['d1','d2','d3','u1','u2']);
  assert.equal(c.rankStep('u2',-1),true);assert.equal(c.rankStep('u2',-1),true);assert.equal(c.rankStep('u2',-1),true);
  assert.deepEqual(order(),['d1','u2','d2','d3','u1'],'three MOVE UPs put it between the first two dated rows');
  for(const day of ['2026-11-17','2026-11-18','2026-11-19','2026-11-22','2026-11-25','2026-11-29']){
    c.clock(day+'T21:00:00-05:00');const o=order().filter(id=>['d1','u2','d2','d3'].includes(id));
    assert.deepEqual(o,['d1','u2','d2','d3'].filter(id=>o.includes(id)),'on '+day+' the pinned row is still where it was put');
    if(day<'2026-11-30')assert.ok(c.rankPinned(c.hubLoad().tasks.find(t=>t.id==='u2'),c.Date.now()),'still pinned on '+day);
  }
  // The order of dated rows by themselves has not changed: sooner first, no day last, late work on top.
  const k=(t,at)=>c.rankKey(t,+new Date(at));
  const a={id:'a',status:'open',date:'2026-11-10',addedAt:A},b={id:'b',status:'open',date:'2026-11-16',addedAt:A},n={id:'n',status:'open',addedAt:A},m={id:'m',status:'open',importance:'money',addedAt:A};
  const at='2026-11-16T21:00:00-05:00';
  assert.ok(k(m,at)<k(a,at)&&k(a,at)<k(b,at)&&k(b,at)<k(n,at),'money, then six days late, then due today, then no day');
  assert.equal(k(b,at),k(b,'2026-11-20T21:00:00-05:00'),'a key does not move with the clock');
  assert.ok(k(a,'2026-11-18T21:00:00-05:00')>10000,'more than a week late is OLD, below all fresh work');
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
  // a weekday or a date: that calendar day at that time, as written
  assert.deepEqual(plan('Thu: call the supplier at 3am'),['2026-11-18','2026-11-19T03:00:00-05:00'],'Thursday 3 AM is Thursday 3 AM');
  assert.deepEqual(plan('Fri: call the supplier at 3am'),['2026-11-19','2026-11-20T03:00:00-05:00']);
  assert.deepEqual(plan('Thu: stretch at 1am'),['2026-11-25','2026-11-26T01:00:00-05:00'],'a weekday time already gone by is next week\'s');
  assert.deepEqual(plan('Wed: film at 4pm'),['2026-11-25','2026-11-25T16:00:00-05:00']);
  assert.deepEqual(plan('Nov 21: film at 4am'),['2026-11-20','2026-11-21T04:00:00-05:00']);
  assert.deepEqual(plan('next Tue film at 10am'),['2026-11-24','2026-11-24T10:00:00-05:00']);
  // no time: the day words are unchanged
  assert.deepEqual(plan('today film the drill'),['2026-11-18',null]);assert.deepEqual(plan('tomorrow film the drill'),['2026-11-19',null]);
  assert.deepEqual(plan('Thu film the drill'),['2026-11-19',null]);assert.deepEqual(plan('film the drill'),[c.ckToday(),null]);
  // what the add box says before it is added names the calendar day
  assert.match(c.qaSummary(c.parseQuickAdd('Fri: call the supplier at 3am')),/^Call the supplier → Fri, Nov 20 · 3:00 AM · 30 min$/);
  assert.match(c.qaSummary(c.parseQuickAdd('today call the supplier at 3am')),/→ Thu, Nov 19 · 3:00 AM · /);
  // the same rules for a day worker (day ends 06:00): "Fri 5am" is Friday 5 AM, not Saturday
  const d=app({},'2026-11-16T21:00:00-05:00'),dp=s=>{const p=d.parseQuickAdd(s),k=d.qaDate(p);return[k,p.time?d.qaWhen(k,p.time,30).start:null];};
  assert.deepEqual(dp('Fri: open the gym at 5am'),['2026-11-19','2026-11-20T05:00:00-05:00']);
  assert.deepEqual(dp('tomorrow call the bank at 9am'),['2026-11-17','2026-11-17T09:00:00-05:00']);
  assert.deepEqual(dp('today call the bank at 9am'),['2026-11-17','2026-11-17T09:00:00-05:00'],'9 AM has passed today, so it is the next one');
  assert.deepEqual(dp('call the bank at 9am'),['2026-11-17','2026-11-17T09:00:00-05:00']);
});

test('V5 a typed task lands on the instant its row names, is not LATE before its time, and the Worker gets the same day',()=>{
  const c=app(NIGHT,'2026-11-19T02:04:00-05:00');
  c.el('qa-input').value='Fri: call the supplier at 3am';const t=c.quickAdd();
  assert.equal(t.date,'2026-11-19','it belongs to Thursday\'s operator day');assert.equal(t.when.start,'2026-11-20T03:00:00-05:00');
  let h=text(c.rankListHtml());assert.match(h,/Call the supplier .*Fri, Nov 20 3:00 AM/);assert.doesNotMatch(h,/LATE/);
  c.el('qa-input').value='today: pick up the uniform at 4pm';const u=c.quickAdd();
  assert.equal(u.when.start,'2026-11-19T16:00:00-05:00');assert.doesNotMatch(text(c.rankListHtml()),/LATE/,'nothing typed for later today is late');
  // A time still ahead is never LATE, even on a row whose day reads as past.
  const v=app(hub([{id:'x',title:'Ahead',status:'open',date:'2026-11-15',when:{start:'2026-11-16T23:00:00-05:00',end:'2026-11-16T23:30:00-05:00'},addedAt:'2026-11-10T10:00:00-05:00',fieldsAt:{}},
    {id:'y',title:'Behind',status:'open',date:'2026-11-15',addedAt:'2026-11-10T10:00:00-05:00',fieldsAt:{}}]));
  h=text(v.rankListHtml());assert.doesNotMatch(h,/Ahead[^≡]*LATE/);assert.match(h,/Behind[^≡]*LATE/);
});

test('V6 the three newest tasks stay on the first screen; money due far out waits with the rest',()=>{
  const tasks=[];
  for(let i=0;i<9;i++)tasks.push({id:'o'+i,title:'Old no-day '+i,status:'open',addedAt:'2026-0'+(i+1)+'-05T10:00:00-04:00',fieldsAt:{}});
  tasks.push({id:'n1',title:'Reply to the gym owner',status:'open',addedAt:'2026-11-12T10:00:00-05:00',fieldsAt:{}});
  tasks.push({id:'n2',title:'Newer',status:'open',addedAt:'2026-11-13T10:00:00-05:00',fieldsAt:{}});
  tasks.push({id:'n3',title:'Newest',status:'open',addedAt:'2026-11-14T10:00:00-05:00',fieldsAt:{}});
  tasks.push({id:'n0',title:'Fourth newest',status:'open',addedAt:'2026-11-11T10:00:00-05:00',fieldsAt:{}});
  const c=app(hub(tasks)),ids=()=>Array.from(c.rankView().shown,t=>t.id);
  assert.deepEqual(ids(),['o0','o1','o2','o3','o4','o5','o6','n0','n1','n2','n3'].filter(x=>x!=='n0'),'top seven by rank, then the three newest in their ranked place');
  c.clock('2026-11-27T21:00:00-05:00');assert.deepEqual(ids(),['o0','o1','o2','o3','o4','o5','o6','n3'],'two weeks on only the one still inside 14 days shows');
  c.clock('2026-11-29T21:00:00-05:00');assert.deepEqual(ids(),['o0','o1','o2','o3','o4','o5','o6']);
  // Money
  const A='2026-08-01T10:00:00-04:00',at=s=>+new Date(s),k=(t,s)=>c.rankKey(t,at(s));
  const sale={id:'s',status:'open',importance:'money',date:'2026-12-20',addedAt:A},bill={id:'b',status:'open',importance:'money',date:'2026-11-25',addedAt:A},
    soon={id:'n',status:'open',date:'2026-11-18',addedAt:A},loose={id:'l',status:'open',importance:'money',addedAt:A},none={id:'u',status:'open',addedAt:A};
  const now='2026-11-16T21:00:00-05:00';
  assert.ok(k(bill,now)<k(soon,now),'money due inside two weeks is still first');assert.ok(k(loose,now)<k(soon,now),'money with no day is still first');
  assert.ok(k(soon,now)<k(sale,now)&&k(sale,now)<k(none,now),'money due in five weeks ranks by its day, with normal work');
  assert.ok(k(sale,'2026-12-05T21:00:00-05:00')>1000,'15 days out: still waiting');
  assert.ok(k(sale,'2026-12-06T21:00:00-05:00')<1000,'14 days out: money again');
  assert.ok(k(sale,'2027-03-01T21:00:00-05:00')<1000,'and money never goes OLD');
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


test('V8 the four amounts the breaks persona typed are all money',()=>{
  const c=app();
  for(const s of ['$500 launch ad budget check','Order the banner $120','Pay the editor $200','Mon Nov 1: renew the app store fee $99'])assert.equal(c.parseQuickAdd(s).importance,'money',s);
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
  let s=c.updateBests();assert.equal(s.cur.bth,4,'the BTH streak is held');assert.equal(s.cur.read,4);assert.equal(s.cur.gym,2,'Mon and Wed, held too');
  assert.match(c.todayStreakText(s),/^Streaks · BTH 4 · Gym 2 · Read 4 · held while 3 days are not answered$/);
  assert.equal(c.dayState('2026-11-14'),'pending');
  assert.equal(c.reviewShift(-1),true);let w=text(c.renderWeekReview());
  assert.match(w,/Not answered yet/);assert.doesNotMatch(w,/Missed/);assert.match(w,/THAT WEEK — BTH PIPELINE/);assert.match(w,/STREAKS · AS OF TODAY/);
  assert.match(c.renderWeekReview(),/aria-label="[^"]*not answered yet/);
  // He says NO, MISSED: now they count.
  c.dismissGap('2026-11-15');s=c.updateBests();
  assert.equal(s.cur.bth,0);assert.equal(s.cur.read,0);assert.equal(c.dayState('2026-11-14'),'missed');
  w=text(c.renderWeekReview());assert.match(w,/Missed/);assert.doesNotMatch(w,/Not answered yet/);
  assert.doesNotMatch(c.todayStreakText(s),/held/);
  // He says YES, DAYS OFF: the streak carries on as if the gap were not there.
  c=afterGap('2026-11-16');assert.equal(c.gapOff(),3);s=c.updateBests();assert.equal(s.cur.bth,4);assert.doesNotMatch(c.todayStreakText(s),/held/);
  // He logs today without answering a short gap: the question is dropped, so the days count as missed.
  c=afterGap('2026-11-16');c.setLog('2026-11-16',{sleep:'7'});assert.deepEqual(plain(c.gapPending()),{});
  assert.equal(c.updateBests().cur.bth,0);assert.equal(c.dayState('2026-11-14'),'missed');
  // A week or more away is still asked about after he logs today, so it is still held.
  c=afterGap('2026-11-21');c.setLog('2026-11-21',{sleep:'7'});
  assert.equal(c.awayGap().length,8);assert.equal(Object.keys(plain(c.gapPending())).length,8);assert.equal(c.updateBests().cur.read,4);
  assert.match(c.todayStreakText(c.updateBests()),/held while 8 days are not answered$/);
  // One day: singular.
  c=afterGap('2026-11-14');assert.match(c.todayStreakText(c.updateBests()),/held while 1 day is not answered$/);
});

test('V10 the gap card says where LOG THEM starts and what is too old; the quiet line can log too',()=>{
  let c=afterGap('2026-11-16'),h=c.welcomeBackHtml();
  assert.match(h,/onclick="catchUpDay\('2026-11-13'\)">LOG THEM · FRI FIRST</);assert.doesNotMatch(text(h),/Only the last 7 days/);
  c=afterGap('2026-11-23');h=c.welcomeBackHtml();
  assert.match(text(h),/\(10 days\)\. Were they days off\? Days off skip grades and streaks\. Only the last 7 days can still be logged\./);
  assert.match(h,/onclick="catchUpDay\('2026-11-16'\)">LOG THEM · MON FIRST</);
  c=afterGap('2026-11-14');assert.match(c.welcomeBackHtml(),/>LOG IT</);
  // Once today has a log the card retires and the quiet line carries both choices.
  c=afterGap('2026-11-16');c.setLog('2026-11-16',{sleep:'7'});assert.equal(c.welcomeBackHtml(),'');h=c.offRangeHtml();
  assert.match(text(h),/3 days before today not logged · mark them off · log Fri/);assert.match(h,/id="gap-line"[\s\S]*onclick="catchUpDay\('2026-11-13'\)"/);
});

test('V11 day pills: every day shows seven lit, one tap drops one day, the last day cannot go',()=>{
  const c=app({bth_schedule:[{id:'read',label:'Reading',time:'20:30'},{id:'gym',label:'Gym',time:'17:00',days:[6]}]});
  c.schedEditing=true;let h=c.renderScheduleHtml();
  assert.equal((h.match(/class="sched-day on"/g)||[]).length,8,'seven for the every-day item, one for Saturday gym');
  assert.equal(c.schedToggleDay(0,0),true);assert.deepEqual(plain(c.getSchedule()[0].days),[1,2,3,4,5,6],'tapping Sunday on an every-day item leaves the other six');
  assert.equal(c.schedToggleDay(0,0),true);assert.equal(c.getSchedule()[0].days,undefined,'all seven is every day again');
  assert.equal(c.schedToggleDay(1,6),false);assert.equal(c.lastToast,'Keep at least one day. To drop the item, remove it.');
  assert.deepEqual(plain(c.getSchedule()[1].days),[6],'the last day stays');
  assert.equal(c.schedToggleDay(1,0),true);assert.equal(c.schedToggleDay(1,6),true);assert.deepEqual(plain(c.getSchedule()[1].days),[0],'weekend swap works one tap at a time');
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
  assert.match(r.todayStreakText({cur:{bth:0,gym:0,read:0}}),/BTH streak needs both habits \(rest day\)$/);
  r.setLog('2026-11-17',{habitsV:2,gymDay:true});assert.match(r.todayStreakText({cur:{bth:0,gym:0,read:0}}),/needs all 3 habits$/);
});

test('V14 week review: a week of days off says so; reminders due together show together',()=>{
  const c=afterGap('2026-11-23');c.setOffRange('2026-11-16','2026-11-22');c.reviewShift(-1);
  const w=text(c.renderWeekReview());assert.match(w,/No grade this week/);assert.match(w,/7 days off\. A grade needs 2 logged days\./);assert.doesNotMatch(w,/Log at least 2 days/);
  // Gym and Post content both at 17:00, opened at 17:02 with no notification permission.
  const r=app({bth_schedule:[{id:'gym',label:'Gym',time:'17:00'},{id:'post',label:'Post content',time:'17:00'}],bth_schedule_mine:true},'2026-11-16T17:02:00-05:00');
  r.notify=()=>false;r.lastToast='';r.reminderTick();
  assert.equal(r.lastToast,'Gym — time to move. · Post content — starts now.');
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
