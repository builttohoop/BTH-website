// Trial loop 57: round 29 streak majors (nights C1 lapse to a day off, heavy C2 planning nights, breaks C1 one count). Real page script, fake clock.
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


const build=(from,until,days,seed)=>{const c=app(seed||{},from+'T21:00:00-05:00');
  for(let d=new c.Date(from+'T12:00:00');c.dateKey(d)<until;d.setDate(d.getDate()+1)){const k=c.dateKey(d),day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,plain(k in days?days[k]:FULL));}
  go(c,until);return c;};

test('V430 round 29 nights C1: a logged day with no BTH answer is asked for its week, then is a BTH day off; only a NO breaks',()=>{
  // His 2:40 AM check-in: Reading ticked, BTH never answered. Twice in one week, so the rest-day rule covers only one.
  const READ={habitsV:2,habits:{},reading:true,sleep:'6'},two={'2027-05-02':READ,'2027-05-05':READ};
  let c=build('2027-02-01','2027-05-08',two);const n8=build('2027-02-01','2027-05-08',{}).bthStreak();
  assert.equal(c.bthStreak(),n8-2,'inside the week: held, adds nothing, breaks nothing');
  const h=c.bthOpenHtml(c.updateBests());assert.match(h,/id="bth-ask-2027-05-05"/,'and asked');
  assert.match(text(h),/Did you do BTH work Wed, May 5\? It was logged with no BTH answer\. The streak holds while you answer\. Left unanswered, it counts as a BTH day off after/);
  assert.ok(c.streakFirm(()=>c.bthStreak())<n8-2,'inside its week the firm read (what a NO leaves) does not count it as off yet');
  // his NO inside the week names the restart, and the run behind it reaches past the lapsed May 1 and 2 (only one is a rest day)
  let w=build('2027-02-01','2027-05-10',{...two,'2027-05-01':READ});w.bthAnswer('2027-05-05','no');const cut=plain(w.bthCutKey());
  assert.equal(cut&&cut.k,'2027-05-05');assert.ok(cut.n>60,'the run behind the NO: '+(cut&&cut.n));
  c=build('2027-02-01','2027-05-20',two);const n20=build('2027-02-01','2027-05-20',{}).bthStreak();
  assert.ok(n20>100,'a long run: '+n20);
  assert.equal(c.bthStreak(),n20-2,'past its week May 5 is a BTH day off: the run goes on');
  assert.equal(c.bthCutKey(),null,'nothing restarted, nothing named');assert.equal(c.bthCutHtml(),'');
  assert.doesNotMatch(c.bthOpenHtml(c.updateBests()),/bth-ask-2027-05-05/,'no longer asked');
  assert.equal(c.streakFirm(()=>c.bthStreak()),n20-2,'the firm read agrees: a lapsed day is settled, not held');
  assert.equal(c.bthAnswer('2027-05-05','no'),true);assert.equal(c.bthStreak(),14,'his NO still breaks: only May 6 to 19 stand');
  c=build('2027-02-01','2027-05-20',{...two,'2027-05-05':{...READ,bthHrs:'0'}});assert.equal(c.bthStreak(),14,'0 BTH hours is a NO');
  c=build('2027-02-01','2027-05-20',{...two,'2027-05-05':{...READ,habits:{bthBlock:false}}});assert.equal(c.bthStreak(),14,'an untick is a NO');
  // An empty opened day uses the gap ask and its deadline, not the logged-BTH-only lapse.
  const empty=build('2027-02-01','2027-05-08',{'2027-05-05':{}},{bth_seen_days:['2027-05-05']});go(empty,'2027-05-20');assert.ok(empty.gapPending()['2027-05-05'],'asked May 8, still within its fourteen-day window');
  c=build('2027-02-01','2027-05-20',{'2027-05-02':READ,'2027-05-05':{}},{bth_seen_days:['2027-05-05']});assert.equal(c.bthLapsedOff(c.getLog('2027-05-05'),'2027-05-05',c.hubDoneDayMap()),false);
  assert.equal(c.bthLapsedOff(c.getLog('2027-05-12'),'2027-05-12',c.hubDoneDayMap()),false,'a BTH day is not lapsed');
});

test('V431 round 29 heavy C2: a planning night of someone who logs is held like a day not opened; a list-only user is not asked',()=>{
  const TASKS=[];for(let i=0;i<20;i++)TASKS.push({id:'p'+i,title:'Plan item '+i,status:'open',source:'app',addedAt:'2027-03-07T22:'+String(10+i)+':00-05:00',fieldsAt:{}});
  const SUN={'2027-03-07':{}};
  // he logged every day before Sun Mar 7, then added twenty tasks that night and logged nothing
  const plan=build('2027-01-01','2027-03-10',SUN,hub(TASKS)),none=build('2027-01-01','2027-03-10',SUN);
  assert.equal(plan.gapTaskActive()['2027-03-07'],true,'the app saw the planning night');
  assert.equal(plan.gapPlanDay('2027-03-07'),true);
  assert.ok(Object.keys(plan.gapPending()).includes('2027-03-07'),'it is not answered');
  assert.deepEqual([...plan.unloggedDays(14)],[...none.unloggedDays(14)],'Mark days off lists it like the night with no tasks');
  assert.deepEqual({b:plan.bthStreak(),g:plan.gymStreak(),r:plan.readStreak()},{b:none.bthStreak(),g:none.gymStreak(),r:none.readStreak()},'every streak held exactly like the night with no tasks');
  assert.ok(plan.bthStreak()>=60,'BTH holds: '+plan.bthStreak());
  assert.deepEqual(plain(plan.unansweredCounts()),plain(none.unansweredCounts()));
  // three weeks on, Today opened every day, never answered: the same as the night with no tasks
  const daily=seed=>{const c=build('2027-01-01','2027-03-08',SUN,seed);for(let d=9;d<=28;d++){go(c,'2027-03-'+String(d).padStart(2,'0'));if(d===18)c.mid=Object.keys(c.gapPending()).sort();}return c;};
  const p2=daily(hub(TASKS)),n2=daily();
  assert.ok(p2.mid.includes('2027-03-07'),'Mar 18, its second week: still held and asked about');assert.deepEqual(p2.mid,n2.mid);
  assert.deepEqual({b:p2.bthStreak(),g:p2.gymStreak(),r:p2.readStreak()},{b:n2.bthStreak(),g:n2.gymStreak(),r:n2.readStreak()});
  assert.ok(p2.bthStreak()>=60,'no restart: '+p2.bthStreak());
  assert.equal(p2.getLog('2027-03-07').offAuto,true,'past its hold it became a day off');
  assert.ok(p2.load('bth_gap_lapsed').includes('2027-03-07'),'and the lapse notice names it');
  assert.ok(!Object.keys(p2.gapPending()).includes('2027-03-07'),'no longer asked');
  assert.deepEqual(Object.keys(p2.gapPending()),Object.keys(n2.gapPending()));
  // the window: a log in the seven days before it makes it a planning night; so does logging on 3 of the 30 days before
  // it (round 32 breaks C2: back from 8 days away, his empty look was "here" and ended BTH 101 with no card)
  const gap=(last)=>{const d={};for(let x=new Date(Date.UTC(2027,1,1));x<new Date(Date.UTC(2027,2,10));x.setUTCDate(x.getUTCDate()+1)){const k=x.toISOString().slice(0,10);if(k>last)d[k]={};}return d;};
  const in7=build('2027-01-01','2027-03-10',gap('2027-02-28'),hub(TASKS));assert.equal(in7.gapPlanDay('2027-03-07'),true,'logged Feb 28, seven days before');
  const out8=build('2027-01-01','2027-03-10',gap('2027-02-27'),hub(TASKS));assert.equal(out8.gapPlanDay('2027-03-07'),true,'last log Feb 27, eight days before, after logging every day: he logs, so it is a planning night');
  const sparse=keep=>{const d=gap('2027-01-31');for(const k of keep)delete d[k];return d;};
  const two=build('2027-01-01','2027-03-10',sparse(['2027-02-10','2027-02-20']),hub(TASKS));assert.equal(two.gapPlanDay('2027-03-07'),false,'two logs in the 30 days before, none in the last seven: a list-only stretch');
  assert.ok(!Object.keys(two.gapPending()).includes('2027-03-07'),'a list-only day is never asked about');
  const three=build('2027-01-01','2027-03-10',sparse(['2027-02-10','2027-02-20','2027-02-25']),hub(TASKS));assert.equal(three.gapPlanDay('2027-03-07'),true,'three logs in the 30 days before: he logs');
  assert.equal(two.gapPlanDay('2027-03-06'),false,'a day with no task is not a planning night');
});

test('V432 round 29 breaks C1: the header, the line under Off and the streak line count the same days',()=>{
  // the breaks case: two blank days inside the week, Tue before today among them; the line used to count only that one
  const skip={'2027-11-16':{},'2027-11-18':{}};
  const c=build('2027-09-01','2027-11-19',skip);
  const u=plain(c.unansweredCounts()),n=u.total;assert.equal(n,2,JSON.stringify(u));
  assert.deepEqual(Object.keys(c.gapPending()).sort(),Object.keys(skip));
  assert.equal(text(c.gapBannerHtml()),n+' days not answered ↓','the header');
  assert.match(text(c.offRangeHtml()),new RegExp(n+' days not answered · mark them off'),'the line under Off');
  assert.match(c.todayStreakText(c.updateBests()),new RegExp(' '+n+' unanswered days still holding streaks'),'the streak line');
  assert.deepEqual([...c.gapOwedDays()],Object.keys(skip).sort(),'and the button marks exactly those');
  c.confirm=()=>true;c.setOffDays(c.gapOwedDays());
  assert.equal(c.gapBannerHtml(),'','all answered: the header is gone');assert.doesNotMatch(c.offRangeHtml(),/id="gap-line"/);
});
