// Trial loop 6: fixes from the round-3 year trials (TR-20261125-01..05). Real page script, fake clock.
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

test('S1 LOG THIS DAY on a viewed past day is a live button; the rest of that day stays read-only',()=>{
  const c=app({},'2026-11-05T21:00:00-05:00');c.clock('2026-11-20T21:00:00-05:00');c.autoRollover();
  c.activeLogKey='2026-11-18';let h=c.originalToday();
  const b=h.match(/<button[^>]*id="catch-up-here"[^>]*>([^<]*)<\/button>/);
  assert.ok(b,'the button shows on a past day inside the 7-day window');
  assert.doesNotMatch(b[0],/disabled/,'it is not disabled with the rest of the page');
  assert.match(b[0],/onclick="catchUpDay\('2026-11-18'\)"/,'its handler survives the read-only strip');
  assert.equal(b[1],'LOG THIS DAY');
  assert.match(h,/<input disabled/,'other fields on the viewed day are still locked');
  c.setLog('2026-11-18',{sleep:'7'});assert.match(c.originalToday(),/id="catch-up-here"[^>]*>EDIT THIS DAY</,'a day with a log says EDIT');
  assert.equal(c.catchUpDay('2026-11-18'),true);assert.equal(c.editableDay(),true,'after the tap the day takes input');
  c.returnToToday();c.activeLogKey='2026-11-10';
  assert.doesNotMatch(c.originalToday(),/id="catch-up-here"/,'a day older than 7 days gets no button');
});

test('S2 a habits-only day is graded on its habits; a tracked field still counts',()=>{
  const c=app();
  assert.equal(c.scoreDay(FULL,'2026-11-16'),100,'three habits and nothing else typed is a full day');
  assert.equal(c.scoreToGrade(c.scoreDay(FULL,'2026-11-16')),'A+');
  assert.equal(c.scoreDay({...FULL,sleep:'4'},'2026-11-16'),86,'4 h of typed sleep costs 10 of 70 points');
  assert.equal(c.scoreDay({habitsV:2,habits:{},gym:false,posted:false,sleep:'8',gymDay:true},'2026-11-16'),43,'full sleep and a skipped gym on a day off work: 20 + 10 of 70');
  assert.equal(c.scoreDay({off:true,...FULL},'2026-11-16'),null,'an off day has no score');
});

test('S3 a before-cutoff routine keeps the clock days Ty picked, in the app and in the calendar export',()=>{
  const c=app({bth_schedule:[{id:'gym1',label:'Gym',time:'05:30'},{id:'w',label:'Wake up',time:'14:00'}]});
  const s=c.getSchedule();c.schedSetClockDays(s[0],[2,4,6]);c.save('bth_schedule',s);
  assert.deepEqual(plain(c.getSchedule()[0].days),[1,3,5],'05:30 belongs to the operator day before: stored one day back');
  assert.deepEqual(plain(c.schedClockDays(c.getSchedule()[0])),[2,4,6],'the screen reads them back as Tue Thu Sat');
  assert.equal(c.schedDaysText(c.getSchedule()[0]),'Tue · Thu · Sat');
  const rules=()=>{c.downloadICS();return c.download.body.match(/RRULE[^\r\n]*/g);};
  assert.equal(rules()[0],'RRULE:FREQ=WEEKLY;BYDAY=TU,TH,SA','the export lands on Tue Thu Sat, not a day late');
  c.setOpCutoff('04:00');
  assert.deepEqual(plain(c.getSchedule()[0].days),[2,4,6],'with the day ending at 04:00 the 05:30 item is a same-day item');
  assert.deepEqual(plain(c.schedClockDays(c.getSchedule()[0])),[2,4,6]);assert.equal(rules()[0],'RRULE:FREQ=WEEKLY;BYDAY=TU,TH,SA');
  c.setOpCutoff('06:00');assert.deepEqual(plain(c.schedClockDays(c.getSchedule()[0])),[2,4,6],'and back again');
  c.schedToggleDay(0,0);assert.deepEqual(plain(c.schedClockDays(c.getSchedule()[0])),[0,2,4,6],'a day pill toggles the clock day it names');
  c.schedToggleDay(0,0);c.updateSchedTime(0,'07:00');
  assert.deepEqual(plain(c.getSchedule()[0].days),[2,4,6],'moving the time past the cutoff keeps Tue Thu Sat');
  assert.equal(rules()[0],'RRULE:FREQ=WEEKLY;BYDAY=TU,TH,SA');
});

test('S4 a wake-up before the day ends offers the one-tap fix, and the fix clears the hint',()=>{
  const c=app({bth_schedule:[{id:'wake',label:'Wake up',time:'04:30'},{id:'g',label:'Gym',time:'05:00'}]});
  const h=c.schedEarlyHint(c.getSchedule());
  assert.match(h,/id="sched-early"/);assert.match(text(h),/Your day ends at 06:00, after Wake up \(04:30\)/);
  assert.match(h,/onclick="schedEarlyFix\('03:30'\)">END MY DAY AT 03:30</);
  c.setOpCutoff('03:30');assert.equal(c.schedEarlyHint(c.getSchedule()),'','no hint once the wake-up is inside the day');
  const d=app({bth_schedule:[{id:'wake',label:'Wake up',time:'14:00'}]});assert.equal(d.schedEarlyHint(d.getSchedule()),'','a wake-up after the cutoff needs no hint');
  assert.equal(app().schedEarlyHint(app().getSchedule()),'','the sample schedule never shows it');
});

test('S5 a routine reminder reads "starts now", and a day off gets none',()=>{
  const sched={bth_schedule:[{id:'b1',label:'BTH block',time:'21:00'}]};
  const c=app(sched);assert.equal(c.reminderMessage({label:'BTH block'}),'BTH block — starts now.');
  c.reminderTick();assert.equal(c.lastToast,'BTH block — starts now.');
  const d=app(sched);d.setLog('2026-11-16',{off:true});d.reminderTick();assert.equal(d.lastToast,undefined,'off day: no routine reminder');
});

test('S6 the Claude handoff carries the running list, in rank order, with finished work',()=>{
  const c=app(hub([
    {id:'a1',title:'Film the drill',status:'open',addedAt:'2026-11-16T10:00:00-05:00'},
    {id:'a2',title:'Send the invoice',status:'open',importance:'money',addedAt:'2026-11-16T11:00:00-05:00'},
    {id:'a3',title:'Late edit',status:'open',date:'2026-11-01',addedAt:'2026-10-30T10:00:00-04:00',fieldsAt:{}},
    {id:'a4',title:'Posted the reel',status:'done',doneAt:'2026-11-16T12:00:00-05:00'}]));
  c.downloadClaudeHandoff();const p=JSON.parse(c.download.body);
  assert.equal(c.download.name,'bth-operator-claude-handoff.json');
  assert.deepEqual(p.runningList.open.map(x=>x.title),['Send the invoice','Late edit','Film the drill'],'money first; old dated work over work with no day (round 20 change C2)');
  assert.deepEqual(p.runningList.open.map(x=>x.old),[false,true,false]);
  assert.deepEqual(p.runningList.done.map(x=>x.title),['Posted the reel']);assert.equal(p.runningList.done[0].doneAt,'2026-11-16T12:00:00-05:00');
});

test('S7 MOVE UP moves one row at a time, also when tasks were added seconds apart or at the same instant',()=>{
  const t0=+new Date('2026-11-16T20:00:00-05:00');
  for(const gap of [20000,0]){
    const tasks=[];for(let i=0;i<8;i++)tasks.push({id:'hub-'+'hgfedcba'[i]+i,title:'T'+(i+1),status:'open',addedAt:new Date(t0+i*gap).toISOString()});
    const c=app(hub(tasks)),order=()=>Array.from(c.rankView().shown,t=>t.title);let now=+new Date('2026-11-16T21:00:00-05:00');
    const start=order(),id=Array.from(c.rankView().shown)[6].id,name=start[6];
    for(let step=1;step<=3;step++){assert.equal(c.rankStep(id,-1),true);assert.equal(order().indexOf(name),6-step,`gap ${gap}: step ${step} lands on row ${7-step}`);
      assert.deepEqual(order().filter(x=>x!==name),start.filter(x=>x!==name),'the other rows keep their order');now+=4000;c.clock(now);}
    c.clock(now+3*86400000);assert.equal(order().indexOf(name),3,'it holds its row days later');
  }
});

// Round 33 (quick C3 / heavy C1) reverses round 3: a no-day task nobody touched for 6 weeks goes OLD, under late dated work.
test('S8 a no-day task goes OLD only after 6 untouched weeks, and the list title counts the rows it can show',()=>{
  const tasks=[];for(let i=0;i<9;i++)tasks.push({id:'u'+i,title:'Undated '+i,status:'open',addedAt:'2026-03-0'+(i+1)+'T10:00:00-05:00',fieldsAt:{}});
  tasks.push({id:'late',title:'Late',status:'open',date:'2026-11-01',addedAt:'2026-10-30T10:00:00-04:00',fieldsAt:{}});
  tasks.push({id:'cash',title:'Invoice',status:'open',date:'2026-10-01',importance:'money',addedAt:'2026-09-30T10:00:00-04:00',fieldsAt:{}});
  tasks.push({id:'new',title:'Typed two weeks ago',status:'open',addedAt:'2026-11-02T10:00:00-05:00',fieldsAt:{}});
  tasks.push({id:'edited',title:'Old but renamed last week',status:'open',addedAt:'2026-03-01T10:00:00-05:00',fieldsAt:{title:'2026-11-09T10:00:00-05:00'}});
  const c=app(hub(tasks)),v=c.rankView(),old=Array.from(v.old,t=>t.id);
  assert.equal(old[0],'late','late dated work leads OLD');
  assert.deepEqual(old.slice(1).sort(),['u0','u1','u2','u3','u4','u5','u6','u7','u8'],'eight months idle with no day is OLD, under it');
  assert.equal(c.rankIsOld(tasks[0],c.Date.now()),true);
  assert.equal(c.rankIsOld(tasks.find(t=>t.id==='new'),c.Date.now()),false,'two weeks old is fresh');
  assert.equal(c.rankIsOld(tasks.find(t=>t.id==='edited'),c.Date.now()),false,'an edit last week counts as a touch');
  assert.equal(c.rankIsOld(tasks.find(t=>t.id==='cash'),c.Date.now()),false,'money never goes OLD');
  assert.match(c.rankListHtml(),/RUNNING LIST · 13</,'round 10 (quick C2): 11 no-day + the money task + the late one');
  c.cockpitShowOld=true;assert.match(c.rankListHtml(),/RUNNING LIST · 13</,'the same count with OLD open');
});

test('S9 the add line: a month date beats its weekday, a short weekday at the end is the day, and times inside a name stay in the title',()=>{
  const c=app();
  const rows=[
    ['Mon Apr 12: send launch email 1',{date:'2027-04-12',time:null,title:'Send launch email 1'}],
    ['Mon 4/12: send launch email 1',{date:'2027-04-12',title:'Send launch email 1'}],
    ['Open the Rise launch cart Mon',{date:'2026-11-23',title:'Open the Rise launch cart'}],
    ['call mom Fri',{date:'2026-11-20',title:'Call mom'}],
    ['renewals check thu',{date:'2026-11-19',title:'Renewals check'}],
    ['plan the trip Sat',{date:'2026-11-21',title:'Plan the trip'}],
    ['buy a Sun hat',{date:null,title:'Buy a Sun hat'}],
    ['write the 5am club post',{date:null,time:null,title:'Write the 5am club post'}],
    ['post the 6pm recap video',{time:null,title:'Post the 6pm recap video'}],
    ['call Dre at 9am',{date:null,time:'09:00',title:'Call Dre'}],
    ['submit form by 11:59',{time:'23:59',title:'Submit form'}],
  ];
  for(const [line,want] of rows){const got=plain(c.parseQuickAdd(line));
    for(const k of Object.keys(want))assert.deepEqual(got[k],want[k],`"${line}" -> ${k}: got ${JSON.stringify(got[k])}`);}
});

test('S10 money work is a $ or money: mark or a payment word; "urgent", leads, members and checkout are not',()=>{
  const c=app(),imp=t=>c.parseQuickAdd(t).importance;
  for(const t of ['email the leads','urgent: fix the join page','!! fix the join page','asap fix the join page','check the checkout page','welcome new members','follow up with leads Thursday morning'])assert.equal(imp(t),'normal',t);
  for(const t of ['send the invoice','refund Dre','chase payment from Sam','review sales numbers Wed','renewals check thu','$ film the drill','money: film the drill'])assert.equal(imp(t),'money',t);
});

test('S11 a typed time is kept on the task, on the right calendar day either side of the 6 AM split',()=>{
  const c=app(hub([]));const add=line=>{c.el('qa-input').value=line;return plain(c.quickAdd());};
  const a=add('call Dre at 9am');
  assert.equal(a.date,'2026-11-17','9 AM has passed on Monday, so Tuesday');
  assert.deepEqual(a.when,{start:'2026-11-17T09:00:00-05:00',end:'2026-11-17T09:30:00-05:00'});
  const saved=plain(c.hubLoad().tasks.find(t=>t.id===a.id));
  assert.equal(saved.date,'2026-11-17','with sync off the task still keeps its day');assert.equal(saved.when.start,'2026-11-17T09:00:00-05:00','and its time');
  const b=add('call the bank at 2am');
  assert.equal(b.date,'2026-11-16','2 AM tonight is still Monday\'s operator day');assert.equal(b.when.start,'2026-11-17T02:00:00-05:00','on Tuesday\'s clock');
  const n=add('film the drill');assert.equal(plain(c.hubLoad().tasks.find(t=>t.id===n.id)).date,'','no day and no time, sync off: it waits on the list with no day');
  assert.deepEqual(plain(c.qaWhen('2026-11-16','21:15',45)),{start:'2026-11-16T21:15:00-05:00',end:'2026-11-16T22:00:00-05:00'});
  assert.equal(c.qaWhen('2026-11-16','soon',30),null);
});

test('S12 a day with only Training ticked, or a task finished or typed in, is not a missed day',()=>{
  const seed=hub([{id:'d1',title:'Posted',status:'done',doneAt:'2026-11-19T22:00:00-05:00'},
    {id:'d2',title:'Typed in',status:'open',source:'app',addedAt:'2026-11-20T22:00:00-05:00'},
    {id:'d3',title:'From Claude',status:'open',source:'claude',addedAt:'2026-11-21T22:00:00-05:00'}]);
  const c=app(seed);['2026-11-13','2026-11-14','2026-11-15'].forEach(k=>c.setLog(k,{sleep:'7'}));
  c.clock('2026-11-17T21:00:00-05:00');c.autoRollover();c.setLog('2026-11-17',{habitsV:2,gym:true});
  c.clock('2026-11-19T21:00:00-05:00');c.autoRollover();
  assert.deepEqual([...c.awayGap()],['2026-11-18'],'Tuesday had Training ticked, so the gap is Wednesday only');
  assert.deepEqual([...c.unloggedDays(14)],['2026-11-16','2026-11-18']);
  c.clock('2026-11-23T21:00:00-05:00');c.autoRollover();
  assert.deepEqual([...c.awayGap()],['2026-11-21','2026-11-22'],'a task finished Thursday and one typed in Friday stop the gap; a task Claude added does not');
});

test('S13 the not-logged card learns a normal gap: a weekday-only logger is asked twice, then left alone',()=>{
  const c=app({},'2026-11-02T21:00:00-05:00'),seen={};
  for(let d=new Date(2026,10,2,12);d<new Date(2026,10,24,12);d.setDate(d.getDate()+1)){
    const k=`2026-11-${String(d.getDate()).padStart(2,'0')}`,wd=d.getDay();c.clock(k+'T21:00:00-05:00');c.autoRollover();
    if(wd===1)seen[k]={gap:[...c.awayGap()],card:text(c.welcomeBackHtml())};
    if(wd>=1&&wd<=5)c.setLog(k,{sleep:'7'});}
  assert.match(seen['2026-11-09'].card,/NOT LOGGED Saturday, Nov 7 – Sunday, Nov 8 \(2 days\)\. Were they days off\?/);
  // Round 12: last weekend (asked Nov 9) still waits on its answer until Nov 23, so the card lists both weekends.
  assert.match(seen['2026-11-16'].card,/4 of the last 9 days not logged\./,'one weekend is not a pattern yet');
  assert.deepEqual(seen['2026-11-23'].gap,['2026-11-21','2026-11-22']);assert.equal(seen['2026-11-23'].card,'','the third weekend does not ask');
  c.clock('2026-11-30T21:00:00-05:00');c.autoRollover();
  // Round 12: Nov 14-15 (asked Nov 16) still waits on its answer through Nov 30, so it is listed with the 6 days away.
  assert.match(text(c.welcomeBackHtml()),/8 of the last 16 days not logged\..*ONLY THE 6 DAYS AWAY/,'a gap longer than normal still asks');
  assert.match(c.welcomeBackHtml(),/YES, ALL 8 DAYS OFF[\s\S]*LOG THEM[\s\S]*NO, MISSED/);
});

test('S14 the quiet gap keeps a "mark them off" line, and the Off card can mark every not-logged day in two weeks',()=>{
  const c=app();['2026-11-13','2026-11-14','2026-11-15'].forEach(k=>c.setLog(k,{sleep:'7'}));
  c.clock('2026-11-17T21:00:00-05:00');c.autoRollover();c.setLog('2026-11-17',{sleep:'7'});
  c.clock('2026-11-19T21:00:00-05:00');c.autoRollover();
  assert.equal(c.welcomeBackHtml(),'','one missed day with no 3-day streak behind it: no card');
  const h=c.offRangeHtml();
  assert.match(text(h),/2 days not answered · mark them off/,'round 29 breaks C1: the days holding the streaks, the same count as the header');assert.match(h,/id="gap-line"[\s\S]*onclick="setOffDays\(gapOwedDays\(\)\)"/);
  assert.match(text(h),/2 days in the last 2 weeks have no log MARK THEM OFF/);assert.match(h,/id="unlogged-off" onclick="setOffDays\(unloggedDays\(14\)\)"/);
  let asked='';c.confirm=m=>{asked=m;return false;};
  assert.equal(c.setOffDays(c.unloggedDays(14)),0,'a no on the confirm marks nothing');assert.equal(asked,'Mark 2 days off? No grade for them and no streak lost. What you logged on them still counts.');
  assert.ok(!c.getLog('2026-11-16').off);
  c.confirm=()=>true;assert.equal(c.setOffDays(c.unloggedDays(14)),2);assert.equal(c.lastToast,'2 off days saved');
  assert.equal(c.getLog('2026-11-16').off,true);assert.equal(c.getLog('2026-11-18').off,true);
  assert.deepEqual([...c.unloggedDays(14)],[]);assert.doesNotMatch(c.offRangeHtml(),/id="gap-line"|id="unlogged-off"/);
  assert.equal(c.setOffDays([]),0);assert.equal(c.lastToast,'No days to mark');
});

test('S15 a day off in the middle of a gap hides nothing: the days either side are still asked about, and one tap marks them',()=>{
  const c=app({},'2026-11-12T21:00:00-05:00');['2026-11-10','2026-11-11','2026-11-12'].forEach(k=>c.setLog(k,{sleep:'7'}));
  c.clock('2026-11-18T21:00:00-05:00');c.autoRollover();
  assert.deepEqual([...c.awayGap()],['2026-11-13','2026-11-14','2026-11-15','2026-11-16','2026-11-17']);
  assert.equal(c.setOffDays(['2026-11-15'],true),1);
  assert.deepEqual([...c.awayGap()],['2026-11-13','2026-11-14','2026-11-16','2026-11-17'],'the sick day drops out; the days before it stay');
  assert.match(text(c.welcomeBackHtml()),/4 of the last 5 days not logged\./);
  assert.equal(c.gapOff(),4);assert.deepEqual([...c.awayGap()],[]);assert.equal(c.welcomeBackHtml(),'');
  for(const k of ['2026-11-13','2026-11-14','2026-11-16','2026-11-17'])assert.equal(c.getLog(k).off,true,k);
  assert.equal(c.getLog('2026-11-12').sleep,'7','logged days are untouched');
});

test('S16 a day off between a streak and a missed day does not hide the streak; an answer is stored as a floor, not a count',()=>{
  const c=app({},'2026-11-12T21:00:00-05:00');['2026-11-10','2026-11-11','2026-11-12'].forEach(k=>c.setLog(k,{sleep:'7'}));
  c.clock('2026-11-15T21:00:00-05:00');c.autoRollover();c.setOffDays(['2026-11-13'],true);
  assert.deepEqual([...c.awayGap()],['2026-11-14']);assert.equal(c.loggedRunBefore('2026-11-14',3),3,'the off day is stepped over');
  assert.match(text(c.welcomeBackHtml()),/Saturday, Nov 14 \(1 day\)\. Was it a day off\?/);
  assert.match(c.welcomeBackHtml(),/YES, DAY OFF[\s\S]*LOG IT[\s\S]*NO, MISSED/);
  c.setLog('2026-11-15',{sleep:'7'});assert.equal(c.welcomeBackHtml(),'','a short gap stops asking once today has a log');
  assert.match(c.offRangeHtml(),/id="gap-line"/,'the quiet line stays');
  c.setLog('2026-11-15',{});c.dismissGap('2026-11-14');
  assert.equal(c.welcomeBackHtml(),'');assert.equal(c.localStorage.getItem('bth_gap_missed'),null,'no answer counter is kept');
  assert.equal(JSON.parse(c.localStorage.getItem('bth_gap_floor')),'2026-11-14');
});

test('S17 a day off shows as one: a DAY OFF card today, OFF in This Week, also for days stored the old way',()=>{
  const c=app({'bth_d_2026-11-10':{off:true}});c.setLog('2026-11-16',{sleep:'7'});
  assert.doesNotMatch(c.originalToday(),/id="day-off"/);
  c.clock('2026-11-25T21:00:00-05:00');c.autoRollover();
  assert.equal(c.setOffRange('2026-11-17','2026-11-22'),6);
  const w=c.twRead(-1);assert.deepEqual(Object.keys(plain(w.off)),['1','2','3','4','5','6'],'Tue to Sun of the off week read OFF, with nothing else logged on them');
  assert.deepEqual(plain(c.twDayStats(w,3)),{done:0,total:0},'an off day owes nothing');
  assert.deepEqual(plain(c.twRead(-2).off),{1:true},'an off day kept under the old storage key counts too');
  c.setLog('2026-11-25',{off:true});const h=c.originalToday();
  assert.match(h,/id="day-off"/);assert.match(text(h),/DAY OFF No grade today and no streak lost\. What you tick still counts\. Untick Off below to undo\./);
  assert.match(c.habitsHtml({habitsV:2,off:true}),/HABITS · 0\/3 · DAY OFF</);
});

test('S18 on a rest day Training is not owed: two habits make the full day, and the streak hint says so',()=>{
  const c=app(),rest={habitsV:2,gymDay:false,habits:{bthBlock:true},posted:true};
  const h=c.habitsHtml(rest);assert.match(h,/HABITS · 2\/2</);assert.match(h,/Training \(rest day\)/);assert.match(h,/FULL BTH DAY — LOCKED IN/);
  assert.match(c.habitsHtml({habitsV:2,gymDay:false,habits:{bthBlock:true}}),/HABITS · 1\/2</);
  assert.match(c.habitsHtml({habitsV:2,gymDay:false,gym:true,habits:{bthBlock:true},posted:true}),/HABITS · 3\/3</,'training anyway on a rest day counts');
  assert.match(c.habitsHtml({habitsV:2,gymDay:true,habits:{bthBlock:true},posted:true}),/HABITS · 2\/3</);
  c.setLog('2026-11-16',{habitsV:2,gymDay:false});
  // Round 7 (breaks C4): the BTH streak counts BTH work, so the hint names that rule on any day until it counts.
  assert.equal(c.todayStreakText({cur:{bth:0,gym:0,read:0}}),'Streaks · BTH 0 · Gym 0 · Read 0 · BTH counts a day with BTH work done, BTH hours logged or a BTH task finished');
  c.setLog('2026-11-16',{habitsV:2,gymDay:true});assert.match(c.todayStreakText({cur:{bth:0,gym:0,read:0}}),/BTH work done, BTH hours logged or a BTH task finished$/);
});

test('S19 Today puts Habits above the schedule, right under the running list',()=>{
  const c=app(hub([{id:'a1',title:'Film the drill',status:'open'}]));
  const h=c.renderCockpitHtml({habitsV:2,habits:{}});
  const at=id=>h.indexOf('id="'+id+'"');
  assert.ok(at('ck-list')>=0&&at('ck-habits')>at('ck-list'),'habits follow the list');
  const rest=h.slice(at('ck-habits'));assert.match(rest,/ck-timeline|id="ck-day"|id="ck-goals"|GOALS/,'the timeline and goals come after');
  assert.ok(h.indexOf(c.timelineHtml().slice(0,40))>at('ck-habits'),'the timeline starts after the habits card');
});

test('S20 clearing finished tasks says what is kept and what goes; the catch-up refusals say what to do',()=>{
  const c=app(hub([{id:'aaa',title:'Old done',status:'done',doneAt:'2026-07-01T09:00:00-04:00'},{id:'bbb',title:'New done',status:'done',doneAt:'2026-11-16T09:00:00-05:00'},{id:'ccc',title:'Open',status:'open'}]));
  let said='';c.confirm=m=>{said=m;return true;};
  assert.equal(c.hubClearDone(),2);
  assert.equal(said,'Clear 2 finished tasks from the list? Tasks finished in the last 90 days stay on their day\'s record. Older ones are removed for good.');
  assert.equal(c.lastToast,'2 cleared · 1 older finished record (90+ days) also removed');
  assert.deepEqual(Array.from(c.hubLoad().tasks,t=>t.id),['bbb','ccc'],'only the one past 90 days leaves the phone');
  const d=app(hub([{id:'o1',title:'Late one',status:'open',date:'2026-11-01',fieldsAt:{}}]));
  assert.equal(d.rankBringAllBack(),1);assert.equal(d.lastToast,'1 back on your list, with no day set');
  assert.equal(d.catchUpDay(''),false);assert.equal(d.lastToast,'Pick a day in the last 7');
  assert.equal(d.catchUpDay('2026-10-01'),false);assert.equal(d.lastToast,'Only the last 7 days can be logged. To skip an older day, mark it off.');
});

test('S21 small copy: a one-week routine says so, the review says "1 day", and a week in another year shows the year',()=>{
  const c=app({},'2026-11-09T21:00:00-05:00');
  assert.equal(c.schedDaysText({label:'x',time:'09:00',until:'2026-11-22'}),'This week only');
  assert.equal(c.schedDaysText({label:'x',time:'09:00',days:[1,3],until:'2026-11-22'}),'Mon · Wed · this week only');
  assert.equal(c.schedDaysText({label:'x',time:'09:00',days:[1,2,3,4,5]}),'Weekdays');
  c.setLog('2026-11-09',{...FULL,gymDay:true});c.clock('2026-11-10T21:00:00-05:00');c.autoRollover();c.setLog('2026-11-10',{habitsV:2,habits:{},gymDay:true,sleep:'7'});
  c.clock('2026-11-11T21:00:00-05:00');c.autoRollover();
  const r=text(c.renderWeekReview());assert.match(r,/1 day BTH/);assert.match(r,/1 day GYM/);assert.doesNotMatch(r,/1 days/);
  assert.equal(c.reviewDate('2026-11-09'),'Nov 9');assert.equal(c.reviewDate('2025-12-29'),'Dec 29, 2025');
});

test('S22 the seven day pills in the routine editor sit in one seven-column row (round 4 look)',()=>{
  const c=app();c.schedSetEditing(true);const h=String(c.renderScheduleHtml());
  assert.match(h,/class="sched-days"/);assert.equal((h.match(/class="sched-days"/g)||[]).length,(h.match(/role="group" aria-label="Days for /g)||[]).length);
  assert.match(html,/\.sched-days\{display:grid;grid-template-columns:repeat\(7,minmax\(0,1fr\)\);gap:6px;\}/);
  assert.match(html,/\.sched-days \.sched-day\{width:auto;min-width:0;/);
});
