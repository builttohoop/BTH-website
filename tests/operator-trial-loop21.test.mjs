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

// Lane H, round 13: keep weekday subjects while retaining the existing due-day rules.
test('V180 H1 about, regarding and re: keep weekdays and still date the task',()=>{
  const c=app();
  const days=[['Monday','2026-11-23','2026-11-23'],['Tuesday','2026-11-17','2026-11-24'],['Wednesday','2026-11-18','2026-11-25'],['Thursday','2026-11-19','2026-11-26'],['Friday','2026-11-20','2026-11-27'],['Saturday','2026-11-21','2026-11-28'],['Sunday','2026-11-22','2026-11-29']];
  for(const lead of ['about','regarding','re:'])for(const prefix of ['','this ','next '])for(const [day,date,next] of days){
    const line='call the gym '+lead+' '+prefix+day,p=c.parseQuickAdd(line);
    assert.equal(p.title,'Call the gym '+lead+' '+prefix+day,line);
    assert.equal(p.date,prefix==='next '?next:date,line);
  }
  for(const [line,title,date] of [
    ['post the reel on Saturday','Post the reel','2026-11-21'],
    ['Sat: film the drill','Film the drill','2026-11-21'],
    ['email the leads Friday','Email the leads','2026-11-20'],
    ['call the gym for Saturday','Call the gym','2026-11-21'],
    ['call the gym about tomorrow','Call the gym about','2026-11-17'],
    ['call the gym about on Saturday','Call the gym about','2026-11-21'],
    ['call the gym about Saturday at 10am','Call the gym about Saturday','2026-11-21']
  ]){const p=c.parseQuickAdd(line);assert.equal(p.title,title,line);assert.equal(p.date,date,line);}
  assert.equal(c.parseQuickAdd('call the gym about Saturday at 10am').time,'10:00');
});

test('V181 H2 calendar events and timed personal tasks share chronological rows',()=>{
  const c=app(hub([])),day=c.dayLabelOf(c.OPERATOR_STATE.activeDayId);
  const events=[['shift','Shift','18:00'],['sleep','Sleep','07:30'],['gym','Gym','14:30']].map(([id,title,time])=>({id,title,start:day+'T'+time+':00-05:00',end:day+'T'+time+':00-05:00'}));
  c.calCache=()=>({events});
  const t=c.hubClean({id:'dentist',title:'Dentist',status:'open',date:day,when:{start:day+'T10:00:00-05:00',end:day+'T11:00:00-05:00'}});
  assert.equal(c.ckPersonal(t),true);
  const h=c.ckDayHtml(day,[t]),positions=['7:30 AM','10:00 AM','2:30 PM','6:00 PM'].map(time=>h.indexOf('>'+time+'</span>'));
  assert.ok(positions.every(i=>i>=0),h);
  assert.deepEqual(positions,positions.slice().sort((a,b)=>a-b));
  assert.equal((h.match(/class="ck-ev"/g)||[]).length,3);
  assert.equal((h.match(/class="ck-chip"/g)||[]).length,1);
  assert.ok(h.includes(c.ckChipHtml(t,'d')),'personal task keeps its current chip markup');
  for(const e of events)assert.ok(h.includes('<div class="ck-ev"><span class="ck-time">'+c.esc(c.timeLabelIso(e.start))+'</span><span>'+e.title+'</span></div>'));
});

// H3 is intentionally deferred: prove the existing sync blocker without altering merge rules.
test('V182 H3 deferred because a stale done pull overrides a locally reopened task',()=>{
  const c=app(hub([])),today=c.OPERATOR_STATE.activeDayId,day=c.dayLabelOf(today);
  const t=c.hubClean({id:'film',title:'Film the drill',status:'open',date:day,when:{start:day+'T10:00:00-05:00',end:day+'T10:30:00-05:00'}});
  c.save(c.HUB_KEY,{version:1,schema:2,tasks:[t]});c.hubDone(t.id);
  const done=plain(c.hubFind(t.id));assert.equal(done.status,'done');
  assert.deepEqual(done.fieldsAt,{},'hubEdit does not stamp status or any field timestamp');
  c.cockpitOpenTask='d:'+t.id;
  const h=c.ckDayHtml(day,c.hubLoad().tasks);
  assert.ok(h.includes('onclick="ckTask(\'d\',\'film\')"'),'a timed done chip still opens detail');
  assert.ok(h.includes('id="ck-detail-d-film"'),'the done detail is reachable through the chip');
  assert.equal((h.match(/>REMOVE<\/button>/g)||[]).length,1);
  assert.doesNotMatch(c.doneOnDayHtml(today),/onclick=/,'done-this-day rows do not open detail');
  c.hubEdit(t.id,(s,k)=>{s.tasks[k].status='open';delete s.tasks[k].doneAt;s.tasks[k].fieldsAt.status=new c.Date().toISOString();});
  assert.equal(c.hubFind(t.id).status,'open');assert.equal(c.hubFind(t.id).doneAt,undefined);
  c.hubMerge({tasks:[done]});
  assert.equal(c.hubFind(t.id).status,'done','even a newer local status timestamp cannot beat a stale done pull');
  assert.equal(c.hubFind(t.id).doneAt,done.doneAt);
});

test('V183 H4 Today toggle labels use row text and escape attribute characters',()=>{
  const c=app({bth_schedule:[{id:'read',label:'Reading',time:'20:00',days:[1]},{id:'work',label:'Work shift',time:'22:00',days:[1]}]}),today=c.OPERATOR_STATE.activeDayId;
  c.activeLogKey=today;
  for(const [key,label] of [['reading','Reading'],['working','Working today']]){
    const tags=c.originalToday().match(/<div[^>]+role="button"[^>]*>/g)||[];
    const rows=tags.filter(tag=>tag.includes("toggleField('"+key+"')"));
    assert.equal(rows.length,1);assert.ok(rows[0].includes('class="input-row"'),rows[0]);assert.ok(rows[0].includes('aria-label="'+label+'"'),rows[0]);
  }
  const task='Review "clip" <draft> & notes';
  c.setTasks(today,{tasks:[task],completed:[false]});
  let h=c.renderTasksHtml(),tag=h.match(/<div[^>]+onclick="toggleTask\(0\)"[^>]*>/)[0];
  assert.ok(tag.includes('aria-label="Review &quot;clip&quot; &lt;draft&gt; &amp; notes"'),tag);
  assert.ok(h.includes('>Review &quot;clip&quot; &lt;draft&gt; &amp; notes'),'visible text stays escaped too');
  c.setTasks(today,null);h=c.renderTasksHtml();
  const checks=h.match(/<div[^>]+onclick="checkBackup\(\d+\)"[^>]*>/g)||[];
  assert.equal(checks.length,3);
  for(const [i,label] of ['Review weekly goal','30-min walk',"Message one person you've been meaning to reach"].entries())assert.ok(checks[i].includes('aria-label="'+c.esc(label)+'"'),checks[i]);
});
