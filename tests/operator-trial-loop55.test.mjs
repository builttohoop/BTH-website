// Trial loop 39: fixes from the second Codex review (lane AC) of the offline remove. Real page script, fake clock.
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


// Parse records independently, including quoted line breaks and doubled quotes.
function csv(body){
  const rows=[];let row=[],cell='',quoted=false;
  for(let i=0;i<body.length;i++){
    const ch=body[i];
    if(ch==='"'){if(quoted&&body[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}
    else if(!quoted&&(ch===','||ch==='\n')){row.push(cell);cell='';if(ch==='\n'){rows.push(row);row=[];}}
    else cell+=ch;
  }
  assert.equal(quoted,false);row.push(cell);rows.push(row);return rows;
}
const titles=['Call, "Ty" about owner\'s film\nSecond line 🏀','Review\rcut','Review\r\ncut','=1+1','+SUM(1,2)','A long task '+ '🏀'.repeat(30)+' finish the film and review every single frame before the release'];
function year(){
  const days={},order=[],tasks=[],weeks={};
  for(let i=0;i<365;i++){
    const d=new Date(2027,0,1+i,12),key=d.toISOString().slice(0,10),id='day-'+key;
    order.push(id);days[id]={id,labelDate:key,createdAt:new Date(2027,0,1+i,21).toISOString(),submitted:i<364,submittedAt:i<364?new Date(2027,0,2+i,3).toISOString():null,log:i%9===0?{off:true}:{sleep:'7.5',gym:i%3===0,bthHrs:'2.5',habitsV:2,habits:{bthBlock:true}},tasks:{tasks:['Day '+key],completed:[i%2===0]}};
    const mon=new Date(d);mon.setDate(d.getDate()-(d.getDay()+6)%7);const wk=mon.toISOString().slice(0,10);
    if(!weeks[wk])weeks[wk]={checks:{0:{goal:true}},hours:{0:{sleep:7.5}},money:[{id:'cash-'+wk,amt:125.25,note:titles[i%titles.length],ts:new Date(2027,0,1+i,1).toISOString(),opDate:key}],snapshot:{goals:[{id:'goal',label:i<181?'Old routine':'New routine',days:[0,2],time:'21:00'}],minimums:[{id:'sleep',src:'tyweek:sleep',label:'Sleep',target:51,unit:'hrs'}],moneyGoal:i<181?250:500}};
    tasks.push({id:'task-'+key,title:i<titles.length?titles[i]:'BTH film '+key,status:i%4===0?'open':'done',date:key,addedAt:d.toISOString(),doneAt:i%4===0?undefined:new Date(2027,0,2+i,1).toISOString(),estimateMin:30,importance:'normal'});
  }
  tasks.push(...[
    ['spring','2027-03-13','2027-03-14T01:50:00-05:00','2027-03-14T03:20:00-04:00'],
    ['fall','2027-11-06','2027-11-07T01:50:00-04:00','2027-11-07T01:20:00-05:00'],
    ['fall-second','2027-11-06','2027-11-07T01:30:00-05:00','2027-11-07T02:00:00-05:00'],
    ['midnight','2027-01-01','2027-01-02T01:15:00-05:00','2027-01-02T01:45:00-05:00']
  ].map(([id,date,start,end])=>({id,title:titles[0],date,status:'open',when:{start,end},importance:'normal',estimateMin:30})));
  const old=[{id:'routine',label:'Old routine',time:'21:00',days:[1,3]}];
  return app({...hub(tasks),bth_operator_state_v3:{version:3,activeDayId:order.at(-1),order,days,reminders:{fired:{}}},bth_schedule:[{id:'routine',label:'New routine',time:'01:50',days:[6]},{id:'long',label:titles[5],time:'21:00'}],bth_schedule_mine:true,bth_sched_hist:[{until:'2027-06-30',sched:old,cut:300}],bth_tyweek_v1:{version:1,seeded:true,goals:[],minimums:[],moneyGoal:500,weeks},bth_claude_notes:[{text:titles[0],ts:'2027-12-31T20:00:00Z'}],bth_custom_workouts:[{name:titles[0],exercises:[{name:titles[1],sets:3,reps:8}]}]},'2027-12-31T21:00:00-05:00');
}
const records=c=>{c.exportCSV();return csv(c.download.body);};
const section=(rows,header)=>{const at=rows.findIndex(r=>r[0]===header),end=rows.findIndex((r,i)=>i>at&&r.length===1&&r[0]==='');return rows.slice(at+1,end<0?undefined:end);};
const unfolded=b=>b.replace(/\r\n[ \t]/g,'');
const events=b=>unfolded(b).split('BEGIN:VEVENT\r\n').slice(1).map(s=>s.split('END:VEVENT')[0]);
const prop=(e,k)=>e.split('\r\n').find(l=>l.startsWith(k+':'))?.slice(k.length+1);

test('V388 CSV year keeps headers, row widths, days, tasks and money exactly once',()=>{
  const c=year(),rows=records(c),widths=[23,8,5,10,4],heads=['operator_day_id','ty_week_of','money_week_of','task_id','workout'];
  heads.forEach((h,i)=>{assert.equal(rows.find(r=>r[0]===h).length,widths[i]);section(rows,h).forEach(r=>assert.equal(r.length,widths[i],h));});
  const days=section(rows,heads[0]),tasks=section(rows,heads[3]),money=section(rows,heads[2]);
  assert.equal(days.length,365);assert.equal(new Set(days.map(r=>r[1])).size,365);assert.equal(tasks.length,c.hubLoad().tasks.length);assert.equal(new Set(tasks.map(r=>r[0])).size,tasks.length);
  assert.equal(money.length,Object.keys(c.TW.weeks).length);assert.equal(money.reduce((s,r)=>s+Number(r[2]),0),Object.values(c.TW.weeks).reduce((s,w)=>s+c.twMoneyTotal(w),0));
  assert.equal(days[0][1],'2027-01-01');assert.equal(days.at(-1)[1],'2027-12-31');assert.equal(days[0][20],'true');assert.equal(days[1][4],'7.5');
  assert.equal(tasks.find(r=>r[0]==='midnight')[4],'2027-01-01');assert.equal(tasks.find(r=>r[0]==='midnight')[5],'2027-01-02T01:15:00-05:00');
  assert.ok(section(rows,heads[1]).some(r=>r[3]==='Old routine'));assert.ok(section(rows,heads[1]).some(r=>r[3]==='New routine'));
  assert.equal(tasks.find(r=>r[0]==='task-2027-01-01')[1],titles[0]);assert.equal(tasks.find(r=>r[0]==='task-2027-01-03')[1],titles[2]);
});

test('V389 CSV quotes bare CR and neutralizes formula text without changing numeric amounts',()=>{
  const c=year();c.exportCSV();assert.ok(c.download.body.includes('"Review\rcut"'));
  const rows=csv(c.download.body),tasks=section(rows,'task_id');
  assert.equal(tasks.find(r=>r[0]==='task-2027-01-04')[1],"'=1+1");assert.equal(tasks.find(r=>r[0]==='task-2027-01-05')[1],"'+SUM(1,2)");assert.equal(section(rows,'money_week_of')[0][2],'125.25');
});

test('V390 CSV minimum totals match displayed bridged logs and exclude days off',()=>{
  const c=year(),rows=records(c);
  for(const key of Object.keys(c.TW.weeks)){
    const off=Math.round((c.twKeyTime(key)-c.twKeyTime(c.twWeekKey(0)))/(7*864e5)),w=c.twRead(off),m=c.twConfig(w).minimums[0];
    const r=section(rows,'ty_week_of').find(r=>r[0]===key&&r[2]==='minimum');
    assert.equal(Number(r[5]),c.twMinValue(w,m),key);assert.equal(Number(r[6]),c.twMinTarget(m,off));
  }
});

test('V391 ICS has CRLF, UTF-8 folding and escaped text',()=>{
  const c=year();c.OPERATOR_STATE.activeDayId='day-2027-01-01';c.clock('2027-01-01T21:00:00-05:00');c.downloadICS();const b=c.download.body;
  assert.ok(b.endsWith('END:VCALENDAR\r\n'));assert.doesNotMatch(b.replaceAll('\r\n',''),/[\r\n]/);
  for(const l of b.split('\r\n'))assert.ok(Buffer.byteLength(l,'utf8')<=75,l);
  const u=unfolded(b);assert.match(u,/BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:/);
  assert.ok(u.includes('SUMMARY:'+titles[5]));assert.ok(u.includes('SUMMARY:Call\\, "Ty" about owner\'s film\\nSecond line 🏀'));
  c.save('bth_schedule',[{id:'special',label:'a\\b,c;d\r\ne\rf',time:'21:00'}]);c.downloadICS();assert.ok(unfolded(c.download.body).includes('SUMMARY:a\\\\b\\,c\\;d\\ne\\nf\r\n'));
});

test('V392 ICS properties, stable UIDs, recurrence weekdays and UTC DTSTAMP',()=>{
  const c=year();c.OPERATOR_STATE.activeDayId='day-2027-01-01';c.clock('2027-01-01T21:00:00-05:00');c.downloadICS();const es=events(c.download.body),ids=es.map(e=>prop(e,'UID'));
  assert.equal(new Set(ids).size,es.length);assert.ok(ids.every(Boolean));es.forEach(e=>assert.equal(prop(e,'DTSTAMP'),'20270102T020000Z'));
  const routine=es.find(e=>prop(e,'UID')==='bth-schedule-routine@built-to-hoop.com');assert.match(routine,/RRULE:FREQ=WEEKLY;BYDAY=SU/);assert.match(routine,/DTSTART:20270103T015000/);
  assert.doesNotMatch(c.download.body,/TZID/,'routine recurrences deliberately use floating local time');c.downloadICS();assert.deepEqual(events(c.download.body).map(e=>prop(e,'UID')),ids);
});

test('V393 ICS tasks preserve exact instants and positive duration on both DST nights',()=>{
  const c=year();c.OPERATOR_STATE.activeDayId='day-2027-01-01';c.clock('2027-01-01T21:00:00-05:00');c.downloadICS();const es=events(c.download.body);
  const dt=s=>Date.parse(s.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/,'$1-$2-$3T$4:$5:$6Z'));
  for(const id of ['spring','fall','fall-second','midnight']){
    const t=c.hubLoad().tasks.find(t=>t.id===id),e=es.find(e=>prop(e,'UID')==='bth-schedule-task-'+id+'@built-to-hoop.com');
    assert.ok(e,id);assert.equal(dt(prop(e,'DTSTART')),Date.parse(t.when.start),id);assert.equal(dt(prop(e,'DTEND')),Date.parse(t.when.end),id);assert.ok(dt(prop(e,'DTEND'))>dt(prop(e,'DTSTART')));assert.match(e,/TRIGGER:PT0M/);assert.doesNotMatch(e,/RRULE/);
  }
});

test('V394 JSON handoff pins active-day scope, list limits, notes, totals and UI inputs',()=>{
  const c=year(),ui=c.renderWeekReview(),streak=c.gymStreak();c.downloadClaudeHandoff();const b=c.download.body,p=JSON.parse(b),list=plain(c.handoffList());
  assert.equal(c.download.name,'bth-operator-claude-handoff.json');assert.equal(p.labelDate,'2027-12-31');assert.deepEqual(p.log,plain(c.getLog(p.activeDayId)));assert.deepEqual(p.tasks,plain(c.getTasks(p.activeDayId)));assert.deepEqual(p.runningList,list);assert.equal(p.runningList.done.length,30);
  assert.deepEqual(p.notes,plain(c.load('bth_claude_notes')));assert.deepEqual(p.custom_workouts,plain(c.load('bth_custom_workouts')));assert.deepEqual(p.tyWeek,plain(c.TW));
  for(const [k,w] of Object.entries(p.tyWeek.weeks))assert.equal(c.twMoneyTotal(w),c.twMoneyTotal(c.TW.weeks[k]));
  assert.equal(c.gymStreak(),streak);assert.equal(c.renderWeekReview(),ui);assert.doesNotMatch(b,/undefined|NaN|\[object Object\]/);
  assert.equal(p.runningList.open.find(t=>t.date==='2027-01-01'&&t.when)?.when.start,'2027-01-02T01:15:00-05:00');assert.ok(p.runningList.open.some(t=>t.title===titles[0]));
});

test('V395 backfilled money says Added while inside-week dates and totals stay unchanged',()=>{
  const c=app({},'2027-10-05T21:00:00-04:00');c.twOffset=-5;assert.equal(c.twWeekKey(-5),'2027-08-30');
  for(const amt of ['100','25.25']){c.el('tw-amt').value=amt;c.el('tw-note').value='Launch';c.twAddMoney();}
  const w=c.twWeek(-5,false),before=JSON.stringify(w),h=c.twMoneyHtml();assert.equal((h.match(/Added Tuesday, Oct 5/g)||[]).length,2);assert.equal(c.twMoneyTotal(w),125.25);assert.equal(w.money[0].opDate,'2027-10-05');assert.equal(JSON.stringify(w),before);
  w.money.push({id:'inside',amt:5,opDate:'2027-08-31',ts:'2027-10-05T21:00:00-04:00'});const inside=c.twMoneyHtml();assert.match(inside,/>Tuesday, Aug 31<\/div>/);assert.doesNotMatch(inside,/Added Tuesday, Aug 31/);
});

test('V396 legacy money ts uses operator-day week membership and retains its date format',()=>{
  const c=app({},'2027-10-05T21:00:00-04:00');c.twOffset=-5;const w=c.twWeek(-5,true);
  w.money=[{id:'outside',amt:10,ts:'2027-10-06T01:00:00-04:00'},{id:'inside',amt:20,ts:'2027-09-06T01:00:00-04:00'}];
  const before=JSON.stringify(w),h=c.twMoneyHtml();assert.match(h,/>Added Tue Oct 5<\/div>/);assert.match(h,/>Sun Sep 5<\/div>/);assert.doesNotMatch(h,/Added Sun Sep 5/);assert.equal(c.twMoneyTotal(w),30);assert.equal(JSON.stringify(w),before);
});

test('V397 CSV formula-leading titles are text, while negative money stays numeric',()=>{
  const c=year(),w=c.twWeek(0,true);w.money.push({id:'refund',amt:-12.5,ts:'2027-12-31T22:00:00Z',note:'Refund'});
  const rows=records(c);assert.equal(section(rows,'money_week_of').at(-1)[2],'-12.5');assert.equal(section(rows,'task_id').find(r=>r[0]==='task-2027-01-04')[1],"'=1+1");
});
test('V398 ICS long Unicode lines fold within 75 octets without splitting code points',()=>{
  const c=year();c.downloadICS();for(const line of c.download.body.split('\r\n'))assert.ok(Buffer.byteLength(line)<=75,line);assert.ok(unfolded(c.download.body).includes(titles[5]));
});
test('V399 ICS CRLF and bare CR inside labels cannot create content properties',()=>{
  const c=app({bth_schedule_mine:true,bth_schedule:[{id:'special',label:'a\\b,c;d\r\ne\rf',time:'21:00'}]});c.downloadICS();assert.ok(unfolded(c.download.body).includes('SUMMARY:a\\\\b\\,c\\;d\\ne\\nf\r\n'));
});
test('V400 ICS fall-back event never ends before it starts and keeps the second 01:30 instant',()=>{
  const c=year();c.OPERATOR_STATE.activeDayId='day-2027-01-01';c.clock('2027-01-01T21:00:00-05:00');c.downloadICS();const es=events(c.download.body),fall=es.find(e=>prop(e,'UID')==='bth-schedule-task-fall@built-to-hoop.com'),second=es.find(e=>prop(e,'UID')==='bth-schedule-task-fall-second@built-to-hoop.com');
  assert.ok(prop(fall,'DTEND')>prop(fall,'DTSTART'));assert.equal(prop(second,'DTSTART'),'20271107T063000Z');
});

test('V401 CSV goal time matches the routine-derived time shown in This Week',()=>{
  const c=app({bth_schedule_mine:true,bth_schedule:[{id:'lift',label:'Lift',time:'21:00'}]});
  c.twDay=0;c.TW.goals=[{id:'lift-goal',label:'Lift',time:'20:00',days:[0]}];c.twWeek(0,true);
  assert.match(c.twWeekHtml(),/9:00 PM/);const r=section(records(c),'ty_week_of').find(r=>r[3]==='Lift');assert.equal(r[4],c.twGoalTime(c.TW.goals[0]));
});

test('V402 ICS spring-gap first occurrence retains the intended wall time for later recurrences',()=>{
  const c=app({bth_schedule_mine:true,bth_opday_cutoff:'05:00',bth_schedule:[{id:'gap',label:'Night routine',time:'02:30',days:[6]}]},'2027-03-13T21:00:00-05:00');
  c.downloadICS();const e=events(c.download.body)[0];assert.equal(prop(e,'DTSTART'),'20270314T023000');assert.match(e,/RRULE:FREQ=WEEKLY;BYDAY=SU/);assert.equal(prop(e,'DURATION'),'PT30M');
});

test('V403 ICS fall-back routine has a positive exact duration without a backwards wall-time end',()=>{
  const c=app({bth_schedule_mine:true,bth_opday_cutoff:'05:00',bth_schedule:[{id:'fall-routine',label:'Night routine',time:'01:50',days:[6]}]},'2027-11-06T21:00:00-04:00');
  c.downloadICS();const e=events(c.download.body)[0];assert.equal(prop(e,'DTSTART'),'20271107T015000');assert.equal(prop(e,'DURATION'),'PT30M');assert.equal(prop(e,'DTEND'),undefined);
});



test('V404 CSV keeps a week stored under an odd key instead of reading a neighbour week',()=>{
  const snap={goals:[{id:'goal',label:'Odd goal',days:[0],time:'21:00'}],minimums:[{id:'sleep',src:'tyweek:sleep',label:'Sleep',target:51,unit:'hrs'}],moneyGoal:250};
  const c=app({bth_tyweek_v1:{version:1,seeded:true,goals:[],minimums:[],moneyGoal:250,weeks:{'2026-11-11':{checks:{0:{goal:true}},hours:{0:{sleep:6},1:{sleep:5}},money:[],snapshot:snap}}}});
  const rows=section(records(c),'ty_week_of').filter(r=>r[0]==='2026-11-11');
  assert.equal(rows.find(r=>r[2]==='minimum')[5],'11');assert.equal(rows.find(r=>r[2]==='goal'&&r[1]===c.TW_DAYS[0])[5],'1');
});
test('V405 money stored on a day before the listed week also reads Added',()=>{
  const c=app({},'2027-10-05T21:00:00-04:00');c.twOffset=-5;const w=c.twWeek(-5,true);
  w.money=[{id:'early',amt:10,opDate:'2027-08-29',ts:'2027-08-29T21:00:00-04:00'},{id:'first',amt:20,opDate:'2027-08-30',ts:'2027-08-30T21:00:00-04:00'},{id:'last',amt:30,opDate:'2027-09-05',ts:'2027-09-05T21:00:00-04:00'}];
  const h=c.twMoneyHtml();assert.match(h,/>Added Sunday, Aug 29<\/div>/);assert.match(h,/>Monday, Aug 30<\/div>/);assert.match(h,/>Sunday, Sep 5<\/div>/);assert.equal((h.match(/Added /g)||[]).length,1);
});

test('V406 CSV leaves a negative amount alone whether it is stored as text or as a number',()=>{
  const c=year(),w=c.twWeek(0,true);w.money.push({id:'r1',amt:'-12.5',ts:'2027-12-31T22:00:00Z',note:'-12.5 back to a customer'},{id:'r2',amt:-0.0000001,ts:'2027-12-31T22:10:00Z',note:'Rounding'});
  const money=section(records(c),'money_week_of');assert.equal(money.at(-2)[2],'-12.5');assert.equal(money.at(-2)[3],"'-12.5 back to a customer");assert.equal(money.at(-1)[2],'-1e-7');
});
