// Trial loop 65: round 32 heavy C1 (the week grade names the gym days no session covers, and says what a grade on few
// days covers) and change C1/C6 (the CSV carries gym sessions confirmed on the restart card, in date order).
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
const go=(c,day)=>{c.clock(day+'T21:00:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;};
const FULL={habitsV:2,habits:{bthBlock:true},gym:true,posted:true,reading:true};
const REST={habitsV:2,habits:{bthBlock:true},posted:true,reading:true};
// The starter routine plans gym Mon/Wed/Fri. pick(dow) is the log for that weekday ({} = a day he left blank).
function weeks(pick,to='2027-05-15'){const c=app({},to+'T21:00:00-04:00');for(let d=new c.Date('2027-02-01T12:00:00');c.dateKey(d)<to;d.setDate(d.getDate()+1)){const k=c.dateKey(d),day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,pick(d.getDay()));}go(c,to);c.reviewOffset=-1;return c;}

// Round 32 heavy C1 (major): he logged 2 days a week, trained on one, and left the other gym days blank. The review read
// "A+ 100/100 · 2 days logged · 5 usual skips, not graded". The session holds Gym over those days and they stay
// ungraded (round 21), but they are gym days with no session logged, not usual skips, and the grade says what it covers.
test('V449 blank gym days one session holds are named, not called usual skips; a grade on few days says so (round 32 heavy C1)',()=>{
  const c=weeks(dow=>dow===3?FULL:dow===0?REST:{}),w=text(c.renderWeekReview());
  assert.match(w,/· 2 days logged · 2 gym days left blank, held, not graded · 3 usual skips, not graded/,w);
  assert.match(w,/This grade covers the 2 days you logged, not the whole week\./);
  assert.match(w,/Mon Gym day left blank · streak held, not graded/);
  assert.match(w,/Fri Gym day left blank · streak held, not graded/);
  assert.match(w,/Tue Your usual skip · streak kept, not graded/);
  // Still held and still not graded: the round 21 rule is unchanged.
  const wg=c.weekGrade(c.weekKeys(-1),c.gapPending(),c.gapQuietGraded(),c.hubDoneDayMap());
  assert.equal(wg.gymWk,0);assert.equal(wg.missedWk,0);assert.equal(wg.gymNoWk,2);assert.equal(wg.skipWk,3);
  assert.ok(c.gymStreak()>0,'Gym is still held');
  // A session he moved to a day off the plan still stands in for the gym day: that day is his usual skip (V237).
  const m=weeks(dow=>[2,4,6].includes(dow)?FULL:dow===0?REST:{}),mw=text(m.renderWeekReview());
  assert.match(mw,/usual skips?, not graded/);assert.doesNotMatch(mw,/left blank|This grade covers/);
  // One moved session stands in for one gym day, not two.
  const one=weeks(dow=>dow===2?FULL:dow===0?REST:{}),ow=text(one.renderWeekReview());
  assert.match(ow,/· 2 gym days left blank, held, not graded/,ow);
  // A Sunday session two days after a blank Friday stands in for it (the window is two days either side).
  const two=weeks(dow=>dow===3||dow===0?FULL:{}),tw=text(two.renderWeekReview());
  assert.doesNotMatch(tw,/left blank/,tw);assert.match(tw,/Fri Your usual skip · streak kept, not graded/);
});

// Round 32 change C1 (major): gym sessions confirmed on the Gym restart card (I TRAINED) were missing from the CSV, so
// it said gym=52 while the app said 58. C6 (polish): the rows came out in the order the days were made, not by date.
test('V450 the CSV counts restart-card gym sessions and runs in date order (round 32 change C1, C6)',()=>{
  const c=app({},'2027-03-12T21:00:00-05:00');
  // Written after load, the way gymBackfill does it for a day with no record (setLog falls through to bth_d_).
  c.setLog('2027-03-09',{gymBack:true});c.save('bth_d_2027-03-11',{gymDay:false});
  for(const k of ['2027-03-10','2027-03-08']){const d=c.ensureOperatorDay(k);d.submitted=true;c.setLog(d.id,k==='2027-03-10'?FULL:{...REST,gymBack:true});}
  c.save('bth_d_2027-03-10',{gym:true});// a stray key beside a day record is not a second row
  c.exportCSV();
  const daily=c.download.body.split('\n\n')[0].split('\n'),head=daily[0].split(','),gi=head.indexOf('gym'),di=head.indexOf('label_date');
  const rows=daily.slice(1).map(r=>r.split(','));const dates=rows.map(r=>r[di]);
  assert.deepEqual(dates,[...dates].sort(),'rows run in date order');
  const at=k=>rows.find(r=>r[di]===k);
  assert.equal(at('2027-03-09')[gi],'true','a session confirmed on a day he never opened is in the export');
  assert.equal(at('2027-03-08')[gi],'true','a session confirmed on a day with a record is in the export');
  assert.equal(at('2027-03-10')[gi],'true');
  assert.equal(at('2027-03-11'),undefined,'a blank stub day is not a row');
  assert.equal(rows.filter(r=>r[gi]==='true').length,3);
  assert.equal(rows.filter(r=>r[di]==='2027-03-10').length,1);
});

// Round 32 breaks C1 (major): a gym day with sleep, energy, BTH work, content, protein and water but no session
// graded F 50. Training was charged twice: as half the Habits points and again as the Gym part. Gym alone scores it.
test('V451 one missed session on a gym day costs the Gym points once, not an F',()=>{
  const c=app({},'2027-03-10T21:00:00-05:00'),K='2027-03-10';
  const day={habitsV:2,habits:{bthBlock:true},posted:true,gymDay:true,postDay:true,working:true,sleep:'8',energy:'8',protein:'150',water:'4'};
  const p=c.scoreParts(day,K);
  assert.equal(p.bth,30,'BTH work and Content done: full Habits points');assert.equal(p.gym,0,'a missed session on a work day costs the Gym part');
  const g=c.scoreDay(day,K),full=c.scoreDay({...day,gym:true},K);
  assert.ok(g>=70,'a C at worst, not an F: '+g);assert.equal(full-g,20,'only the 20 Gym points differ: '+full+' vs '+g);
  // A missed Content still costs its 10 of the 30 Habits points; a missed BTH block costs 20.
  assert.equal(c.scoreParts({...day,posted:false},K).bth,20);assert.equal(c.scoreParts({...day,habits:{}},K).bth,10);
  // The week line explains Habits without naming Training; the day row still says no Training.
  assert.doesNotMatch(c.gradePointsHtml([{key:K,log:day}],0),/Training not done/);assert.ok(c.habitMisses(day,K).includes('Training'),'the day row still names the missed session');
});

// Round 32 breaks C2 (major): he logged every day, was away Nov 8-14, then had Today on screen on Monday and logged nothing.
// With no log in the seven days before it, the look counted as "here" (the list-only rule): no card asked about it,
// and from Tuesday the streak line read BTH 0 · Read 0 with nothing to answer. Logging on 3 of the 30 days before a
// day makes him someone who logs: the look is asked about with the days around it and the streaks hold.
test('V452 an empty look after a week away is asked about and the streaks hold; a list-only look is not asked (round 32 breaks C2)',()=>{
  const c=app({},'2027-11-07T21:00:00-05:00');
  for(let d=new c.Date('2027-09-01T12:00:00');c.dateKey(d)<='2027-11-07';d.setDate(d.getDate()+1)){const day=c.ensureOperatorDay(c.dateKey(d));day.submitted=true;c.setLog(day.id,{...FULL});}
  const look=k=>{go(c,k);c.gapSeen();c.welcomeBackHtml();c.todayHoldHtml();};
  look('2027-11-15');
  const s0={b:c.bthStreak(),r:c.readStreak()};assert.ok(s0.b>=60&&s0.r>=60,JSON.stringify(s0));
  for(const k of ['2027-11-16','2027-11-17','2027-11-18']){look(k);
    assert.ok(!c.gapActive()['2027-11-15'],k+': the look is not an answer');
    assert.ok(c.gapPending()['2027-11-15'],k+': the look is asked about');
    assert.deepEqual({b:c.bthStreak(),r:c.readStreak()},s0,k+': BTH and Read hold');
    const n=Object.keys(c.gapPending()).length;assert.match(text(c.gapBannerHtml()),new RegExp('^'+n+' days not answered'),k+': the header counts it');
    assert.match(text(c.welcomeBackHtml()),new RegExp(n+' days not logged since Monday, Nov 8\\. Were they days off\\?'),k+': and a card asks about it');}
  // Someone who logged twice in the month and only uses the list: a look still counts as here and is never asked about.
  const l=app({},'2027-11-14T21:00:00-05:00');for(const k of ['2027-10-20','2027-10-30']){const day=l.ensureOperatorDay(k);day.submitted=true;l.setLog(day.id,{...FULL});}
  go(l,'2027-11-15');l.gapSeen();go(l,'2027-11-16');
  assert.ok(l.gapActive()['2027-11-15'],'a list-only look is here');assert.ok(!l.gapPending()['2027-11-15'],'and not asked about');
});

// Round 32 quick C1 (major): he opens Today between sets to tick two habits, and Habits sit under the whole running
// list, so every tick took a scroll. A "Habits n/m" link sits beside the gap link, above the list, counts what the
// card's title counts, and one tap scrolls to the card.
test('V453 a habits count above the running list jumps to the habits card and stays current (round 32 quick C1)',()=>{
  const c=app({},'2027-11-10T21:00:00-05:00');go(c,'2027-11-10');
  const k=c.activeLogKey,log=c.getLog(k);log.habitsV=2;c.setLog(k,log);
  const counts=()=>{const h=c.renderCockpitHtml(c.getLog(k)),j=h.indexOf('id="habits-jump"'),card=h.indexOf('id="ck-habits"'),list=h.indexOf('ck-jumps');
    assert.ok(list>=0&&j>list&&card>j,'the link sits in the jump row, above the running list and the card');
    const title=text(h.slice(card)).match(/HABITS · (\d+)\/(\d+)/),link=text(c.habitsJumpHtml(c.getLog(k)));
    assert.equal(link,'Habits '+title[1]+'/'+title[2]+' ↓','the link counts what the card counts');return +title[1];};
  const n0=counts();assert.equal(n0,0);
  assert.ok(c.toggleHabit('bthBlock'));assert.equal(counts(),1,'a tick moves the count');
  // A redraw from the schedule (a BTH task finished) swaps the card and the link together.
  const hc=c.document.getElementById('ck-habits'),hj=c.document.getElementById('habits-jump');hj.outerHTML='stale';
  const l2=c.getLog(k);l2.posted=true;c.setLog(k,l2);assert.ok(c.habitsRedraw());
  assert.equal(text(hj.outerHTML),'Habits 2/'+c.dueHabits(c.getLog(k)).length+' ↓');
  let to=null;hc.scrollIntoView=o=>{to=o;};assert.ok(c.habitsJump());assert.equal(to&&to.block,'start','one tap scrolls to the card');
  // BTH hours logged count for BTH on the card without a tick, so they count in the link too.
  const b=app({},'2027-11-10T21:00:00-05:00');go(b,'2027-11-10');b.setLog(b.activeLogKey,{habitsV:2,bthHrs:'2'});
  assert.match(text(b.habitsJumpHtml(b.getLog(b.activeLogKey))),/^Habits 1\/\d ↓$/,'BTH hours count, as on the card');
  // A day on the old BTH checklist has no habits card, so no link.
  assert.equal(c.habitsJumpHtml({filmed:true}),'');
});
