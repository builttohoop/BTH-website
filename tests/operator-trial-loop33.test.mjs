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

test('V294 typing today\'s weekday protects today\'s task and names next week on new tasks',async()=>{
  const instant='2026-12-08T21:00:00-05:00';
  const task=(id,title,date)=>({id,title,date,status:'open',source:'app',importance:'normal',estimateMin:30,fieldsAt:{place:'2026-12-01T12:00:00.000Z'}});
  const add=(c,line)=>{c.el('qa-input').value=line;c.qaText=line;return c.quickAdd();};
  const capture=c=>{c.toast=(msg,ms)=>{c.lastToast=msg;c.lastToastMs=ms;};};
  let c=app(hub([task('today','Email leads','2026-12-08')]),instant);capture(c);
  c.hubEdit('today',(s,k)=>{s.tasks[k].when={start:'2026-12-08T22:00:00-05:00',end:'2026-12-08T22:30:00-05:00'};});
  const before=JSON.stringify(c.hubFind('today'));c.qaVoice=true;
  assert.notEqual(add(c,'Tue: email leads').id,'today');
  assert.equal(JSON.stringify(c.hubFind('today')),before,'no date, time, timestamp or other field changes');
  assert.equal(c.hubLoad().tasks.filter(t=>t.title.toLowerCase()==='email leads').length,2);
  assert.equal(c.lastToast,'Added for Tue, Dec 15 · Tue, Dec 8 is still on your list');
  assert.equal(c.lastToastMs,4600);assert.equal(c.el('qa-input').value,'');assert.equal(c.qaText,'');assert.equal(c.qaVoice,false);
  for(const old of ['2026-12-08','2026-12-05']){
    c=app(hub([task('call','Call the gym owner',old)]),instant);capture(c);
    assert.equal(add(c,'Thu: call the gym owner').date,'2026-12-10');
    assert.equal(c.hubLoad().tasks.length,old==='2026-12-08'?2:1);
    if(old==='2026-12-08'){assert.equal(c.lastToast,'Added for Thu, Dec 10 · Tue, Dec 8 is still on your list');assert.equal(c.lastToastMs,4600);}
    else{assert.doesNotMatch(c.lastToast,/\(was /);assert.equal(c.lastToastMs,3200);}
  }
  c=app(hub([]),instant);capture(c);
  const personal=add(c,'Tue: dentist');assert.equal(c.ckPersonal(personal),true);assert.equal(personal.date,'2026-12-15');
  assert.equal(c.lastToast,'On next Tue, Dec 15 · Personal. Meant today? Type today: ...');assert.equal(c.lastToastMs,4600);
  for(const [line,date] of [['today: email the leads','2026-12-08'],['Tue: email leads at 11pm','2026-12-08'],['Wed: post the reel','2026-12-09']]){
    c=app(hub([]),instant);const t=add(c,line);assert.equal(t.date,date);await Promise.resolve();
    if(line.includes('11pm'))assert.equal(new Date(t.when.start).getHours(),23);
    assert.equal(c.lastToast,'Saved on this phone. Turn on sync to put it on your calendar');assert.doesNotMatch(c.lastToast,/next/);
  }
  // Placement finishes asynchronously: the final notice follows its toast and preserves its result.
  for(const outcome of ['placed','sheet','removed']){
    c=app(hub([]),instant);capture(c);let settle,request;
    c.placeTask=(id,req)=>{request=req;return new Promise(resolve=>{settle=()=>{
      if(outcome==='removed')c.hubEdit(id,(s,k)=>{s.tasks.splice(k,1);});
      else if(outcome==='sheet')c.cockpitSheet={id};
      else c.hubEdit(id,(s,k)=>{const t=s.tasks[k];t.date='2026-12-16';t.when={start:'2026-12-16T10:00:00-05:00',end:'2026-12-16T10:30:00-05:00'};t.fieldsAt.place='placed';});
      c.toast('Placement result');resolve(true);
    };});};
    const t=add(c,'Tue: email leads');assert.equal(t.date,'2026-12-15');assert.equal(request.date,'2026-12-15');assert.equal(c.lastToast,undefined);
    settle();const placed=JSON.stringify(c.hubFind(t.id));await Promise.resolve();
    assert.equal(JSON.stringify(c.hubFind(t.id)),placed,'the notice never changes placement');
    if(outcome==='placed'){assert.equal(c.lastToast,'Set for next Tue, Dec 15. Meant today? Type today: ...');assert.equal(c.lastToastMs,4600);}
    else assert.equal(c.lastToast,'Placement result','no notice over a block-full sheet or after removal');
  }
  c=app(hub([task('sun',"Mother's day brunch",'2027-05-09')]),'2027-05-09T21:00:00-04:00');
  assert.equal(add(c,"Sun: mother's day brunch").date,'2027-05-16');assert.match(c.lastToast,/May 9 is still on your list/);
  c=app(hub([task('today','Email leads','2026-12-08')]),instant);
  assert.equal(add(c,'next Tue: email leads').date,'2026-12-15','explicit next week adds a session');
  assert.match(c.lastToast,/Tue, Dec 8 is still on your list/);
  // a no-day or late twin sent a week out by today's weekday says "next"
  for(const old of [undefined,'2026-12-05']){
    c=app(hub([task('nd','Email leads',old)]),instant);capture(c);
    assert.equal(add(c,'Tue: email leads').date,'2026-12-15');assert.equal(c.hubLoad().tasks.length,1);
    assert.equal(c.lastToast,'Already on your list · now set for next Tue, Dec 15');
  }
  c=app(hub([task('nd','Email leads',undefined)]),instant);capture(c);
  assert.equal(add(c,'Thu: email leads').date,'2026-12-10');assert.equal(c.lastToast,'Already on your list · now set for Thu, Dec 10','another weekday has no "next"');
  // a FINISHED task on today is no twin: the new one is added for next week
  c=app(hub([{...task('done','Email leads','2026-12-08'),status:'done',doneAt:'2026-12-08T20:00:00-05:00'}]),instant);capture(c);
  const fresh=add(c,'Tue: email leads');assert.notEqual(fresh.id,'done');assert.equal(fresh.date,'2026-12-15');assert.equal(c.hubLoad().tasks.length,2);
  // a typed time already past today (6pm typed at 9pm) is a real move to next week: the task goes, with the was-note
  c=app(hub([task('today','Email leads','2026-12-08')]),instant);capture(c);
  const timed=add(c,'Tue: email leads at 6pm');assert.notEqual(timed.id,'today');assert.equal(timed.date,'2026-12-15');
  assert.equal(c.lastToast,'Added for Tue, Dec 15 · Tue, Dec 8 is still on your list');assert.equal(c.hubFind('today').date,'2026-12-08');
});

function tabs(c){
  const names=['today','train','nutrition'],pages=names.map(n=>c.el('tab-'+n)),nav=names.map(n=>c.el('nav-'+n));let active=pages[0];
  pages.forEach((p,i)=>{p.id='tab-'+names[i];p.classList={add:()=>{active=p;},remove:()=>{}};});
  nav.forEach(b=>b.setAttribute=()=>{});
  c.document.querySelectorAll=q=>q==='.tab'?pages:q==='.nav-btn'?nav:[];
  c.document.querySelector=q=>q==='.tab.active'?active:null;
  c.renderTrain=()=>{};
  return name=>c.switchTab(name,nav[names.indexOf(name)]);
}

test('V230 T1 catch-up survives Nutrition; Today on Today exits with a saved-day toast',()=>{
  const c=app(hub([])),tab=tabs(c),today=c.OPERATOR_STATE.activeDayId,key='2026-11-14';
  assert.equal(c.catchUpDay(key),true);const past=c.activeLogKey;
  c.db('sleep','8');c.flushFieldSaves();tab('nutrition');tab('today');
  assert.equal(c.activeLogKey,past);assert.equal(c.lateLog,true);assert.equal(c.catchUp,past);
  assert.equal(c.getLog(past).sleep,'8');assert.notEqual(c.getLog(today).sleep,'8');
  assert.match(text(c.originalToday()),/Logging to Saturday, Nov 14 , not today/);
  c.toggleField('gym');assert.equal(c.getLog(past).gym,true);assert.notEqual(c.getLog(today).gym,true);
  tab('today');assert.equal(c.activeLogKey,today);assert.equal(c.lateLog,false);assert.equal(c.catchUp,'');
  assert.deepEqual(plain(c.catchUpWalk),[]);
  assert.equal(c.lastToast,'Back to today. Sat, Nov 14 keeps what you saved.');assert.ok(c.lastToast.length<60);
});

test('V231 T1 VIEW YESTERDAY still exits to today from Train without a saved-day toast',()=>{
  const c=app(hub([])),tab=tabs(c),today=c.OPERATOR_STATE.activeDayId;
  c.switchToYesterday();assert.notEqual(c.activeLogKey,today);assert.equal(c.lateLog,false);assert.equal(c.catchUp,'');
  tab('train');tab('today');assert.equal(c.activeLogKey,today);assert.equal(c.lateLog,false);assert.equal(c.catchUp,'');
  assert.doesNotMatch(c.lastToast||'',/keeps what you saved/);
});

test('V232 T2 marking lapsed days off keeps the grade (lapsed days are already left out) and keeps other lapses',()=>{
  const c=app(hub([])),good=['2026-11-16','2026-11-17','2026-11-21','2026-11-22'],marked=['2026-11-18','2026-11-19','2026-11-20'],other='2026-11-15';
  for(const k of good)c.setLog(c.ensureOperatorDay(k).id,{...FULL,sleep:'8',protein:'160'});
  for(const k of [...marked,other]){const d=c.ensureOperatorDay(k);d.submitted=true;c.setLog(d.id,{off:true,offAuto:true});}
  go(c,'2026-11-23');c.reviewOffset=-1;c.save('bth_gap_lapsed',[...marked,other]);c.save('bth_gap_lapsed_seen',['2026-11-23']);
  const keys=c.weekKeys(-1),grade=()=>c.weekGrade(keys,c.gapPending(),c.gapQuietFn(),c.hubDoneDayMap());
  const sum=good.reduce((n,k)=>n+c.scoreDay(c.getLog(k),k),0);
  assert.equal(grade().avg,Math.round(sum/4));assert.match(c.renderWeekReview(),/3 left unanswered, counted as days off/);
  assert.equal(c.setOffDays(marked,true),3);assert.equal(c.lastToast,'3 off days saved');
  for(const k of marked){const l=c.getLog(k);assert.equal(l.off,true);assert.equal(l.offAfter,true);assert.equal(Object.hasOwn(l,'offAuto'),false);}
  assert.deepEqual(plain(c.load('bth_gap_lapsed')),[other]);assert.deepEqual(plain(c.load('bth_gap_lapsed_seen')),['2026-11-23']);assert.equal(c.getLog(other).offAuto,true);
  const h=c.renderWeekReview();assert.doesNotMatch(h,/left unanswered|Not answered · day off, streak kept/);assert.equal((h.match(/<span>OFF<\/span>/g)||[]).length,3);
  assert.equal(grade().avg,Math.round(sum/4));assert.match(h,new RegExp('>'+Math.round(sum/4)+'/100 AVG'));
  assert.equal(c.setOffDays([other],true),1);assert.deepEqual(plain(c.load('bth_gap_lapsed')),[]);assert.deepEqual(plain(c.load('bth_gap_lapsed_seen')),[]);assert.equal(c.lapseHtml(),'');
});

test('V233 T3 waiting strips, streak line and lapse card say lapsed days are left out of the grade',()=>{
  for(const n of [1,3]){
    const c=app(hub([]),'2026-11-09T21:00:00-05:00');
    for(const k of ['2026-11-09','2026-11-10','2026-11-11','2026-11-12']){go(c,k);c.setLog(c.OPERATOR_STATE.activeDayId,{...FULL});}
    go(c,n===1?'2026-11-14':'2026-11-16');const keys=Object.keys(c.gapPending()).sort();assert.equal(keys.length,n);c.gapAsk(keys);
    const due=c.formatDate(c.operatorDate(c.gapDueOf(keys)));
    assert.equal(c.gapLeftText(keys),'Left unanswered, '+(n===1?'it counts as a day':'they count as days')+' off after '+due+': your streaks keep going and the week grade leaves '+(n===1?'it':'them')+' out.');
    assert.ok(c.todayHoldText(c.updateBests()).endsWith('count as days off after '+due));
    for(const k of keys){const d=c.ensureOperatorDay(k);d.submitted=true;c.setLog(d.id,{off:true,offAuto:true});}
    c.save('bth_gap_lapsed',keys);
    const sentence=n===1?'It ends no streak and is left out of the week grade. Day off? Mark it off below. If you missed it':'They end no streak and are left out of the week grade. Days off? Mark them off below. If you missed them';
    assert.ok(text(c.lapseHtml()).includes(sentence));
    const today=c.originalToday();assert.ok(today.indexOf('id="gap-lapsed"')>=0);assert.ok(today.indexOf('id="off-from"')>today.indexOf('id="gap-lapsed"'));
  }
});

test('V234 T2 MARK OFF over a range turns lapsed days into real days off and leaves plain days plain',()=>{
  const c=app(hub([])),good=['2026-11-16','2026-11-17','2026-11-21','2026-11-22'],marked=['2026-11-18','2026-11-19','2026-11-20'],other='2026-11-15';
  for(const k of good)c.setLog(c.ensureOperatorDay(k).id,{...FULL,sleep:'8',protein:'160'});
  for(const k of [...marked,other]){const d=c.ensureOperatorDay(k);d.submitted=true;c.setLog(d.id,{off:true,offAuto:true});}
  go(c,'2026-11-23');c.reviewOffset=-1;c.save('bth_gap_lapsed',[...marked,other]);c.save('bth_gap_lapsed_seen',['2026-11-23']);
  assert.match(c.renderWeekReview(),/3 left unanswered, counted as days off/);
  assert.equal(c.setOffRange('2026-11-17','2026-11-20'),4);assert.equal(c.lastToast,'4 off days saved');
  for(const k of marked){const l=c.getLog(k);assert.equal(l.off,true);assert.equal(l.offAfter,true);assert.equal(Object.hasOwn(l,'offAuto'),false);}
  const plainDay=c.getLog('2026-11-17');assert.equal(plainDay.off,true);assert.equal(Object.hasOwn(plainDay,'offAfter'),false);assert.equal(plainDay.gym,true);
  assert.deepEqual(plain(c.load('bth_gap_lapsed')),[other]);assert.deepEqual(plain(c.load('bth_gap_lapsed_seen')),['2026-11-23']);assert.equal(c.getLog(other).offAuto,true);
  const h=c.renderWeekReview();assert.doesNotMatch(h,/left unanswered|Not answered · day off, streak kept/);assert.equal((h.match(/<span>OFF<\/span>/g)||[]).length,4);
  assert.equal(c.setOffRange(other,other),1);assert.deepEqual(plain(c.load('bth_gap_lapsed')),[]);assert.deepEqual(plain(c.load('bth_gap_lapsed_seen')),[]);assert.equal(c.lapseHtml(),'');
});

test('V235 T1 LOG TO after a night submit survives a trip to another tab, Today on Today exits with the toast',()=>{
  const c=app(hub([]),'2026-12-31T22:00:00-05:00'),closed=c.activeLogKey;c.submitOperatorDay();const next=c.OPERATOR_STATE.activeDayId;assert.notEqual(next,closed);
  c.clock('2026-12-31T23:30:00-05:00');
  const nav=[c.el('nav-today'),c.el('nav-train')];nav.forEach(b=>b.setAttribute=()=>{});
  const tabs=['today','train'].map(n=>c.el('tab-'+n));let active=tabs[0];
  tabs.forEach((t,i)=>{t.id='tab-'+['today','train'][i];t.classList={add:()=>{active=t;},remove:()=>{}};});
  c.document.querySelectorAll=q=>q==='.nav-btn'?nav:q==='.tab'?tabs:[];c.document.querySelector=q=>q==='.tab.active'?active:null;
  assert.equal(c.logToClosedDay(),true);assert.equal(c.catchUp,'');assert.equal(c.lateLog,true);
  c.switchTab('train',nav[1]);c.switchTab('today',nav[0]);
  assert.equal(c.activeLogKey,closed);assert.equal(c.lateLog,true);assert.match(c.originalToday(),/id="late-banner"/);
  c.toggleField('reading');assert.equal(c.OPERATOR_STATE.days[closed].log.reading,true);assert.notEqual((c.OPERATOR_STATE.days[next].log||{}).reading,true);
  c.switchTab('today',nav[0]);assert.equal(c.activeLogKey,next);assert.equal(c.lateLog,false);assert.equal(c.lastToast,'Back to today. Thu, Dec 31 keeps what you saved.');
});

// Round 16 (change C12): gym is planned Mon/Wed/Fri (the starter routine). Logging only the other days used to
// read as "3 usual skips, not graded", grade a week with no gym A+, and keep the Gym streak climbing.
const grade=h=>({avg:Number(h.match(/class="grade-score">(\d+)\/100/)[1]),letter:text(h.match(/class="grade-letter"[^>]*>(.*?)<\/div>/)[1])});
const REST={habitsV:2,habits:{bthBlock:true},posted:true,reading:true};
function offPlan(c,log,to='2027-05-12'){for(let d=new c.Date('2027-02-01T12:00:00');c.dateKey(d)<to;d.setDate(d.getDate()+1)){const k=c.dateKey(d),day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,k==='2027-04-26'?FULL:[1,3,5].includes(d.getDay())?{}:log);}go(c,to);c.reviewOffset=-1;return c.renderWeekReview();}
test('V236 C12 blank gym days are missed in the grade and end the Gym streak, but are still not asked about',()=>{
  const c=app({},'2027-05-15T21:00:00-04:00'),h=offPlan(c,REST,'2027-05-15'),w=text(h);
  assert.match(w,/· 3 gym days with no session/);assert.doesNotMatch(w,/usual skips?, not graded|Your usual skip|\d missed/);
  assert.notEqual(grade(h).letter,'A+');
  const scores=c.weekKeys(-1).map(k=>c.scoreDay(c.getLog(k),k)).filter(s=>s!==null),sum=scores.reduce((a,b)=>a+b,0);
  assert.equal(grade(h).avg,Math.round((sum+3*Math.max(0,sum/scores.length-20))/(scores.length+3)),'round 18 breaks C3: each blank gym day counts as his average day less the gym part');
  assert.equal(c.gymStreak(),0);
  const mon=c.weekKeys(-1).find(k=>new c.Date(k+'T12:00:00').getDay()===1);
  assert.equal(c.gapQuietFn()(mon),true,'still quiet: not asked about');assert.equal(c.gapQuietGraded()(mon),false);
  assert.ok(c.bthStreak()>=20,'BTH streak keeps going over quiet days: '+c.bthStreak());
});
test('V237 C12 a gym session moved a day either side still forgives the planned gym day',()=>{
  const c=app({},'2027-05-12T21:00:00-04:00'),h=offPlan(c,FULL),w=text(h);
  assert.match(w,/usual skips?, not graded/);assert.doesNotMatch(w,/\d missed/);
  assert.equal(c.gymStreak(),52,'never broken, and (round 28) the sessions he moved to the days either side count one each');assert.equal(c.gymStreak(),c.readStreak());
});
// Round 21 (nights C1 + breaks C1): an unopened gym day with a session within six days either side is held, not missed.
test('V238 C12 a planned gym day with a session within six days is held; with none that close it is missed',()=>{
  const c=app({},'2027-05-12T21:00:00-04:00');
  for(let d=new c.Date('2027-02-01T12:00:00');c.dateKey(d)<'2027-05-12';d.setDate(d.getDate()+1)){const k=c.dateKey(d),day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,[1,3,5].includes(d.getDay())?{}:REST);}
  go(c,'2027-05-12');
  const keys=c.weekKeys(-1),dow=k=>new c.Date(k+'T12:00:00').getDay(),mon=keys.find(k=>dow(k)===1),fri=keys.find(k=>dow(k)===5);
  const sat=keys.find(k=>dow(k)===6);c.setLog(c.findOperatorDay(sat).id,FULL);
  assert.equal(c.gapGymBlank(fri),false,'Sat gym covers Fri');assert.equal(c.gapGymBlank(mon),false,'Sat is five days from Mon: held');
  assert.equal(c.gapGymBlank(sat),false,'a logged day is never blank');
  const wed=keys.find(k=>dow(k)===3);assert.equal(c.gapGymBlank(wed),false,'Sat is three days from Wed: held');
  assert.equal(c.gapGymBlank('2027-04-30'),true,'Fri Apr 30 is eight days from Sat: missed');assert.equal(c.gapGymBlank('2027-04-26'),true,'Mon Apr 26 is twelve days from Sat: missed');
  assert.equal(c.gapGymBlank('2027-05-02'),false,'Sun is not a gym day');
  c.setLog(c.findOperatorDay(sat).id,REST);assert.equal(c.gapGymBlank(mon),true,'no session that week: Mon is missed');assert.equal(c.gapGymBlank(wed),false,'Wed May 5 has seven days: on Wed May 12 it is still open (round 28)');go(c,'2027-05-13');assert.equal(c.gapGymBlank(wed),true,'and Wed, the day after its seven days');
  c.setLog(c.findOperatorDay('2027-05-09').id,FULL);assert.equal(c.gapGymBlank(mon),false,'Sun May 9 is six days from Mon: held');assert.equal(c.gapGymBlank('2027-04-30'),true,'nine days: missed');
});

// Round 16 (nights C6): "Jun 30: renew the domain" typed in December ranked #2, above work already ten days late.
test('V239 C6 work due more than 30 days out waits below late and old work, then joins the list by its day',()=>{
  const A='2026-11-20T10:00:00-05:00',t=(id,x={})=>({id,title:id,status:'open',addedAt:A,fieldsAt:{},...x});
  const pile=[t('jun',{date:'2027-06-30'}),t('aug',{date:'2027-08-15'}),t('late10',{date:'2026-11-30'}),t('late19',{date:'2026-11-21'}),
    t('late3',{date:'2026-12-07'}),t('jan5',{date:'2027-01-05'}),t('nodate'),t('money',{importance:'money',date:'2027-03-01'}),t('low',{importance:'low'})];
  const c=app(hub(pile)),now=+new Date('2026-12-10T18:40:00-05:00'),ids=()=>Array.from(c.rankTasks(plain(pile),now),x=>x.id);
  assert.deepEqual(ids(),['late3','jan5','late10','late19','nodate','low','money','jun','aug'],'late this week on top; 26 days out by its day; old under dated work and over no-day work (round 20 change C2); far work last, in day order (money that far out ranks with normal work)');
  for(const id of ['jun','aug','money'])assert.equal(c.rankIsOld(pile.find(x=>x.id===id),now),false,id+' is not old');
  const june=+new Date('2027-06-01T12:00:00-04:00');
  assert.ok(c.rankKey(pile[0],june)<c.rankKey(t('nd2'),june),'29 days out it ranks by its day, above no-day work');
  assert.ok(c.rankKey(pile[0],+new Date('2027-05-30T12:00:00-04:00'))>10000,'31 days out it still waits');
});

// Round 16 (heavy C6): a BTH content task that names the vacation is still BTH work.
test('V240 heavy C6 posts, reels and content for a vacation week stay BTH work; the trip itself stays personal',()=>{
  const c=app(hub([])),P=title=>c.ckPersonal({id:'x',title});
  for(const s of ['schedule posts for vacation week','Plan posts for my vacation week in October','Cut reels before the vacation','Batch content for vacation','Load the carousels for the flight week','Message members about my vacation'])
    assert.equal(P(s),false,s);
  for(const s of ['Book the vacation hotel','vacation','Book flights','Haircut','Date night','Pick up the kids'])assert.equal(P(s),true,s);
});

test('V241 C6 on screen far work shows below the OLD rows, rows stay in key order, and a far row dragged to the top holds',()=>{
  const A='2026-11-20T10:00:00-05:00',t=(id,x={})=>({id,title:id,status:'open',addedAt:A,fieldsAt:{},when:{start:'',end:''},steps:[],importance:'normal',rankOverride:null,...x});
  const pile=[t('jun',{date:'2027-06-30'}),t('aug',{date:'2027-08-15'}),t('late10',{date:'2026-11-30'}),t('late19',{date:'2026-11-21'}),t('late3',{date:'2026-12-07'}),t('jan5',{date:'2027-01-05'}),t('nodate')];
  const c=app(hub(pile),'2026-12-10T18:40:00-05:00'),now=+new Date('2026-12-10T18:40:00-05:00'),ids=v=>Array.from(v.shown,x=>x.id);
  assert.deepEqual(ids(c.rankView(now)),['late3','jan5','late10','late19','nodate','jun','aug'],'OLD closed: the kept old rows in their ranked place (round 20 change C2), then far work');
  c.cockpitShowOld=true;c.cockpitShowAll=true;const v=c.rankView(now);
  assert.deepEqual(ids(v),['late3','jan5','late10','late19','nodate','jun','aug'],'all open: same order');
  const keys=v.shown.map(x=>c.rankKey(x,now));for(let i=1;i<keys.length;i++)assert.ok(keys[i]>=keys[i-1],'key order at row '+i);
  assert.equal(c.rankFar(pile[0],now),true);assert.equal(c.rankFar(pile[5],now),false,"26 days out is not far");
  assert.ok(c.rankMove("aug",0));assert.equal(c.rankView().shown[0].id,"aug","a drag to the top holds");assert.equal(c.rankFar(c.hubLoad().tasks.find(x=>x.id==="aug"),now),false,"a pinned row is not far");
});

// Round 17 (change): the morning after a skipped gym day the Gym streak read 0, then jumped back to 26 once he trained.
test('V242 C12 a blank gym day holds the Gym streak while a session can still move onto it, then ends it',()=>{
  const setup=()=>{const c=app({},'2027-05-11T21:00:00-04:00');
    for(let d=new c.Date('2027-02-01T12:00:00');c.dateKey(d)<'2027-05-10';d.setDate(d.getDate()+1)){const k=c.dateKey(d),day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,d.getDay()===1?{}:[2,3,5].includes(d.getDay())?FULL:REST);}
    const mon=c.ensureOperatorDay('2027-05-10');mon.submitted=true;c.setLog(mon.id,{});go(c,'2027-05-11');return c;};
  const log=(c,k,l)=>{const d=c.ensureOperatorDay(k);d.submitted=true;c.setLog(d.id,l);};
  let c=setup();const held=c.gymStreak();
  assert.ok(held>=10,'Tue, before he trains: Mon is his usual skip and a session can still move onto it: '+held);
  assert.equal(c.gapGymBlank('2027-05-10'),false,'not blank yet');
  log(c,'2027-05-11',REST);go(c,'2027-05-12');assert.equal(c.gymStreak(),held,'Wed, two days after: still held');
  log(c,'2027-05-12',FULL);go(c,'2027-05-13');assert.equal(c.gapGymBlank('2027-05-10'),false,'Wed session covers Mon');assert.ok(c.gymStreak()>held,"Wed session counts on top: "+c.gymStreak());
  c=setup();log(c,'2027-05-11',REST);go(c,'2027-05-12');log(c,'2027-05-12',REST);go(c,'2027-05-13');
  assert.equal(c.gapGymBlank('2027-05-10'),false,'Thu: Fri May 7 is three days before Mon, so Mon is held (round 21)');
  c=setup();for(const k of ['2027-05-04','2027-05-05','2027-05-06','2027-05-07','2027-05-08','2027-05-09'])log(c,k,REST);
  log(c,'2027-05-11',REST);go(c,'2027-05-12');assert.equal(c.gapGymBlank('2027-05-10'),false,'Wed: no session that week, but one can still move onto Mon');
  log(c,'2027-05-12',REST);go(c,'2027-05-13');
  assert.equal(c.gapGymBlank('2027-05-10'),false,'Thu: a session by next Mon can still hold Mon (round 22; seven days since round 28)');
  for(const k of ['2027-05-13','2027-05-14','2027-05-15','2027-05-16'])log(c,k,REST);go(c,'2027-05-17');
  assert.equal(c.gapGymBlank('2027-05-10'),false,'Mon May 17 is the seventh day, the same weekday: a session today still holds Mon (round 28)');
  log(c,'2027-05-17',REST);go(c,'2027-05-18');
  assert.equal(c.gapGymBlank('2027-05-10'),true,'Tue May 18, no session that week and its seven days have passed: Mon is missed');
});

// Round 17 (quick C1): "dentist Fri at 5pm" typed Friday 3:10 PM went to next Friday, a week late.
test('V243 quick C1 a weekday with a time still ahead today is today; past it, next week',()=>{
  const plan=(c,s)=>{const p=c.parseQuickAdd(s),d=c.qaDate(p);return[d,p.time?c.qaWhen(d,p.time,30).start:null];};
  let c=app({},'2027-01-08T15:10:00-05:00');
  assert.deepEqual(plan(c,'dentist Fri at 5pm'),['2027-01-08','2027-01-08T17:00:00-05:00'],'Fri 5 PM typed Fri 3:10 PM: today');
  assert.equal(plan(c,'dentist Fri at 2pm')[0],'2027-01-15','2 PM already passed: next Friday');
  assert.equal(plan(c,'dentist Fri at 3pm')[0],'2027-01-15','3 PM, ten minutes past: next Friday');
  assert.equal(plan(c,'Jan 15: dentist at 5pm')[0],'2027-01-15','an explicit date a week out stays on that date');
  assert.equal(plan(c,'call Sat at 10am')[0],'2027-01-09','another weekday: unchanged');
  assert.equal(plan(c,'Fri: dentist')[0],'2027-01-15','a weekday with no time is unchanged');
  c=app({},'2027-01-08T23:30:00-05:00');
  assert.equal(plan(c,'shift Fri at 2am')[0],'2027-01-08','Fri 2 AM typed Fri 11:30 PM: the night still ahead of this operator day');
});

// Round 17 (heavy C1): "My day ends at 23:00" made 07:00 Monday read Sunday for a month.
test('V245 heavy C1 a bedtime day end turns over at midnight, mornings stay on their own date',()=>{
  let c=app({},'2027-02-01T07:00:00-05:00');
  assert.equal(c.todayKey(),'2027-02-01','06:00 default: 07:00 Monday is Monday');
  c.setOpCutoff('23:00');
  assert.equal(c.cutoffTime(),'00:00','a bedtime becomes midnight');
  assert.equal(c.todayKey(),'2027-02-01','07:00 Monday is still Monday');
  assert.match(c.lastToast||'',/23:00 is a bedtime/,'he is told why');
  c=app({bth_opday_cutoff:'23:00'},'2027-02-01T07:00:00-05:00');
  assert.equal(c.cutoffTime(),'00:00','a stored bedtime reads as midnight');
  assert.equal(c.todayKey(),'2027-02-01');
  c=app({bth_opday_cutoff:'12:00'},'2027-02-01T11:30:00-05:00');
  assert.equal(c.cutoffTime(),'12:00','noon is still a day end');
  assert.equal(c.todayKey(),'2027-01-31','before a noon day end it is the night before');
  c=app({bth_opday_cutoff:'12:01'},'2027-02-01T11:30:00-05:00');
  assert.equal(c.todayKey(),'2027-02-01','one minute past noon is a bedtime');
});

// Round 17 (heavy C2): clearing finished tasks older than 90 days cut the BTH streak from 30 to 24.
test('V246 heavy C2 the 90-day cleanup and sync keep the days old finished BTH tasks counted',()=>{
  const t=(id,doneAt)=>({id,title:'BTH '+id,status:'done',source:'app',doneAt,addedAt:doneAt});
  const c=app(hub([t('hub-a','2027-01-10T12:00:00-05:00'),t('hub-b','2027-01-11T12:00:00-05:00'),t('hub-c','2027-04-10T12:00:00-04:00'),t('hub-d','2027-04-11T12:00:00-04:00')]),'2027-04-18T12:00:00-04:00');
  assert.ok(c.hubDoneDayMap()['2027-01-10'],'before: Jan 10 counts');
  c.hubClearDone();
  assert.equal(c.hubLoad().tasks.map(x=>x.id).join(),'hub-c,hub-d','the 90+ day ones are gone from the store');
  const m=c.hubDoneDayMap();
  assert.ok(m['2027-01-10']&&m['2027-01-11'],'their days still count');
  assert.ok(m['2027-04-10'],'recent ones still count');
  // a sync that no longer lists them keeps them too
  c.hubMerge({tasks:[],removed:['hub-c']});
  assert.ok(c.hubDoneDayMap()['2027-04-10'],'a sync drop keeps the day');
  // undone in the store: live state wins
  const s=c.hubLoad();s.tasks.find(x=>x.id==='hub-d').status='open';c.save('bth_hub_tasks_v1',s);
  assert.ok(!c.hubDoneDayMap()['2027-04-11'],'an undone task does not count');
  // REMOVE by hand takes it off the ledger
  const r=c.hubLoad();r.tasks.find(x=>x.id==='hub-d').status='done';c.save('bth_hub_tasks_v1',r);
  assert.ok(c.hubDoneDayMap()['2027-04-11']);
  c.hubRemove('hub-d');
  assert.ok(!c.hubDoneDayMap()['2027-04-11'],'REMOVE takes the day off');
});
test('V246b heavy C2 the cleanup and the sync stamp the ledger even before the streak was ever read',()=>{
  const t=(id,doneAt)=>({id,title:'BTH '+id,status:'done',source:'app',doneAt,addedAt:doneAt});
  let c=app(hub([t('hub-a','2027-01-10T12:00:00-05:00')]),'2027-04-18T12:00:00-04:00');
  c.hubClearDone();
  assert.equal(c.hubLoad().tasks.length,0);
  assert.ok(c.hubDoneDayMap()['2027-01-10'],'cleanup first thing: the day still counts');
  c=app(hub([t('hub-a','2027-01-10T12:00:00-05:00')]),'2027-04-18T12:00:00-04:00');
  c.hubMerge({tasks:[],removed:['hub-a']});
  assert.equal(c.hubLoad().tasks.length,0);
  assert.ok(c.hubDoneDayMap()['2027-01-10'],'sync first thing: the day still counts');
});

// Round 17 (change C2): a blank gym day he was never asked about read only "Missed" and the week went F.
test('V247 change C2 a blank planned gym day is not graded while a session can still move onto it, then says why it scores 0',()=>{
  const c=app({},'2027-05-11T21:00:00-04:00');
  for(let d=new c.Date('2027-02-01T12:00:00');c.dateKey(d)<'2027-05-10';d.setDate(d.getDate()+1)){const k=c.dateKey(d),day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,d.getDay()===1?{}:[2,3,5].includes(d.getDay())?FULL:REST);}
  const mon=c.ensureOperatorDay('2027-05-10');mon.submitted=true;c.setLog(mon.id,{});go(c,'2027-05-11');
  c.reviewOffset=0;let h=text(c.renderWeekReview());
  assert.doesNotMatch(h,/counts as a missed session/,'Fri May 7 is three days before Mon: held, not graded (round 21)');
  for(const k of ['2027-05-04','2027-05-05','2027-05-06','2027-05-07','2027-05-08','2027-05-09']){const d=c.ensureOperatorDay(k);d.submitted=true;c.setLog(d.id,REST);}
  c.reviewOffset=0;h=text(c.renderWeekReview());
  assert.match(h,/Gym day, no session yet · counts as a missed session unless you train by Mon, May 17/,'Tue: Mon is not graded yet, and the row says by when (round 18 breaks C4; seven days since round 28)');
  assert.doesNotMatch(h,/no session that week/);
  const log=(k,l)=>{const d=c.ensureOperatorDay(k);d.submitted=true;c.setLog(d.id,l);};
  for(const k of ['2027-05-11','2027-05-12','2027-05-13','2027-05-14','2027-05-15','2027-05-16','2027-05-17'])log(k,REST);go(c,'2027-05-18');
  c.reviewOffset=-1;h=text(c.renderWeekReview());
  assert.match(h,/Gym day, no session that week · counts as a missed session/,'Tue May 18: the seven days passed, and the row says why it counts');
});

// Round 18 (change C1): he rebuilt the routine for nights and renamed "Lights out" to "Sleep"; no hint, a month of logs on the wrong day.
test('V248 change C1 a night routine with a morning Sleep row offers to move the day end',()=>{
  const night=[{id:'wake',label:'Wake up',time:'14:00'},{id:'read',label:'Reading',time:'07:00'},{id:'sleep',label:'Sleep',time:'07:30'}];
  let c=app({bth_schedule:night});
  assert.equal(text(c.schedEarlyHint(c.getSchedule())),'Sleep (07:30) is after your day ends at 06:00, so it lists first. END MY DAY AT 08:30');
  c=app({bth_schedule:[night[0],{id:'custom-1',label:'Go to sleep',time:'07:30'}]});
  assert.match(text(c.schedEarlyHint(c.getSchedule())),/^Go to sleep \(07:30\) is after your day ends at 06:00.*END MY DAY AT 08:30$/,'a typed sleep row counts too');
  c=app({bth_schedule:[night[0],{id:'sleep',label:'Wind down',time:'07:30'}]});
  assert.match(text(c.schedEarlyHint(c.getSchedule())),/END MY DAY AT 08:30$/,'the built-in sleep row counts whatever he calls it');
  c=app({bth_schedule:[night[0],{id:'sleep',label:'Sleep',time:'23:00'}]});
  assert.equal(c.schedEarlyHint(c.getSchedule()),'','a 23:00 sleep is a normal night, no hint');
});


// Round 18 (nights C1): he logged a planned gym day without training and the next evening read Gym 0.
test('V249 nights C1 a logged planned gym day without a session keeps its two days and names the deadline',()=>{
  const MWF=k=>[1,3,5].includes(new Date(k+'T12:00:00').getDay());
  const log=(c,k,l)=>{const d=c.ensureOperatorDay(k);d.submitted=true;c.setLog(d.id,{...l,gymDay:MWF(k)});};
  const setup=()=>{const c=app({},'2027-05-11T21:00:00-04:00');
    for(let d=new c.Date('2027-02-01T12:00:00');c.dateKey(d)<'2027-05-11';d.setDate(d.getDate()+1)){const k=c.dateKey(d);log(c,k,k!=='2027-05-10'&&MWF(k)?FULL:REST);}
    go(c,'2027-05-11');return c;};
  let c=setup();
  const held=c.gymStreak();assert.ok(held>=10,'Tue, the day after Mon he logged without training: still held '+held);
  assert.match(c.todayStreakText(c.updateBests()),/ · Gym holds if you train by Wed/);
  log(c,'2027-05-11',REST);go(c,'2027-05-12');assert.equal(c.gymStreak(),held,'Wed, two days after: still held');
  assert.match(c.todayStreakText(c.updateBests()),/ · Gym holds if you train today/);
  log(c,'2027-05-12',FULL);go(c,'2027-05-13');assert.equal(c.gymStreak(),held+1,'Wed session covers Mon');
  assert.doesNotMatch(c.todayStreakText(c.updateBests()),/Gym holds/,'covered: no deadline');
  c=setup();log(c,'2027-05-11',REST);go(c,'2027-05-12');log(c,'2027-05-12',REST);go(c,'2027-05-13');
  assert.equal(c.gymStreak(),0,'Thu, no session within two days of Mon: the window has shut');
  assert.doesNotMatch(c.todayStreakText(c.updateBests()),/Gym holds/,'Gym 0: nothing to hold');
  c=setup();log(c,'2027-05-09',FULL);go(c,'2027-05-11');assert.doesNotMatch(c.todayStreakText(c.updateBests()),/Gym holds/,'a Sun session already covers Mon: no deadline');});

// Round 18 (breaks C3 + C4): he opens 3-4 days a week and never on the Mon/Wed/Fri gym days. Each blank gym day graded
// as a whole day at 0 (an F for a week of good days), and Fri, still inside its two days on Sunday, read A- then C+.
test('V250 breaks C3 C4 a blank gym day counts as a missed session, and the review says the grade first',()=>{
  const c=app({},'2027-05-21T21:00:00-04:00'),DAY={...REST,sleep:'7',energy:'6'};
  for(let d=new c.Date('2027-02-01T12:00:00');c.dateKey(d)<'2027-05-21';d.setDate(d.getDate()+1)){const k=c.dateKey(d),day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,[1,3,5].includes(d.getDay())?{}:DAY);}
  go(c,'2027-05-21');c.setLog(c.OPERATOR_STATE.activeDayId,DAY);
  const keys=c.weekKeys(-1),one=c.scoreDay(c.getLog(keys[1]),keys[1]);assert.ok(one>=80&&one<100,'a good logged day: '+one);
  c.reviewOffset=-1;let h=c.renderWeekReview(),w=text(h);
  const sun=grade(h);assert.equal(sun.avg,Math.round((4*one+2*(one-20))/6),'Sun: Mon and Wed count as missed sessions, Fri not yet');
  assert.match(w,/· 2 gym days with no session/);assert.doesNotMatch(w,/\d missed|scores 0/);
  assert.match(w,/Fri Gym day, no session yet · counts as a missed session unless you train today/);
  const later=Math.round((4*one+3*(one-20))/7);
  assert.ok(w.includes("Fri's gym session is still open: train today, or LOG IT if you did. If it stays blank, this week drops to "+c.scoreToGrade(later)+' · '+later+'/100.'));
  assert.doesNotMatch(w,/usual skip/,'Fri is not called a usual skip while it can still count');
  assert.notEqual(c.scoreToGrade(sun.avg),'F');
  go(c,'2027-05-22');c.reviewOffset=-1;h=c.renderWeekReview();assert.equal(grade(h).avg,later,'Sat, after Fri\'s seven days: the grade it said it would be');
  assert.doesNotMatch(text(h),/still open|no session yet/);
  assert.match(text(h),/· 3 gym days with no session/);assert.ok(later>=60,'not an F for a week of good days: '+later);
});

// Round 19 (heavy C1): he opens twice a week and never logs the gym days in between. Gym read 0 all year next to a
// card saying "your streaks keep going", and nothing said which day ended it or how to get it back.
test('V251 heavy C1 Today names the gym day that ended the Gym streak and takes the answer',()=>{
  const c=app({},'2027-05-17T21:00:00-04:00'),DAY={...REST,sleep:'7',energy:'6'};
  for(let d=new c.Date('2027-02-01T12:00:00');c.dateKey(d)<'2027-05-17';d.setDate(d.getDate()+1)){const k=c.dateKey(d),day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,[1,3,5].includes(d.getDay())?{}:DAY);}
  go(c,'2027-05-17');
  assert.equal(c.gymStreak(),0,'Mon May 17: Fri May 7 has no session and its seven days passed');
  assert.equal(c.gymCutKey(),'2027-05-07','Fri May 7 ended it (Mon May 10 is on its seventh day, still open: round 28)');
  assert.equal(Array.from(c.gymCutKeys()).join(','),'2027-05-03,2027-05-05,2027-05-07','round 24: the card reaches 14 days, so the blank gym days behind Fri are named with it');
  assert.equal(c.gymCutRun().bounded,false,'no session that counted in the six weeks behind');
  let h=c.gymCutHtml();
  assert.equal(text(h),'Gym restarted: 3 gym days with no session (Mon, May 3 to Fri, May 7). Trained on them, or were they days off? I TRAINED ALL 3 3 DAYS OFF','nothing is promised: there is no streak behind these days to bring back');
  assert.match(h,/id="gym-cut-yes" onclick="gymBackfill\('2027-05-03,2027-05-05,2027-05-07'\)"/);assert.match(h,/id="gym-cut-off" onclick="bthCutOff\('2027-05-03,2027-05-05,2027-05-07'\)"/);
  assert.ok(c.originalToday().includes('id="gym-cut"'),'it shows on Today under the streak line');
  const gym=(k)=>{const d=c.ensureOperatorDay(k);c.setLog(d.id,{...DAY,gym:true,gymDay:true});};
  gym('2027-05-12');assert.ok(c.gymStreak()>=1,'Wed logged');
  assert.equal(c.gymCutKey(),'2027-05-03','Mon May 10, Fri May 7 and Wed May 5 have Wed\'s session inside their seven days: held, not named (round 21). Mon May 3 is nine days before it');
  assert.equal(text(c.gymCutHtml()),'Gym restarted after Mon, May 3: a gym day with no session. Trained that day, or was it a day off? I TRAINED DAY OFF');
  gym('2027-05-07');assert.ok(c.gymStreak()>=2);
  assert.equal(c.gymCutKey(),null,'nothing he can log is named');
  assert.equal(c.gymCutHtml(),'');
  c.setLog(c.ensureOperatorDay('2027-05-12').id,{});
  const lg=c.ensureOperatorDay('2027-05-10');c.setLog(lg.id,{...DAY,gym:false,gymDay:true});
  assert.match(text(c.gymCutHtml()),/^Gym restarted after Mon, May 10: a gym day with no session logged\./,'a logged day without a session says so (seven days back shares today\'s weekday, so it carries its date)');
});

// Round 19 (nights C1): "pay the editor invoice $300 Fri" and "Sat: pay the editor invoice $300" made two MONEY rows
// (V60 keeps a later day as its own task). Paying one left the twin owed for a year with nothing said.
test('V252 nights C1 marking a task done names its open twin and opens it',()=>{
  const T=(id,date)=>({id,title:'Pay the editor invoice $300',status:'open',date,importance:'money'});
  const c=app(hub([T('a','2026-12-04'),T('b','2026-12-05'),{id:'z',title:'Pay the editor invoice $300',status:'done',date:'2026-11-20'}]),'2026-12-04T21:00:00-05:00');
  c.hubDone('a');
  assert.equal(c.hubFind('a').status,'done');assert.equal(c.hubFind('b').status,'open','the twin is not closed for him');
  assert.equal(c.hubOpenId,'b','the twin opens so MARK DONE is one tap');
  assert.equal(c.cockpitOpenTask,'l:b','it is the running-list row that opens (the 375px render caught it shut)');
  assert.match(c.lastToast,/^BTH task done · the same task is still open for .*Dec 5.*MARK DONE if it was this one$/);
  c.hubDone('b');
  assert.equal(c.lastToast,'BTH task done','no open twin left (a done one does not count)');assert.equal(c.hubOpenId,null);
  // A twin the list does not show (behind SHOW ALL) is named, and the toast does not say it is open.
  const N=(id,date,title='Film the drill')=>({id,title,status:'open',date,importance:'normal'});
  const many=[10,11,12,13,14,15,16,17,18].map(n=>N('m'+n,'2026-12-'+n,'Cut clip '+n));
  const d=app(hub([N('x','2026-12-04'),N('y','2026-12-20'),...many]),'2026-12-04T21:00:00-05:00');
  assert.ok(!d.rankView().shown.some(t=>t.id==='y'),'the twin starts behind SHOW ALL');
  d.hubDone('x');
  assert.equal(d.lastToast,'BTH task done · the same task is still open for Sun, Dec 20');assert.notEqual(d.cockpitOpenTask,'l:y');
});

// Round 19 (change C1): VIEW YESTERDAY took taps and typing and saved nothing, with no word. A 28-day streak went.
test('V254 change C1 a tap on a viewed past day says it is read only and points to EDIT THIS DAY',()=>{
  const c=app({},'2026-12-15T21:00:00-05:00');
  for(const k of ['2026-12-15','2026-12-20','2026-12-21','2026-12-22','2026-12-23','2026-12-24']){go(c,k);c.setLog(c.OPERATOR_STATE.activeDayId,plain(REST));}
  const yday=c.findOperatorDay('2026-12-23').id,old=c.findOperatorDay('2026-12-15');
  c.activeLogKey=yday;
  const before=JSON.stringify(c.getLog(yday));c.lastToast='';
  assert.equal(c.toggleHabit('bthBlock'),false);
  assert.equal(JSON.stringify(c.getLog(yday)),before,'still read only: nothing is written behind his back');
  assert.match(c.lastToast,/^Read only\. Tap EDIT THIS DAY to change .*Dec 23/);
  c.lastToast='';c.toggleField('gym');assert.match(c.lastToast,/^Read only/,'the field toggles say it too');
  assert.match(c.originalToday(),/class="yesterday-banner ck-view-pin"[^>]*>.*read only/,'the banner stays pinned at the top and says read only');
  c.activeLogKey=old.id;c.lastToast='';
  c.toggleHabit('bthBlock');assert.equal(c.lastToast,'Read only. Only the last 7 days can be changed');
  c.activeLogKey=c.OPERATOR_STATE.activeDayId;c.lastToast='';
  assert.equal(c.toggleHabit('training'),true);assert.equal(c.lastToast,'','the open day saves with no toast');
});

// Round 19 (heavy C2): kid events, batch cooking and his own bills landed on the BTH list. A dollar amount made the
// gym bill MONEY, MONEY was never personal, and it was placed into a BTH deep work block.
test('V253 heavy C2 school events, batch cooking and household bills are personal; BTH money is not',()=>{
  const c=app(hub([]));
  const P=(title,importance)=>c.ckPersonal({id:'x',title,importance:importance||'normal'});
  for(const t of ['school play at 6pm','parent teacher conference at 4pm','parent-teacher night','batch cook for the week','cook for the week','kid recital'])assert.equal(P(t),true,t);
  for(const t of ['pay the gym membership $45','pay rent $1400','pay the electric bill $120','car payment $380'])assert.equal(P(t,'money'),true,t+' (money)');
  for(const t of ['pay the editor invoice $300','rent the court for camp $200','school camp promo email','film the recital clip for the reel','ad spend for the kids camp $200','bth gym membership promo $20'])assert.equal(P(t,/\$/.test(t)?'money':'normal'),false,t);
});


// Round 20 (quick C1): he opened Tue, a gym day, and did nothing there but finish a task. Wed read Gym 0 "restarted after Tue"
// while a day he never opened holds two days. An opened day with nothing logged holds the same two days.
test("V255 quick C1 an opened gym day with nothing logged holds its two days like a blank one",()=>{
  const MWF=k=>[1,3,5].includes(new Date(k+"T12:00:00").getDay());
  const log=(c,k,l)=>{const d=c.ensureOperatorDay(k);d.submitted=true;c.setLog(d.id,{...l,gymDay:MWF(k)});};
  const c=app(hub([{id:"t",title:"Cut clip",status:"done",date:"2027-05-10",doneAt:"2027-05-10T20:00:00-04:00",importance:"normal"}]),"2027-05-11T21:00:00-04:00");
  for(let d=new c.Date("2027-02-01T12:00:00");c.dateKey(d)<"2027-05-10";d.setDate(d.getDate()+1)){const k=c.dateKey(d);log(c,k,MWF(k)?FULL:REST);}
  const before=(()=>{go(c,"2027-05-09");return c.gymStreak();})();
  const mon=c.ensureOperatorDay("2027-05-10");mon.submitted=true;c.setLog(mon.id,{gymDay:true});
  go(c,"2027-05-11");
  assert.equal(c.gymStreak(),before,"Tue, the day after the opened Mon with nothing logged: still held");
  assert.match(c.todayStreakText(c.updateBests()),/ · Gym holds if you train by Wed/);
  assert.equal(c.gymCutKey(),null,"and Today does not say Gym restarted");
  log(c,"2027-05-11",REST);go(c,"2027-05-12");assert.equal(c.gymStreak(),before,"Wed: still held");
  log(c,"2027-05-12",REST);go(c,"2027-05-13");
  // Round 29 (heavy C2): Mon followed logged days and he only used the list, so it is asked about like a day opened with
  // nothing logged, and Gym holds until he answers instead of restarting when the two-day window shuts.
  assert.ok(Object.keys(c.gapPending()).includes("2027-05-10"),"Thu: Mon is not answered");
  assert.equal(c.gymStreak(),before,"Thu: Gym still holds");assert.equal(c.gymCutKey(),null);
});

// Round 20 (quick C3): the lapse card said "Your streaks keep going" while the streak line above it read Gym 0.
// The lapsed days end no streak, but when Gym already restarted for another day the card says so instead.
test('V256 quick C3 the lapse card says one thing about streaks, with or without a Gym restart',()=>{
  const c=app({},'2027-05-17T21:00:00-04:00'),DAY={...REST,sleep:'7',energy:'6'};
  for(let d=new c.Date('2027-02-01T12:00:00');c.dateKey(d)<'2027-05-17';d.setDate(d.getDate()+1)){const k=c.dateKey(d),day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,[1,3,5].includes(d.getDay())?{}:DAY);}
  go(c,'2027-05-17');c.lapseShown=()=>['2027-04-20','2027-04-21'];
  assert.equal(c.gymCutKey(),'2027-05-07','a Gym restart is on screen');
  const t=text(c.lapseHtml());
  assert.match(t,/were never answered, so they now count as days off\. They end no streak and are left out of the week grade\. Days off\?/);
  assert.doesNotMatch(t,/Your streaks keep going|Gym restarted for another reason/,'round 28 breaks C3: the clause that came and went is gone');
  c.gymCutKey=()=>null;assert.equal(text(c.lapseHtml()),t,'no restart: the same card, word for word');
});

// Round 20 (breaks C1): "rewrite the sales page copy $27 offer" was tagged MONEY, ranked #4 and asked STILL OWED? for a year.
// A dollar amount that names a price (offer, plan, membership, /mo) is not money; an amount owed or spent still is.
test('V257 breaks C1 a price named in a writing task is not money; amounts owed or spent still are',()=>{
  const c=app(),imp=s=>c.parseQuickAdd(s).importance;
  for(const s of ['rewrite the sales page copy $27 offer','film the $27/mo plan walkthrough','post about the $97 Rise program','email copy for the $27 a month membership','edit the $27 membership page'])
    assert.equal(imp(s),'normal',s);
  assert.equal(imp('$200 launch ads budget'),'normal','round 54: a budget is a limit');
  for(const s of ['pay the editor $150','order launch shirts $640','refund check for the clinic','send the $300 invoice','$27 from the clinic','buy the $40 mic'])
    assert.equal(imp(s),'money',s);
});

test('V258 nights C2 a time after midnight names its own calendar day and whose night it is',()=>{
  const c=app({bth_opday_cutoff:'09:00'},'2026-11-26T19:00:00-05:00');
  assert.equal(c.cutoffMinutes(),540,'the fixture really ends the day at 09:00');
  const late={id:'n1',status:'open',title:'call the editor',date:'2026-11-26',when:{start:'2026-11-27T02:00:00-05:00',end:'2026-11-27T02:30:00-05:00'}};
  assert.equal(c.whenDay(late),'2026-11-26','the task still belongs to Thursday');
  const tags=text(c.rankTagsHtml(late));
  assert.match(tags,/Fri, Nov 27 2:00 AM · Thu night/,tags);
  assert.doesNotMatch(tags,/Thu, Nov 26 2:00 AM/,'the old label read as the past morning');
  const evening={id:'n2',status:'open',title:'film',date:'2026-11-26',when:{start:'2026-11-26T22:00:00-05:00',end:'2026-11-26T22:30:00-05:00'}};
  const et=text(c.rankTagsHtml(evening));
  assert.match(et,/Thu, Nov 26 10:00 PM/,et);assert.doesNotMatch(et,/night/,'a time on its own calendar day gets no night note');
  const allDay={id:'n3',status:'open',title:'trip',date:'2026-11-27',when:{start:'2026-11-27T00:00:00-05:00',end:'2026-11-27T23:59:00-05:00'}};
  assert.doesNotMatch(text(c.rankTagsHtml(allDay)),/night/,'an all-day task has no night note');
  const sum=c.qaSummary(c.parseQuickAdd('call the editor at 2am'));
  assert.ok(sum.includes('Fri, Nov 27 · 2:00 AM (Thu night)'),sum);
});

test('V259 nights C1 the list stays short, and hidden tasks with no day are named under it, newest first',()=>{
  const T=(id,o)=>Object.assign({id,title:id,status:'open',importance:'normal',date:'',addedAt:'2027-01-05T12:00:00-05:00',fieldsAt:{}},o);
  const tasks=[];
  // Round 33: inside the 6 weeks, so none of them is idle OLD at the test clock.
  for(let i=0;i<9;i++)tasks.push(T('old job '+i,{addedAt:'2027-06-2'+i+'T12:00:00-04:00'}));
  tasks.push(T('Outline the February plan',{addedAt:'2027-07-01T20:00:00-04:00'}));
  tasks.push(T('Load the launch emails',{addedAt:'2027-07-20T20:00:00-04:00'}));
  tasks.push(T('Film the promo',{date:'2027-08-20',addedAt:'2027-07-01T20:00:00-04:00'}));
  tasks.push(T('Plan the holiday promo',{date:'2027-12-20',addedAt:'2027-01-02T20:00:00-05:00'}));
  for(let i=0;i<6;i++)tasks.push(T('Launch task '+i,{addedAt:'2027-07-28T19:0'+i+':00-04:00'}));
  const c=app(hub(tasks),'2027-07-28T21:00:00-04:00'),v=c.rankView(),ids=v.shown.map(t=>t.id);
  assert.ok(!ids.includes('Load the launch emails')&&v.hidden>0,'the fixture really hides it: '+ids.join(', '));
  const h=c.rankListHtml(),note=(h.match(/<div class="input-sub ck-hidden-new">([\s\S]*?)<\/div>/)||[])[1]||'';
  assert.ok(note,'a note names the hidden no-day tasks');
  assert.equal(text(note),'Also on your list, no day yet: Load the launch emails · Outline the February plan · +3 more',text(note));
  assert.deepEqual(plain(v.fresh.filter(t=>!ids.includes(t.id)).map(t=>t.id).sort()),['Load the launch emails','Outline the February plan','Plan the holiday promo','old job 6','old job 7','old job 8'],'five hidden rows have no day, one is far out');
  assert.doesNotMatch(note,/Film the promo|Plan the holiday promo/,'a task with a day waits for its day');
  assert.ok(note.includes(`onclick="cockpitShowAll=true;ckListTask('Load the launch emails')"`),note);
  c.cockpitShowAll=true;c.ckListTask('Load the launch emails');
  assert.equal(c.cockpitOpenTask,'l:Load the launch emails');assert.match(c.rankListHtml(),/data-id="Load the launch emails"/);
  assert.doesNotMatch(c.rankListHtml(),/ck-hidden-new/,'no note while everything shows');
});

// Round 20 (change C2): "Sep 15: quarterly taxes", 15 to 72 days late, sat at #11 under no-day notes from last winter.
test('V260 change C2 late dated work ranks under dated work but over no-day tasks, on the first screen, at every age',()=>{
  const T=(id,o)=>Object.assign({id,title:id,status:'open',importance:'normal',date:'',addedAt:'2027-01-05T12:00:00-05:00',fieldsAt:{}},o);
  const tasks=['Plan january content calendar','Pack for the trip','Redo the intake form','Clean the drive','Outline the spring promo','Shoot b-roll','Fix the bio link','Write the FAQ','Order new cones','Draft the welcome email']
    .map((id,i)=>T(id,{addedAt:'2027-01-'+String(i+2).padStart(2,'0')+'T12:00:00-05:00'}));
  tasks.push(T('quarterly taxes',{date:'2027-09-15',addedAt:'2027-08-31T20:00:00-04:00'}));
  tasks.push(T('Film the drill today',{date:'2027-09-30',addedAt:'2027-09-29T20:00:00-04:00'}));
  tasks.push(T('Low no-day',{importance:'low'}));
  // Round 33: the no-day rows are typed in the month before each clock, so they stay fresh (idle 6 weeks goes OLD).
  const mk=at=>tasks.map((t,i)=>rankDueOf(t)?t:Object.assign({},t,{addedAt:new Date(Date.parse(at)-(30-i)*864e5).toISOString()}));
  for(const [at,late] of [['2027-09-30T21:00:00-04:00',15],['2027-10-31T21:00:00-04:00',46],['2027-11-26T21:00:00-05:00',72]]){
    const c=app(hub(mk(at)),at),tax0=c.rankView().ranked.find(t=>t.id==='quarterly taxes');
    assert.equal(c.rankIsOld(tax0,c.Date.now()),true,at+': it is OLD');
    // Round 21 (heavy C4): 3+ weeks late, one such row keeps its place and the list asks about the rest.
    if(late>=21){const v0=c.rankView();if(!v0.shown.some(t=>t.id==='quarterly taxes')){assert.ok(v0.deadHidden>=1);assert.match(c.rankListHtml(),/3\+ weeks late: still on\?/);}c.cockpitShowOld=true;}
    const v=c.rankView(),ids=v.shown.map(t=>t.id),tax=v.ranked.find(t=>t.id==='quarterly taxes');
    assert.ok(ids.includes('quarterly taxes'),at+': on the list: '+ids.join(', '));
    const nd=v.ranked.filter(t=>!rankDueOf(t)&&t.importance==='normal').map(t=>ids.indexOf(t.id)).filter(i=>i>=0);
    assert.ok(nd.every(i=>i>ids.indexOf('quarterly taxes')),at+': above every no-day task: '+ids.join(', '));
    if(late===15)assert.equal(ids[0],'Film the drill today','today\x27s work stays on top');
    assert.ok(ids.indexOf('quarterly taxes')<ids.indexOf('Low no-day')||!ids.includes('Low no-day'),'low work stays under it');
    assert.match(c.rankTagsHtml(tax),new RegExp('LATE · '+late+' DAYS'));
    const keys=v.shown.map(t=>c.rankKey(t,c.Date.now()));for(let i=1;i<keys.length;i++)assert.ok(keys[i]>=keys[i-1],at+': rows stay in key order at '+i);
  }
  function rankDueOf(t){return t.date||'';}
});

// Round 20 (change C1): a logger who opens every fifth day logged a sick day (sleep and energy, Off not ticked) and
// stayed away four days. BTH read 0 with nothing said, and marking the sick day off two weeks later left it at 4:
// the off day joined the gaps on either side into one run longer than his normal gap.
test('V261 change C1 a logged sick day that ended the BTH streak is named, and marking it off brings the streak back',()=>{
  function build(last){
    const c=app({},'2027-08-15T21:00:00-04:00'),DAY=()=>({habitsV:2,habits:{bthBlock:true},posted:true,reading:true,sleep:'7',energy:'6'});let n=0;
    for(let d=new c.Date('2027-02-01T12:00:00');c.dateKey(d)<last;d.setDate(d.getDate()+5)){const k=c.dateKey(d),day=c.ensureOperatorDay(k);day.submitted=true;if(k==='2027-08-10')c.setLog(day.id,{sleep:'11',energy:'1'});else{c.setLog(day.id,DAY());if(k<'2027-08-10')n++;}}
    return {c,n};
  }
  let {c,n}=build('2027-08-15');
  go(c,'2027-08-15');
  assert.ok(n>30,'a long run of BTH days sat behind the sick day');
  const held=c.bthStreak();assert.ok(held>25,'Sun Aug 15: no BTH answer for the sick day yet, so it holds (round 22 nights C2): '+c.bthStreak());
  assert.equal(c.bthCutKey(),null);
  assert.match(c.bthOpenText(),/BTH holds: .+ has no BTH answer yet/);
  c.setLog(c.OPERATOR_STATE.activeDayId,{habitsV:2,habits:{bthBlock:true},posted:true,reading:true,sleep:'7',energy:'6'});go(c,'2027-08-18');
  assert.equal(c.bthStreak(),held+1,'Wed Aug 18 (round 29 nights C1): its seven days ran out with no answer, so the sick day is a BTH day off and Sun adds');
  assert.equal(c.bthCutKey(),null,'nothing restarted');
  ({c,n}=build('2027-08-15'));go(c,'2027-08-15');
  c.setLog(c.OPERATOR_STATE.activeDayId,{habitsV:2,habits:{bthBlock:true},posted:true,reading:true,sleep:'7',energy:'6'});
  c.bthAnswer('2027-08-10','no');
  assert.equal(c.bthStreak(),1,'his NO inside the week ends the run; only Sun counts');
  const cut=plain(c.bthCutKey());assert.equal(cut.k,'2027-08-10');assert.ok(cut.n>25&&cut.n<=n,'the run counted behind it');n=cut.n;
  const h=c.bthCutHtml();
  assert.match(text(h),new RegExp('^BTH restarted after .+: logged with no BTH work, after a '+n+'-day run\\. Did BTH work that day, or was it a day off\\? Either answer brings the streak back\\. I DID BTH WORK DAY OFF$'));
  assert.match(h,/id="bth-cut-off"[^>]*onclick="bthCutOff\('2027-08-10'\)"/);
  assert.ok(c.originalToday().includes('id="bth-cut"'),'it shows on Today under the streak line');
  c.bthCutOff('2027-08-10');
  assert.equal(c.bthStreak(),n+1,'marked off: the streak is back');
  assert.equal(c.bthCutKey(),null,'and nothing is named');
  // The trial path: he keeps logging, then marks the sick day off from Mark days off two weeks later.
  ({c,n}=build('2027-08-28'));
  go(c,'2027-08-28');
  assert.equal(c.bthStreak(),3+cut.n,'round 29: unanswered past its week, the sick day is a day off between quiet gaps, not a break');
  assert.equal(c.bthCutKey(),null,'Aug 10 is past the catch-up week: not named');
  c.setOffDays(['2027-08-10'],true);
  assert.equal(c.bthStreak(),3+cut.n,'the off day ends the quiet gaps on either side instead of joining them');
  // A short run behind a logged day with no BTH work is not worth a notice.
  const s=app({},'2027-08-15T21:00:00-04:00');
  ['2027-08-07','2027-08-08'].forEach(k=>{const d=s.ensureOperatorDay(k);d.submitted=true;s.setLog(d.id,{habitsV:2,habits:{bthBlock:true},posted:true,reading:true,sleep:'7',energy:'6'});});
  const sick=s.ensureOperatorDay('2027-08-09');sick.submitted=true;s.setLog(sick.id,{sleep:'11',energy:'1'});
  go(s,'2027-08-10');
  assert.equal(s.bthCutKey(),null,'two BTH days behind it');
});

// Round 20 (heavy C1): holiday dinners, a party, a recovery walk, a sick day, a packed lunch and a priced vacation
// hotel were filed as BTH work, counted for the BTH streak, and MARK DONE said "BTH task done".
test('V262 heavy C1 holidays, parties, sick days, walks, packing and priced trips are personal; BTH work around them is not',()=>{
  const c=app(hub([])),P=(title,importance)=>c.ckPersonal({id:'x',title,importance});
  for(const s of ['Christmas eve dinner','New years eve party','Recovery walk','Valentines dinner','Feeling sick, rest','First day shift pack lunch','Pack for the trip','Thanksgiving at mom\'s','Easter brunch','Surprise party for Jay','Walk the dog','Nap','Plan the road trip','Sick day','Kids sick, stay home','Buy the turkey'])
    assert.equal(P(s),true,s);
  for(const s of ['Book the vacation hotel $300','Christmas gifts $200','Flights to Atlanta $420','Buy the turkey $60','Grocery run $80','Thanksgiving groceries $120','Christmas tree $90'])assert.equal(P(s,'money'),true,s+' (a price does not make it BTH)');
  for(const s of ['Christmas promo email','Christmas sale for Stay Ready','New year offer post','Film the recovery walk drill','Walkthrough video of the app','Pack the camp bags for the clinic','Thanksgiving content batch','Holiday giveaway reel','Record the rest day mobility video','Write the walk-through script','Walk-through of the new cockpit','New years offer'])
    assert.equal(P(s),false,s);
  for(const s of ['Book the hotel for the camp $300','Pay the editor $300','Flights for the client shoot $420','BTH holiday dinner for members $500','Hotel for the clinic $250','Flights for the client $380','Turkey for the camp $60','Christmas gifts ad campaign $200','Holiday ads $150'])assert.equal(P(s,'money'),false,s+' stays BTH money');
  // The streak: a finished personal task is not a BTH work day.
  const d=app(hub([{id:'p1',title:'Christmas eve dinner',status:'done',doneAt:'2026-11-16T19:00:00-05:00',addedAt:'2026-11-16T09:00:00-05:00',source:'app'}]),'2026-11-16T21:00:00-05:00');
  assert.equal(plain(d.hubDoneDayMap())['2026-11-16'],undefined,'not counted as a BTH day');
});

test('V263 heavy C3 MOVE UP / MOVE DOWN say where the row went; the arrow keys stay quiet',()=>{
  const t=(id,title,at)=>({id,title,status:'todo',addedAt:at,source:'app'});
  const c=app(hub([t('m1','Film the drill','2026-11-16T08:00:00-05:00'),t('m2','Write the hook','2026-11-16T08:10:00-05:00'),t('m3','Edit the reel','2026-11-16T08:20:00-05:00'),t('m4','Plan the week','2026-11-16T08:30:00-05:00')]),'2026-11-16T21:00:00-05:00');
  const ids=()=>plain(c.rankView().shown.map(x=>x.id)),start=ids(),a=start[1],b=start[2];
  assert.equal(c.rankStep(a,1,1),true);assert.equal(ids()[2],a);
  assert.equal(c.lastToast,'Moved down to #3. Stays there 14 days.');assert.doesNotMatch(c.lastToast,/On top/);
  assert.equal(c.rankStep(a,-1,1),true);assert.equal(ids()[1],a);assert.equal(c.lastToast,'Moved up to #2. Stays there 14 days.');
  assert.equal(c.rankStep(a,-1,1),true);assert.equal(ids()[0],a);assert.equal(c.lastToast,'On top for 14 days.','reaching #1 keeps the On top toast');
  const n=c.toasts;assert.equal(c.rankStep(b,1),true);assert.equal(c.toasts,n,'an arrow-key step makes no toast');
  assert.equal(c.rankStep(ids()[3],1,1),false);assert.equal(c.toasts,n,'the last row cannot go down, and says nothing');
});

test('V264 heavy C2 a retype with a new time on the same day moves the time; an exact repeat is still Already on your list',()=>{
  const c=app({bth_cockpit_migrated_v1:true},'2026-12-07T15:00:00-05:00');
  c.el('qa-input').value='Thu: call the accountant at 9pm';assert.ok(c.quickAdd());
  const one=()=>plain(c.hubLoad().tasks).filter(t=>/call the accountant/i.test(t.title)),start=()=>new Date(one()[0].when.start).getHours();
  assert.equal(one().length,1);assert.equal(start(),21);
  // Thu Dec 10, 3 PM: the same task, a new time.
  c.clock('2026-12-10T15:00:00-05:00');c.autoRollover();
  c.qaPreview('Thu: call the accountant at 10pm');assert.notEqual(c.el('qa-preview').textContent,'Already on your list','the preview does not say it is already there');
  c.el('qa-input').value='Thu: call the accountant at 10pm';assert.ok(c.quickAdd());
  assert.equal(one().length,1,'no twin');assert.equal(start(),22,'the time moved to 10 PM');assert.equal(one()[0].date,'2026-12-10');
  assert.match(c.lastToast,/^Already on your list · now set for .*10:00 PM/);
  // The exact same line again: nothing moves.
  c.qaPreview('Thu: call the accountant at 10pm');assert.equal(c.el('qa-preview').textContent,'Already on your list');
  c.el('qa-input').value='Thu: call the accountant at 10pm';assert.equal(c.quickAdd(),null);assert.equal(c.lastToast,'Already on your list');assert.equal(start(),22);
  // A retype for the same day with no time keeps the time it has.
  c.el('qa-input').value='Today: call the accountant';assert.equal(c.quickAdd(),null);assert.equal(c.lastToast,'Already on your list');assert.equal(start(),22);
});

test('V265 quick C1 saving a routine whose wake-up is before the day end asks to move the day end, once per wake time',()=>{
  const sched=()=>[{id:'wake',label:'Wake up',time:'04:30'},{id:'gym',label:'Gym',time:'05:00',days:[2,4,6]}];
  const c=app({bth_cockpit_migrated_v1:true,bth_schedule:sched()},'2027-02-01T20:10:00-05:00'),asked=[];c.confirm=m=>{asked.push(m);return true;};
  c.schedSetEditing(true);c.schedSetEditing(false);
  assert.equal(asked.length,1);assert.equal(asked[0],'Your day ends at 06:00, after Wake up (04:30). Anything before 06:00 would count toward the night before. End your day at 03:30 instead?');
  assert.equal(c.cutoffTime(),'03:30');assert.match(c.lastToast,/^Schedule saved ✓ · your day now ends at 03:30/);
  // Tue 05:40: the gym tick lands on Tuesday.
  c.clock('2027-02-02T05:40:00-05:00');c.autoRollover();assert.equal(c.dateKey(c.opDate()),'2027-02-02');
  c.schedSetEditing(true);c.schedSetEditing(false);assert.equal(asked.length,1,'nothing to ask once the day end fits');
  // A no is remembered for that wake time; a new wake time asks again.
  const d=app({bth_cockpit_migrated_v1:true,bth_schedule:sched()},'2027-02-01T20:10:00-05:00'),dq=[];d.confirm=m=>{dq.push(m);return false;};
  d.schedSetEditing(true);d.schedSetEditing(false);assert.equal(dq.length,1);assert.equal(d.cutoffTime(),'06:00');assert.equal(d.lastToast,'Schedule saved ✓');
  d.schedSetEditing(true);d.schedSetEditing(false);assert.equal(dq.length,1,'a no is not asked again');
  const s2=d.getSchedule();s2[0].time='04:00';d.save('bth_schedule',s2);d.schedSetEditing(true);d.schedSetEditing(false);
  assert.equal(dq.length,2);assert.match(dq[1],/after Wake up \(04:00\).*End your day at 03:00 instead\?$/);
  // A wake-up after the day end asks nothing.
  const e=app({bth_cockpit_migrated_v1:true,bth_schedule:[{id:'wake',label:'Wake up',time:'07:00'}]},'2027-02-01T20:10:00-05:00'),eq=[];e.confirm=m=>{eq.push(m);return true;};
  e.schedSetEditing(true);e.schedSetEditing(false);assert.equal(eq.length,0);assert.equal(e.cutoffTime(),'06:00');
  // Round 30 (change C1): a night worker's bedtime after the day end asks at save too (it used to only show the card hint).
  const n=app({bth_cockpit_migrated_v1:true,bth_schedule:[{id:'wake',label:'Wake up',time:'15:00'},{id:'sleep',label:'Lights out',time:'08:00'}]},'2027-02-01T20:10:00-05:00'),nq=[];n.confirm=m=>{nq.push(m);return false;};
  n.schedSetEditing(true);n.schedSetEditing(false);assert.equal(nq.length,1);assert.match(nq[0],/before Lights out \(08:00\)/);assert.equal(n.cutoffTime(),'06:00');assert.match(n.schedEarlyHint(n.getSchedule()),/END MY DAY AT 09:00/);
  // The untouched sample saved as his asks nothing.
  const p=app({},'2027-02-01T20:10:00-05:00'),pq=[];p.confirm=m=>{pq.push(m);return true;};p.schedSetEditing(true);p.schedSetEditing(false);assert.equal(pq.length,0);assert.equal(p.lastToast,'Schedule saved ✓');
});

test('V266 quick C2 Today leads with the date, not a slogan, and ADD TASK shows only once something is typed',()=>{
  const c=app({bth_cockpit_migrated_v1:true},'2027-08-02T07:30:00-04:00');c.operatorAmber=true;
  let h=c.originalToday();
  assert.doesNotMatch(h,/OWN YOUR DAY/);
  assert.match(h,/<div class="page-head today-head"><div class="amber-wordmark">BTH <span>OPERATOR<\/span><\/div><div class="page-sub">Monday, Aug 2<\/div><\/div>/);
  assert.match(h,/<div class="card ck-qa" id="ck-qa">/,'empty: no has-text, so ADD TASK and the preview are folded');
  assert.match(h,/ADD TASK<\/button>/,'the button stays in the page for when he types');
  // Typing marks the card; clearing unmarks it.
  const seen=[];c.el('ck-qa').classList={toggle:(k,on)=>seen.push(k+':'+on),add(){},remove(){}};
  c.qaPreview('film the drill');c.qaPreview('  ');assert.deepEqual(seen,['has-text:true','has-text:false']);
  c.qaPreview('film the drill');h=c.originalToday();assert.match(h,/<div class="card ck-qa has-text" id="ck-qa">/,'a redraw mid-typing keeps it open');
});

// Round 21 (nights C2): "post the launch reel at 9" typed at 18:30 on launch night was kept for 9 AM next morning.
// Round 21 (nights C8): "Sun: call the venue at 2am" typed the night before spring-forward was set for 3 AM.
test('V267 nights C2 a bare 8-11 is PM once that morning hour has gone by or for a night worker; C8 2 AM survives DST',()=>{
  const plan=(c,s)=>{const p=c.parseQuickAdd(s),d=c.qaDate(p);return[p.time,p.time?c.qaWhen(d,p.time,30).start:null];};
  let c=app({},'2027-08-01T18:30:00-04:00');
  assert.deepEqual(plan(c,'post the launch reel at 9'),['21:00','2027-08-01T21:00:00-04:00'],'18:30, 9 AM is gone: tonight 9 PM');
  assert.equal(plan(c,'post the reel at 9:30')[0],'21:30','a bare 9:30 the same');
  assert.equal(plan(c,'post the reel at 11')[0],'23:00','11 the same');
  assert.equal(plan(c,'post the reel 9:30')[0],'21:30','a 9:30 with no at the same');
  assert.equal(plan(c,'post the reel 11:59')[0],'23:59','a bare 11:59 is end of day');
  assert.equal(plan(c,'post the reel at 9am')[0],'09:00','am typed: kept');
  assert.equal(plan(c,'tomorrow: post the reel at 9')[0],'09:00','a later day keeps the morning for a day person');
  assert.equal(plan(c,'post the reel at 7')[0],'19:00','1-7 unchanged');
  assert.equal(plan(c,'post the reel at 11:59')[0],'23:59','11:59 stays end of day');
  c=app({},'2027-08-01T07:00:00-04:00');
  assert.equal(plan(c,'post the reel at 9')[0],'09:00','07:00, 9 AM still ahead: morning');
  const night=[{id:'wake',label:'Wake up',time:'16:00'},{id:'sleep',label:'Sleep',time:'07:30'}];
  c=app({bth_schedule:night},'2027-08-03T03:00:00-04:00');
  assert.equal(plan(c,'Tue: post the reel at 9')[0],'21:00','a night worker asleep at 9 AM: PM on any day');
  assert.equal(plan(c,'Tue: post the reel at 9am')[0],'09:00','am typed: kept for the night worker too');
  c=app({},'2027-03-13T19:00:00-05:00');
  assert.deepEqual(plan(c,'Sun: call the venue at 2am'),['02:00','2027-03-15T02:00:00-04:00'],'Sunday night 2 AM is Mon 2:00, not 3:00');
});

// Round 21 (nights C1 + breaks C1): he trains three times a week but opens the app two days, so the gym day he never
// opened ended Gym while BTH and Read held over the same day.
test('V268 an unopened gym day holds Gym when he logged a session within six days; with none that close it still ends Gym',()=>{
  const c=app({},'2027-05-15T21:00:00-04:00');
  for(let d=new c.Date('2027-03-01T12:00:00');c.dateKey(d)<'2027-05-15';d.setDate(d.getDate()+1)){
    const k=c.dateKey(d),w=d.getDay();if(w===3)continue;const day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,[1,5].includes(w)?FULL:REST);}
  go(c,'2027-05-15');
  for(const k of ['2027-05-05','2027-05-12'])assert.equal(c.gapGymBlank(k),false,k+': an unopened Wed between two sessions is held');
  assert.ok(c.gymStreak()>=10,'Gym keeps going over the unopened Wednesdays: '+c.gymStreak());
  assert.equal(c.gymCutKey(),null,'nothing names a cut');
  for(const k of ['2027-05-07','2027-05-10','2027-05-14']){const day=c.findOperatorDay(k);c.setLog(day.id,REST);}
  assert.equal(c.gapGymBlank('2027-05-12'),false,'Sat: a session by Tue can still hold Wed May 12 (round 22)');
  go(c,'2027-05-20');
  assert.equal(c.gapGymBlank('2027-05-12'),true,'no session from May 4 to May 14: Wed May 12 ends Gym');
  assert.equal(c.gymStreak(),0,'a week with no session at all ends Gym (round 16 C12)');
});

// Round 21 (breaks C9): a 95 week went F weeks later because its unanswered days lapsed and scored 0.
test('V269 a week keeps its grade after its unanswered days lapse; only an answered MISSED scores 0',()=>{
  const c=app(hub([])),good=['2026-11-16','2026-11-17','2026-11-21','2026-11-22'],lapsed=['2026-11-18','2026-11-19','2026-11-20'];
  for(const k of good)c.setLog(c.ensureOperatorDay(k).id,{...FULL,sleep:'8',protein:'160'});
  go(c,'2026-11-23');c.reviewOffset=-1;
  const keys=c.weekKeys(-1),grade=()=>c.weekGrade(keys,c.gapPending(),c.gapQuietFn(),c.hubDoneDayMap());
  const before=grade().avg,letter=grade().letter,sum=good.reduce((n,k)=>n+c.scoreDay(c.getLog(k),k),0);
  assert.equal(before,Math.round(sum/4),'pending days are left out');
  for(const k of lapsed){const d=c.ensureOperatorDay(k);d.submitted=true;c.setLog(d.id,{off:true,offAuto:true});}
  c.save('bth_gap_lapsed',lapsed);
  assert.equal(grade().avg,before,'lapsed: the same grade, weeks later');assert.equal(grade().letter,letter);
  const w=text(c.renderWeekReview());assert.match(w,/3 left unanswered, counted as days off/);assert.doesNotMatch(w,/score 0/);
  assert.doesNotMatch(text(c.lapseHtml()),/score 0/);assert.match(text(c.lapseHtml()),/They end no streak and are left out of the week grade\./);
});

// Round 21 (change C1, major): a day-end change at 07:40 Monday reopened Sunday, and the routine edit made in the same
// sitting regraded Sunday, though the history had kept Sunday's routine.
test('V270 a day reopened by a day-end change keeps the routine it had; the routine edit applies from the next day',()=>{
  const c=app({bth_schedule:[{id:'wake',label:'Wake',time:'07:00'},{id:'gym',label:'Gym',time:'17:00',days:[1,3,5]}]},'2027-05-02T21:00:00-04:00');
  for(let d=new c.Date('2027-04-19T12:00:00');c.dateKey(d)<'2027-05-02';d.setDate(d.getDate()+1)){const k=c.dateKey(d),day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,{habitsV:2,habits:{bthBlock:true},posted:true,reading:true,...([1,3,5].includes(d.getDay())?{gym:true}:{})});}
  const sun='2027-05-02';c.setLog(c.OPERATOR_STATE.activeDayId,{habitsV:2,habits:{bthBlock:true},posted:true,reading:true});
  const before=c.scoreDay(c.getLog(sun),sun),streak=c.gymStreak();
  c.clock('2027-05-03T07:05:00-04:00');c.autoRollover();
  assert.notEqual(c.dateKey(c.operatorDate(c.OPERATOR_STATE.activeDayId)),sun,'06:00 closed Sunday by itself');
  c.clock('2027-05-03T07:40:00-04:00');c.setOpCutoff('12:00');
  assert.equal(c.dateKey(c.operatorDate(c.OPERATOR_STATE.activeDayId)),sun,'a 12:00 day end at 07:40 is still Sunday: it opens again');
  const s=c.getSchedule();s.find(i=>i.id==='gym').days=[0,6];c.save('bth_schedule',s);
  assert.equal(c.isGymDay(new c.Date('2027-05-02T12:00:00')),false,'Sunday was a rest day under the routine it had');
  assert.equal(c.scoreDay(c.getLog(sun),sun),before,'its grade does not move');
  assert.equal(c.gymStreak(),streak,'nor does the Gym streak');
  assert.deepEqual(plain(c.schedFor('2027-05-03').find(i=>i.id==='gym').days),[0,6],'Monday on takes the new routine');
  assert.equal(c.isGymDay(new c.Date('2027-05-08T12:00:00')),true,'Sat May 8 is a gym day now');
});

// Round 21 (change C2, major): he sleeps 08:00-15:00, typed 14:00, and it silently became midnight.
test('V271 an afternoon day end is noon for a night worker and midnight, said plainly, for anyone else',()=>{
  const night=app({bth_schedule:[{id:'sleep',label:'Sleep',time:'08:00'},{id:'wake',label:'Wake',time:'15:00'},{id:'s',label:'Shift',time:'18:00'}]},'2027-09-01T13:30:00-04:00');
  go(night,'2027-09-01');let said='';night.toast=m=>{said=m;};
  night.setOpCutoff('14:00');
  assert.equal(night.cutoffTime(),'12:00','the latest a day can end');
  assert.match(said,/ends at 12:00/);assert.doesNotMatch(said,/midnight/);
  const day=app({bth_schedule:[{id:'wake',label:'Wake',time:'06:30'},{id:'bed',label:'Bedtime',time:'22:30'}]},'2027-09-01T13:30:00-04:00');
  go(day,'2027-09-01');let said2='';day.toast=m=>{said2=m;};
  day.setOpCutoff('23:00');
  assert.equal(day.cutoffTime(),'00:00','a day person typing 23:00 means bedtime');
  assert.match(said2,/midnight \(00:00\)\. Working nights\? Pick a day end up to 12:00\./);
});

// Round 21 (change C3, major): "0 days GYM" sat beside "Gym 16/20".
test('V272 a week with no session on its gym days cannot read a high Gym score',()=>{
  const c=app({bth_schedule:[{id:'gym',label:'Gym',time:'17:00',days:[1,3,5]}]},'2026-12-06T20:00:00-05:00');
  for(let d=new c.Date('2026-11-30T12:00:00');c.dateKey(d)<='2026-12-06';d.setDate(d.getDate()+1)){const k=c.dateKey(d),day=c.ensureOperatorDay(k);day.submitted=k<'2026-12-06';c.setLog(day.id,{habitsV:2,habits:{bthBlock:true},posted:true,reading:true,working:false});}
  go(c,'2026-12-06');c.reviewOffset=0;
  const w=text(c.renderWeekReview());
  assert.match(w,/Gym 10\/20 on gym days \(0 of 3 trained\)/,w.slice(0,600));
  assert.doesNotMatch(w,/Gym 1[5-9]\/20|Gym 20\/20/);
  c.setLog(c.findOperatorDay('2026-12-02').id,{habitsV:2,habits:{bthBlock:true},gym:true,posted:true,reading:true,working:false});
  assert.match(text(c.renderWeekReview()),/\(1 of 3 trained\)/);
});

// Round 21 (heavy C1, major): a retype with a new day moved a task only once its old day was today or
// past, so "Wed: edit the clip batch" then "Thu: edit the clip batch" on Sunday made two tasks, and the
// one he did not finish sat LATE on top of his list for weeks.
test('V273 retyping a future task with an explicit different day preserves both sessions',()=>{
  const c=app({},'2026-12-06T21:00:00-05:00');
  const one=()=>plain(c.hubLoad().tasks).filter(t=>/edit the clip batch/i.test(t.title));
  c.el('qa-input').value='Wed: edit the clip batch';assert.ok(c.quickAdd());
  assert.equal(one().length,1);assert.equal(one()[0].date,'2026-12-09');
  c.el('qa-input').value='Thu: edit the clip batch';assert.ok(c.quickAdd());
  assert.equal(one().length,2);assert.deepEqual(one().map(t=>t.date),['2026-12-09','2026-12-10']);
  assert.equal(c.lastToast,'Added for Thu, Dec 10 · Wed, Dec 9 is still on your list');
  c.el('qa-input').value='Thu: edit the clip batch';c.quickAdd();
  assert.equal(c.lastToast,'Already on your list','the exact same line again changes nothing');
  assert.equal(one().length,2);
});

// Round 21 (heavy C2, major): on Tue Dec 1 he planned "Thu: my dentist at 9am"; the office moved it, and
// "Thu: my dentist at 10am" was refused with "Already on your list" and the 9:00 kept.
test('V274 retyping a task planned for a later day with a new time moves the time',()=>{
  const c=app({},'2026-12-01T21:00:00-05:00');
  const one=()=>plain(c.hubLoad().tasks).filter(t=>/my dentist/i.test(t.title));
  c.el('qa-input').value='Thu: my dentist at 9am';assert.ok(c.quickAdd());
  assert.equal(one().length,1);assert.equal(new Date(one()[0].when.start).getHours(),9);
  c.qaPreview('Thu: my dentist at 10am');assert.notEqual(c.el('qa-preview').textContent,'Already on your list');
  c.el('qa-input').value='Thu: my dentist at 10am';assert.ok(c.quickAdd());
  assert.equal(one().length,1,'no twin');assert.equal(one()[0].date,'2026-12-03');assert.equal(new Date(one()[0].when.start).getHours(),10,'the time moved to 10 AM');
  assert.match(c.lastToast,/now set for Thu.*10:00 AM/);
  assert.doesNotMatch(c.lastToast,/\(was /,'a time change on the same day does not say "was"');
});

// Round 21 (heavy C4, major): planned work he never did stayed on top for months. On Feb 12 "Email the Black
// Friday buyers · LATE · 76 DAYS" led an 11-deep late pile over this week's work.
test('V275 work 3+ weeks late waits behind one "still on?" line; alone, one row shows so the list never reads empty',()=>{
  const T=(id,date)=>({id,title:id,status:'open',importance:'normal',date,addedAt:'2026-11-20T12:00:00-05:00',fieldsAt:{}});
  const dead=['Email the Black Friday buyers','Record 3 hook videos','Record the podcast intro','Write the January update','Film the mobility series'];
  const tasks=dead.map((id,i)=>T(id,'2026-11-2'+(7+i%3)));tasks[4].date='2027-01-10';
  tasks.push(T('Film this week\'s drill','2027-02-12'),T('Edit the promo','2027-02-01'));
  const c=app(hub(tasks),'2027-02-12T21:00:00-05:00'),v=c.rankView(),ids=v.shown.map(t=>t.id);
  assert.ok(ids.includes("Film this week's drill")&&ids.includes('Edit the promo'),'this week and 11-day-late work show: '+ids.join(', '));
  // Round 24 (quick C1): with live work on screen, no dead row keeps a place.
  assert.equal(ids.filter(id=>dead.includes(id)).length,0,'no dead row over live work: '+ids.join(', '));
  assert.equal(v.deadHidden,5);
  const h=c.rankListHtml();assert.match(h,/OLD · 5 more, 3\+ weeks late: still on\?/);assert.match(h,/RUNNING LIST · 7</);
  c.cockpitShowOld=true;const w=c.rankView();assert.equal(w.shown.length,7,'one tap shows them all');assert.match(c.rankListHtml(),/REMOVE ALL OLD/);
  // Only dead work left: one row shows and the question is there, never an empty list.
  c.cockpitShowOld=false;const only=app(hub(tasks.slice(0,5)),'2027-07-02T21:00:00-04:00'),o=only.rankView();
  assert.equal(o.shown.length,1);assert.equal(o.shown[0].id,'Film the mobility series','the least late of them');assert.match(only.rankListHtml(),/OLD · 4 more, 3\+ weeks late: still on\?/);
});

// Round 24 (quick C1): "Script hook G · LATE · 108 DAYS" sat at #1 from spring to December, over the no-day work he
// could do this week; removing it put "Post the reel · LATE · 109 DAYS" there. Owner: "Something 3+ weeks dead goes
// into OLD. My top rows are what I can do this week."
test('V292 quick C1 a months-dead task never tops the list over this week\'s work; one line holds it, one tap shows it',()=>{
  const T=(id,date,added)=>({id,title:id,status:'open',importance:'normal',date,addedAt:added||'2027-06-28T12:00:00-04:00',fieldsAt:{}});
  const tasks=[T('Script hook G','2027-03-16','2027-03-10T12:00:00-04:00'),T('Post the reel','2027-03-15','2027-03-10T12:00:00-04:00'),T('Call the gym owner'),T('Draft the caption'),T('Fix the bio link')];
  const c=app(hub(tasks),'2027-07-02T21:00:00-04:00'),v=c.rankView(),ids=v.shown.map(t=>t.id);
  assert.equal(ids.filter(id=>/Script hook G|Post the reel/.test(id)).length,0,'no dead row on the first screen: '+ids.join(', '));
  assert.equal(ids.length,3,'this week\'s work shows: '+ids.join(', '));assert.equal(v.deadHidden,2);
  const h=c.rankListHtml();assert.match(h,/OLD · 2 more, 3\+ weeks late: still on\?/);assert.doesNotMatch(h,/LATE · 10[89] DAYS/);
  // Removing the top one never promotes the next dead task.
  const c2=app(hub(tasks.slice(1)),'2027-07-02T21:00:00-04:00');assert.ok(!c2.rankView().shown.some(t=>t.id==='Post the reel'));assert.match(c2.rankListHtml(),/OLD · 1 more, 3\+ weeks late: still on\?/);
  // One tap shows them, under nothing hidden.
  c.cockpitShowOld=true;const w=c.rankView();assert.equal(w.shown.length,5);assert.equal(w.deadHidden,0);assert.match(c.rankListHtml(),/LATE · 108 DAYS/);
  // A task 10 days late is not dead: it keeps its place.
  const c3=app(hub(tasks.concat([T('Send the invoice note','2027-06-22')])),'2027-07-02T21:00:00-04:00');assert.ok(c3.rankView().shown.some(t=>t.id==='Send the invoice note'),'10 days late still shows');
  // Only late work left: the 10-day row shows by itself and the dead two still wait behind the line.
  const c4=app(hub(tasks.slice(0,2).concat([T('Send the invoice note','2027-06-22')])),'2027-07-02T21:00:00-04:00'),v4=c4.rankView();
  assert.equal(v4.shown.length,1);assert.equal(v4.shown[0].id,'Send the invoice note');assert.equal(v4.deadHidden,2);assert.match(c4.rankListHtml(),/OLD · 2 more, 3\+ weeks late: still on\?/);
});

// Round 21 (heavy C3, minor): physio, parent night, a holiday party, school supplies, sleeping in and the
// car registration renewal (MONEY by "renewal") were BTH work and fed the BTH streak.
test('V276 physio, parent night, a holiday party and the car registration are personal; BTH work about them is not',()=>{
  const c=app(hub([]));
  const P=(title,importance='normal')=>c.ckPersonal({id:'x'+title,title,importance});
  for(const s of ['My physio appointment at 10am','Physical therapy','Chiropractor','Parent night at school','Back to school night','Holiday party','Office party','Buy school supplies','Sleep in until 8'])assert.equal(P(s),true,s);
  assert.equal(P('Car registration renewal','money'),true,'car registration even as MONEY');
  for(const s of ['Film the holiday party promo','Post the parent night clip','Record the physio interview','Email the members about the holiday party'])assert.equal(P(s),false,s);
});

// Round 21 (heavy C10, minor): the school run (Mon-Fri) removed for summer and added back in August became
// Every day, and the .ics put it on Saturdays.
test('V277 a routine item put back under its old name gets back the days it had',()=>{
  const school={id:'s1',label:'Kid school drop-off',time:'07:45',days:[1,2,3,4,5]};
  const c=app(Object.assign(hub([]),{bth_schedule:[{id:'w',label:'Wake up',time:'06:00'},school],bth_sched_hist:[{until:'2027-06-05',sched:[{id:'w',label:'Wake up',time:'06:00'}],cut:0}]}),'2027-06-06T10:00:00-04:00');
  // The routine history already holds yesterday, so only the record kept at REMOVE knows the school run.
  c.schedRemove(1);assert.equal(c.getSchedule().length,1);
  c.schedAdd();let s=c.getSchedule();c.schedRename(s.length-1,'kid school drop-off ');
  s=c.getSchedule();assert.deepEqual(plain(s[s.length-1].days),[1,2,3,4,5]);
  assert.match(c.lastToast,/is back on .*the days it had before/);
  // A brand new name stays every day, with no toast.
  c.lastToast='';c.schedAdd();s=c.getSchedule();c.schedRename(s.length-1,'Kid summer camp drop-off');
  s=c.getSchedule();assert.equal(s[s.length-1].days,undefined);assert.equal(c.lastToast,'');
  // A row that already has days keeps them.
  s[s.length-1].days=[6];c.save('bth_schedule',s);c.schedRename(s.length-1,'Kid school drop-off');
  assert.deepEqual(plain(c.getSchedule()[s.length-1].days),[6]);
  // Found in the routine history too (removed before this build kept a record).
  const h=app(Object.assign(hub([]),{bth_schedule:[{id:'w',label:'Wake up',time:'06:00'}],bth_sched_hist:[{until:'2027-06-01',sched:[{id:'s1',label:'Kid school drop-off',time:'07:45',days:[1,2,3,4,5]}],cut:0}]}),'2027-08-15T10:00:00-04:00');
  h.schedAdd();const hs=h.getSchedule();h.schedRename(hs.length-1,'Kid school drop-off');
  assert.deepEqual(plain(h.getSchedule()[hs.length-1].days),[1,2,3,4,5]);
});

// Round 22 (quick C12, major): a long BTH run, Thu and Fri never opened, Sat logged with Reading only, a
// trip, back a week later: the streak read 0 and nothing on screen said why or offered a fix, because the
// hold on Thu and Fri had run out and the restart line stopped at them.
test('V278 a restart behind unanswered days names them and one button brings the run back',()=>{
  const c=app({},'2027-11-01T01:30:00-04:00'),DAY=()=>({habitsV:2,habits:{bthBlock:true},posted:true,reading:true,sleep:'7',energy:'6'});
  for(let d=new c.Date('2027-08-25T12:00:00');c.dateKey(d)<'2027-11-01';d.setDate(d.getDate()+1)){const day=c.ensureOperatorDay(c.dateKey(d));day.submitted=true;c.setLog(day.id,DAY());}
  const log=k=>{const day=c.findOperatorDay(k)||c.ensureOperatorDay(k);c.setLog(day.id,k==='2027-11-06'?{habitsV:2,habits:{},reading:true}:DAY());};
  go(c,'2027-11-03');c.activeLogKey=c.OPERATOR_STATE.activeDayId;log('2027-11-03');
  const before=c.bthStreak();assert.ok(before>=60,'run before the gap: '+before);
  c.clock('2027-11-07T01:30:00-04:00');c.autoRollover();log('2027-11-06');
  go(c,'2027-11-13');assert.equal(c.bthCutKey(),null,'Nov 13: Nov 6 has no BTH answer and is inside its seven days (round 22 nights C2)');
  c.bthAnswer('2027-11-06','no');
  const cut=c.bthCutKey();assert.ok(cut,'his NO names the restart');assert.equal(cut.k,'2027-11-06');
  assert.deepEqual(plain(cut.blank).sort(),['2027-11-04','2027-11-05']);
  const html=text(c.bthCutHtml());assert.match(html,/never answered/);assert.match(html,/MARK THE 3 DAYS OFF/);assert.ok(c.bthCutHtml().includes("bthCutOff('2027-11-06,2027-11-04,2027-11-05')"),"the button marks all three");
  c.bthCutOff([cut.k].concat(cut.blank).join(','));
  for(const k of ['2027-11-04','2027-11-05','2027-11-06'])assert.equal(c.findOperatorDay(k).log.off,true,k);
  assert.ok(c.bthStreak()>=before,'run back: '+c.bthStreak());
  assert.equal(c.bthCutKey(),null,'line gone once answered');
  // Round 29 (nights C1): opened the usual way (Today renders on the 1:30 AM open) and left unanswered past its seven
  // days, Nov 6 is a BTH day off: nothing restarts.
  const r=app({},'2027-11-01T01:30:00-04:00');
  for(let d=new r.Date('2027-08-25T12:00:00');r.dateKey(d)<'2027-11-01';d.setDate(d.getDate()+1)){const day=r.ensureOperatorDay(r.dateKey(d));day.submitted=true;r.setLog(day.id,DAY());}
  const rlog=k=>{const day=r.findOperatorDay(k)||r.ensureOperatorDay(k);r.setLog(day.id,k==='2027-11-06'?{habitsV:2,habits:{},reading:true}:DAY());};
  go(r,'2027-11-03');r.activeLogKey=r.OPERATOR_STATE.activeDayId;rlog('2027-11-03');const rb=r.bthStreak();
  r.clock('2027-11-07T01:30:00-04:00');r.autoRollover();r.welcomeBackHtml();r.todayHoldHtml();rlog('2027-11-06');
  go(r,'2027-11-14');assert.equal(r.bthCutKey(),null,'Nov 14: no restart');assert.equal(r.bthStreak(),rb,'BTH holds: '+r.bthStreak());
  assert.doesNotMatch(r.bthOpenHtml(r.updateBests()),/bth-ask-2027-11-06/,'and Nov 6 is no longer asked');
});

// Round 22 (change C1, major): a Sat/Sun lifter missed one weekend; Gym read 0 midweek, then 55 once the next
// session was logged. A blank gym day is now judged only after the six days a session can still cover it, and Today
// names the day. (The persona's exact path to 0 was not reproduced here: inside seven days the unanswered-days hold
// already keeps the streak, so this checks the rule the walk uses once that hold is gone.)
test('V279 change C1 a missed weekend gym day is judged only after its seven days, and Today names the day',()=>{
  const SS=k=>[0,6].includes(new Date(k+'T12:00:00').getDay());
  const c=app({bth_schedule:[{id:'wake',label:'Wake up',time:'07:00'},{id:'gym',label:'Lift',time:'15:00',days:[6,0]}]},'2027-09-08T21:00:00-04:00');
  const log=(k,l)=>{const d=c.findOperatorDay(k)||c.ensureOperatorDay(k);d.submitted=true;c.setLog(d.id,l);};
  for(let d=new c.Date('2027-02-01T12:00:00');c.dateKey(d)<'2027-09-15';d.setDate(d.getDate()+1)){const k=c.dateKey(d);log(k,k==='2027-09-11'||k==='2027-09-12'?{}:SS(k)?FULL:REST);}
  go(c,'2027-09-15');
  assert.equal(c.gapGymPlanned('2027-09-12'),true,'Sun is a lift day');
  assert.equal(c.gapGymBlank('2027-09-11'),false,'Sat Sep 11 is covered by Sun Sep 5');
  assert.equal(c.gapGymBlank('2027-09-12'),false,'Wed: a session by Sat can still cover Sun');
  assert.match(c.gymDueText(),/ · Gym holds if you train by Sun/,'Today names the day: the same weekday one week on, a lift day (round 28 change C1)');
  for(const k of ['2027-09-15','2027-09-16','2027-09-17'])log(k,REST);go(c,'2027-09-18');
  assert.equal(c.gapGymBlank('2027-09-12'),false,'Sat Sep 18 is the sixth day: still open');
  assert.match(c.gymDueText(),/ · Gym holds if you train by Sun/);
  log('2027-09-18',REST);go(c,'2027-09-19');
  assert.equal(c.gapGymBlank('2027-09-12'),false,'Sun Sep 19 is the seventh day, a lift day: still open');
  assert.match(c.gymDueText(),/ · Gym holds if you train today/);
  log('2027-09-19',FULL);go(c,'2027-09-20');
  assert.equal(c.gapGymBlank('2027-09-12'),false,'the Sun session, one week on, covers Sun');
  assert.doesNotMatch(c.gymDueText(),/Gym holds/,'covered: no deadline');
  const d=c.ensureOperatorDay('2027-09-19');c.setLog(d.id,REST);go(c,'2027-09-20');
  assert.equal(c.gapGymBlank('2027-09-12'),true,'Mon Sep 20, no session in the seven days: Sun Sep 12 is missed');
  log('2027-09-25',FULL);go(c,'2027-09-26');
  assert.equal(c.gapGymBlank('2027-09-12'),true,'a session after the seven days never hands it back');
});

// Round 22 (nights C2, major): a 96-day BTH run; on Sat he opened the app, tapped Training only and closed it, and on
// Tue BTH read 0. A day logged with no BTH answer now holds BTH like a day he did not open: Today names it, his
// untick or NO still counts, and once its seven days pass the restart is named for a week with one button.
test('V280 nights C2 a gym-only day holds BTH like a day not opened, and the restart is named when it lands',()=>{
  const setup=sat=>{const c=app({},'2027-05-14T21:00:00-04:00');
    for(let d=new c.Date('2027-02-01T12:00:00');c.dateKey(d)<'2027-05-15';d.setDate(d.getDate()+1)){const day=c.ensureOperatorDay(c.dateKey(d));day.submitted=true;c.setLog(day.id,FULL);}
    go(c,'2027-05-14');const before=c.bthStreak();go(c,'2027-05-15');c.activeLogKey=c.OPERATOR_STATE.activeDayId;sat(c);return {c,before};};
  let {c,before}=setup(c=>c.toggleHabit('training'));
  assert.ok(before>=90,'long run: '+before);
  assert.equal(c.getLog('2027-05-15').gym,true,'Sat: Training tapped');
  go(c,'2027-05-18');
  assert.equal(c.bthStreak(),before,'Tue: the gym-only Sat holds BTH');
  assert.equal(c.bthCutKey(),null,'nothing restarted');
  assert.match(c.todayStreakText(c.updateBests()),/ · BTH holds: .+ has no BTH answer yet/,'Today names the day');
  go(c,'2027-05-23');
  assert.equal(c.bthStreak(),before,'Sun May 23 (round 29 nights C1): its seven days ran out with no answer, so Sat is a BTH day off');
  assert.equal(c.bthCutKey(),null,'no restart');
  ({c,before}=setup(c=>c.toggleHabit('training')));go(c,'2027-05-18');
  c.bthAnswer('2027-05-15','no');assert.equal(c.bthStreak(),0,'his NO restarts BTH');
  const cut=plain(c.bthCutKey());assert.equal(cut&&cut.k,'2027-05-15','the restart is named when it lands');
  assert.doesNotMatch(c.todayStreakText(c.updateBests()),/BTH holds/);
  c.bthCutOff(cut.k);assert.ok(c.bthStreak()>=before,'one button brings the run back: '+c.bthStreak());
  ({c,before}=setup(c=>c.toggleHabit('training')));for(const k of ['2027-05-16','2027-05-17']){go(c,k);c.setLog(c.OPERATOR_STATE.activeDayId,FULL);}go(c,'2027-05-18');
  assert.equal(c.bthStreak(),before+2,'Sun and Mon count on top of the held Sat');
  assert.equal(c.streakFirm(()=>c.bthStreak()),before+2,'round 24: left unanswered, a lone day between two BTH days is kept as a rest day, so the firm read holds too');
  c.bthAnswer('2027-05-15','no');assert.equal(c.bthStreak(),2,'a NO still counts Sat as no BTH');
  ({c,before}=setup(c=>c.toggleHabit('training')));go(c,'2027-05-31');
  assert.equal(c.bthCutKey(),null,'past the second week the notice is gone');
  ({c,before}=setup(c=>{c.toggleHabit('training');c.toggleHabit('bthBlock');c.toggleHabit('bthBlock');}));
  assert.equal(c.getLog('2027-05-15').habits.bthBlock,false,'ticked then unticked: an answer');
  go(c,'2027-05-18');
  assert.equal(c.bthStreak(),0,'his untick is a no: BTH restarts');
  assert.equal(plain(c.bthCutKey()).k,'2027-05-15','and the restart is named');
  assert.doesNotMatch(c.todayStreakText(c.updateBests()),/BTH holds/);
});

// Round 22 (heavy C1/C2, major): "Kid gymnastics class" on Saturdays made Saturday a gym day, and "post office run"
// on Tuesdays made Tuesday a content day. Gym, lift and post now match as whole words, and a kid's item is not his.
test('V281 heavy C1/C2 a kid gymnastics class is not a gym day and a post office run is not a post day',()=>{
  const c=app({bth_schedule:[{id:'wake',label:'Wake',time:'07:00'},{id:'g1',label:'Gym · Legs',time:'17:00',days:[1,3]},{id:'kid',label:'Kid gymnastics class',time:'09:30',days:[6]},{id:'po',label:'post office run',time:'12:00',days:[2]},{id:'pc',label:'Post content',time:'19:00',days:[4]}]},'2027-05-01T21:00:00-04:00');
  const day=s=>new c.Date(s+'T12:00:00');
  assert.equal(c.isGymDay(day('2027-05-01')),false,'Sat: only the kid class, not his gym');
  assert.equal(c.isGymDay(day('2027-05-03')),true,'Mon: Gym · Legs still counts');
  assert.equal(c.isGymItem({label:'Kid gymnastics class'}),false);
  assert.equal(c.isGymItem({label:'Gymnastics'}),false,'gymnastics is not gym');
  assert.equal(c.isGymItem({label:'Lift'}),true);assert.equal(c.isGymItem({label:'Lifting · upper'}),true);
  assert.equal(c.isGymItem({label:'Gym (short) · Upper'}),true);
  assert.equal(c.isGymItem({label:'Drive son to gym'}),false,'a kid item is not his gym');
  assert.equal(c.isPostItem({label:'post office run'}),false);
  assert.equal(c.isPostItem({label:'Post-game film'}),false);
  assert.equal(c.isPostItem({label:'Post content'}),true);assert.equal(c.isPostItem({label:'Posting'}),true);
  assert.equal(c.isPostItem({label:'Film content'}),true);
  assert.equal(c.isPostItem({label:'Poster for the gala'}),false);
  const tue=c.schedFor('2027-05-04').filter(c.isPostItem);
  assert.equal(tue.length,1,'Tue: the post office run is not a post item, so only Post content (Thu) is: '+tue.map(i=>i.label));
  assert.equal(c.isPostDay(day('2027-05-04')),false,'Tue is not a content day');
  assert.equal(c.isPostDay(day('2027-05-06')),true,'Thu is');
  c.save(c.CAL_KEY,{pulledAt:1,events:[{start:'2027-05-08T13:30:00Z',title:'Kid gymnastics class'},{start:'2027-05-10T21:00:00Z',title:'Gym · Legs'}]});
  const m=plain(c.calGymMap());
  assert.equal(m['2027-05-08'],false,'calendar: the kid class is not gym');assert.equal(m['2027-05-10'],true,'calendar: Gym · Legs is');
});

// Round 22 (heavy C3, major): he unticked every weekday of a routine item to pause it; the app kept only Friday and
// the toast said it "kept their days". Unticking every day now pauses it: on no day, anywhere, until he taps one.
test('V282 heavy C3 unticking every day pauses a routine item everywhere, and one tap brings it back',()=>{
  const c=app({bth_schedule:[{id:'wake',label:'Wake',time:'07:00'},{id:'gym',label:'Gym · Legs',time:'17:00',days:[1,3,5]},{id:'read',label:'Reading',time:'20:30',days:[1,2,3,4,5]}]},'2027-05-03T09:00:00-04:00');
  go(c,'2027-05-03');c.schedEditing=true;
  const day=s=>new c.Date(s+'T12:00:00');
  assert.equal(c.isGymDay(day('2027-05-07')),true,'Fri is a gym day before');
  [1,2,3,4,5].forEach(d=>c.schedToggleDay(2,d));
  assert.equal(c.getSchedule()[2].paused,true,'Reading: every weekday unticked is a pause, not "Friday kept"');
  [1,3,5].forEach(d=>c.schedToggleDay(1,d));
  const g=c.getSchedule()[1];assert.equal(g.paused,true);assert.match(c.lastToast,/^Gym · Legs is paused: on no day until you tap one\.$/);
  c.schedSetEditing(false);
  assert.match(c.lastToast,/Gym · Legs, Reading are paused: on no day until you pick one/);assert.doesNotMatch(c.lastToast,/kept/);
  ['2027-05-04','2027-05-05','2027-05-06','2027-05-07','2027-05-08','2027-05-09','2027-05-10'].forEach(k=>{
    assert.equal(c.isGymDay(day(k)),false,k+': a paused gym is no gym day');
    assert.equal(c.schedOnHabitDay(g,day(k).getDay(),c.getSchedule()),false);
  });
  go(c,'2027-05-05');
  const h=c.originalToday();assert.doesNotMatch(h,/class="input-label">Reading<\/div>/,'no Reading row from a paused item');assert.doesNotMatch(h,/class="input-label">Gym (session|\(optional\))<\/div>/,'nor a Gym row');
  c.downloadICS();assert.doesNotMatch(c.download.body,/Gym · Legs|Reading/,'the phone calendar file leaves them out');assert.match(c.download.body,/SUMMARY:Wake/);
  c.schedEditing=true;c.schedToggleDay(1,6);
  const back=c.getSchedule()[1];assert.equal(back.paused,undefined,'one tap brings it back');assert.deepEqual(plain(c.schedClockDays(back)),[6],'on the day he tapped');
  assert.equal(c.isGymDay(day('2027-05-08')),true,'Sat is a gym day again');assert.equal(c.isGymDay(day('2027-05-07')),false);
  // An item timed before the day end (Gym at 05:45, day ends 06:00) is asked on its clock day: paused, it is not.
  const e=app({bth_schedule:[{id:'gym',label:'Gym',time:'05:45',days:[2]}]},'2027-05-03T09:00:00-04:00');go(e,'2027-05-03');
  const cd=e.schedClockDays(e.getSchedule()[0])[0];assert.equal(e.schedOnHabitDay(e.getSchedule()[0],cd,e.getSchedule()),true,'asked on its clock day');
  e.schedEditing=true;e.schedToggleDay(0,cd);assert.equal(e.getSchedule()[0].paused,true);
  assert.equal(e.schedOnHabitDay(e.getSchedule()[0],cd,e.getSchedule()),false,'paused: not even on its clock day');
});

// Round 22 (heavy C10, major): a Gym run of 27 sat behind unanswered days, so only the firm 16 was banked; the run
// ended, the days lapsed into days off, and best stayed 16 for good. The held run is now banked once its days settle.
test('V283 heavy C10 a held run is banked as best once its unanswered days settle as days off, and not after a NO',()=>{
  const setup=()=>{const c=app({bth_schedule:[{id:'wake',label:'Wake',time:'07:00'},{id:'gym',label:'Gym',time:'17:00'}]},'2027-01-31T21:00:00-05:00');
    for(let d=new c.Date('2027-01-01T12:00:00');c.dateKey(d)<'2027-01-31';d.setDate(d.getDate()+1)){const k=c.dateKey(d);if(k>='2027-01-25'&&k<='2027-01-27'){c.ensureOperatorDay(k);continue;}const day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,FULL);}
    go(c,'2027-01-31');return c;};
  let c=setup();
  const b=c.updateBests();
  assert.ok(b.held,'Jan 25-27 were opened and never answered: held');
  assert.ok(b.cur.gym>=27,'the held run: '+b.cur.gym);assert.ok(b.firm.gym<10,'the firm read: '+b.firm.gym);
  const run=b.cur.gym;assert.equal(b.best.gym,b.firm.gym,'not banked yet');
  // The run ends: three days logged with no gym (Jan 31 - Feb 2).
  ['2027-01-31','2027-02-01','2027-02-02'].forEach(k=>{go(c,k);c.setLog(c.OPERATOR_STATE.activeDayId,{habitsV:2,habits:{bthBlock:true},gym:false,reading:true});c.updateBests();});
  go(c,'2027-02-03');assert.ok(c.updateBests().best.gym<run,'still not banked while Jan 27 is held');assert.ok(c.load('bth_best_pend_gym'),'the run is kept aside');
  // He says the three days were days off.
  ['2027-01-25','2027-01-26','2027-01-27'].forEach(k=>{const day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,{off:true});});
  c.updateBests();
  assert.equal(c.updateBests().best.gym,run,'the 27-day run is his best');
  assert.equal(Number(c.load('bth_best_gym')),run,'and it is saved');
  assert.equal(c.load('bth_best_pend_gym'),null,'nothing left aside');
  // The same kind of run, but the first day settles as a NO (logged, no reading) and the other two as off: the held Read run is dropped. (A gym
  // NO is forgiven inside its 6-day window by design, so Reading is the clean NO.)
  c=setup();const b2=c.updateBests(),rh=b2.cur.read;assert.ok(rh>=27&&b2.firm.read<10,'a held Read run: '+rh+'/'+b2.firm.read);
  ['2027-01-31','2027-02-01','2027-02-02'].forEach(k=>{go(c,k);c.setLog(c.OPERATOR_STATE.activeDayId,{habitsV:2,habits:{bthBlock:true},gym:true,reading:false});c.updateBests();});go(c,'2027-02-03');
  ['2027-01-25','2027-01-26','2027-01-27'].forEach(k=>{const day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,k==='2027-01-25'?{habitsV:2,habits:{bthBlock:true},gym:true,reading:false}:{off:true});});
  c.updateBests();
  assert.ok(c.updateBests().best.read<rh,'a NO drops the held run: best '+c.updateBests().best.read);
  assert.equal(c.load('bth_best_pend_read'),null);
  // A kept run remembers every day it leans on, even after some of them stop being held: a NO on an earlier day
  // (Jan 20) still drops it when the last held days settle as off, after the run has ended.
  for(const n of [99,1]){
    c=setup();c.setLog(c.findOperatorDay('2027-01-20').id,{habitsV:2,habits:{bthBlock:true},gym:true,reading:false});
    c.save('bth_best_pend_read',{n,days:['2027-01-20','2027-01-27']});
    const cr=c.updateBests().cur.read;assert.ok(cr>1&&cr<99,'the run since the NO: '+cr);
    assert.ok(c.load('bth_best_pend_read').days.includes('2027-01-20'),'Jan 20 is still on the kept run ('+n+')');
    ['2027-01-31','2027-02-01'].forEach(k=>{go(c,k);c.setLog(c.OPERATOR_STATE.activeDayId,{habitsV:2,habits:{bthBlock:true},gym:true,reading:false});c.updateBests();});go(c,'2027-02-02');
    assert.ok(c.load('bth_best_pend_read').days.includes('2027-01-20'),'still on it after the run ends ('+n+')');
    ['2027-01-25','2027-01-26','2027-01-27'].forEach(k=>{const day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,{off:true});});
    c.updateBests();assert.equal(c.load('bth_best_pend_read'),null);
    assert.ok(Number(c.load('bth_best_read'))<cr,'the NO on Jan 20 drops the kept run ('+n+'): best '+c.load('bth_best_read'));
  }
  // Reading settles the same way (the heavy Read run of 23).
  c=setup();const rr=c.updateBests().cur.read;
  ['2027-01-25','2027-01-26','2027-01-27'].forEach(k=>{const day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,{off:true});});
  go(c,'2027-02-01');assert.ok(c.updateBests().best.read>=rr,'Read best banks too');
});

// Round 22 (heavy C12, major): sales work read MONEY and jumped to #1, ahead of "Pay the accountant $250".
test('V284 heavy C12 selling is BTH work, not MONEY; sales numbers and payments still are',()=>{
  const c=app({},'2027-05-03T21:00:00-04:00');const imp=s=>c.parseQuickAdd(s).importance;
  for(const s of ['Thu: cohort 3 sales call block at 7','Black Friday sale goes live post','Black Friday sales check','sales calls','plan the holiday sale','close the sale with Mike','sales training'])
    assert.equal(imp(s),'normal',s);
  for(const s of ['review sales numbers Wed','pull the sales total','send the sales report','check revenue','Pay the accountant $250','refund Dre'])
    assert.equal(imp(s),'money',s);
});

// Round 23 (breaks C4, major): "launch day checklist" retyped with no day the night before moved off launch day.
test('V285 breaks C4 a retype with no day leaves a task dated ahead alone; a LATE one still moves to today',()=>{
  const c=app({bth_cockpit_migrated_v1:true},'2027-08-26T21:00:00-04:00');
  const one=re=>plain(c.hubLoad().tasks).filter(t=>re.test(t.title));
  c.el('qa-input').value='Sep 1: launch day checklist';assert.ok(c.quickAdd());
  assert.equal(one(/launch day checklist/i)[0].date,'2027-09-01');
  c.el('qa-input').value='Aug 28: film launch trailer';assert.ok(c.quickAdd());
  // Tue Aug 31, 23:50: the same line with no day, just to check it is there.
  c.clock('2027-08-31T23:50:00-04:00');c.autoRollover();
  c.qaPreview('launch day checklist');assert.equal(c.el('qa-preview').textContent,'Already on your list');
  c.el('qa-input').value='launch day checklist';assert.equal(c.quickAdd(),null);
  assert.equal(c.lastToast,'Already on your list');
  assert.equal(one(/launch day checklist/i).length,1,'no twin');
  assert.equal(one(/launch day checklist/i)[0].date,'2027-09-01','launch day is kept');
  // With a time and no day it lands on the first day that time is ahead (Sep 1, 9 AM): launch day is kept.
  c.el('qa-input').value='launch day checklist at 9am';c.quickAdd();assert.equal(one(/launch day checklist/i).length,1);
  assert.equal(one(/launch day checklist/i)[0].date,'2027-09-01');
  // A LATE task retyped with no day moves to today (unchanged).
  const today=c.ckToday();
  c.el('qa-input').value='film launch trailer';assert.ok(c.quickAdd());
  assert.equal(one(/film launch trailer/i).length,1);assert.equal(one(/film launch trailer/i)[0].date,today);
  // A new day typed still moves the task dated ahead (round 21 heavy C1, unchanged).
  c.el('qa-input').value='Sep 2: launch day checklist';assert.ok(c.quickAdd());
  assert.equal(one(/launch day checklist/i).length,2);assert.deepEqual(one(/launch day checklist/i).map(t=>t.date),['2027-09-01','2027-09-02']);
  // An earlier day typed moves it back too.
  c.el('qa-input').value='Sep 1: launch day checklist';assert.equal(c.quickAdd(),null);
  assert.equal(one(/launch day checklist/i).length,2);assert.equal(one(/launch day checklist/i)[0].date,'2027-09-01');
});

// Round 23 (breaks C2, major): "$60 new shoes for the gym" was MONEY on the BTH list for months.
test('V286 breaks C2 shoes and clothes with a price are personal; BTH work about shoes is not',()=>{
  const c=app(hub([]),'2026-12-28T21:00:00-05:00');
  const P=(title)=>c.ckPersonal({id:'x'+title,title,importance:c.parseQuickAdd(title).importance});
  assert.equal(c.parseQuickAdd('$60 new shoes for the gym').importance,'money');
  for(const s of ['$60 new shoes for the gym','buy running shoes $120','$90 basketball shoes','new sneakers $80','$45 clothes for the trip','$45 new clothes'])
    assert.equal(P(s),true,s);
  for(const s of ['film the new shoes video $40','$60 shoes for the camp giveaway','BTH shoes $60','pay the editor $250'])
    assert.equal(P(s),false,s);
});

// Round 23 (quick C1, major): Go/Enter on the MONEY boxes saved nothing; $216 of launch-week sales were lost.
test('V287 quick C1 Enter on the MONEY boxes saves the entry and the goal, like the buttons',()=>{
  const c=app({},'2027-07-29T21:00:00-04:00');
  const enter=(html,id)=>{const m=html.match(new RegExp('<input[^>]*id="'+id+'"[^>]*>'));assert.ok(m,id+' rendered');
    const h=m[0].match(/onkeydown="([^"]*)"/);assert.ok(h,id+' has an Enter handler');assert.match(m[0],/enterkeyhint="done"/);
    let stopped=0;c.event={key:'Enter',preventDefault(){stopped++;}};vm.runInContext(h[1],c);assert.equal(stopped,1,id+' Enter does not submit a page');
    c.event={key:'a',preventDefault(){}};const before=JSON.stringify(c.TW);vm.runInContext(h[1],c);assert.equal(JSON.stringify(c.TW),before,id+' other keys do nothing');};
  let html=c.twMoneyHtml();
  c.el('tw-money-goal').value='500';enter(html,'tw-money-goal');
  assert.equal(c.TW.moneyGoal,500);assert.equal(c.lastToast,'Money goal saved');
  html=c.twMoneyHtml();
  c.el('tw-amt').value='27';c.el('tw-note').value='first fall camp sale';enter(html,'tw-amt');
  const wk=()=>c.TW.weeks[c.twWeekKey(0)].money;
  assert.equal(wk().length,1);assert.equal(wk()[0].amt,27);assert.equal(wk()[0].note,'first fall camp sale');assert.equal(c.lastToast,'Logged $27');
  c.el('tw-amt').value='81';c.el('tw-note').value='camp';enter(c.twMoneyHtml(),'tw-note');
  assert.equal(wk().length,2);assert.equal(wk()[1].amt,81);
  // The other add boxes on This Week and Today's own-task box answer Enter too.
  for(const [id,fn] of [['tw-new-goal','twAddGoal'],['tw-new-min','twAddMin'],['tw-new-target','twAddMin'],['new-task','addOwnTask']]){
    const m=source.match(new RegExp('<input[^>]*id="'+id+'"[^>]*>'));assert.ok(m,id);
    const BS=String.fromCharCode(92),Q=String.fromCharCode(39);
    assert.ok(m[0].includes('onkeydown="if(event.key==='+BS+Q+'Enter'+BS+Q+'){event.preventDefault();'+fn+'();}"'),id);
  }
});

// Round 23 (quick C2, major): "BTH holds: Wed has no BTH answer yet" had no button, so a 28-day streak dropped to 1
// a week later with no warning. Each held day now asks under the Streaks line: YES / NO / DAY OFF.
test('V288 quick C2 a held BTH day asks YES / NO / DAY OFF and each answer lands on that day',()=>{
  const setup=()=>{const c=app({},'2027-05-14T21:00:00-04:00');
    for(let d=new c.Date('2027-02-01T12:00:00');c.dateKey(d)<'2027-05-15';d.setDate(d.getDate()+1)){const day=c.ensureOperatorDay(c.dateKey(d));day.submitted=true;c.setLog(day.id,FULL);}
    go(c,'2027-05-14');const before=c.bthStreak();go(c,'2027-05-15');c.activeLogKey=c.OPERATOR_STATE.activeDayId;c.toggleHabit('training');go(c,'2027-05-18');return {c,before};};
  const tap=(c,label)=>{const html=c.bthOpenHtml(c.updateBests());const m=html.match(new RegExp('<button[^>]*onclick="([^"]*)"[^>]*>'+label+'</button>'));assert.ok(m,label+' button');vm.runInContext(m[1],c);};
  let {c,before}=setup();
  assert.equal(c.bthStreak(),before,'Tue: the gym-only Sat holds BTH');
  let html=c.bthOpenHtml(c.updateBests());
  assert.match(html,/id="bth-ask-2027-05-15"/,'the held Sat asks');
  assert.match(html,/Did you do BTH work Sat[^?]*\?/);
  assert.match(text(html),/The streak holds while you answer\. Left unanswered, it counts as a BTH day off after Sat, May 22\./,'it says how long the hold lasts and what happens after');
  for(const b of ['YES','NO','DAY OFF'])assert.match(html,new RegExp('>'+b+'</button>'));
  assert.match(source,/'<\/div>'\+bthOpenHtml\(sb\)\+gymCutHtml\(\)/,'Today renders it under the Streaks line');
  tap(c,'YES');
  assert.equal(c.getLog('2027-05-15').habits.bthBlock,true,'YES ticks BTH on Sat');
  assert.equal(c.getLog('2027-05-15').gym,true,'his Training tick stays');
  assert.ok(c.bthStreak()>=before,'the run holds: '+c.bthStreak());
  assert.equal(c.bthOpenHtml(c.updateBests()),'','answered: the ask is gone');
  assert.match(c.lastToast,/BTH done/);
  ({c,before}=setup());tap(c,'NO');
  assert.equal(c.getLog('2027-05-15').habits.bthBlock,false,'NO is an answer');
  assert.equal(c.bthStreak(),0,'NO restarts BTH now, not a week later');
  assert.equal(plain(c.bthCutKey()).k,'2027-05-15','and the restart is named');
  assert.equal(c.bthOpenHtml(c.updateBests()),'');
  ({c,before}=setup());tap(c,'DAY OFF');
  assert.equal(c.getLog('2027-05-15').off,true,'DAY OFF marks Sat off');
  assert.ok(c.bthStreak()>=before,'an off day keeps the run: '+c.bthStreak());
  assert.equal(c.bthOpenHtml(c.updateBests()),'');
  assert.equal(c.bthAnswer('nope','yes'),false,'a bad day key does nothing');
  ({c,before}=setup());assert.notEqual(c.bthOpenHtml(c.updateBests()),'');assert.equal(c.bthOpenHtml({cur:{bth:0}}),'','no streak to hold: no ask');
  // A held day logged the old way (sleep only, no habit ticks yet): YES still counts it.
  ({c,before}=setup());c.setLog('2027-05-15',{sleep:'6'});assert.match(c.bthOpenHtml(c.updateBests()),/bth-ask-2027-05-15/,'the sleep-only Sat asks');
  tap(c,'YES');assert.equal(c.getLog('2027-05-15').sleep,'6','his sleep stays');assert.equal(c.bthWorkDay(c.getLog('2027-05-15'),'2027-05-15'),true,'YES makes Sat a BTH day');
  assert.ok(c.bthStreak()>=before,'the run holds: '+c.bthStreak());
});

// Round 23 (quick C3, major): a finished BTH task counted for the streak and "4 days BTH", but the day graded F with
// no BTH points and the habit read "1/2". BTH work done, BTH hours or a finished BTH task now count the same everywhere.
test('V289 quick C3 a finished BTH task gives the day its BTH points and ticks BTH work on the habits card',()=>{
  const K='2026-12-08',task=(id,doneAt)=>({id,title:'Cut the drill clip',status:'done',source:'app',doneAt,addedAt:doneAt,importance:'normal'});
  const LOG={habitsV:2,habits:{},gym:true,gymDay:true,postDay:false};
  const day=(tasks,log)=>{const c=app(hub(tasks),'2026-12-08T21:00:00-05:00');c.activeLogKey=c.OPERATOR_STATE.activeDayId;c.setLog(c.activeLogKey,JSON.parse(JSON.stringify(log)));return c;};
  let c=day([task('a','2026-12-08T20:00:00-05:00')],LOG);const lg=c.getLog(K);
  assert.equal(c.bthWorkDay(lg,K,c.hubDoneDayMap()),true,'the streak already counts it');
  assert.equal(c.scoreParts(lg,K).bth,30,'the grade now does too: BTH is the only habit due (Training scores in Gym)');
  assert.equal(c.scoreParts(lg,c.OPERATOR_STATE.activeDayId).bth,30,'by day id as well');
  const credited=c.scoreDay(lg,K);
  assert.equal(c.fullBthDay(lg,K),true);
  const card=c.habitsHtml(lg);
  assert.match(card,/HABITS · 2\/2/);
  assert.match(card,/aria-pressed="true"[^>]*>[^<]*<span[^>]*>✓<\/span>BTH work done \(BTH task finished\)/,'the card says why it is ticked');
  assert.equal(c.bthCountText(lg,K),'2/3');assert.match(c.bthDoneText(lg,K),/^BTH work done, Training$/);
  c=day([],LOG);
  assert.equal(c.scoreParts(c.getLog(K),K).bth,0,'no task: no Habits points (round 32 breaks C1: Training scores in Gym only)');
  assert.ok(c.scoreDay(c.getLog(K),K)<credited,'and a lower grade');
  assert.match(c.habitsHtml(c.getLog(K)),/HABITS · 1\/2/);assert.doesNotMatch(c.habitsHtml(c.getLog(K)),/task finished/);
  c=day([task('b','2026-12-07T20:00:00-05:00')],LOG);
  assert.equal(c.scoreParts(c.getLog(K),K).bth,0,'a task finished the day before is not this day');
  c=day([],{...LOG,bthHrs:'2'});
  assert.equal(c.scoreParts(c.getLog(K),K).bth,30,'BTH hours logged count');
  assert.match(c.habitsHtml(c.getLog(K)),/BTH work done \(BTH hours logged\)/);
  c=day([task('c','2026-12-08T20:00:00-05:00')],{...LOG,habits:{bthBlock:true}});
  assert.doesNotMatch(c.habitsHtml(c.getLog(K)),/\(BTH (task finished|hours logged)\)/,'his own tick needs no reason');
  assert.equal(c.bthCredit(c.getLog(K),null),'','no day: no task credit');
});

// Round 23 (nights C1, major): "text the crew happy new year at 12am" typed at 21:00 NYE was saved for Jan 1 00:00,
// but the toast said "On Thu, Dec 31 12:00 AM" and the late list "LATE · Thu, Dec 31": both read as the midnight gone.
test('V290 nights C1 an after-midnight personal time names its calendar day and the night it belongs to',()=>{
  const add=(txt,cut,at='2026-12-31T21:00:00-05:00')=>{const c=app(hub([]),at);c.cutoffTime=()=>cut;c.el('qa-input').value=txt;const t=c.quickAdd();return {c,t};};
  let {c,t}=add('text the crew happy new year at 12am','09:00');
  assert.equal(t.when.start,'2027-01-01T00:00:00-05:00','the instant was always right: the coming midnight');
  assert.equal(t.date,'2026-12-31','filed under Thursday night');
  assert.match(c.lastToast,/^On Fri, Jan 1 12:00 AM · Thu night\. Personal/);
  ({c,t}=add('text the crew happy new year at 12am','00:00'));
  assert.match(c.lastToast,/^On Fri, Jan 1 12:00 AM\. Personal/,'a midnight day end: Jan 1 is its own day, no night tag');
  ({c,t}=add('text mom at 7pm','09:00','2026-12-31T15:00:00-05:00'));
  assert.match(c.lastToast,/^On Thu, Dec 31 7:00 PM\. Personal/,'an evening time is unchanged');
  ({c,t}=add('text mom','09:00'));
  assert.match(c.lastToast,/^On Thu, Dec 31\. Personal/,'no time: the day alone');
  ({c,t}=add('text the crew happy new year at 12am','09:00'));
  c.clock('2027-01-02T21:00:00-05:00');c.autoRollover();
  const today=c.ckToday(),late=text(c.ckDayHtml(today,c.hubLoad().tasks).split('Personal, still open')[1]||'');
  assert.match(late,/LATE · Fri, Jan 1 · Thu night/,'the late list says which midnight it was');
  assert.doesNotMatch(late,/LATE · Thu, Dec 31/);
  ({c,t}=add('text mom','09:00'));
  c.clock('2027-01-02T21:00:00-05:00');c.autoRollover();
  assert.match(text(c.ckDayHtml(c.ckToday(),c.hubLoad().tasks)),/LATE · Thu, Dec 31/,'an untimed one keeps its day');
  assert.match(html,/\.toast-el\{[^}]*white-space:normal;[^}]*max-width:calc\(100vw - 32px\)/,'a long toast wraps on a phone instead of running off both edges');
});

// Round 23 (heavy C1, major): a sick day logged with real numbers (sleep 10, energy 3, no BTH) cut a 66-day streak.
// The warning said "mark the day Off" but the Off box sat further down the card. The one Off switch is now in the warning.
test('V291 heavy C1 the late streak warning carries the one Off switch and keeps the streak in one tap',()=>{
  const c=app(hub([]));c.setLog(c.OPERATOR_STATE.activeDayId,{...FULL,gymDay:true});
  go(c,'2026-11-17');c.setLog(c.OPERATOR_STATE.activeDayId,{...FULL,gymDay:true});
  go(c,'2026-11-19');c.setLog(c.OPERATOR_STATE.activeDayId,{...FULL,gymDay:true});
  c.setLog('2026-11-18',{gymDay:true});
  const before=c.streaksNow().bth,beforeRead=c.streaksNow().read;
  assert.equal(c.catchUpDay('2026-11-18'),true);
  c.el('late-streak-note').remove=()=>{};c.el('late-banner').insertAdjacentHTML=(w,h)=>{c.noteMarkup=h;};
  c.db('sleep','10');c.db('energy','3');c.flushFieldSaves();
  const sw=c.el('off-card').style.display;assert.ok(c.streaksNow().read<beforeRead,'logging sleep and energy cuts Read, as heavy saw');
  let page=c.originalToday();
  const note=page.split('id="late-streak-note"')[1].split('<div class="card')[0];
  assert.match(note,/<input type="checkbox" data-keep onchange="toggleOffDay\(\)"> Off \(sick \/ vacation \/ rest\): keeps the streaks/,'the switch is in the warning');
  assert.match(page,/<div class="card" id="off-card" style="display:none">/,'the card below hides');
  const shown=page.replace(/<div class="card" id="off-card" style="display:none">[\s\S]*?<\/div>/,'');
  assert.equal((shown.match(/onchange="toggleOffDay\(\)"/g)||[]).length,1,'one Off switch on screen, never two');
  assert.match(c.noteMarkup,/toggleOffDay/,'the live refresh after a save carries it too');assert.equal(sw,'none','and hides the card it replaces');
  c.renderToday=()=>{c.originalToday();};c.toggleOffDay();
  assert.equal(c.getLog('2026-11-18').off,true);
  page=c.originalToday();
  assert.doesNotMatch(page,/late-streak-note/);
  assert.match(page,/<div class="card" id="off-card"><label><input type="checkbox" data-keep checked onchange="toggleOffDay\(\)">/,'once Off, the card is back and ticked, so it can be undone');
  assert.equal(c.streaksNow().read,beforeRead,'the cut streak stands again');assert.equal(c.streaksNow().bth,before);
  c.noteMarkup='x';c.refreshLateStreakNote();
  assert.equal(c.noteMarkup,'','Off: no warning');assert.equal(c.el('off-card').style.display,'','the live refresh shows the card again');
});

// Lane U: logging numbers and finishing BTH work counts even without ever tapping a habit box.
test('V293 a finished BTH task earns habit credit without habitsV and preserves old six-box days',()=>{
  const K='2026-12-17',at=K+'T20:00:00-05:00',LOG={sleep:'8',energy:'7',water:'3'};
  const task={id:'u-done',title:'Cut the drill clip',status:'done',source:'app',doneAt:at,addedAt:at,importance:'normal'};
  const c=app(hub([task]),K+'T21:00:00-05:00'),empty=app(hub([]),K+'T21:00:00-05:00');
  c.setLog(c.activeLogKey,{...LOG});const log=c.getLog(K),points=c.scoreParts(log,K).bth;
  assert.equal(log.habitsV,undefined);assert.equal(log.habits,undefined);
  assert.ok(points>0,'a finished task earns BTH work credit');
  assert.equal(points,c.scoreParts({...log,habitsV:2},K).bth,'same credit as an explicitly versioned habits day');
  assert.ok(c.scoreDay(log,K)>empty.scoreDay(LOG,K),'finished work raises the grade');
  assert.equal(empty.scoreParts(LOG,K).bth,0,'numbers alone earn no BTH points');
  assert.equal(empty.scoreParts({...LOG,bthHrs:'2'},K).bth,points,'logged hours credit only the same BTH habit');
  assert.equal(c.bthCountText(log,K),'1/3','only the BTH work habit counts');
  assert.equal(c.bthDoneText(log,K),'BTH work done');
  assert.equal(c.fullBthDay(log,K),c.fullBthDay({...log,habitsV:2},K));
  assert.equal(c.fullBthDay({...log,gymDay:false,postDay:false},K),true,'only BTH is due on this rest/no-post day');
  assert.equal(c.scoreParts({...log,gymDay:true,postDay:true},K).bth,20,'a task does not credit Content: BTH 20 of 30, Content 10 (round 32 breaks C1)');
  let old={...LOG};
  for(let i=0;i<c.BTH_ITEMS.length;i++){
    old[c.BTH_ITEMS[i].key]=true;
    assert.equal(c.scoreParts(old,K).bth,(i+1)*5,'old boxes still earn five points each, even with a task');
    assert.equal(c.bthCountText(old,K),(i+1)+'/6');
    assert.equal(c.bthDoneText(old,K),Array.from(c.BTH_ITEMS).slice(0,i+1).map(it=>it.label).join(', '));
    assert.equal(c.fullBthDay(old,K),i===c.BTH_ITEMS.length-1);
  }
  assert.equal(c.scoreDay({},K),80,'a task alone grades like the BTH work habit on this rest/post day (BTH 20 of 30 Habits + Gym 20, round 32 breaks C1)');
  assert.equal(c.scoreDay({...log,off:true},K),null,'off days remain ungraded');
  const prior=app(hub([{...task,doneAt:'2026-12-16T20:00:00-05:00'}]),K+'T21:00:00-05:00');
  assert.equal(prior.scoreParts(LOG,K).bth,0,'work finished on another day gives no credit');
});

test('V295 round 24 quick C2 + breaks C2: the Gym restart card takes the answer itself (I TRAINED or DAY OFF) and reaches back 14 days',()=>{
  const SCHED=[{id:'wake',label:'Wake up',time:'07:00'},{id:'gym',label:'Gym',time:'17:00',days:[2,4,6]}],keys=()=>Array.from(c.gymCutKeys()).join(',');
  let c;
  const open=(day,train)=>{go(c,day);if(train)c.toggleHabit('training');c.toggleHabit('bthBlock');};
  // quick: gym Tue/Thu/Sat. He opens every two or three days and stops ticking Training after Tue Feb 23.
  const start=until=>{c=app({bth_cockpit_migrated_v1:true,bth_schedule:SCHED},'2027-02-16T19:00:00-05:00');
    for(const d of ['2027-02-16','2027-02-18','2027-02-20','2027-02-23'])open(d,true);
    for(const d of ['2027-02-26','2027-03-01','2027-03-03','2027-03-05','2027-03-08','2027-03-10','2027-03-12','2027-03-15','2027-03-17'])if(d<=until)open(d,false);};
  start('2027-03-08');assert.equal(c.gymStreak(),4);assert.equal(c.gymCutHtml(),'','Tue Mar 2 is still inside its six days');assert.equal(c.gymCutKey(),null);
  start('2027-03-10');
  assert.equal(c.gymStreak(),0);assert.equal(keys(),'2027-03-02');assert.equal(c.gymCutKey(),'2027-03-02');
  let h=c.gymCutHtml();
  assert.equal(text(h),'Gym restarted after Tue, Mar 2: a gym day with no session. Trained that day, or was it a day off? Either answer brings the streak back. I TRAINED DAY OFF','eight days back: named, with its date (the old card stopped at seven days and showed nothing)');
  assert.match(h,/id="gym-cut-yes" onclick="gymBackfill\('2027-03-02'\)"/);assert.match(h,/id="gym-cut-off" onclick="bthCutOff\('2027-03-02'\)"/);
  assert.doesNotMatch(h,/catchUpDay|gym-cut-log/,'no late log to fill in');assert.ok(c.originalToday().includes('id="gym-cut"'));
  const before=plain(c.streaksNow());
  assert.equal(c.gymBackfill('2027-03-04'),0,'a day the card does not name is refused');assert.equal(c.lastToast,'No gym day to count');assert.equal(c.getLog('2027-03-04').gymBack,undefined);
  assert.equal(c.gymBackfill('2027-03-02'),1);assert.equal(c.lastToast,'Tue, Mar 2: gym session counted');
  assert.equal(c.gymStreak(),5,'the four before it and the day itself');assert.equal(c.gymCutHtml(),'');assert.equal(c.gymCutKey(),null);
  const after=plain(c.streaksNow());assert.equal(after.bth,before.bth,'BTH untouched');assert.equal(after.read,before.read,'Read untouched');
  let lg=c.getLog('2027-03-02');assert.equal(lg.gymBack,true);assert.equal(lg.gym,undefined);
  assert.equal(c.hasLogData(lg),false,'the day stays not logged');assert.equal(c.scoreDay(lg,'2027-03-02'),null,'and ungraded');assert.ok(!c.findOperatorDay('2027-03-02'),'no day record is made');
  c.reviewOffset=-1;assert.match(text(c.renderWeekReview()),/Gym session counted · day not logged/);c.reviewOffset=0;
  assert.equal(c.bestDayOk('2027-03-02','gym'),true);
  // the counted session holds the blank gym days around it like a ticked one: Thu Mar 4 and Sat Mar 6 sit within six days
  for(const d of ['2027-03-12','2027-03-15','2027-03-17'])open(d,false);
  assert.equal(keys(),'2027-03-09','a week on only Tue Mar 9 is named');assert.equal(c.gymStreak(),0);
  assert.match(text(c.gymCutHtml()),/^Gym restarted after Tue, Mar 9: a gym day with no session\. /);
  assert.equal(c.gymBackfill(keys()),1);assert.equal(c.gymStreak(),6);

  // never answered: the whole run is named, oldest first, and followed past the 14 days back to the last session that counted
  start('2027-03-17');
  assert.equal(c.gymStreak(),0);assert.equal(keys(),'2027-03-02,2027-03-04,2027-03-06,2027-03-09');assert.equal(c.gymCutKey(),'2027-03-09','the newest, for the notes that name one day');
  h=c.gymCutHtml();
  assert.equal(text(h),'Gym restarted: 4 gym days with no session (Tue, Mar 2 to Tue, Mar 9). Trained on them, or were they days off? Either answer brings the streak back. I TRAINED ALL 4 4 DAYS OFF');
  assert.match(h,/id="gym-cut-yes" onclick="gymBackfill\('2027-03-02,2027-03-04,2027-03-06,2027-03-09'\)"/);assert.match(h,/id="gym-cut-off" onclick="bthCutOff\('2027-03-02,2027-03-04,2027-03-06,2027-03-09'\)"/);
  assert.equal(c.gymBackfill(keys()),4);assert.equal(c.lastToast,'4 gym sessions counted');assert.equal(c.gymStreak(),8);assert.equal(c.gymCutHtml(),'');
  start('2027-03-17');
  assert.equal(c.bthCutOff(keys()),4);assert.equal(c.lastToast,'4 off days saved');
  assert.equal(c.gymStreak(),4,'days off: the old streak is back, without counting them');assert.equal(c.gymCutHtml(),'');

  // a gym day he opened and logged, with no session (quick's May 25; breaks' sick Tuesday): same card, both answers work
  const logged=until=>{c=app({bth_cockpit_migrated_v1:true,bth_schedule:SCHED},'2027-02-16T19:00:00-05:00');
    for(const d of ['2027-02-16','2027-02-18','2027-02-20'])open(d,true);
    for(const d of ['2027-02-23','2027-02-24','2027-02-25','2027-02-26','2027-03-01'])if(d<=until)open(d,false);};
  logged('2027-02-26');
  assert.equal(c.gymStreak(),0);assert.equal(keys(),'2027-02-23');
  assert.equal(text(c.gymCutHtml()),'Gym restarted after Tue: a gym day with no session logged. Trained that day, or was it a day off? Either answer brings the streak back. I TRAINED DAY OFF','three days back: the weekday is enough');
  assert.equal(c.gymBackfill('2027-02-23'),1);assert.equal(c.lastToast,'Tue: gym session counted');
  lg=c.getLog('2027-02-23');assert.equal(lg.gym,true,'a logged day gets its real gym tick');assert.equal(lg.gymBack,undefined);assert.equal(c.scoreParts(lg,'2027-02-23').gym,20);
  assert.equal(c.gymStreak(),4);assert.equal(c.gymCutHtml(),'');
  logged('2027-02-26');assert.equal(c.bthCutOff('2027-02-23'),1);assert.equal(c.getLog('2027-02-23').off,true);assert.equal(c.gymStreak(),3,'the sick day is off: the three before it are back');assert.equal(c.gymCutHtml(),'');
  logged('2027-03-01');
  assert.equal(keys(),'2027-02-23,2027-02-25');
  assert.equal(text(c.gymCutHtml()),'Gym restarted: 2 gym days with no session (Tue to Thu). Trained on them, or were they days off? Either answer brings the streak back. I TRAINED BOTH BOTH DAYS OFF');
  assert.equal(c.gymBackfill('2027-02-25,2027-02-21,2027-03-01'),1,'only named days count');assert.equal(c.getLog('2027-02-21').gymBack,undefined);assert.equal(c.getLog('2027-03-01').gym,undefined);
  assert.equal(keys(),'','Tue sits two days from Thu\'s session: it reads as moved, as it would had he ticked Thu that night');assert.equal(c.gymStreak(),4);
});

// Round 24 (breaks C1, major): he ticked BTH work in the evening, opened the app after midnight (same operator day)
// and tapped it again to be sure. The tap took the tick off without a word, and a 51-day run went with it. The
// restart line then offered only MARK SAT OFF, which was not true.
test('V296 breaks C1 an untick is never silent: a ticked habit takes two taps, names its day, and the restart card takes "I did the work"',()=>{
  const c=app({bth_cockpit_migrated_v1:true,bth_schedule:[{id:'wake',label:'Wake up',time:'07:00'},{id:'read',label:'Reading',time:'21:00'}]},'2027-02-01T21:00:00-05:00');
  for(let d=new c.Date('2027-02-01T12:00:00');c.dateKey(d)<'2027-03-13';d.setDate(d.getDate()+1)){const day=c.ensureOperatorDay(c.dateKey(d));day.submitted=true;c.setLog(day.id,FULL);}
  go(c,'2027-03-13');const id=c.OPERATOR_STATE.activeDayId,log=()=>c.getLog(id),before=c.bthStreak();
  assert.equal(before,40,'Sat Mar 13: forty days behind him');
  c.toggleField('reading');c.toggleField('gym');assert.equal(log().reading,true);assert.equal(log().gym,true);
  // a tick, and a slip put right inside a minute: one tap each, no toast
  c.lastToast='';assert.equal(c.toggleHabit('bthBlock'),true);assert.equal(log().habits.bthBlock,true);
  c.clock('2027-03-13T21:00:20-05:00');assert.equal(c.toggleHabit('bthBlock'),true,'a tick made a moment ago comes off in one tap');assert.equal(log().habits.bthBlock,false);assert.equal(c.lastToast,'');
  assert.equal(c.toggleHabit('bthBlock'),true);assert.equal(log().habits.bthBlock,true);assert.equal(c.bthStreak(),before+1);
  // 03:10 the same night: still Saturday's operator day
  c.clock('2027-03-14T03:10:00-04:00');c.lastToast='';
  assert.equal(c.toggleHabit('bthBlock'),false,'hours later the first tap only tells him');
  assert.equal(log().habits.bthBlock,true,'the tick stays');assert.equal(c.lastToast,'BTH work done is ticked for Sat. Tap again to untick.');
  c.clock('2027-03-14T03:10:07-04:00');c.lastToast='';
  assert.equal(c.toggleHabit('bthBlock'),false,'a tap seven seconds later starts over');assert.equal(log().habits.bthBlock,true);assert.equal(c.lastToast,'BTH work done is ticked for Sat. Tap again to untick.');
  // the first tap on one habit does not arm another
  c.toggleField('reading');assert.equal(log().reading,true,'Reading was ticked all evening: its first tap only tells');assert.equal(c.lastToast,'Reading is ticked for Sat. Tap again to untick.');
  c.lastToast='';assert.equal(c.toggleHabit('bthBlock'),false,'BTH is not armed by a tap on Reading');assert.equal(log().habits.bthBlock,true);
  c.toggleField('reading');assert.equal(log().reading,true,'and Reading is not armed any more either');
  c.clock('2027-03-14T03:10:10-04:00');c.toggleField('reading');assert.equal(log().reading,false,'second tap inside six seconds: off');assert.equal(c.lastToast,'Reading unticked for Sat');
  c.toggleField('reading');assert.equal(log().reading,true,'ticking is always one tap');
  // Training on the habits row and the gym row are one tick
  c.clock('2027-03-14T03:20:00-04:00');c.lastToast='';
  assert.equal(c.toggleHabit('training'),false);assert.equal(log().gym,true);assert.equal(c.lastToast,'Training is ticked for Sat. Tap again to untick.');
  c.toggleField('gym');assert.equal(log().gym,false,'the gym row finishes what the habits row started');assert.equal(c.lastToast,'Training unticked for Sat');
  c.toggleField('gym');assert.equal(log().gym,true);c.clock('2027-03-14T03:20:30-04:00');assert.equal(c.toggleHabit('training'),true,'ticked on one row, taken off on the other inside the minute');assert.equal(log().gym,false);
  // a plain flag is not a habit: no guard
  c.toggleField('working');assert.equal(log().working,true);c.clock('2027-03-14T03:30:00-04:00');c.lastToast='';c.toggleField('working');assert.equal(log().working,false);assert.equal(c.lastToast,'');
  // he does take BTH off, on purpose: two taps
  c.lastToast='';assert.equal(c.toggleHabit('bthBlock'),false);c.clock('2027-03-14T03:30:03-04:00');
  assert.equal(c.toggleHabit('bthBlock'),true,'the second tap takes it off');assert.equal(log().habits.bthBlock,false);assert.equal(c.lastToast,'BTH work done unticked for Sat');
  // the days after: the restart is named, and "I did the work" is an answer
  for(const k of ['2027-03-14','2027-03-15','2027-03-16']){go(c,k);c.setLog(c.OPERATOR_STATE.activeDayId,FULL);}
  go(c,'2027-03-17');
  assert.equal(c.bthStreak(),3,'Wed: Sat reads as no BTH work');
  const cut=plain(c.bthCutKey());assert.equal(cut.k,'2027-03-13');assert.equal(cut.n,before);
  const h=c.bthCutHtml();
  assert.equal(text(h),'BTH restarted after Sat: logged with no BTH work, after a 40-day run. Did BTH work that day, or was it a day off? Either answer brings the streak back. I DID BTH WORK DAY OFF');
  assert.match(h,/id="bth-cut-yes" onclick="bthAnswer\('2027-03-13','yes'\)">I DID BTH WORK</);assert.match(h,/id="bth-cut-off" onclick="bthCutOff\('2027-03-13'\)">DAY OFF</);
  c.lastToast='';assert.equal(c.bthAnswer('2027-03-13','yes'),true);
  assert.equal(c.bthStreak(),before+4,'the run is back, Saturday counted');assert.equal(c.bthCutKey(),null);assert.equal(c.bthCutHtml(),'');assert.match(c.lastToast,/Mar 13: BTH done$/);
  // a habit ticked in an earlier visit has no fresh tick on record: two taps from the first
  const c2=app({},'2027-03-13T21:00:00-05:00');go(c2,'2027-03-13');c2.setLog(c2.OPERATOR_STATE.activeDayId,plain(REST));c2.lastToast='';
  assert.equal(c2.toggleHabit('bthBlock'),false);assert.equal(c2.getLog(c2.OPERATOR_STATE.activeDayId).habits.bthBlock,true);assert.match(c2.lastToast,/^BTH work done is ticked for Sat\./);
});

// Round 24 (nights C2, major): Sunday is his rest night. Logged with sleep and energy only and the BTH question left
// alone, it ended the streak every week or two (22 -> 4), while a Sunday he never opened was kept as his usual skip.
test('V297 nights C2 one logged day a week with no BTH answer, between two days of BTH work, is kept as a rest day',()=>{
  const NIGHT={sleep:'8',energy:'5'};
  const build=(until,days)=>{const c=app({},'2027-02-01T21:00:00-05:00');
    for(let d=new c.Date('2027-02-01T12:00:00');c.dateKey(d)<until;d.setDate(d.getDate()+1)){const k=c.dateKey(d),day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,plain(k in days?days[k]:FULL));}
    go(c,until);return c;};
  const rest=(c,k)=>c.bthRest(k,c.hubDoneDayMap());
  const n0=build('2027-05-12',{}).bthStreak();assert.equal(n0,100,'Wed May 12: a hundred days, every one worked');
  // one rest Sunday, its question long lapsed
  let c=build('2027-05-12',{'2027-05-02':NIGHT});
  assert.equal(rest(c,'2027-05-02'),true);
  assert.equal(c.bthStreak(),n0-1,'Sun May 2 holds the streak and does not add to it');
  assert.equal(c.bthCutKey(),null,'nothing restarted, nothing named');assert.equal(c.bthCutHtml(),'');
  assert.equal(c.streakFirm(()=>c.bthStreak()),n0-1);
  // his year: every Sunday a rest night
  const SUN={};for(let d=new Date('2027-02-07T12:00:00Z');d<new Date('2027-05-12T00:00:00Z');d.setUTCDate(d.getUTCDate()+7))SUN[d.toISOString().slice(0,10)]=NIGHT;
  assert.equal(Object.keys(SUN).length,14);
  c=build('2027-05-12',SUN);assert.equal(c.bthStreak(),n0-14,'fourteen rest Sundays, one unbroken run');assert.equal(c.bthCutKey(),null);
  // inside its seven days the question still shows, and says what leaving it does
  c=build('2027-05-05',{'2027-05-02':NIGHT});
  assert.equal(c.bthStreak(),n0-8);assert.equal(c.streakFirm(()=>c.bthStreak()),n0-8,'left alone it holds, so the firm read is the same');
  let h=c.bthOpenHtml(c.updateBests());
  assert.equal(text(h),'Did you do BTH work Sun, May 2? It was logged with no BTH answer. Left unanswered, it is kept as a rest day: the streak holds, one such day a week. YES NO DAY OFF');
  assert.equal(c.bthAnswer('2027-05-02','yes'),true);assert.equal(c.bthStreak(),n0-7,'YES makes it a BTH day');
  c=build('2027-05-05',{'2027-05-02':NIGHT});c.bthAnswer('2027-05-02','no');assert.equal(c.bthStreak(),2,'NO is a miss: Mon and Tue are all that stand');assert.equal(rest(c,'2027-05-02'),false);
  // a second one inside the week is not a rest day
  c=build('2027-05-06',{'2027-05-02':NIGHT,'2027-05-04':NIGHT});
  assert.equal(rest(c,'2027-05-02'),true);assert.equal(rest(c,'2027-05-04'),false,'Tue has Sun inside its six days');
  h=c.bthOpenHtml(c.updateBests());assert.match(text(h),/Did you do BTH work Tue, May 4\? It was logged with no BTH answer\. The streak holds while you answer\. Left unanswered, it counts as a BTH day off after Tue, May 11\. YES NO DAY OFF$/);
  assert.match(text(h),/^Did you do BTH work Sun, May 2\? It was logged with no BTH answer\. Left unanswered, it is kept as a rest day/);
  c=build('2027-05-15',{'2027-05-02':NIGHT,'2027-05-05':NIGHT});
  assert.equal(c.bthStreak(),n0-8+9,'Sat May 15 (round 29 nights C1): Wed May 5 lapsed as a BTH day off; May 6 to 14 add to the run');
  assert.equal(c.bthCutKey(),null,'nothing restarted');
  c=build('2027-05-10',{'2027-05-02':NIGHT,'2027-05-05':NIGHT});c.bthAnswer('2027-05-05','no');assert.equal(c.bthStreak(),4,'his NO inside the week makes it a miss: May 6 to 9 stand');
  let cut=plain(c.bthCutKey());assert.equal(cut&&cut.k,'2027-05-05');assert.equal(cut.n,n0-8,'the run behind it (Feb 1 to May 4) runs through the rest Sunday, which adds nothing');
  c=build('2027-05-21',{'2027-05-02':NIGHT,'2027-05-08':NIGHT});
  assert.equal(rest(c,'2027-05-08'),false,'six days apart is still inside the week: Sat May 8 is not a rest day');
  assert.equal(c.bthStreak(),n0+9-2,'round 29 nights C1: unanswered past its week, it is a BTH day off');
  c.bthAnswer('2027-05-08','no');assert.equal(c.bthStreak(),12,'his NO makes it a miss');
  c=build('2027-05-21',{'2027-05-02':NIGHT,'2027-05-09':NIGHT});
  assert.equal(c.bthStreak(),n0+9-2,'seven days apart: both are rest days');
  // two in a row are not rest days
  c=build('2027-05-12',{'2027-05-01':NIGHT,'2027-05-02':NIGHT});
  assert.equal(rest(c,'2027-05-01'),false,'Sat: the day after it was not a BTH day');assert.equal(rest(c,'2027-05-02'),false);
  assert.equal(c.bthStreak(),n0-2,'round 29 nights C1: unanswered past their week, both are BTH days off');
  c.bthAnswer('2027-05-02','no');assert.equal(c.bthStreak(),9,'a NO on Sun is a miss: May 3 to 11');
  // the days on each side must be BTH work; a day off between does not count against it
  c=build('2027-05-12',{'2027-05-02':NIGHT,'2027-05-03':{...FULL,habits:{bthBlock:false}}});assert.equal(rest(c,'2027-05-02'),false,'Mon was a NO');
  c=build('2027-05-12',{'2027-05-02':NIGHT,'2027-05-01':{...FULL,habits:{bthBlock:false}}});assert.equal(rest(c,'2027-05-02'),false,'Sat was a NO');
  c=build('2027-05-12',{'2027-05-02':NIGHT,'2027-05-03':{off:true},'2027-05-01':{off:true}});assert.equal(rest(c,'2027-05-02'),true,'days off on both sides are stepped over');
  assert.equal(c.bthStreak(),n0-3);
  // not a rest day: off, worked, answered, or never logged
  c=build('2027-05-12',{'2027-05-02':{}});assert.equal(rest(c,'2027-05-02'),false,'a day never logged is not this rule');
  assert.equal(rest(c,'2027-05-03'),false,'a BTH day is not a rest day');
  c=build('2027-05-12',{'2027-05-02':{...NIGHT,bthHrs:'0'}});assert.equal(rest(c,'2027-05-02'),false,'0 BTH hours typed is an answer');assert.equal(c.bthStreak(),9);
});

// Round 25 (breaks C1, major): on Sunday the review of a week with Saturday's gym day blank said "If Sat stays without
// a gym session: B. Train by Fri or LOG IT if you did." The Friday meant was the next one (a blank gym day holds six
// days), but it read as the Friday just gone, and the points line under it said "Gym —/20 (no gym days)".
test('V298 breaks C1 the open gym day line carries a dated deadline and the points line names the open day',()=>{
  const c=app({},'2027-05-18T21:00:00-04:00'),DAY={...REST,sleep:'7',energy:'6'};
  for(let d=new c.Date('2027-02-01T12:00:00');c.dateKey(d)<'2027-05-18';d.setDate(d.getDate()+1)){const k=c.dateKey(d),day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,[1,3,5].includes(d.getDay())?{}:plain(DAY));}
  go(c,'2027-05-18');c.setLog(c.OPERATOR_STATE.activeDayId,plain(DAY));
  const keys=c.weekKeys(-1),one=c.scoreDay(c.getLog(keys[1]),keys[1]),later=Math.round((4*one+3*(one-20))/7);
  assert.equal(keys[0],'2027-05-10');assert.equal(keys[6],'2027-05-16');
  // Tue May 18, looking back at May 10 to 16: Mon has shut, Wed and Fri are still open. Wed's seven days end Wed May 19.
  c.reviewOffset=-1;let h=c.renderWeekReview(),w=text(h);
  assert.equal(grade(h).avg,Math.round((4*one+(one-20))/5),'Mon counts as a missed session, Wed and Fri not yet');
  assert.ok(w.includes("Wed and Fri's gym sessions are still open: train by Wed, May 19, or LOG IT if you did. If they stay blank, this week drops to "+c.scoreToGrade(later)+' · '+later+'/100.'),w.slice(0,400));
  assert.doesNotMatch(w,/stays without a gym session|Train by \w+ or/,'the old undated line is gone');
  assert.match(w,/· 1 gym day with no session/);
  assert.match(w,/Gym 0\/20 on gym days \(0 of 1 trained, Wed and Fri still open\)/,'the points line names the open days, and counts the gym day that has shut (round 27 heavy C6)');
  assert.doesNotMatch(w,/no gym days/);
  assert.match(w,/Wed Gym day, no session yet · counts as a missed session unless you train by Wed, May 19/,'the day row carries the date too');
  assert.match(w,/Fri Gym day, no session yet · counts as a missed session unless you train by Fri, May 21/);
  // Thu May 20: Wed has shut, Fri is the one open day and its deadline is Fri May 21
  go(c,'2027-05-20');c.reviewOffset=-1;h=c.renderWeekReview();w=text(h);
  assert.match(w,/Fri's gym session is still open: train by Fri, May 21, or LOG IT if you did\. If it stays blank, this week drops to /);
  assert.match(w,/Gym 0\/20 on gym days \(0 of 2 trained, Fri still open\)/);
  assert.match(w,/· 2 gym days with no session/);
  // he trains that day: Fri is covered, so nothing is open and nothing is promised
  c.setLog(c.OPERATOR_STATE.activeDayId,{...plain(DAY),gym:true});h=c.renderWeekReview();w=text(h);
  assert.doesNotMatch(w,/still open|no session yet/,'a session inside the seven days closes it');
  // a logged gym day in the same week shows beside the open one
  const c2=app({},'2027-05-18T21:00:00-04:00');
  for(let d=new c2.Date('2027-02-01T12:00:00');c2.dateKey(d)<'2027-05-18';d.setDate(d.getDate()+1)){const k=c2.dateKey(d),day=c2.ensureOperatorDay(k);day.submitted=true;c2.setLog(day.id,[1,3,5].includes(d.getDay())?(k==='2027-05-10'?{...plain(DAY),gymDay:true}:{}):plain(DAY));}
  go(c2,'2027-05-18');c2.setLog(c2.OPERATOR_STATE.activeDayId,plain(DAY));c2.reviewOffset=-1;w=text(c2.renderWeekReview());
  assert.match(w,/on gym days \(0 of 1 trained, Wed and Fri still open\)/,w.slice(0,500));
});

// nights C1 (round 25, major): he changed "My day ends at", pressed Tab and typed the next routine time. The day end
// saved on blur and redrew all of Today, so the field he had moved to was gone and the time he typed was lost.
test('V299 nights C1 a day end changed on the way to the next routine field keeps the routine card he is in',()=>{
  const seed={bth_schedule:[{id:'wake',label:'Wake up',time:'15:00'},{id:'gym',label:'Gym',time:'16:00'}]};
  // The page: the card he is in, and the fresh card a redraw of Today puts in its place.
  const page=c=>{
    const card=c.el('sched-card'),next={},p={draws:0,swaps:[],cardDraws:0,card,next,outside:{}};card.contains=x=>x===next;
    const parent={replaceChild:(a,b)=>{p.swaps.push([a,b]);c.document.getElementById=id=>id==='sched-card'?a:c.el(id);}};
    c.renderToday=()=>{p.draws++;const fresh={parentNode:parent};p.fresh=fresh;c.document.getElementById=id=>id==='sched-card'?fresh:c.el(id);};
    c.schedRerender=()=>{p.cardDraws++;};return p;
  };
  const c=app(seed,'2026-12-02T18:40:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;
  assert.match(c.renderScheduleHtml(),/My day ends at <input[^>]*onblur="cutoffBlur\(this,event\)"/,'the day end saves through the blur that knows where focus went');
  const p=page(c),day=c.OPERATOR_STATE.activeDayId;
  // Tab to the next field in the card: the day end saves, Today is redrawn around the card, and his card stays.
  let box={value:'08:00'};c.cutoffBlur(box,{relatedTarget:p.next});
  assert.equal(c.cutoffTime(),'08:00','the day end saved');assert.equal(p.draws,1,'Today is redrawn once');
  assert.equal(p.swaps.length,1,'the card he is in goes back in place of the fresh one');assert.equal(p.swaps[0][0],p.card);assert.equal(p.swaps[0][1],p.fresh);
  assert.equal(p.card.style.animation,'none','the kept card does not fade in again while he types');
  assert.equal(c.OPERATOR_STATE.activeDayId,day);
  // The time he types next lands and saves; leaving the card then draws the card fresh.
  const gym={value:'16:00',getAttribute:k=>k==='data-sidx'?'1':null};c.schedTimeFocus(gym);
  assert.equal(c.updateSchedTime(1,'16:30',gym),true);gym.value='16:30';assert.equal(c.schedTimeBlur(gym,{relatedTarget:p.outside}),true);
  assert.equal(c.getSchedule()[1].time,'16:30','the next time he typed stuck');assert.equal(p.cardDraws,1,'the held card is drawn fresh when he leaves it');
  // A bedtime is still corrected, and the box he left shows the time that was saved.
  box={value:'23:00'};c.lastToast='';c.cutoffBlur(box,{relatedTarget:p.next});
  assert.equal(c.cutoffTime(),'12:00');assert.equal(box.value,'12:00','the box shows the saved time, not the typed one');assert.match(c.lastToast,/ends at 12:00/);assert.equal(p.swaps.length,2);
  // The same time again changes nothing and draws nothing.
  c.cutoffBlur({value:'12:00'},{relatedTarget:p.next});assert.equal(p.draws,2);assert.equal(p.swaps.length,2);
  // A second bedtime corrects to the day end he already has: nothing to save, but the box is put right and his card stays.
  box={value:'22:30'};c.cutoffBlur(box,{relatedTarget:p.next});assert.equal(box.value,'12:00');assert.equal(p.draws,3);assert.equal(p.swaps.length,3,'the card is kept through a corrected bedtime too');
  // He leaves the card without changing a time: the kept card is still drawn fresh.
  const wake={value:c.getSchedule()[0].time,getAttribute:k=>k==='data-sidx'?'0':null};c.schedTimeFocus(wake);c.schedTimeBlur(wake,{relatedTarget:p.outside});
  assert.equal(p.cardDraws,2,'a kept card is drawn fresh when he leaves it, changed or not');
  // A day end set by a button (END MY DAY AT) after a held one redraws everything: the hold ends with the save it was for.
  c.setOpCutoff('11:00');assert.equal(c.cutoffTime(),'11:00');assert.equal(p.draws,4);assert.equal(p.swaps.length,3,'the hold does not outlive its save');
  // Leaving the card (a tap outside, Enter) redraws the whole screen as before.
  c.cutoffBlur({value:'09:00'},{relatedTarget:p.outside});assert.equal(c.cutoffTime(),'09:00');assert.equal(p.draws,5);assert.equal(p.swaps.length,3,'nothing held when he has left the card');
  c.cutoffBlur({value:'09:30'},{relatedTarget:null});assert.equal(p.draws,6);assert.equal(p.swaps.length,3);
  c.cutoffBlur({value:'10:00'});assert.equal(c.cutoffTime(),'10:00');assert.equal(p.swaps.length,3);
  // 05:00 the next morning, day end 06:00, so Wednesday is still open. A 04:00 day end would close it: he is asked.
  const d=app(seed,'2026-12-02T18:40:00-05:00');d.autoRollover();d.activeLogKey=d.OPERATOR_STATE.activeDayId;const q=page(d),open=d.OPERATOR_STATE.activeDayId;
  d.clock('2026-12-03T05:00:00-05:00');let asked=0;d.confirm=()=>{asked++;return false;};
  box={value:'04:00'};d.cutoffBlur(box,{relatedTarget:q.next});
  assert.equal(asked,1);assert.equal(d.cutoffTime(),'06:00','No keeps the old day end');assert.equal(box.value,'06:00','and puts it back in the box');
  assert.equal(q.swaps.length,1,'his card stays for the field he moved to');assert.equal(d.OPERATOR_STATE.activeDayId,open);
  // Yes closes the day: that is a new day on screen, so the whole of Today is drawn fresh and nothing is held.
  d.confirm=()=>true;box={value:'04:00'};d.cutoffBlur(box,{relatedTarget:q.next});
  assert.equal(d.cutoffTime(),'04:00');assert.notEqual(d.OPERATOR_STATE.activeDayId,open,'the day closed');assert.equal(q.swaps.length,1,'a new day is never shown inside the old card');
});

// Round 25 heavy C1 (major): "Order the banner" sat at 3:00 PM in the BTH block. "call the editor at 3pm" was then put at
// 3:30 PM and the only message was "In BTH block · Wed, Dec 2 3:30 PM". A time he typed is exact: taken means he is told.
test('V300 a typed time that is taken is not slid to the next gap in silence (round 25 heavy C1)',()=>{
  const c=app();c.clock('2026-12-02T12:00:00-05:00');const ms=s=>Date.parse(s),now=ms('2026-12-02T12:00:00-05:00');
  const cal=[{id:'pm',title:'BTH Afternoon',start:'2026-12-02T14:30:00-05:00',end:'2026-12-02T17:30:00-05:00'},{id:'thu',title:'BTH Morning',start:'2026-12-03T09:00:00-05:00',end:'2026-12-03T10:00:00-05:00'}];
  const banner={id:'b1',title:'Order the banner',status:'open',date:'2026-12-02',estimateMin:30,when:{start:'2026-12-02T15:00:00-05:00',end:'2026-12-02T15:30:00-05:00'}};
  const plan=(req,tasks,at)=>plain(c.planPlacement({id:'x',date:'2026-12-02',estimateMin:30,...req},cal,tasks||[banner],at||now));
  let r=plan({time:'15:00'});
  assert.equal(r.ok,false,'3:00 is taken: the call is not placed somewhere else');assert.equal(r.reason,'slot_taken');assert.equal(ms(r.at),ms('2026-12-02T15:00:00-05:00'));
  assert.equal(r.suggestion.block.id,'pm');assert.equal(ms(r.suggestion.start),ms('2026-12-02T15:30:00-05:00'),'the next gap is offered, not taken');
  // A free time is placed exactly where he said, right up against the task before or after it.
  r=plan({time:'16:00'});assert.equal(r.ok,true);assert.equal(ms(r.start),ms('2026-12-02T16:00:00-05:00'));
  r=plan({time:'14:30'});assert.equal(r.ok,true);assert.equal(ms(r.start),ms('2026-12-02T14:30:00-05:00'));
  r=plan({time:'15:30'});assert.equal(r.ok,true);assert.equal(ms(r.start),ms('2026-12-02T15:30:00-05:00'));
  // A time that would run into the next task is taken too (2:45 for 30 minutes hits the 3:00 one).
  r=plan({time:'14:45'});assert.equal(r.ok,false);assert.equal(r.reason,'slot_taken');assert.equal(ms(r.suggestion.start),ms('2026-12-02T15:30:00-05:00'));
  r=plan({time:'14:45',estimateMin:15});assert.equal(r.ok,true,'15 minutes fits before it');assert.equal(ms(r.start),ms('2026-12-02T14:45:00-05:00'));
  // His own task does not block itself; a done task blocks nothing.
  r=plan({id:'b1',time:'15:00'});assert.equal(r.ok,true);assert.equal(ms(r.start),ms('2026-12-02T15:00:00-05:00'));
  r=plan({time:'15:00'},[{...banner,status:'done'}]);assert.equal(r.ok,true);assert.equal(ms(r.start),ms('2026-12-02T15:00:00-05:00'));
  // A time between five-minute marks still rounds up, and a time already past today starts now: neither is 'taken'.
  r=plan({time:'16:02'});assert.equal(r.ok,true);assert.equal(ms(r.start),ms('2026-12-02T16:05:00-05:00'));
  r=plan({time:'16:00'},[banner],ms('2026-12-02T16:10:00-05:00'));assert.equal(r.ok,true);assert.equal(ms(r.start),ms('2026-12-02T16:10:00-05:00'));
  // No room from his time to the end of the block is still block_full, and outside any block still no_block.
  const wall={id:'w',title:'Edit the reel',status:'open',date:'2026-12-02',when:{start:'2026-12-02T15:00:00-05:00',end:'2026-12-02T17:30:00-05:00'}};
  r=plan({time:'15:00'},[wall]);assert.equal(r.ok,false);assert.equal(r.reason,'block_full');assert.equal(r.suggestion.block.id,'pm');assert.equal(ms(r.suggestion.start),ms('2026-12-02T14:30:00-05:00'));
  r=plan({time:'13:00'});assert.equal(r.ok,false);assert.equal(r.reason,'no_block');
  // With no typed time the next gap is still taken without a question.
  r=plan({},[{...banner,when:{start:'2026-12-02T14:30:00-05:00',end:'2026-12-02T15:00:00-05:00'}},banner]);assert.equal(r.ok,true);assert.equal(ms(r.start),ms('2026-12-02T15:30:00-05:00'));
  r=plan({blockHint:'afternoon'});assert.equal(r.ok,true);assert.equal(ms(r.start),ms('2026-12-02T14:30:00-05:00'));
  // What he is told: his time is kept, the time is taken, and where the next gap is. No sheet that would move it.
  const call={id:'t1',title:'Call the editor',status:'open',date:'2026-12-02',estimateMin:30,when:{start:'2026-12-02T15:00:00-05:00',end:'2026-12-02T15:30:00-05:00'},addedAt:'2026-12-02T12:00:00-05:00',fieldsAt:{}};
  const d=app(hub([call]));d.clock('2026-12-02T12:00:00-05:00');
  d.placeNoRoom('t1',{reason:'slot_taken',date:'2026-12-02',suggestion:{blockId:'pm',blockTitle:'BTH Afternoon',date:'2026-12-02',start:'2026-12-02T15:30:00-05:00'}},{date:'2026-12-02',time:'15:00'});
  assert.equal(d.lastToast,'Kept at Wed, Dec 2 3:00 PM on your list. That time is taken in the block. Next free: 3:30 PM.');assert.equal(String(d.placeSheetHtml()),'','no button that would move a time he typed');
  d.placeNoRoom('t1',{reason:'slot_taken',date:'2026-12-02',suggestion:{blockId:'thu',blockTitle:'BTH Morning',date:'2026-12-03',start:'2026-12-03T09:00:00-05:00'}},{date:'2026-12-02',time:'15:00'});
  assert.equal(d.lastToast,'Kept at Wed, Dec 2 3:00 PM on your list. That time is taken in the block. Next free: Thu, Dec 3 9:00 AM.');
  d.placeNoRoom('t1',{reason:'slot_taken',date:'2026-12-02',suggestion:null},{date:'2026-12-02',time:'15:00'});
  assert.equal(d.lastToast,'Kept at Wed, Dec 2 3:00 PM on your list. That time is taken in the block.');
  d.placeNoRoom('t1',{reason:'no_block',date:'2026-12-02',suggestion:{blockId:'thu',blockTitle:'BTH Morning',date:'2026-12-03',start:'2026-12-03T09:00:00-05:00'}},{date:'2026-12-02',time:'15:00'});
  assert.equal(d.lastToast,'Kept at Wed, Dec 2 3:00 PM on your list. No BTH block covers that time.','a time outside every block names no gap');
});

test('V301 the first screen never skips a day: Monday shows Wednesday before Thursday to Sunday (round 25 heavy C2)',()=>{
  const mk=(id,date,addedAt,extra={})=>({id,title:id,status:'open',source:'app',date,estimateMin:30,addedAt,fieldsAt:{},steps:[],...extra});
  const OLD='2026-12-02T12:00:00-05:00',sun=i=>'2026-12-06T22:'+String(10+i).padStart(2,'0')+':00-05:00',MON='2026-12-07T10:00:00-05:00';
  const week=(nMon,nTue)=>{const a=[];let i=0;
    for(let k=0;k<nMon;k++)a.push(mk('m'+k,'2026-12-07',OLD));for(let k=0;k<nTue;k++)a.push(mk('t'+k,'2026-12-08',OLD));for(let k=0;k<4;k++)a.push(mk('w'+k,'2026-12-09',OLD));
    for(let k=0;k<3;k++)a.push(mk('th'+k,'2026-12-10',sun(i++)));for(let k=0;k<4;k++)a.push(mk('f'+k,'2026-12-11',sun(i++)));for(let k=0;k<3;k++)a.push(mk('sa'+k,'2026-12-12',sun(i++)));for(let k=0;k<2;k++)a.push(mk('su'+k,'2026-12-13',sun(i++)));return a;};
  const ids=c=>c.rankView().shown.map(t=>t.id).join(' ');
  // No day is skipped: every task still behind SHOW ALL is due no sooner than the last dated row on screen.
  const inOrder=c=>{const v=c.rankView(),on={};v.shown.forEach(t=>{on[t.id]=1;});const last=v.shown.map(t=>t.date).sort().pop();return v.fresh.filter(t=>!on[t.id]).every(t=>t.date>last);};
  // His Monday: 4 + 4 for Mon and Tue fill the top seven and "tomorrow"; Wed was typed last week; Thu to Sun were typed Sunday night.
  const c=app(hub(week(4,4)),MON),v=c.rankView();
  assert.equal(ids(c),'m0 m1 m2 m3 t0 t1 t2 t3 w0 w1 w2 w3 th0 th1 th2 f0 f1 f2 f3','Wednesday shows, then the days after it in order; the ten newest places went to the nearest days and Friday shows whole');
  assert.equal(v.hidden,5,'Saturday and Sunday wait behind SHOW ALL');assert.match(c.rankListHtml(),/SHOW ALL · 5 more/);assert.ok(inOrder(c));
  c.cockpitShowAll=true;assert.equal(c.rankView().shown.length,24,'SHOW ALL still shows every task');c.cockpitShowAll=false;
  // A row he dragged keeps its place on screen, and the rest still fill by day.
  assert.ok(c.rankMove('su1',8));assert.equal(ids(c),'m0 m1 m2 m3 t0 t1 t2 t3 su1 w0 w1 w2 w3 th0 th1 th2 f0 f1 f2 f3','a dragged Sunday task stays where he put it');
  // Seven newest places land exactly on Thursday's last task: Thursday shows whole and Friday does not start.
  const G7=['f2','f3','sa0','sa1','sa2','su0','su1'],g=keep=>week(4,4).map(t=>keep.includes(t.id)?t:{...t,addedAt:'2026-11-20T12:00:00-05:00'}),THU='m0 m1 m2 m3 t0 t1 t2 t3 w0 w1 w2 w3 th0 th1 th2';
  const g7=app(hub(g(G7)),MON);assert.equal(ids(g7),THU,'seven places: Wednesday and Thursday, nothing of Friday');assert.equal(g7.rankView().hidden,9);assert.ok(inOrder(g7));
  // Eight places: the eighth starts Friday, so Friday shows whole. Tomorrow's work shows anyway and takes none of them.
  const g8=app(hub(g([...G7,'f1'])),MON);assert.equal(ids(g8),THU+' f0 f1 f2 f3','eight places reach Friday, and Friday shows whole');
  // A task he typed today shows today, whatever its day; it takes none of the by-day places.
  const d=app(hub([...g(G7),mk('new-sun','2026-12-13','2026-12-07T09:30:00-05:00')]),MON);
  assert.equal(ids(d),THU+' new-sun','a task typed today shows; the seven places still end at Thursday');
  // The top seven are untouched and use none of the by-day places: with a light Mon and Tue, Wed is in the top seven and the places reach Saturday.
  const e=app(hub(week(2,2)),MON);
  assert.equal(ids(e),'m0 m1 t0 t1 w0 w1 w2 w3 th0 th1 th2 f0 f1 f2 f3 sa0 sa1 sa2','ten places after the top seven: Wed 4th, Thu, Fri, then Saturday whole');assert.equal(e.rankView().hidden,2);assert.ok(inOrder(e));
  // Money due this fortnight always shows and uses none of the places.
  const m=app(hub([...g(G7),mk('pay','2026-12-12','2026-12-06T22:40:00-05:00',{importance:'money'})]),MON);
  assert.equal(ids(m),'pay '+THU,'money shows on top; the seven places still end at Thursday');
  // Work with no day keeps its newest places (round 4), and takes none from dated work it does not outrank in age.
  const n=app(hub([...week(4,4),mk('idea','','2026-12-06T23:30:00-05:00')]),MON);
  assert.match(ids(n),/ idea$/,'the newest no-day task still shows');assert.match(ids(n),/w0 w1 w2 w3 th0 th1 th2 f0 f1 f2 f3/,'and Wednesday to Friday still show whole');
  // Nothing typed lately: no places, so nothing past tomorrow shows except the top seven, and no day is skipped.
  const q=app(hub(week(4,4).map(t=>({...t,addedAt:'2026-11-10T12:00:00-05:00'}))),MON);
  assert.equal(ids(q),'m0 m1 m2 m3 t0 t1 t2 t3');assert.equal(q.rankView().hidden,16);
});

test('V302 a personal bill with an amount shows on top of the list from its day until it is paid (round 26 quick C1)',()=>{
  const mk=(id,title,date,extra={})=>({id,title,status:'open',source:'app',date,estimateMin:30,importance:'normal',addedAt:'2027-04-20T12:00:00-04:00',fieldsAt:{},steps:[],...extra});
  const add=(c,line)=>{c.el('qa-input').value=line;c.qaText=line;return c.quickAdd();};
  const bills=c=>c.rankBills().map(t=>t.id).join(' '),list=c=>text(c.rankListHtml());
  // He types the bill a week ahead: it is personal and money, the message says where it will show, and it waits.
  const c=app(hub([mk('edit','Pay the editor $120','2027-05-01',{importance:'money'})]),'2027-04-24T17:00:00-04:00');
  const t=add(c,'pay the gym membership $45 May 1');assert.ok(t,'the bill is saved');
  assert.equal(t.date,'2027-05-01');assert.equal(t.importance,'money');assert.equal(c.ckPersonal(t),true,'a gym membership is his own bill');
  assert.match(c.lastToast,/^On Sat, May 1\. Personal bill: it stays out of your BTH blocks and shows on top of your list on its day$/);
  assert.equal(c.rankBills().length,0,'not due yet: nothing on top of the list');assert.doesNotMatch(c.rankListHtml(),/ck-bills/);
  const sp=add(c,'new gym shoes $60 May 8');assert.equal(c.ckPersonal(sp),true);assert.match(c.lastToast,/^On Sat, May 8\. Personal, so it stays out of your BTH blocks$/,'his own spend is not called a bill');
  assert.equal(c.qaSummary(c.parseQuickAdd('Pay the editor $120 May 1')),'Already on your list','a BTH repeat keeps the old words');
  // On its day it shows on top of the card, with no rank number, and the list total does not count it.
  const to=iso=>{c.clock(iso);c.autoRollover();};to('2027-05-01T10:00:00-04:00');
  assert.equal(bills(c),t.id);assert.match(list(c),/^RUNNING LIST · 1 .*Personal bill due · not BTH work DUE TODAY pay the gym membership \$45 MONEY ≡ 1 Pay the editor \$120/i);
  assert.ok(c.rankListHtml().indexOf('id="ck-bills"')<c.rankListHtml().indexOf('id="ck-rank-list"'),'the bill sits above the ranked rows');
  assert.equal(c.rankView().ranked.map(x=>x.id).join(' '),'edit','the bill is not ranked with BTH work');
  // A tap opens it in place, with the usual task buttons.
  c.ckTask('b',t.id);assert.match(c.rankListHtml(),new RegExp('id="ck-detail-b-'+t.id+'"'));c.ckTask('b',t.id);
  // Seven months on it still shows, marked late with its day.
  to('2027-12-02T10:00:00-05:00');assert.match(list(c),/Personal bill due · not BTH work LATE · Sat, May 1 pay the gym membership \$45 MONEY/i);
  // A retype says where it is, and never "on your list".
  add(c,'pay the gym membership $45 Dec 6');assert.match(c.lastToast,/^Already saved as personal · now set for Mon, Dec 6/);assert.equal(c.rankBills().length,0,'moved ahead: it waits for its new day');
  add(c,'pay the gym membership $45 Dec 6');assert.equal(c.lastToast,'Already saved as personal');assert.equal(c.qaSummary(c.parseQuickAdd('pay the gym membership $45 Dec 6')),'Already saved as personal');
  add(c,'Pay the editor $120 May 1');assert.match(String(c.lastToast),/^Already on your list/,'a BTH task keeps the old words');
  // Paid: it leaves the card.
  to('2027-12-06T10:00:00-05:00');assert.equal(bills(c),t.id);c.hubDone(t.id);assert.equal(c.rankBills().length,0);assert.doesNotMatch(c.rankListHtml(),/ck-bills/);

  // What does not show there: his own spend, personal work with no amount, BTH money, and a bill with no day.
  const AT='2027-05-03T10:00:00-04:00';
  const n=app(hub([mk('shoes','New gym shoes $60','2027-05-01',{importance:'money'}),mk('hotel','Book the vacation hotel $300','2027-05-01',{importance:'money'}),mk('dent','Dentist','2027-05-01'),
    mk('edit','Pay the editor $120','2027-05-01',{importance:'money'}),mk('noday','Pay the electric bill $90','',{importance:'money'}),mk('later','Pay rent $900','2027-05-04',{importance:'money'})]),AT);
  assert.equal(bills(n),'','spend, no amount, BTH money, no day and a later day all stay out');assert.equal(n.ckPersonal(n.hubFind('noday')),true);
  // Up to three show, earliest first; the rest are counted and stay in the personal section.
  const m=app(hub([mk('b4','Pay the water bill $40','2027-05-03',{importance:'money'}),mk('b2','Pay rent $900','2027-05-01',{importance:'money'}),mk('b1','Car insurance $130','2027-04-28',{importance:'money'}),
    mk('b3','Pay the phone bill $70','2027-05-02',{importance:'money',when:{start:'2027-05-02T15:00:00-04:00',end:'2027-05-02T15:30:00-04:00'}}),mk('done','Pay the gas bill $30','2027-04-20',{importance:'money',status:'done',doneAt:'2027-04-21T12:00:00-04:00'}),mk('gone','Pay the cable bill $60','2027-04-20',{importance:'money',status:'removed'})]),AT);
  assert.equal(bills(m),'b1 b2 b3 b4');const mt=list(m);
  assert.match(mt,/Personal bills due · not BTH work LATE · Wed, Apr 28 Car insurance \$130 MONEY LATE · Sat, May 1 Pay rent \$900 MONEY LATE · Sun, May 2 Pay the phone bill \$70 MONEY \+1 more under Personal, still open/i);
  assert.doesNotMatch(mt,/water bill/,'the fourth is counted, not listed');
  // His own call wins both ways: NOT BTH WORK puts a priced task there, COUNT AS BTH WORK takes a bill back to the list.
  const o=app({...hub([mk('edit','Pay the editor $120','2027-05-01',{importance:'money'}),mk('rent','Pay rent $900','2027-05-01',{importance:'money'})]),bth_personal_over:{edit:true,rent:false}},AT);
  assert.equal(bills(o),'edit');assert.equal(o.rankView().ranked.map(x=>x.id).join(' '),'rent');

  // quick C2: wrapping gifts is personal with any of the usual words in between; a giveaway is still BTH work.
  for(const s of ['wrap the last gifts','Wrap presents','wrapping the kids\' presents','wrap all christmas gifts','wrap the last birthday presents'])assert.equal(c.ckPersonal({id:'x',title:s}),true,s);
  for(const s of ['wrap the giveaway gifts','wrap up the launch email','gift guide carousel'])assert.equal(c.ckPersonal({id:'x',title:s}),false,s);
});

test('V303 a day marked off keeps what he did on it: the gym session, the reading and the BTH work still count (round 26 breaks C1)',()=>{
  const SCHED=[{id:'wake',label:'Wake up',time:'07:00'},{id:'gym',label:'Gym',time:'17:00',days:[1,3,5]}];
  const WORKED={habitsV:2,habits:{bthBlock:true},gym:true,posted:true,reading:true},NOBTH={habitsV:2,habits:{},gym:true,reading:true},F18='2026-12-18',T22='2026-12-22';
  // Tue Dec 1 to Tue Dec 22 logged; gym Mon/Wed/Fri. He opens Wed Dec 23.
  const build=days=>{const c=app({bth_cockpit_migrated_v1:true,bth_schedule:SCHED},'2026-12-01T21:00:00-05:00');
    for(let d=new c.Date('2026-12-01T12:00:00');c.dateKey(d)<'2026-12-23';d.setDate(d.getDate()+1)){const k=c.dateKey(d),day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,plain(k in days?days[k]:{...WORKED,gym:[1,3,5].includes(d.getDay())}));}
    go(c,'2026-12-23');return c;};
  const now=c=>[c.bthStreak(),c.gymStreak(),c.readStreak()].join(' ');
  assert.equal(now(build({})),'22 9 22','every day worked: 22 days, 9 gym days');
  // breaks C1: Fri Dec 18 he trained and read, and never answered the BTH question
  let c=build({[F18]:NOBTH});
  assert.equal(now(c),'21 9 22','the BTH question for Friday is still open');assert.match(text(c.bthOpenHtml(c.updateBests())),/Did you do BTH work Fri, Dec 18\?/);
  c.lastToast='';assert.equal(c.bthAnswer(F18,'off'),true);assert.equal(c.lastToast,'1 off day saved');assert.equal(c.getLog(F18).off,true);
  assert.equal(now(c),'21 9 22','DAY OFF answers BTH only: the session and the reading he logged that Friday still count');
  assert.equal(c.getLog(F18).gym,true);assert.equal(c.getLog(F18).reading,true);
  c.toggleField('reading');assert.equal(c.readStreak(),23,'today\'s tick adds a day');c.toggleField('gym');assert.equal(c.gymStreak(),10);
  // an off day with nothing done is bridged: it neither counts nor breaks
  c=build({[F18]:{off:true}});assert.equal(now(c),'21 8 21');
  // an off gym day with no session is skipped, not a miss; the reading on it counts
  c=build({[F18]:{habitsV:2,habits:{},reading:true,off:true}});assert.equal(now(c),'21 8 22');
  // BTH work on a day later marked off counts too (Tue Dec 22 is a rest day with no session: it adds no gym)
  c=build({});assert.equal(c.setOffDays([T22],true),1);assert.equal(now(c),'22 9 22');
  const done=c.hubDoneDayMap();assert.equal(c.bthWorkDay(c.getLog(T22),T22,done),false,'an off day is still not a BTH work day for the rest rule');assert.equal(c.bthDid(c.getLog(T22),T22,done),true);
  assert.equal(c.setOffDays(['2026-12-21'],true),1);assert.equal(now(c),'22 9 22','Mon Dec 21, a gym day: off, trained, counted');
  // the restart card counts the same days the streak does
  const NO={habitsV:2,habits:{bthBlock:false},gym:true,reading:true};
  c=build({'2026-12-21':NO});assert.equal(c.bthStreak(),1);let cut=c.bthCutKey();assert.equal(cut.k,'2026-12-21');assert.equal(cut.n,20);
  assert.equal(c.setOffDays(['2026-12-15'],true),1);assert.equal(c.bthCutKey().n,20,'a worked day marked off is still part of the run');
  assert.match(text(c.bthCutHtml()),/^BTH restarted after Mon: logged with no BTH work, after a 20-day run\./);
  assert.equal(c.setOffDays([T22],true),1);assert.equal(c.bthCutKey().n,20,'a worked off day after the cut is not part of the run before it');
  c.setLog('2026-12-14',{off:true});assert.equal(c.bthCutKey().n,19,'an off day with no work is not counted');
});

test('V304 marking days off says so when the gym restart card is still waiting on another day (round 26 breaks C2)',()=>{
  const SCHED=[{id:'wake',label:'Wake up',time:'07:00'},{id:'gym',label:'Gym',time:'17:00',days:[1,3,5]}];
  const WORKED={habitsV:2,habits:{bthBlock:true},gym:true,posted:true,reading:true},NOGYM={habitsV:2,habits:{bthBlock:true},reading:true},MISS=['2026-12-14','2026-12-16','2026-12-18'],F18=MISS[2];
  // Tue Dec 1 to Tue Dec 22 logged, a session on each gym day (Mon/Wed/Fri) but the week of Dec 14: sick Mon and Wed,
  // back Fri with no session. He trains Mon Dec 21 and opens Wed Dec 23. A session within two days of a miss would hold it.
  const c=app({bth_cockpit_migrated_v1:true,bth_schedule:SCHED},'2026-12-01T21:00:00-05:00');
  for(let d=new c.Date('2026-12-01T12:00:00');c.dateKey(d)<'2026-12-23';d.setDate(d.getDate()+1)){const k=c.dateKey(d),day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,plain(MISS.indexOf(k)<0&&[1,3,5].includes(d.getDay())?WORKED:NOGYM));}
  go(c,'2026-12-23');c.toast=(msg,ms)=>{c.lastToast=msg;c.lastToastMs=ms;};
  assert.equal(c.gymStreak(),1,'Mon Dec 21 only');assert.equal(c.gymCutKeys().join(' '),MISS.join(' '));assert.equal(c.gymCutKey(),F18);
  // he marks the two sick days off from the form: the Friday he came back on is not among them, so the card is still open
  assert.equal(c.setOffDays(MISS.slice(0,2),true),2);
  assert.equal(c.lastToast,'2 off days saved · Gym still asks about '+c.gymCutDay(F18)+': answer it under Streaks');assert.match(c.lastToast,/Gym still asks about Fri: /);
  assert.equal(c.lastToastMs,6000,'the longer line stays up longer');assert.equal(c.gymStreak(),1);assert.equal(c.gymCutKeys().join(' '),F18);
  // the Friday itself: the card closes, the streak is back, and the toast is the plain one
  assert.equal(c.setOffDays([F18],true),1);assert.equal(c.lastToast,'1 off day saved');assert.ok(!c.lastToastMs);
  assert.equal(c.gymCutKey(),null);assert.equal(c.gymStreak(),6);
});

test('V305 a typed time inside a full block says the block is full, not that no block covers it (round 26 nights C2)',()=>{
  const c=app();c.clock('2026-12-09T20:00:00-05:00');const ms=s=>Date.parse(s),now=ms('2026-12-09T20:00:00-05:00');
  const cal=[{id:'wed',title:'BTH Deep Work',start:'2026-12-09T21:00:00-05:00',end:'2026-12-10T00:00:00-05:00'},{id:'thu',title:'BTH Deep Work',start:'2026-12-10T21:00:00-05:00',end:'2026-12-11T00:00:00-05:00'}];
  const wall={id:'w1',title:'Edit the long video',status:'open',date:'2026-12-09',estimateMin:180,when:{start:'2026-12-09T21:00:00-05:00',end:'2026-12-10T00:00:00-05:00'}};
  // His 9 PM block is full. "call the editor at 9pm": the planner answers block_full with the next free time.
  const r=plain(c.planPlacement({id:'x',date:'2026-12-09',time:'21:00',estimateMin:30},cal,[wall],now));
  assert.equal(r.ok,false);assert.equal(r.reason,'block_full');assert.equal(r.suggestion.block.id,'thu');assert.equal(ms(r.suggestion.start),ms('2026-12-10T21:00:00-05:00'));
  const call={id:'t1',title:'Call the editor',status:'open',date:'2026-12-09',estimateMin:30,when:{start:'2026-12-09T21:00:00-05:00',end:'2026-12-09T21:30:00-05:00'},addedAt:'2026-12-09T20:00:00-05:00',fieldsAt:{}};
  const d=app(hub([call]));d.clock('2026-12-09T20:00:00-05:00');d.toast=(msg,dur)=>{d.lastToast=msg;d.lastToastMs=dur;};
  const req={date:'2026-12-09',time:'21:00'},thu={blockId:'thu',blockTitle:'BTH Deep Work',date:'2026-12-10',start:'2026-12-10T21:00:00-05:00'};
  // What he is told: his time is kept, that block is full, and where the next room is. Never "no block covers that time".
  d.placeNoRoom('t1',{reason:'block_full',date:'2026-12-09',suggestion:thu},req);
  assert.equal(d.lastToast,'Kept at Wed, Dec 9 9:00 PM on your list. That block is full from that time on. Next free: Thu, Dec 10 9:00 PM.');
  assert.equal(d.lastToastMs,5200,'a line that names a next time stays up longer');assert.equal(String(d.placeSheetHtml()),'','no button that would move a time he typed');
  // room in a later block the same day is named by its time alone
  d.placeNoRoom('t1',{reason:'block_full',date:'2026-12-09',suggestion:{blockId:'late',blockTitle:'BTH Late',date:'2026-12-09',start:'2026-12-09T23:00:00-05:00'}},req);
  assert.equal(d.lastToast,'Kept at Wed, Dec 9 9:00 PM on your list. That block is full from that time on. Next free: 11:00 PM.');
  // nothing free in the next 14 days: the plain line, at the plain length
  d.placeNoRoom('t1',{reason:'block_full',date:'2026-12-09',suggestion:null},req);
  assert.equal(d.lastToast,'Kept at Wed, Dec 9 9:00 PM on your list. That block is full from that time on.');assert.equal(d.lastToastMs,3600);
  // a taken time also stays up longer when it names the next gap; a time outside every block is unchanged
  d.placeNoRoom('t1',{reason:'slot_taken',date:'2026-12-09',suggestion:{blockId:'wed',blockTitle:'BTH Deep Work',date:'2026-12-09',start:'2026-12-09T21:30:00-05:00'}},req);
  assert.equal(d.lastToast,'Kept at Wed, Dec 9 9:00 PM on your list. That time is taken in the block. Next free: 9:30 PM.');assert.equal(d.lastToastMs,5200);
  d.placeNoRoom('t1',{reason:'no_block',date:'2026-12-09',suggestion:thu},req);
  assert.equal(d.lastToast,'Kept at Wed, Dec 9 9:00 PM on your list. No BTH block covers that time.');assert.equal(d.lastToastMs,3600);
});

test('V306 idle money hidden behind SHOW ALL is named under the list with its question (round 26 nights C1)',()=>{
  const T=(id,o)=>Object.assign({id,title:id,status:'open',importance:'normal',date:'',addedAt:'2027-10-01T12:00:00-04:00',fieldsAt:{}},o);
  const M=(id,at)=>T(id,{importance:'money',addedAt:at});
  // Six money items with no day, typed May to September and never touched. Eight plain jobs fill the top of the list.
  const tasks=[M('$400 camera lens','2027-05-12T20:00:00-04:00'),M('$75 domain renewal','2027-07-15T20:00:00-04:00'),M('$600 launch ad budget','2027-08-02T20:00:00-04:00'),
    M('Collect $500 from the partner gym','2027-08-04T20:00:00-04:00'),M('$200 refund for the double charge','2027-08-05T20:00:00-04:00'),M('$150 tax estimate','2027-09-16T20:00:00-04:00')];
  for(let i=0;i<8;i++)tasks.push(T('job '+i,{addedAt:'2027-11-0'+(i+1)+'T12:00:00-05:00'}));
  const c=app(hub(tasks),'2027-12-01T21:00:00-05:00');
  const look=()=>{const v=c.rankView(),ids=Array.from(v.shown,t=>t.id),h=c.rankListHtml();
    return{v,ids,h,owed:(h.match(/<div class="input-sub ck-hidden-new" id="ck-owed-hidden">([\s\S]*?)<\/div>/)||[])[1]||'',nd:(h.match(/<div class="input-sub ck-hidden-new">([\s\S]*?)<\/div>/)||[])[1]||''};};
  let k=look();
  // the three longest-idle questions are on the first screen, as before; the other three are behind SHOW ALL
  for(const id of ['$400 camera lens','$75 domain renewal','$600 launch ad budget'])assert.ok(k.ids.includes(id),id+' on the first screen: '+k.ids.join(', '));
  for(const id of ['Collect $500 from the partner gym','$200 refund for the double charge','$150 tax estimate'])assert.ok(!k.ids.includes(id),id+' is hidden: '+k.ids.join(', '));
  assert.equal(k.v.hidden,4,'three idle money items and job 7');
  // they are named under the list with the question, and a tap opens the task
  assert.equal(text(k.owed),'Still owed? Money untouched 30 days: Collect $500 from the partner gym · $200 refund for the double charge · +1 more',text(k.owed));
  assert.ok(k.owed.includes(`onclick="cockpitShowAll=true;ckListTask('Collect $500 from the partner gym')"`),k.owed);
  // the no-day line no longer carries them, so none is named twice
  assert.equal(text(k.nd),'Also on your list, no day yet: job 7',text(k.nd));
  assert.ok(k.h.indexOf('id="ck-owed-hidden"')<k.h.indexOf('Also on your list, no day yet')&&k.h.indexOf('id="ck-owed-hidden"')>k.h.indexOf('id="ck-rank-list"'),'the question sits right under the rows, over the no-day line');
  // STILL OWED on one puts it back with money: it is on screen again and leaves the line
  c.rankOwed('Collect $500 from the partner gym');k=look();
  assert.ok(k.ids.includes('Collect $500 from the partner gym'));
  assert.equal(text(k.owed),'Still owed? Money untouched 30 days: $200 refund for the double charge · $150 tax estimate',text(k.owed));
  // SHOW ALL shows every row with its own STILL OWED? tag, so the line is not needed
  c.cockpitShowAll=true;k=look();assert.equal(k.owed,'');assert.equal(k.nd,'');assert.match(text(c.rankTagsHtml(c.hubFind('$150 tax estimate'))),/STILL OWED\?/);c.cockpitShowAll=false;
  // fresh money that is hidden for another reason is not asked about: a new bill due far out waits for its day
  const d=app(hub(tasks.concat([T('Pay the venue $900',{importance:'money',date:'2028-03-01',addedAt:'2027-11-01T12:00:00-04:00'})])),'2027-12-01T21:00:00-05:00');
  assert.ok(!Array.from(d.rankView().shown,t=>t.id).includes('Pay the venue $900'),'the fixture hides the far bill');
  assert.doesNotMatch(d.rankListHtml(),/Still owed\?[^<]*(<[^>]+>[^<]*)*Pay the venue/);
  assert.equal(text((d.rankListHtml().match(/id="ck-owed-hidden">([\s\S]*?)<\/div>/)||[])[1]||''),'Still owed? Money untouched 30 days: Collect $500 from the partner gym · $200 refund for the double charge · +1 more','the far bill is not counted either');
  // with three or fewer idle questions all are on screen and there is no line
  const e=app(hub(tasks.filter(t=>!/gym|refund|tax/.test(t.id))),'2027-12-01T21:00:00-05:00');
  assert.doesNotMatch(e.rankListHtml(),/ck-owed-hidden/);
});

test('V307 an empty look is unanswered with any prior-week log; list-only looks count as here (round 30 breaks C2)',()=>{
  const LOG={habitsV:2,habits:{bthBlock:true},reading:true,gym:true,gymDay:true};
  const c=app({},'2027-09-20T21:00:00-05:00');
  const open=k=>{c.clock(k+'T21:00:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;c.gapSeen();c.lapseHtml();c.welcomeBackHtml();c.todayHoldHtml();c.todayHoldHtml(true);};
  const log=()=>c.setLog(c.OPERATOR_STATE.activeDayId,plain(LOG));
  const pend=()=>Object.keys(plain(c.gapPending()));
  // Sep 1-20 logged, then he logs every other Monday: his normal gap is 13 days.
  for(let i=1;i<20;i++){const day=c.ensureOperatorDay('2027-09-'+String(i).padStart(2,'0'));day.submitted=true;c.setLog(day.id,plain(LOG));}
  c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;c.gapSeen();log();
  for(const k of ['2027-10-04','2027-10-18','2027-11-01']){open(k);log();}
  assert.equal(c.readStreak(),23);assert.equal(c.bthStreak(),23);assert.equal(c.gymStreak(),23);
  // Sat Nov 6, a gym day: he has Today on screen for ten seconds and logs nothing.
  open('2027-11-06');c.setLog(c.OPERATOR_STATE.activeDayId,{gymDay:true});assert.ok(plain(c.gapSeenDays()).includes('2027-11-06'),'the look is noted');assert.equal(c.readStreak(),23);
  // The next day it is asked about with the closed days before it, reads "not answered", and ends nothing.
  open('2027-11-07');
  assert.ok(pend().includes('2027-11-06'),'the looked-at day is asked about: '+pend().join(','));
  assert.ok(pend().includes('2027-11-05'),'so is the closed day before it');
  assert.equal(c.dayState('2027-11-06'),'pending');
  assert.equal(c.readStreak(),23,'Read holds over the look');assert.equal(c.bthStreak(),23,'BTH holds over the look');assert.equal(c.gymStreak(),23,'Gym holds over the look');
  log();assert.equal(c.readStreak(),24);assert.equal(c.bthStreak(),24);assert.equal(c.gymStreak(),24);
  // Never answered: after the 14 days it becomes a day off like its neighbours, and the streaks keep going.
  open('2027-11-22');
  assert.equal(c.getLog('2027-11-06').offAuto,true,'the look lapsed to a day off');assert.equal(c.getLog('2027-11-05').offAuto,true);
  assert.equal(c.dayState('2027-11-06'),'off');assert.equal(c.readStreak(),24);assert.equal(c.bthStreak(),24);assert.equal(c.gymStreak(),24);
  // Any logged day in the prior seven makes an empty look unanswered; tasks alone do not.
  const D='2027-11-10';
  const at=(offs,extra)=>{const a=app(Object.assign({bth_seen_days:[D]},extra||{}),'2027-11-12T21:00:00-05:00');
    for(const o of offs){const d=new a.Date(D+'T12:00:00');d.setDate(d.getDate()-o);const day=a.ensureOperatorDay(a.dateKey(d));day.submitted=true;a.setLog(day.id,plain(LOG));}
    a.ensureOperatorDay(D).submitted=true;a.autoRollover();a.activeLogKey=a.OPERATOR_STATE.activeDayId;return a;};
  assert.equal(at([1,2,3,4]).gapActive()[D],undefined,'4 of 7: still unanswered');
  assert.equal(at([1,2,3]).gapActive()[D],undefined,'3 of 7: a not-logged day');
  assert.equal(at([4,5,6,7]).gapActive()[D],undefined,'the 7th day back counts as recent logging');
  assert.equal(at([4,5,6,8]).gapActive()[D],undefined,'the 8th day back does not');
  // a day he finished a task on counts like a logged one
  const done={id:'x',title:'x',status:'done',importance:'normal',date:'',addedAt:'2027-11-01T15:00:00-04:00',doneAt:'2027-11-05T15:00:00-05:00',fieldsAt:{}};
  assert.equal(at([1,2,3],hub([done])).gapActive()[D],undefined,'list activity does not answer an empty look');
  assert.equal(at([],hub([done])).gapActive()[D],true,'tasks alone: a list-only look counts as here');
  // a log kept under the old per-day key (a day with no day record, answered later) counts too
  const lg=at([1,2,3]);lg.setLog('2027-11-06',plain(LOG));
  assert.equal(lg.findOperatorDay('2027-11-06'),null,'no day record: the log sits under the old key');
  assert.equal(lg.gapActive()[D],undefined,'an old-format log also makes the empty look unanswered');
  // The daily logger of V38 is asked about the empty look and keeps the streak.
  const v=at([1,2,3,4,5,6,7]);v.setLog(v.ensureOperatorDay('2027-11-11').id,plain(LOG));
  assert.ok(Object.keys(plain(v.gapPending())).includes(D),'a daily logger is asked about the empty look');
  assert.equal(v.readStreak(),8,'Nov 3-9 and Nov 11 count across the held look');
});

// Round 26 (heavy C1, blocker): the line said "OLD · 142 more", then REMOVE ALL OLD said "145 removed": it also deleted
// the three old tasks kept on his first screen ("Film the summer camp promo", 9 days late). The two buttons now act on
// the tasks behind the OLD line only, and the question, the toast and the line all say the same number.
test('V308 REMOVE ALL OLD and BRING ALL BACK act on the tasks behind the OLD line and say the number it says',()=>{
  const NOW='2027-07-07T21:00:00-04:00';
  const T=(id,date)=>({id,title:id,status:'open',importance:'normal',date,addedAt:'2027-04-01T12:00:00-04:00',fieldsAt:{}});
  const fresh=[1,2,3,4,5,6,7,8].map(i=>T('fresh'+i,i%2?'2027-07-07':'2027-07-08'));
  const live=['2027-06-25','2027-06-26','2027-06-27','2027-06-28','2027-06-29'].map((d,i)=>T('live'+i,d));
  const dead=[1,2,3,4,5,6,7,8,9,10].map(i=>T('dead'+i,'2027-05-'+String(i).padStart(2,'0')));
  const seed=()=>hub(plain([...fresh,...live,...dead]));
  const ids=c=>Array.from(c.hubLoad().tasks,t=>t.id).sort().join(',');
  const behind=[...dead.map(t=>t.id),'live0','live1'].sort().join(',');
  let said='';const yes=c=>{c.confirm=m=>{said=m;return true;};return c;};
  const c=yes(app(seed(),NOW)),v=c.rankView();
  assert.equal(v.old.length,15);assert.equal(v.oldHidden,12);
  assert.equal(Array.from(v.oldBehind,t=>t.id).sort().join(','),behind);
  assert.match(c.rankListHtml(),/OLD · 12 more, 10 of them 3\+ weeks late: still on\?/);
  const first=Array.from(v.shown,t=>t.id);assert.ok(['live2','live3','live4'].every(id=>first.includes(id))&&!first.includes('live1'),'the three least-late old rows are on the first screen: '+first.join(', '));
  c.cockpitShowOld=true;assert.equal(c.rankView().oldBehind.length,12,'opening OLD does not change what the buttons act on');
  assert.equal(c.rankRemoveAllOld(),12);
  assert.equal(said,'Remove 12 old tasks for good? This cannot be undone. The 3 old tasks on your first screen stay.');
  assert.equal(c.lastToast,'12 removed · 3 old on your first screen kept');
  assert.equal(ids(c),[...fresh.map(t=>t.id),'live2','live3','live4'].sort().join(','),'nothing on the first screen is deleted');
  assert.equal(c.cockpitShowOld,false);const after=c.rankListHtml();assert.doesNotMatch(after,/ck-old-toggle/);assert.doesNotMatch(after,/REMOVE ALL OLD/);
  // BRING ALL BACK: the same twelve, and the three on the first screen keep their day
  const b=yes(app(seed(),NOW));b.cockpitShowOld=true;
  assert.equal(b.rankBringAllBack(),12);
  assert.equal(said,'Bring 12 old tasks back to the list? The old day comes off and each one counts as new. The 3 old tasks on your first screen keep their day.');
  assert.equal(b.lastToast,'12 back on your list, with no day set · 3 on your first screen kept their day');
  const bt=b.hubLoad().tasks;assert.equal(bt.filter(t=>t.date==='').map(t=>t.id).sort().join(','),behind);
  assert.equal(bt.find(t=>t.id==='live4').date,'2027-06-29');assert.equal(bt.find(t=>t.id==='live2').date,'2027-06-27');assert.equal(bt.length,23);
  // saying no changes nothing
  const n=app(seed(),NOW);n.confirm=()=>false;n.cockpitShowOld=true;
  assert.equal(n.rankRemoveAllOld(),0);assert.equal(n.rankBringAllBack(),0);assert.equal(n.hubLoad().tasks.length,23);assert.equal(n.hubLoad().tasks.filter(t=>t.date==='').length,0);
  // one behind, one kept: the words are singular
  const one=yes(app(hub(plain([...fresh,live[0],dead[0]])),NOW));
  assert.equal(one.rankRemoveAllOld(),1);assert.equal(said,'Remove 1 old task for good? This cannot be undone. The 1 old task on your first screen stays.');
  assert.equal(one.lastToast,'1 removed · 1 old on your first screen kept');assert.equal(ids(one),[...fresh.map(t=>t.id),'live0'].sort().join(','));
  const oneB=yes(app(hub(plain([...fresh,live[0],dead[0]])),NOW));
  assert.equal(oneB.rankBringAllBack(),1);assert.equal(said,'Bring 1 old task back to the list? The old day comes off and each one counts as new. The 1 old task on your first screen keeps its day.');
  assert.equal(oneB.lastToast,'1 back on your list, with no day set · 1 on your first screen kept its day');
  // no fresh work, five dead tasks behind the line: the two live old rows on screen stay
  const nf=yes(app(hub(plain([live[0],live[1],...dead.slice(0,5)])),NOW));
  assert.match(nf.rankListHtml(),/OLD · 5 more, 3\+ weeks late: still on\?[\s\S]*REMOVE ALL OLD/);
  assert.equal(nf.rankRemoveAllOld(),5);assert.equal(ids(nf),'live0,live1');assert.equal(nf.lastToast,'5 removed · 2 old on your first screen kept');
  // nothing behind the line now: every old task is on screen, so the buttons act on those and the question says so
  assert.equal(nf.rankView().oldBehind.length,0);assert.match(nf.rankListHtml(),/REMOVE ALL OLD/);
  assert.equal(nf.rankRemoveAllOld(),2);assert.equal(said,'Remove all 2 old tasks on your list for good? This cannot be undone.');
  assert.equal(nf.lastToast,'2 removed');assert.equal(nf.hubLoad().tasks.length,0);
  const allB=yes(app(hub(plain([live[0],live[1]])),NOW));
  assert.equal(allB.rankBringAllBack(),2);assert.equal(said,'Bring all 2 old tasks on your list back? The old day comes off and each one counts as new.');
  assert.equal(allB.lastToast,'2 back on your list, with no day set');assert.equal(allB.hubLoad().tasks.filter(t=>t.date==='').length,2);
  const solo=yes(app(hub(plain([live[0]])),NOW));
  assert.equal(solo.rankRemoveAllOld(),1);assert.equal(said,'Remove the 1 old task on your list for good? This cannot be undone.');
  const soloB=yes(app(hub(plain([live[0]])),NOW));
  assert.equal(soloB.rankBringAllBack(),1);assert.equal(said,'Bring the 1 old task on your list back? The old day comes off and each one counts as new.');
});

test('V309 moving the gym days changes Today, and a day that only became a gym day that day is not a miss (round 26 heavy C2)',()=>{
  const SCHED=days=>[{id:'wake',label:'Wake up',time:'12:30'},{id:'gym',label:'Gym',time:'14:00',days},{id:'bth',label:'BTH deep work',time:'14:30'},{id:'read',label:'Reading',time:'02:00'},{id:'out',label:'Lights out',time:'04:30'}];
  const DAYLOG={habitsV:2,habits:{bthBlock:true},reading:true};
  const CALMON={pulledAt:'2027-02-01T12:00:00.000Z',events:[{start:'2027-02-01T17:00:00-05:00',end:'2027-02-01T18:00:00-05:00',title:'Kid & family time'}]};
  const open=(c,k,t)=>{c.clock(k+'T'+(t||'14:00')+':00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;c.gapSeen();};
  // four weeks: he opens Mon, Wed, Fri and Sun and trains on every gym day; then it is Mon Feb 1, 2 PM
  const start=(days,extra)=>{const c=app(Object.assign({bth_cockpit_migrated_v1:true,bth_schedule:SCHED(days),bth_schedule_mine:true,bth_opday_cutoff:'07:00'},extra||{}),'2027-01-04T14:00:00-05:00');
    for(let n=4;n<=31;n++){const k='2027-01-'+String(n).padStart(2,'0'),d=new Date(k+'T12:00:00').getDay();if([1,3,5,0].indexOf(d)<0)continue;open(c,k);const lg=plain(DAYLOG);if(days.indexOf(d)>=0)lg.gym=true;c.setLog(c.OPERATOR_STATE.activeDayId,lg);}
    open(c,'2027-02-01');return c;};
  const gymAt=c=>c.getSchedule().findIndex(i=>i.id==='gym');
  const hist=c=>plain(c.load('bth_sched_hist')||[]);

  // A. gym was Wed and Fri. On Monday he moves it to Mon, Thu and Sat and does not train.
  const c=start([3,5]),mon=c.OPERATOR_STATE.activeDayId;
  const dk=(x,id)=>x.dateKey(x.operatorDate(id));
  assert.equal(dk(c,mon),'2027-02-01');assert.equal(c.gymStreak(),8);assert.equal(c.isGymDay(c.operatorDate(mon)),false);
  assert.match(text(c.habitsHtml(c.getLog(mon))),/HABITS · 0\/2 .*Training \(rest day\)/);
  assert.equal(c.gymDayAtOpen(c.operatorDate(mon)),false,'no routine change yet: the routine itself answers');
  for(const d of [1,4,6,3,5])c.schedToggleDay(gymAt(c),d);
  assert.equal(Array.from(c.getSchedule()[gymAt(c)].days).sort().join(),'1,4,6');
  assert.equal(c.isGymDay(c.operatorDate(mon)),true,'Monday is a gym day under the new routine');
  assert.equal(hist(c).length,1);assert.equal(hist(c)[0].until,'2027-01-31');assert.equal(hist(c)[0].sample,undefined,'his own routine is not the sample');
  assert.equal(c.gymDayAtOpen(c.operatorDate(mon)),false,'it opened as a rest day');
  // the Habits card follows the change
  c.el('ck-habits').outerHTML='old';assert.equal(c.habitsRedraw(),true);
  const card=text(c.el('ck-habits').outerHTML);assert.match(card,/HABITS · 0\/3 /);assert.match(card,/Training/);assert.doesNotMatch(card,/rest day/);
  // every routine card redraw redraws the Habits card too
  const real=html.match(/function schedRerender\(\)\{.*?habitsRedraw\(\);\}/)[0];
  c.document.createElement=()=>({_h:'',set innerHTML(v){this._h=v;},get firstChild(){return{innerHTML:this._h};}});
  vm.runInContext('schedRerender='+real,c);c.el('ck-habits').outerHTML='old';c.el('sched-card').innerHTML='old';c.schedRerender();
  assert.match(c.el('sched-card').innerHTML,/Gym/);assert.match(text(c.el('ck-habits').outerHTML),/HABITS · 0\/3 /);
  // DONE redraws all of Today
  let full=0;c.renderToday=()=>{full++;};c.schedSetEditing(false);assert.equal(full,1);
  // with no Habits card on screen, or an old six-box day, there is nothing to redraw
  const none=c.document.getElementById;c.document.getElementById=id=>id==='ck-habits'?null:none(id);assert.equal(c.habitsRedraw(),false);c.document.getElementById=none;
  // he logs the day without a session; on Thursday the streak is still there
  c.setLog(mon,plain(DAYLOG));open(c,'2027-02-04','16:00');
  assert.equal(c.getLog(mon).gymDay,false,'a rest day when it opened: closing it does not make it a gym day he skipped');
  assert.equal(c.gymStreak(),8,'the streak carries over under the new days');
  assert.doesNotMatch(text(c.originalToday()),/Gym restarted/);
  // the new gym days count from the next one: Thursday closes as a gym day
  const thu=c.OPERATOR_STATE.activeDayId;assert.equal(dk(c,thu),'2027-02-04');assert.equal(c.isGymDay(c.operatorDate(thu)),true);
  c.setLog(thu,plain(DAYLOG));open(c,'2027-02-08');assert.equal(c.getLog(thu).gymDay,true);

  // B. the same change, and he does train that Monday: it counts
  const b=start([3,5]),bm=b.OPERATOR_STATE.activeDayId;
  // EDIT ROUTINE redraws the routine card only
  let rr=0,ft=0;b.schedRerender=()=>{rr++;};b.renderToday=()=>{ft++;};b.schedSetEditing(true);assert.equal(rr,1);assert.equal(ft,0);
  for(const d of [1,4,6,3,5])b.schedToggleDay(gymAt(b),d);
  b.setLog(bm,Object.assign(plain(DAYLOG),{gym:true}));open(b,'2027-02-04','16:00');
  assert.equal(b.getLog(bm).gymDay,true);assert.equal(b.gymStreak(),9);

  // C. Monday was already a gym day; he adds Saturday that day and skips the session: still a miss.
  // The calendar has no gym on Monday, but the routine is his own, so the routine answers.
  const k=start([1,3,5],{bth_cal_cache_v1:CALMON}),km=k.OPERATOR_STATE.activeDayId;
  assert.equal(k.gymStreak(),12);k.schedToggleDay(gymAt(k),6);
  assert.equal(hist(k)[0].sample,undefined);assert.equal(k.gymDayAtOpen(k.operatorDate(km)),true);
  k.setLog(km,plain(DAYLOG));open(k,'2027-02-04','16:00');
  assert.equal(k.getLog(km).gymDay,true);assert.equal(k.gymStreak(),0);assert.match(text(k.originalToday()),/Gym restarted after Mon/);

  // D. he takes gym off Monday that day: a rest day, as before
  const r=start([1,3,5]),rm=r.OPERATOR_STATE.activeDayId;r.schedToggleDay(gymAt(r),1);
  r.setLog(rm,plain(DAYLOG));open(r,'2027-02-04','16:00');assert.equal(r.getLog(rm).gymDay,false);assert.equal(r.gymStreak(),12);

  // a gym item that ended on Jan 31 makes no gym day after that
  const u=app({bth_cockpit_migrated_v1:true,bth_schedule:SCHED([1,3,5]).map(i=>i.id==='gym'?Object.assign(i,{until:'2027-01-31'}):i),bth_schedule_mine:true,bth_opday_cutoff:'07:00'},'2027-02-01T14:00:00-05:00');open(u,'2027-02-01');
  assert.equal(u.isGymDay(u.operatorDate(u.OPERATOR_STATE.activeDayId)),false);assert.equal(u.isGymDay(new Date('2027-01-29T12:00:00')),true);

  // E. the routine is still the sample (gym Mon, Wed, Fri) and his calendar has no gym this Monday, so Today said
  // rest day. He adds Saturday: the routine is now his and says Monday, but the day opened as a rest day.
  const e=app({bth_cockpit_migrated_v1:true,bth_cal_cache_v1:CALMON},'2027-02-01T14:00:00-05:00');open(e,'2027-02-01');
  const em=e.OPERATOR_STATE.activeDayId;assert.equal(e.scheduleIsSample(),true);assert.equal(e.isGymDay(e.operatorDate(em)),false);
  e.schedToggleDay(gymAt(e),6);
  assert.equal(e.scheduleIsSample(),false);assert.equal(e.isGymDay(e.operatorDate(em)),true);assert.equal(hist(e)[0].sample,true);
  assert.equal(e.gymDayAtOpen(e.operatorDate(em)),false);
  e.setLog(em,plain(DAYLOG));open(e,'2027-02-04','16:00');assert.equal(e.getLog(em).gymDay,false);
});
