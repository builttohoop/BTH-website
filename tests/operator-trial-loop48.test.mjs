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



const AT='2026-12-07T12:00:00-05:00',TITLE='Fix the checkout link';
const mk=(id,date,extra={})=>({id,title:TITLE,date,status:'open',source:'app',importance:'normal',estimateMin:30,...extra});
const add=(c,line)=>{c.el('qa-input').value=line;return c.quickAdd();};
const preview=(c,line)=>String(c.qaSummary(c.parseQuickAdd(line)));
const pinned=(c,id)=>c.rankPinned(c.hubFind(id),c.Date.now());
const timed=(id,hour)=>mk(id,'2026-12-10',{when:{start:'2026-12-10T'+hour+':00:00-05:00',end:'2026-12-10T'+hour+':30:00-05:00'}});

test('V351 exact timed twin is repeated and pinned in either storage order; untimed retypes pick earliest',()=>{
  for(const tasks of [[timed('three','15'),timed('five','17')],[timed('five','17'),timed('three','15')]]){
    const c=app(hub(tasks),AT),line='urgent thu: fix the checkout link at 5pm';
    assert.equal(preview(c,line),'Already on your list · goes on top for 14 days');
    assert.equal(add(c,line).id,'five');assert.equal(pinned(c,'five'),true);assert.equal(pinned(c,'three'),false);
    assert.equal(c.hubFind('three').when.start,tasks.find(t=>t.id==='three').when.start);
    assert.equal(c.hubFind('five').when.start,tasks.find(t=>t.id==='five').when.start);
  }
  for(const tasks of [[timed('five','17'),timed('three','15')],[timed('three','15'),timed('five','17')]]){
    const c=app(hub(tasks),AT);assert.equal(add(c,'urgent thu: fix the checkout link').id,'three');assert.equal(pinned(c,'five'),false);
  }
  const c=app(hub([timed('three','15'),mk('untimed','2026-12-10'),mk('tie','2026-12-10')]),AT);
  assert.equal(add(c,'urgent thu: fix the checkout link').id,'untimed');assert.equal(pinned(c,'tie'),false);
});

test('V352 the typed day personal twin blocks pinning and leaves other days alone',()=>{
  const c=app({...hub([mk('bth','2026-12-08'),mk('personal','2026-12-10')]),bth_personal_over:{personal:true}},AT),line='urgent thu: fix the checkout link';
  assert.equal(c.ckPersonal(c.hubFind('personal')),true);assert.equal(preview(c,line),'Already saved as personal');
  assert.equal(add(c,line),null);assert.equal(c.lastToast,'Already saved as personal');assert.equal(pinned(c,'personal'),false);assert.equal(pinned(c,'bth'),false);
  assert.equal(c.hubFind('bth').date,'2026-12-08');assert.equal(c.hubFind('personal').date,'2026-12-10');
  // With no same-day or late task, wording and pinning follow the future duplicate that satisfies the filter.
  const f=app({...hub([mk('personal','2026-12-10'),mk('bth','2026-12-08')]),bth_personal_over:{personal:true}},AT);
  assert.equal(preview(f,'urgent: fix the checkout link'),'Already saved as personal');assert.equal(add(f,'urgent: fix the checkout link'),null);
  assert.equal(f.lastToast,'Already saved as personal');assert.equal(pinned(f,'bth'),false);
});

test('V353 a late twin wins over a future duplicate in preview and ADD',()=>{
  const c=app(hub([mk('late','2026-12-01'),mk('future','2026-12-10')]),AT),line='fix the checkout link';
  assert.equal(preview(c,line),'Already on your list · moves to '+c.dayLabelFar(c.ckToday()));
  assert.equal(add(c,line).id,'late');assert.equal(c.hubFind('late').date,c.ckToday());assert.equal(c.hubFind('future').date,'2026-12-10');
  assert.equal(c.lastToast,'Already on your list · now set for '+c.dayLabelFar(c.ckToday()));
});

test('V354 preview new repeat and move kinds match ADD across the six retype cases',()=>{
  const cases=[
    [mk('one','2026-12-01'),'fix the checkout link','move','2026-12-07'],
    [mk('one','2026-12-10'),'fix the checkout link','repeat','2026-12-10'],
    [mk('one','2026-12-08'),'thu: fix the checkout link','move','2026-12-10'],
    [mk('one','2026-12-10'),'thu: fix the checkout link','repeat','2026-12-10'],
    [timed('one','15'),'thu: fix the checkout link at 5pm','move','2026-12-10'],
    [null,'fix the checkout link','new','2026-12-07']
  ];
  for(const [task,line,kind,date] of cases){
    const c=app(hub(task?[task]:[]),AT),sum=preview(c,line),seen=sum.includes(' · moves to ')?'move':sum.startsWith('Already ')?'repeat':'new';
    assert.equal(seen,kind,line);const result=add(c,line);
    if(kind==='repeat'){assert.equal(result,null);assert.equal(c.lastToast,sum);}
    else {assert.ok(result);assert.equal(result.date,date);if(kind==='move'){assert.equal(result.id,'one');const label=sum.split(' · moves to ')[1];assert.ok(c.lastToast.includes(' · now set for '+label));}else assert.notEqual(result.id,'one');}
    assert.equal(c.hubLoad().tasks.length,1);if(kind!=='new')assert.equal(c.hubLoad().tasks[0].date,date);
    if(task&&task.when)assert.equal(new c.Date(c.hubFind('one').when.start).getHours(),17);
  }
});

// Codex review AL1: on a Monday, "mon: <task already on today>" previewed "moves to next Mon, Dec 14" while ADD
// refused the move. The same-weekday guard now lives in qaResolve, so the preview and ADD read one answer.
test('V364 a bare weekday naming today: the preview and ADD agree that today\'s task stays put',()=>{
  const capture=c=>{c.toast=(msg,ms)=>{c.lastToast=msg;c.lastToastMs=ms;};};
  let c=app(hub([mk('today','2026-12-07')]),AT);capture(c);
  const line='mon: fix the checkout link';
  assert.equal(preview(c,line),'Already on today\'s list · for next week, type next Mon:');
  const before=JSON.stringify(c.hubFind('today'));
  assert.equal(add(c,line).id,'today');
  assert.equal(JSON.stringify(c.hubFind('today')),before,'nothing on the task changes');
  assert.equal(c.lastToast,'Already on today\'s list. For next week, type next Mon: ...');assert.equal(c.lastToastMs,4600);
  assert.equal(c.hubLoad().tasks.length,1);
  // "next mon" is the way to move it, and the preview says so.
  assert.equal(preview(c,'next mon: fix the checkout link'),'Already on your list · moves to Mon, Dec 14');
  assert.equal(add(c,'next mon: fix the checkout link').date,'2026-12-14');
  // A typed time still ahead today is not a bare weekday: it sets today's task to that time, as the preview says.
  c=app(hub([mk('today','2026-12-07')]),AT);
  assert.equal(preview(c,'mon: fix the checkout link at 3pm'),'Already on your list · moves to Mon, Dec 7 3:00 PM');
  const set=add(c,'mon: fix the checkout link at 3pm');
  assert.equal(set.id,'today');assert.equal(set.date,'2026-12-07');assert.equal(+new Date(set.when.start),+new Date('2026-12-07T15:00:00-05:00'));
  // A typed time already past today means next week, and with a time it does move there.
  c=app(hub([mk('today','2026-12-07')]),'2026-12-07T21:00:00-05:00');
  assert.match(preview(c,'mon: fix the checkout link at 3pm'),/^Already on your list · moves to Mon, Dec 14 3:00 PM$/);
  assert.equal(add(c,'mon: fix the checkout link at 3pm').date,'2026-12-14');
  // Nothing on today: a twin on another day moves to next week, and a new task is new.
  c=app(hub([mk('wed','2026-12-09')]),AT);
  assert.equal(preview(c,line),'Already on your list · moves to next Mon, Dec 14');
  assert.equal(add(c,line).date,'2026-12-14');
  c=app(hub([]),AT);
  assert.doesNotMatch(preview(c,line),/Already/);
  // A finished task on today is not today's task any more.
  c=app(hub([mk('today','2026-12-07',{status:'done'})]),AT);
  assert.doesNotMatch(preview(c,line),/Already/);
  // Urgent on today's task: it stays today and goes on top, and the preview says both.
  c=app(hub([mk('today','2026-12-07'),{...mk('other','2026-12-07'),title:'Email the camp list'}]),AT);capture(c);
  assert.equal(preview(c,'urgent mon: fix the checkout link'),'Already on today\'s list · goes on top for 14 days · for next week, type next Mon:');
  assert.equal(pinned(c,'today'),false);
  assert.equal(add(c,'urgent mon: fix the checkout link').id,'today');
  assert.equal(c.hubFind('today').date,'2026-12-07');assert.equal(pinned(c,'today'),true);
  assert.equal(c.lastToast,'Already on today\'s list · now on top for 14 days. For next week, type next Mon: ...');
  // A personal task on today is never pinned.
  c=app(hub([{...mk('p','2026-12-07'),title:'Dentist appointment'}]),AT);capture(c);
  assert.equal(c.ckPersonal(c.hubFind('p')),true);
  assert.equal(preview(c,'urgent mon: dentist appointment'),'Already on today\'s list · for next week, type next Mon:');
  assert.equal(add(c,'urgent mon: dentist appointment').id,'p');assert.equal(pinned(c,'p'),false);
  assert.equal(c.lastToast,'Already on today\'s list. For next week, type next Mon: ...');
});
