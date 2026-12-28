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


test('V310 personal items 3+ weeks late wait behind one line and clear with one press (round 26 heavy C4)',()=>{
  const NOW='2027-11-08T21:00:00-05:00',TODAY='2027-11-08';
  const T=(id,title,date,extra={})=>Object.assign({id,title,date,status:'open',importance:'normal',fieldsAt:{}},extra);
  const tasks=[T('christmas','Christmas dinner','2026-12-25'),T('gifts','Christmas gift wrapping','2026-12-20'),
    T('edge21','Call mom','2027-11-07',{when:{start:'2027-10-18T10:00:00-04:00',end:'2027-10-18T11:00:00-04:00'},calEventId:'cal-old'}),
    T('edge20','Dentist appointment','2027-10-19'),T('today','Grocery shopping',TODAY),
    T('bill','pay the gym membership $45','2027-05-01',{importance:'money'}),
    T('bth','BTH film the fall campaign','2027-09-09'),T('done','Christmas dinner done','2026-12-24',{status:'done'})];
  const c=app(hub(plain(tasks)),NOW),draw=()=>c.ckDayHtml(TODAY,c.hubLoad().tasks);
  for(const t of tasks.filter(t=>t.id!=='bth'))assert.equal(c.ckPersonal(t),true,t.title+' is personal');
  assert.equal(c.ckPersonal(tasks.find(t=>t.id==='bth')),false);
  assert.equal(c.rankBills().length,1);assert.equal(c.rankBills()[0].id,'bill');
  assert.equal(c.rankDays(TODAY,'2027-10-18'),21);assert.equal(c.rankDays(TODAY,'2027-10-19'),20);
  let h=draw();
  assert.match(h,/OLD · 3 personal, 3\+ weeks late: still on\?/);assert.match(h,/ck-pold-toggle" aria-expanded="false"/);
  assert.match(h,/Dentist appointment/);assert.match(h,/pay the gym membership \$45/);assert.doesNotMatch(h,/Christmas dinner|Christmas gift wrapping|Call mom|REMOVE ALL OLD PERSONAL/);
  const click=(html,cls)=>{const button=Array.from(html.matchAll(/<button\b[^>]*>/g),m=>m[0]).find(b=>b.includes(cls));assert.ok(button,cls);vm.runInContext(button.match(/onclick="([^"]*)"/)[1],c);};
  click(h,'ck-pold-toggle');h=draw();
  assert.match(h,/ck-pold-toggle" aria-expanded="true"/);assert.match(h,/REMOVE ALL OLD PERSONAL/);
  assert.ok(h.indexOf('Christmas gift wrapping')<h.indexOf('Christmas dinner')&&h.indexOf('Christmas dinner')<h.indexOf('Call mom'),'oldest first, using the timed day');
  assert.equal((h.match(/ck-pold-tools[\s\S]*?<\/div>/)||[''])[0].match(/<button/g).length,1,'one tools button');
  assert.match(draw(),/aria-expanded="true" onclick="cockpitShowPersonalOld/,'open survives redraw');
  assert.doesNotMatch(c.ckDayHtml('2027-11-09',c.hubLoad().tasks),/ck-pold-toggle|Personal, still open/);
  const before=JSON.stringify(plain(c.hubLoad())),sent=[];let said='',redraws=0,duration=0;
  c.hubSendState=(id,status)=>sent.push(id+':'+status);c.renderToday=()=>redraws++;
  c.toast=(msg,ms)=>{c.lastToast=msg;duration=ms;};c.confirm=m=>{said=m;return false;};
  click(h,'onclick="ckRemoveAllOldPersonal()');
  assert.equal(said,'Remove 3 old personal items for good? This cannot be undone. Bills stay.');
  assert.equal(JSON.stringify(plain(c.hubLoad())),before);assert.equal(sent.length,0);assert.equal(redraws,0);assert.equal(c.cockpitShowPersonalOld,true);
  c.confirm=m=>{said=m;return true;};click(h,'onclick="ckRemoveAllOldPersonal()');
  assert.equal(said,'Remove 3 old personal items for good? This cannot be undone. Bills stay.');
  assert.equal(sent.sort().join(','),'christmas:removed,edge21:removed,gifts:removed');
  assert.equal(c.hubLoad().tasks.length,5);
  for(const id of ['edge20','bill','today','bth','done'])assert.equal(JSON.stringify(plain(c.hubLoad().tasks.find(t=>t.id===id))),JSON.stringify(tasks.find(t=>t.id===id)),id+' untouched');
  assert.equal(c.lastToast,'3 old personal removed · 1 newer personal kept · 1 bill kept');assert.equal(duration,4800);assert.equal(redraws,1);assert.equal(c.cockpitShowPersonalOld,false);
  h=draw();assert.doesNotMatch(h,/ck-pold-toggle|REMOVE ALL OLD PERSONAL|Christmas dinner|Christmas gift wrapping|Call mom/);assert.match(h,/Dentist appointment/);assert.match(h,/pay the gym membership \$45/);
  // Only old personal: the subheading remains, singular question, no bill sentence, and no kept suffix.
  const solo=app(hub(plain([tasks[0]])),NOW);let question='';solo.confirm=m=>{question=m;return true;};
  assert.match(solo.ckDayHtml(TODAY,solo.hubLoad().tasks),/Personal, still open<\/div><button[^>]*ck-pold-toggle/);
  assert.equal(solo.ckRemoveAllOldPersonal(),1);assert.equal(question,'Remove 1 old personal item for good? This cannot be undone.');assert.equal(solo.lastToast,'1 old personal removed');assert.equal(solo.hubLoad().tasks.length,0);
  // Two late bills and nothing newer: the toast names the bills alone, and both bills are still there.
  const two=app(hub(plain([tasks[0],tasks[5],T('rent','pay the rent $900','2027-01-01',{importance:'money'})])),NOW);two.confirm=m=>{question=m;return true;};
  assert.equal(two.rankBills().length,2);assert.match(two.ckDayHtml(TODAY,two.hubLoad().tasks),/OLD · 1 personal, 3\+ weeks late: still on\?/);
  assert.equal(two.ckRemoveAllOldPersonal(),1);assert.equal(question,'Remove 1 old personal item for good? This cannot be undone. Bills stay.');assert.equal(two.lastToast,'1 old personal removed · 2 bills kept');
  assert.equal(two.hubLoad().tasks.map(t=>t.id).sort().join(','),'bill,rent');
  // Nothing old: no press, no question.
  const none=app(hub(plain([tasks[3],tasks[5]])),NOW);question='';none.confirm=m=>{question=m;return true;};assert.equal(none.ckRemoveAllOldPersonal(),0);assert.equal(question,'');assert.equal(none.hubLoad().tasks.length,2);
  // Recompute at press time: a task moved after opening stays; newly old tasks enter the count.
  const moved=app(hub(plain([tasks[0],tasks[3]])),NOW);moved.cockpitShowPersonalOld=true;
  const state=plain(moved.hubLoad());state.tasks[0].date=TODAY;state.tasks[1].date='2027-10-18';state.tasks.push(T('removed','Call dad','2026-12-01',{status:'removed'}));moved.save(moved.HUB_KEY,state);
  moved.confirm=m=>{question=m;return true;};assert.equal(moved.ckRemoveAllOldPersonal(),1);assert.equal(question,'Remove 1 old personal item for good? This cannot be undone.');assert.equal(moved.hubLoad().tasks.map(t=>t.id).sort().join(','),'christmas,removed');
  // The existing bulk remover leaves the same removed records and makes the same sync calls, even for calendar tasks.
  const r=app(hub(plain([T('r','BTH film promo','2026-12-01',{when:tasks[2].when,calEventId:'cal-old'})])),NOW),rs=[];
  r.hubSendState=(id,status)=>rs.push(status);assert.equal(r.rankRemoveAllOld(),1);assert.equal(r.hubLoad().tasks.length,0);assert.equal(rs.join(','),'removed');
});
