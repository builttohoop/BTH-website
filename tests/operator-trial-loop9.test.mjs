// Trial loop 9: fixes from the round-9 year trials (TR-20261126-21..25). Real page script, fake clock.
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

// Build a logger from `from` up to (not including) `to`; skip = keys left empty.
function daily(c,from,to,skip=[]){const d=new c.Date(from+'T12:00:00');while(c.dateKey(d)<to){const k=c.dateKey(d),day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,skip.includes(k)?{}:{habitsV:2,habits:{bthBlock:true},reading:true});d.setDate(d.getDate()+1);}}
function openOn(c,k){c.clock(k+'T21:00:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;c.lapseHtml();c.welcomeBackHtml();c.todayHoldHtml();c.todayHoldHtml(true);}
const span=(c,a,b)=>{const o=[],d=new c.Date(a+'T12:00:00');while(c.dateKey(d)<=b){o.push(c.dateKey(d));d.setDate(d.getDate()+1);}return o;};

// quick C2 (round 9): THEY WERE DAYS OFF lowered his streak. Old gaps he answered as days off stopped counting
// as gaps in his skip pattern, so his normal gap shrank and a recent quiet gap stopped being quiet.
test('V46 answering old gaps as days off never lowers a streak',()=>{
  const c=app(undefined,'2027-05-03T21:00:00-04:00');
  // A part-timer: 2-day gaps most weeks, one 4-day gap, and two long gaps (6 and 4 days) that lapsed in March/April.
  // Round 31: a usual gap of 2 now tolerates 3 (gapSlack), so the recent gap is 4 days to still show the shrink below.
  const old=[...span(c,'2027-03-25','2027-03-30'),...span(c,'2027-04-05','2027-04-08')];
  const small=[['02-20','02-21'],['03-02','03-03'],['03-09','03-10'],['03-15','03-16'],['03-19','03-20'],['04-12','04-13'],['04-16','04-17'],['04-20','04-23']];
  const skip=[...old,...small.flatMap(([x,y])=>span(c,'2027-'+x,'2027-'+y))];
  daily(c,'2027-02-01','2027-05-03',skip);c.activeLogKey=c.OPERATOR_STATE.activeDayId;
  const before=plain(c.updateBests().cur);
  assert.ok(before.bth>=12,'the quiet Apr 20-23 gap is stepped over: '+JSON.stringify(before));
  assert.equal(c.setOffDays(old,true),old.length);
  assert.equal(c.getLog('2027-03-25').offAfter,true,'marked off after the fact');
  const after=plain(c.updateBests().cur);
  assert.ok(after.bth>=before.bth&&after.read>=before.read,'before '+JSON.stringify(before)+' after '+JSON.stringify(after));
  assert.equal(c.hasLogData(c.getLog('2027-03-25')),false,'an answered-off day is still not a logged day');
  // Planned days off (no offAfter) are skipped instead: without the flag this is the round-9 bug.
  old.forEach(k=>{const lg=c.getLog(k);delete lg.offAfter;c.setLog(k,lg);});
  const bug=plain(c.updateBests().cur);
  // Round 32: BTH steps over never-answered old days on its own now, so the round-9 bug shows on Read.
  assert.ok(bug.read<before.read&&bug.bth>=before.bth,'without the flag the pattern shrinks '+JSON.stringify(before)+JSON.stringify(bug));
});

function logToday(c){c.setLog(c.OPERATOR_STATE.activeDayId,{habitsV:2,habits:{bthBlock:true},reading:true});}
const nextKey=(c,k,n=1)=>{const d=new c.Date(k+'T12:00:00');d.setDate(d.getDate()+n);return c.dateKey(d);};

// quick C1: the ranking explainer no longer pushes the tasks off the first screen.
test('V47 the running list explainer folds behind How it ranks and stays open once opened',()=>{
  const c=app(hub([{id:'a',title:'Edit the reel',status:'open',importance:'normal',addedAt:'2026-11-10T10:00:00-05:00',fieldsAt:{}}]));
  let h=c.rankListHtml();
  assert.match(h,/<details class="input-sub ck-list-note" ontoggle="ckHelpOpen=this\.open"><summary>How it ranks<\/summary><div[^>]*>Ranked: money first/);
  c.ckHelpOpen=true;h=c.rankListHtml();assert.match(h,/<details class="input-sub ck-list-note" open /);
});

// quick C3: the countdown names the days it is about when they run out at different opens.
test('V48 the countdown names the soonest days when the asks started on different opens',()=>{
  const c=app(undefined,'2026-11-13T21:00:00-05:00');
  daily(c,'2026-10-20','2026-11-13',['2026-11-10']);
  openOn(c,'2026-11-13');logToday(c);
  openOn(c,'2026-11-14');openOn(c,'2026-11-15');logToday(c);
  const h=text(c.todayHoldHtml());
  // Round 12: a date per ask. Nov 10 was asked Nov 13 (-> Nov 27); Nov 14 was asked Nov 15 (-> Nov 29).
  assert.match(h,/are not answered\. Left unanswered, Tuesday, Nov 10 counts as a day off after Friday, Nov 27 and the rest later: your streaks keep going and the week grade leaves it out\./,h);
});

// quick C5: the COUNTED AS MISSED notice goes away by itself after 7 more opens; the days stay missed.
// Round 12: the notice now says COUNTED AS DAYS OFF and comes 14 days after the ask (Nov 13 -> Nov 28).
// Round 19 (nights C2): 3 opened days, not 7.
test('V49 the counted-as-days-off notice ages out after 3 opened days',()=>{
  const c=app(undefined,'2026-11-13T21:00:00-05:00');daily(c,'2026-10-20','2026-11-13',['2026-11-10']);
  let k='2026-11-13';while(k<='2026-11-28'){openOn(c,k);logToday(c);k=nextKey(c,k);}
  assert.match(c.lapseHtml(),/COUNTED AS DAYS OFF/);
  for(let i=0;i<2;i++){openOn(c,k);logToday(c);k=nextKey(c,k);}
  assert.match(c.lapseHtml(),/COUNTED AS DAYS OFF/,'still there on the 2nd open after');
  openOn(c,k);logToday(c);
  assert.equal(c.lapseHtml(),'');assert.equal(c.gapBannerHtml(),'');assert.equal(c.dayState('2026-11-10'),'off');
});

// quick C9, C10: "1 day", and the header counts habits.
test('V50 one day away reads singular; the header counter says habits',()=>{
  assert.match(source,/t=n\+' day'\+\(n===1\?'':'s'\)\+' not answered'/);
  assert.match(source,/parts\.push\(bthCount\+\(v2\?'\/'\+dueHabits\(log\)\.length\+' habits':'\/6 BTH'\)\);/);
});

// quick C4: one question at a time. The counted-as-missed notice waits behind the return card.
test('V51 the counted-as-days-off notice waits while the return card asks, then comes back',()=>{
  const c=app(undefined,'2026-11-13T21:00:00-05:00');daily(c,'2026-10-20','2026-11-13',['2026-11-10']);
  let k='2026-11-13';while(k<='2026-11-28'){openOn(c,k);logToday(c);k=nextKey(c,k);}
  assert.match(c.lapseHtml(),/COUNTED AS DAYS OFF/);
  openOn(c,nextKey(c,k,6));
  assert.match(c.welcomeBackHtml(),/welcome-back/);assert.equal(c.lapseHtml(),'','only the return card asks');
  assert.doesNotMatch(c.gapBannerHtml(),/now count as days off/);
  c.gapOff();assert.match(c.lapseHtml(),/COUNTED AS DAYS OFF/,'once that is answered the notice is back');
});

// quick C6: a rest day with the BTH work done is not a D.
test('V52 Training off a gym day and Content off a post day leave the grade',()=>{
  const c=app();
  assert.equal(c.scoreDay({habitsV:2,habits:{bthBlock:true},gymDay:false,postDay:false}),100);
  assert.equal(c.scoreDay({habitsV:2,habits:{bthBlock:true},gymDay:true,postDay:false}),Math.round((30+10)/50*100),'a gym day without the gym still costs the 10 Gym points, once (round 32 breaks C1)');
  assert.equal(c.scoreDay({habitsV:2,habits:{bthBlock:true},gym:true,posted:true,gymDay:true}),100);
});

// change C2 (round 9): an unanswered day from weeks ago no longer props up the headline streak.
// Round 12 (change C6): one rule. Every day the card still asks about holds the streak; a day past its deadline
// is no longer asked about at all (it became a day off), so the banner, the card and the streak count the same days.
test('V53 the streak holds across every unanswered day the card still asks about',()=>{
  const c=app(undefined,'2026-11-16T21:00:00-05:00');
  daily(c,'2026-10-20','2026-11-16',['2026-10-30','2026-11-12']);c.activeLogKey=c.OPERATOR_STATE.activeDayId;
  const real=c.gapPending;c.gapPending=()=>({'2026-10-30':1,'2026-11-12':1});
  assert.deepEqual(plain(c.streakHold()),{'2026-10-30':1,'2026-11-12':1},'Oct 30 is still asked about, so it still holds');
  assert.ok(c.streaksNow().bth>=20,'both gaps are stepped over: '+c.streaksNow().bth);
  c.gapPending=real;
});

// change C4 (round 9): a weekday word naming today means next week; "today" is today.
test('V54 Mon: typed on a Monday is next Monday; Tue: is tomorrow; today: is today',()=>{
  const c=app(undefined,'2026-11-16T09:00:00-05:00');
  assert.equal(c.parseQuickAdd('Mon: launch day post at 9am').date,'2026-11-23');
  assert.equal(c.parseQuickAdd('Tue: email the leads').date,'2026-11-17');
  assert.equal(c.parseQuickAdd('today: email the leads').date,'2026-11-16');
  assert.equal(c.parseQuickAdd('next Mon: go live on IG').date,'2026-11-23');
});

// change C5 (round 9): a usual skip day says so in the review, the way the streak treats it.
test('V55 the week review names a usual skip day as streak kept',()=>{
  assert.match(source,/missed:lg\.gymBack\?'Gym session counted · day not logged':quietRv\(k\)\?\(gapGymOpen\(k\)\?'Gym day, no session yet · counts as a missed session unless you train '\+gapGymDueLabel\(k\):\(reviewGymNoSession\(keys,pend,quietRv,bthDone\)\[k\]\?'Gym day left blank · streak held, not graded':'Your usual skip · streak kept, not graded'\)\):gapQuietFn\(\)\(k\)\?'Gym day, no session that week · counts as a missed session':'Missed'/);
});

// change C8 (round 9): shopping errands are personal, BTH shopping-cart work is not.
test('V56 errands and holiday shopping are personal; cart emails and gift-card promos are BTH work',()=>{
  const c=app();const p=title=>c.ckPersonal({title,importance:'normal'});
  ['Christmas shopping','Run errands','Buy new shoes','Holiday gifts for the kids','Return the clothes'].forEach(t=>assert.equal(p(t),true,t));
  ['Write the shopping cart email','Gift card promo email','BTH shopping list for merch','Edit the reel'].forEach(t=>assert.equal(p(t),false,t));
});

// breaks C5 (round 9): moving the day end later reopens yesterday even when old gaps were answered after it opened.
test('V57 a later day end reopens yesterday when answered gap days were saved after it',()=>{
  const c=app(undefined,'2027-03-01T21:00:00-05:00');
  daily(c,'2027-02-20','2027-03-03');daily(c,'2027-03-05','2027-03-06');
  c.clock('2027-03-06T20:00:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;
  assert.equal(c.setOffDays(['2027-03-03','2027-03-04'],true),2);
  c.clock('2027-03-07T06:30:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;
  assert.equal(c.ckToday(),'2027-03-07','Sunday opened itself at 06:00');
  c.setLog(c.OPERATOR_STATE.activeDayId,{habitsV:2,habits:{content:true},water:3});
  c.clock('2027-03-07T07:00:00-05:00');c.setOpCutoff('08:00');
  assert.equal(c.ckToday(),'2027-03-06','still Saturday under an 08:00 end');
  assert.equal(c.getLog(c.OPERATOR_STATE.activeDayId).water,3,'the 06:30 water moved back to Saturday');
  assert.equal(c.findOperatorDay('2027-03-07'),null,'the early Sunday is gone');
});

// nights C1/C2 (round 9): an open question beats old missed days, in the card and in the gold line.
// Round 12: the notice no longer waits for newer open days. A part-timer always has one, so it never showed.
test('V58 the counted-as-days-off notice shows even while a newer day is still open',()=>{
  const c=app(undefined,'2026-11-13T21:00:00-05:00');daily(c,'2026-10-20','2026-11-13',['2026-11-10']);
  let k='2026-11-13';while(k<='2026-11-28'){openOn(c,k);logToday(c);k=nextKey(c,k);}
  const real=c.gapPending;c.gapPending=()=>({'2026-11-27':1});
  assert.match(c.lapseHtml(),/COUNTED AS DAYS OFF/,'an open day does not hide it');
  const b=text(c.gapBannerHtml());assert.match(b,/^1 day not answered ↓$/,b);assert.doesNotMatch(b,/count as missed/);
  c.gapPending=real;
});

// breaks C6 (round 9): a once-a-week user's 7-day gap after 6-day gaps is his rhythm, not a question.
test('V59 a gap a day longer than a weekly rhythm stays quiet',()=>{
  const c=app(undefined,'2027-05-11T21:00:00-04:00');
  const logged=[];const d=new c.Date('2027-02-01T12:00:00');while(c.dateKey(d)<='2027-05-03'){logged.push(c.dateKey(d));d.setDate(d.getDate()+7);}
  const all=span(c,'2027-02-01','2027-05-10');daily(c,'2027-02-01','2027-05-11',all.filter(k=>!logged.includes(k)));
  openOn(c,'2027-05-11');
  assert.equal(c.gapQuietFn()('2027-05-06'),true,'May 4-10 (7 days) after 6-day gaps');
  assert.deepEqual(plain(c.gapLineDays()),[],'not asked on the return card');
});

// breaks C1 (round 9): saying a LATE task again moves it; a day word moves it again. One row throughout.
test('V60 retyping a LATE task moves it instead of adding a twin',()=>{
  const c=app(hub([{id:'g',title:'Groceries',status:'open',importance:'normal',date:'2026-12-03',when:{start:'2026-12-03T18:00:00-05:00',end:'2026-12-03T18:30:00-05:00'},addedAt:'2026-12-01T10:00:00-05:00',fieldsAt:{}}]),'2026-12-10T12:00:00-05:00');
  c.el('qa-input').value='groceries';c.quickAdd();
  const g=()=>c.hubLoad().tasks.filter(t=>t.title==='Groceries');
  assert.equal(g().length,1);assert.equal(g()[0].date,'2026-12-10');assert.equal(g()[0].when,undefined,'the old Dec 3 time is dropped');
  c.el('qa-input').value='Fri: groceries';c.quickAdd();
  assert.equal(g().length,2);assert.deepEqual(Array.from(g(),t=>t.date),['2026-12-10','2026-12-11']);
  c.el('qa-input').value='Mon: groceries';c.quickAdd();
  assert.equal(g().length,3,'explicit future sessions are preserved');assert.deepEqual(Array.from(g(),t=>t.date),['2026-12-10','2026-12-11','2026-12-14']);
});

// breaks C8 (round 9): a 10-task launch batch is on the first screen the next day, not under last winter's work.
test('V61 a launch batch typed yesterday is on the first screen today',()=>{
  const tasks=[];
  for(let i=0;i<9;i++)tasks.push({id:'o'+i,title:'Old no-day '+i,status:'open',addedAt:'2027-08-0'+(i+1)+'T10:00:00-04:00',fieldsAt:{}});
  for(let i=0;i<10;i++)tasks.push({id:'L'+i,title:'Launch task '+i,status:'open',addedAt:'2027-08-26T2'+i%4+':0'+i+':00-04:00',fieldsAt:{}});
  const c=app(hub(tasks),'2027-08-27T17:00:00-04:00'),v=c.rankView(),ids=Array.from(v.shown,t=>t.id);
  for(let i=0;i<10;i++)assert.ok(ids.includes('L'+i),'L'+i+' on the first screen: '+ids.join(','));
  assert.equal(v.hidden,2,'two old no-day rows wait behind SHOW ALL');
  c.clock('2027-09-04T17:00:00-04:00');const later=Array.from(c.rankView().shown,t=>t.id);
  assert.equal(later.filter(x=>x[0]==='L').length,3,'a week on, the three newest still show; the rest wait their turn');
});

// heavy C1 (round 9): a personal task goes to the server the moment it is typed, like BTH work.
test('V62 a personal task is sent up at once, not left on the phone until the next sync',()=>{
  const c=app(hub([]),'2026-11-26T21:00:00-05:00'),sent=[];c.hubPush=ids=>sent.push(...ids);
  c.el('qa-input').value='Mon: dentist appointment at 10am';const t=c.quickAdd();
  assert.ok(t&&c.ckPersonal(t),'personal');assert.deepEqual(sent,[t.id]);
});

// heavy C2 (round 9): EXPORT ALL DATA carries the running list.
test('V63 the CSV export holds every task, open and finished',()=>{
  const c=app(hub([{id:'a',title:'Pay the ads bill',status:'open',importance:'money',date:'2026-11-27',addedAt:'2026-11-20T10:00:00-05:00',fieldsAt:{}},
    {id:'b',title:'Dentist appointment',status:'open',date:'2026-11-30',when:{start:'2026-11-30T10:00:00-05:00',end:'2026-11-30T10:30:00-05:00'},addedAt:'2026-11-20T10:00:00-05:00',fieldsAt:{}},
    {id:'d',title:'Edit the reel, part 2',status:'done',doneAt:'2026-11-21T10:00:00-05:00',addedAt:'2026-11-19T10:00:00-05:00',fieldsAt:{}}]));
  c.exportCSV();const body=c.download.body;
  assert.match(body,/task_id,title,status,importance,day,starts,ends,added_at,done_at,personal/);
  assert.match(body,/a,Pay the ads bill,open,money,2026-11-27/);
  assert.match(body,/b,Dentist appointment,open,normal,2026-11-30,2026-11-30T10:00:00-05:00/);
  assert.match(body,/d,"Edit the reel, part 2",done/);
});

const afterGap=open=>{
  const c=app({},'2026-11-09T21:00:00-05:00');
  for(const d of ['09','10','11','12']){c.clock('2026-11-'+d+'T21:00:00-05:00');c.autoRollover();c.setLog('2026-11-'+d,{...FULL,reading:true});}
  c.clock(open+'T21:00:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;return c;
};
// quick C1 (round 10) made the card say "over 2 weeks back, counted as missed". Round 12 replaced that: a day
// past its deadline (14 days from the ask) stops being a question and counts as a day off, so nothing to explain.
test('V64 a day asked about over 2 weeks ago becomes a day off by itself, with no "over 2 weeks back" wording',()=>{
  const c=afterGap('2026-11-16');c.welcomeBackHtml();c.setLog('2026-11-16',{...FULL,reading:true});
  for(const k of ['2026-11-30','2026-12-01','2026-12-02','2026-12-03']){c.clock(k+'T21:00:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;c.welcomeBackHtml();c.gapPending();if(k<'2026-12-03')c.setLog(k,{...FULL,reading:true});}
  assert.equal(c.welcomeBackHtml(),'','he is back and logging');
  assert.ok(!Object.keys(plain(c.gapPending())).includes('2026-11-13'),'asked Nov 16, so after Nov 30 it is no longer a question');
  assert.equal(c.dayState('2026-11-13'),'off');assert.equal(c.getLog('2026-11-13').offAuto,true);
  const h=text(c.todayHoldHtml()+c.todayHoldHtml(true));
  assert.doesNotMatch(h,/over 2 weeks back|count (it|them) as missed/,h);
  // A gap inside the last 2 weeks says nothing extra.
  const d=afterGap('2026-11-16');d.welcomeBackHtml();
  assert.doesNotMatch(text(d.todayHoldHtml()+d.todayHoldHtml(true)),/over 2 weeks back/);
});

// quick C2 (round 10): two fresh rows and eleven real tasks under OLD read "RUNNING LIST · 2".
test('V65 the list title counts every open task and old rows fill the first screen up to 7',()=>{
  const tasks=[{id:'f1',title:'Fresh one',status:'open',addedAt:'2026-11-15T10:00:00-05:00',fieldsAt:{}},
    {id:'f2',title:'Fresh two',status:'open',addedAt:'2026-11-14T10:00:00-05:00',fieldsAt:{}}];
  for(let i=1;i<=11;i++)tasks.push({id:'o'+i,title:'Old '+i,status:'open',date:i<=5?'2026-10-'+String(26+i):'2026-11-0'+(i-5),addedAt:'2026-09-20T10:00:00-04:00',fieldsAt:{}});
  const c=app(hub(tasks)),v=c.rankView();
  assert.equal(v.old.length,11);assert.equal(v.shown.length,7,'2 fresh + 5 old on the first screen');
  assert.deepEqual(Array.from(v.shown.slice(5),t=>t.id).sort(),['f1','f2'],'round 20 (change C2): old dated rows rank over no-day work');assert.ok(v.shown.slice(0,5).every(t=>t.id[0]==='o'));
  const h=c.rankListHtml();assert.match(h,/RUNNING LIST · 13</);assert.match(h,/OLD · 6 more/);
  c.cockpitShowOld=true;const w=c.rankView();assert.equal(w.shown.length,13);assert.match(c.rankListHtml(),/HIDE OLD/);
});

// breaks C1 (round 10): opening on an off day just to add a task wiped BTH 19 and Read 6 the next day.
test('V66 adding a task on a normal off day does not end a part-timer\'s streaks',()=>{
  const part=tasks=>{const c=app(hub(tasks),'2026-11-23T21:00:00-05:00'),d=new c.Date('2026-09-28T12:00:00');
    while(c.dateKey(d)<'2026-11-23'){const k=c.dateKey(d),w=d.getDay();const day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,[1,3,5].includes(w)?{habitsV:2,habits:{bthBlock:true},reading:true}:{});d.setDate(d.getDate()+1);}
    c.activeLogKey=c.OPERATOR_STATE.activeDayId;return c;};
  const REM=[{id:'r1',title:'Text the camp parents',status:'open',source:'app',addedAt:'2026-11-21T21:00:00-05:00',fieldsAt:{}}];
  const b=part([]),before={read:b.readStreak(),bth:b.bthStreak()};assert.equal(before.read,18);
  // Sat Nov 21, 9 PM: he types a reminder and closes the app.
  const c=part(REM);
  assert.equal(c.gapTaskActive()['2026-11-21'],true,'the add marks Saturday as a day he was here');
  assert.deepEqual({read:c.readStreak(),bth:c.bthStreak()},before,'the reminder leaves both streaks where they were');
  // Round 29 (heavy C2): a daily logger who only adds a task on a day he logs nothing is asked about that day,
  // like the same day opened with nothing logged. It holds the run until he answers.
  const e=app(hub(REM),'2026-11-23T21:00:00-05:00');daily(e,'2026-10-01','2026-11-23',['2026-11-21']);e.activeLogKey=e.OPERATOR_STATE.activeDayId;
  const f=app({bth_seen_days:['2026-11-21']},'2026-11-23T21:00:00-05:00');daily(f,'2026-10-01','2026-11-23',['2026-11-21']);f.activeLogKey=f.OPERATOR_STATE.activeDayId;
  assert.ok(Object.keys(e.gapPending()).includes('2026-11-21'),'Saturday is not answered');
  assert.ok(e.readStreak()>1,'the run holds: '+e.readStreak());
  assert.deepEqual({read:e.readStreak(),bth:e.bthStreak()},{read:f.readStreak(),bth:f.bthStreak()},'the same as the day opened with no task');
});

// change C1 (round 10): after the day end moved 06:00 -> 10:00, a past day read "Wake up · Mon morning", last.
test('V67 a past day keeps the morning it had after the day end moves',()=>{
  const DAY=[{id:'wake',label:'Wake up',time:'07:00'},{id:'work',label:'Work',time:'08:00'},{id:'lunch',label:'Lunch',time:'12:00'},{id:'out',label:'Lights out',time:'22:30'}];
  const c=app({bth_schedule:DAY},'2027-05-29T21:00:00-04:00');c.autoRollover();
  c.clock('2027-05-30T21:00:00-04:00');c.autoRollover();c.setLog('2027-05-30',{...FULL,reading:true});
  c.clock('2027-05-31T12:00:00-04:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;
  c.setOpCutoff('10:00');
  c.save('bth_schedule',[{id:'wake',label:'Wake up',time:'14:30'},{id:'shift',label:'Shift',time:'18:00'},{id:'sleep',label:'Sleep',time:'07:00'}]);
  c.activeLogKey='2027-05-30';const h=text(c.renderScheduleHtml());
  assert.match(h,/The routine this day had/);
  assert.doesNotMatch(h,/Wake up · Mon morning|Work · Mon morning/,h);
  assert.ok(h.indexOf('Wake up')<h.indexOf('Lunch')&&h.indexOf('Lunch')<h.indexOf('Lights out'),'his old day in its own order: '+h);
  // Today still runs on the new day end: Sleep at 07:00 is the next morning.
  c.activeLogKey=c.OPERATOR_STATE.activeDayId;assert.match(text(c.renderScheduleHtml()),/Sleep · Tue morning/);
});

// heavy C1 (round 10): BACK TO THE RUNNING LIST read like "go back" and silently took Friday off the task.
test('V68 clearing a task day says so, names the day, and closes the panel',()=>{
  const c=app(hub([{id:'fri',title:'Review the challenge numbers',status:'open',date:'2026-11-20',addedAt:'2026-11-16T10:00:00-05:00',fieldsAt:{}}]));
  const h=text(c.taskDetailHtml(c.hubFind('fri'),'l'));
  assert.match(h,/CLEAR THE DAY/);assert.doesNotMatch(h,/BACK TO THE RUNNING LIST/);
  c.cockpitOpenTask='fri';c.ckUnplace('fri');
  assert.equal(c.hubFind('fri').date,'');assert.equal(c.cockpitOpenTask,null,'the panel closes');
  assert.match(c.lastToast,/Nov 20 cleared · it stays on your running list/);
});

// nights C1 (round 10): typing 1000A into the day-end box saved 01:00 on the first digit.
test('V69 the day end saves when he leaves the box, not on the first digit',()=>{
  const c=app({bth_schedule:[{id:'wake',label:'Wake up',time:'14:30'}]});c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;
  const h=c.renderScheduleHtml(),box=(h.match(/My day ends at <input[^>]*>/)||[''])[0];
  assert.match(box,/onblur="cutoffBlur\(this,event\)"/);assert.doesNotMatch(box,/onchange=/);assert.match(box,/onkeydown=/);
  // Leaving the box with the same time changes nothing.
  const before=c.localStorage.getItem('bth_sched_hist');c.setOpCutoff(c.cutoffTime());assert.equal(c.localStorage.getItem('bth_sched_hist'),before);
});

// nights C2 + C3 (round 10): a streak "held" dropped with no tap, the banner and card counted different days,
// and YES, DAYS OFF marked older days (launch nights he worked) off along with the time away.
// Round 12: at BTH 0 there is no hold clause (change C6), so the deadline is read from the card line instead;
// and past it the day counts as a day off, never as missed.
test('V70 the hold line gives its deadline and the banner counts what the card lists',()=>{
  const c=afterGap('2026-11-25');
  c.welcomeBackHtml();c.setLog('2026-11-18',{sleep:'7'});
  assert.match(text(c.welcomeBackHtml()),/11 of the last 12 days not logged\./);assert.match(text(c.gapBannerHtml()),/^11 days not answered/);
  // Asked Nov 25, so held through Dec 9. On Dec 10 Nov 13 no longer holds: it counts as a day off.
  c.clock('2026-12-10T21:00:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;
  assert.ok(!c.streakHold()['2026-11-13']);assert.equal(c.dayState('2026-11-13'),'off');
});
test('V71 YES, DAYS OFF says how many days it covers and ONLY THE DAYS AWAY leaves the older ones asked',()=>{
  const c=afterGap('2026-11-25');c.welcomeBackHtml();c.setLog('2026-11-18',{sleep:'7'});
  const h=text(c.welcomeBackHtml());
  assert.match(h,/11 of the last 12 days not logged\. Were they days off\?/);
  assert.match(h,/YES, ALL 11 DAYS OFF/);assert.match(h,/ONLY THE 6 DAYS AWAY/);
  assert.equal(c.gapOff(1),6);
  assert.equal(c.getLog('2026-11-20').off,true);assert.ok(!c.getLog('2026-11-13').off,'the older days are not marked off');
  assert.ok(Object.keys(plain(c.gapPending())).includes('2026-11-13'),'and they are still asked about');
  // A single stretch keeps the plain button.
  const d=afterGap('2026-11-16');assert.match(text(d.welcomeBackHtml()),/YES, DAYS OFF/);assert.doesNotMatch(text(d.welcomeBackHtml()),/ONLY THE/);
});
// Round 12: lapsed days are already off, so OK only clears the notice (no confirm step to rewrite them);
// THEY WERE MISSED is the answer that rewrites them, all of them.
test('V72 OK on the lapse notice only clears it; THEY WERE MISSED takes Off back off every lapsed day',()=>{
  const lapsed=c=>{const L=span(c,'2026-10-01','2026-10-10');L.forEach(k=>{const day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,{off:true,offAuto:true});});c.save('bth_gap_lapsed',L);return L;};
  const c=afterGap('2026-11-16');lapsed(c);
  assert.equal(c.lapseOff(),10,'one tap');assert.equal(c.getLog('2026-10-01').off,true,'still off');assert.equal(c.lapseHtml(),'');
  const d=afterGap('2026-11-16');const L=lapsed(d);
  assert.equal(d.lapseMissed(),true);for(const k of L)assert.ok(!d.getLog(k).off,k);assert.equal(d.lapseHtml(),'');
});

// quick C1 (round 11): changing his post days re-graded past days (Nov 26 C 70 -> A+ 100).
test('V73 a past day keeps the post days it ran under after the schedule changes',()=>{
  const MWF=[{id:'wake',label:'Wake up',time:'14:30'},{id:'post',label:'Post content',time:'17:00',days:[1,3,5]}];
  const c=app({bth_schedule:MWF},'2026-11-16T21:00:00-05:00');c.autoRollover();
  c.setLog('2026-11-16',{habitsV:2,habits:{bthBlock:true},gym:true});
  c.clock('2026-11-17T21:00:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;
  const mon=c.operatorDate('2026-11-16'),before=c.scoreDay(c.getLog('2026-11-16'),'2026-11-16');
  assert.equal(c.isPostDay(mon),true);assert.equal(c.fullBthDay(c.getLog('2026-11-16'),'2026-11-16'),false,'Monday was a post day and he did not post');
  c.save('bth_schedule',[{id:'wake',label:'Wake up',time:'14:30'},{id:'post',label:'Post content',time:'17:00',days:[2,4]}]);
  assert.equal(c.isPostDay(mon),true,'Monday ran under the old post days');
  assert.equal(c.fullBthDay(c.getLog('2026-11-16'),'2026-11-16'),false,'still not a full BTH day');assert.equal(c.scoreDay(c.getLog('2026-11-16'),'2026-11-16'),before,'the past grade does not move');
  assert.equal(c.isPostDay(c.operatorDate('2026-11-23')),false,'next Monday follows the new post days');
  assert.equal(c.isPostDay(c.operatorDate('2026-11-17')),true,'today follows the new post days');
});

// change C1 (round 11): SUBMIT THE DAY Friday 21:00, Saturday never opened, Sunday: streaks 12 -> 0 with no question.
test('V74 a day opened early by SUBMIT THE DAY is still asked about when he skips it',()=>{
  const c=app({},'2026-12-04T21:00:00-05:00');daily(c,'2026-11-22','2026-12-04');
  openOn(c,'2026-12-04');c.setLog(c.OPERATOR_STATE.activeDayId,{habitsV:2,habits:{bthBlock:true},reading:true});
  c.submitOperatorDay();assert.equal(c.dateKey(c.operatorDate(c.OPERATOR_STATE.activeDayId)),'2026-12-05');
  c.gapSeen();
  assert.ok(!c.gapSeenDays().includes('2026-12-05'),'Saturday is not seen on Friday night');
  openOn(c,'2026-12-06');
  assert.ok(Object.keys(plain(c.gapPending())).includes('2026-12-05'),'Saturday is asked about');
  assert.match(c.todayStreakText(c.updateBests()),/unanswered days? still holding streaks/,'and the streak is held, not reset');
});

// breaks C2 (round 11): back from 14 days away, two days later the streak read 1.
test('V75 the 2 weeks to answer run from the day he is first asked, not the day itself',()=>{
  const c=app({},'2026-11-30T21:00:00-05:00');daily(c,'2026-11-01','2026-11-30');
  openOn(c,'2026-11-30');c.setLog(c.OPERATOR_STATE.activeDayId,{habitsV:2,habits:{bthBlock:true},reading:true});
  c.clock('2026-12-15T21:00:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;c.welcomeBackHtml();c.todayHoldHtml();
  c.setLog(c.OPERATOR_STATE.activeDayId,{habitsV:2,habits:{bthBlock:true},reading:true});
  openOn(c,'2026-12-17');
  const h=c.streakHold();assert.ok(h['2026-12-01']&&h['2026-12-14'],'all 14 days away still hold: '+Object.keys(plain(h)));
  assert.match(c.todayStreakText(c.updateBests()),/count as days off after Tuesday, Dec 29/);
  assert.doesNotMatch(c.todayStreakText(c.updateBests()),/Streaks · BTH 1 /);
});

// breaks C1 (round 11): a 2-3 day a week user got an F every week; his usual skip days scored 0.
test('V76 a usual skip day is not graded as a 0 in the week review',()=>{
  const c=app(undefined,'2027-05-12T21:00:00-04:00');
  const all=span(c,'2027-02-01','2027-05-11'),on=all.filter(k=>[1,3,5].includes(new c.Date(k+'T12:00:00').getDay()));
  daily(c,'2027-02-01','2027-05-12',all.filter(k=>!on.includes(k)));
  openOn(c,'2027-05-12');c.reviewOffset=-1;
  const w=text(c.renderWeekReview());
  assert.match(w,/usual skips?, not graded/,w);assert.doesNotMatch(w,/\d missed/,w);assert.doesNotMatch(w,/Missed days score 0/);
  assert.match(w,/Your usual skip · streak kept, not graded/);
});

// breaks C9 (round 11): sick 9 days, opened the app on 5 of them, logged nothing. No question on return,
// the days read "your usual skip", the gym streak dropped to 0 and the week graded F.
const mwfSeed=(c)=>{const all=span(c,'2027-02-01','2027-07-05');daily(c,'2027-02-01','2027-07-06',all.filter(k=>![1,3,5].includes(new c.Date(k+'T12:00:00').getDay())));};
test('V77 a long blank stretch is asked about even on days he opened the app',()=>{
  const c=app(undefined,'2027-07-05T21:00:00-04:00');mwfSeed(c);
  ['2027-07-06','2027-07-07','2027-07-09','2027-07-11','2027-07-13'].forEach(k=>{openOn(c,k);c.gapSeen();});
  openOn(c,'2027-07-15');
  const w=text(c.welcomeBackHtml());
  assert.match(w,/NOT LOGGED/,'a card on the way back');assert.match(w,/9 days not logged since Tuesday, Jul 6\./,w);
  const p=Object.keys(plain(c.gapPending()));
  ['2027-07-06','2027-07-13','2027-07-14'].forEach(k=>assert.ok(p.includes(k),k+' is asked about: '+p));
  c.setLog(c.OPERATOR_STATE.activeDayId,{habitsV:2,habits:{bthBlock:true},gym:true,reading:true});
  openOn(c,'2027-07-17');
  const p2=Object.keys(plain(c.gapPending()));
  ['2027-07-07','2027-07-13'].forEach(k=>assert.ok(p2.includes(k),k+' is still asked about two days later: '+p2));
  assert.match(c.todayStreakText(c.updateBests()),/unanswered days? still holding streaks/);
  assert.equal(c.gapQuietFn()('2027-07-13'),false,'not his usual skip');
});
test('V77b one day he opened and did not log is still his usual skip',()=>{
  const c=app(undefined,'2027-07-05T21:00:00-04:00');mwfSeed(c);
  openOn(c,'2027-07-06');c.gapSeen();
  openOn(c,'2027-07-07');
  assert.equal(c.welcomeBackHtml(),'');assert.ok(!Object.keys(plain(c.gapPending())).includes('2027-07-06'));
  assert.equal(c.gapQuietFn()('2027-07-06'),true);
});

// breaks C10 (round 11): launch day, rows 1-9 money, 2026 STILL OWED? rows on screen, launch work behind SHOW ALL.
test('V78 money does not use up the first screen and oldest STILL OWED? rows stay visible',()=>{
  const tasks=[];
  for(let i=0;i<9;i++)tasks.push({id:'m'+i,title:'Launch spend '+i,importance:'money',status:'open',addedAt:'2027-09-0'+(1+i%5)+'T10:00:00-04:00',fieldsAt:{}});
  tasks.push({id:'i1',title:'Order the banner $120',importance:'money',status:'open',date:'2026-11-27',addedAt:'2026-11-20T10:00:00-05:00',fieldsAt:{}});
  tasks.push({id:'i2',title:'Fix the checkout link',importance:'money',status:'open',date:'2026-12-07',addedAt:'2026-12-01T10:00:00-05:00',fieldsAt:{}});
  for(let i=0;i<7;i++)tasks.push({id:'L'+i,title:'Launch work '+i,status:'open',addedAt:'2027-08-28T1'+i+':00:00-04:00',fieldsAt:{}});
  const c=app(hub(tasks),'2027-09-06T21:00:00-04:00'),v=c.rankView(),ids=Array.from(v.shown,t=>t.id);
  for(let i=0;i<7;i++)assert.ok(ids.includes('L'+i),'L'+i+' on the first screen: '+ids.join(','));
  for(let i=0;i<9;i++)assert.ok(ids.includes('m'+i),'money due now still shows');
  // Round 38 (change C1): questions idle for nine months asked their month long ago; they wait on the line under the list.
  assert.ok(!ids.includes('i1')&&!ids.includes('i2'),'year-old STILL OWED? questions leave the first screen: '+ids.join(','));
  assert.match(c.rankListHtml().replace(/<[^>]+>/g,' '),/Still owed\? Money untouched 30 days: +Order the banner \$120 +· +Fix the checkout link/);
  assert.equal(v.hidden,2);assert.doesNotMatch(c.rankListHtml(),/SHOW ALL 18/);
});

// heavy C1 (round 11): his own gym sessions asked for a BTH block and a done one counted as BTH work.
test('V79 a gym session he types is personal: no BTH block, not BTH work when done; gym content is still BTH',()=>{
  const c=app(hub([]),'2026-12-07T21:00:00-05:00');const placed=[];c.placeTask=id=>{placed.push(id);return Promise.resolve(true);};
  const add=line=>{c.el('qa-input').value=line;c.lastToast='';return c.quickAdd();};
  for(const line of ['Tue: gym lower body','Sat: gym legs','Sat: gym full body','workout upper push','Wrap presents']){
    const t=add(line);assert.ok(t,line);assert.match(c.lastToast,/Personal, so it stays out of your BTH blocks/,line);
    assert.doesNotMatch(c.rankTagsHtml(c.hubFind(t.id)),/NEEDS A BLOCK/,line);
  }
  assert.equal(placed.length,0,'no gym session went into a BTH block');
  for(const line of ['film the gym drill','Edit the workout video for BTH','Post the leg day carousel'])assert.ok(add(line),line);
  assert.equal(placed.length,3,'content about training is still BTH work');
  assert.equal(c.ckPersonal({title:'gym legs',importance:'money'}),false,'money is never personal');
  const g=c.hubLoad().tasks.find(x=>/^gym legs$/i.test(x.title));assert.ok(g,'gym legs saved');c.lastToast='';c.hubDone(g.id);assert.equal(c.lastToast,'Done','not "BTH task done"');
  assert.equal(Object.keys(c.hubDoneDayMap()).length,0,'a done gym session is not a BTH task done');
});
