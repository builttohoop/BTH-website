// Trial loop 75: Round 35 heavy C3 + C10, the calendar export. Real page script, fake clock.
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
const events=b=>b.replace(/\r\n /g,'').split('BEGIN:VEVENT').slice(1).map(e=>e.split('END:VEVENT')[0]);
const prop=(e,k)=>{const m=e.match(new RegExp('(?:^|\\r\\n)'+k+'[:;]([^\\r\\n]*)'));return m?m[1]:undefined;};
const uid=id=>'bth-schedule-task-'+id+'@built-to-hoop.com';
const cancelled=b=>events(b).filter(e=>/STATUS:CANCELLED/.test(e)).map(e=>prop(e,'UID'));
const task=(id,date,hh,extra={})=>({id,title:id,status:'open',importance:'normal',date,when:{start:date+'T'+hh+':00-05:00',end:date+'T'+hh.slice(0,2)+':30:00-05:00'},createdAt:'2027-11-01T12:00:00.000Z',...extra});
function setup(){
  const c=app({...hub([task('game','2027-11-23','10:00',{personal:true}),task('call','2027-11-24','11:00'),task('done','2027-11-25','12:00'),task('drop','2027-12-02','13:00'),task('untime','2027-12-03','14:00')]),bth_schedule_mine:true,bth_schedule:[{id:'gym',label:'Gym',time:'18:00',days:[2,4]}]},'2027-11-20T21:00:00-05:00');
  go(c,'2027-11-20');c.downloadICS();
  const first=c.download.body;for(const id of ['game','call','done','drop','untime'])assert.ok(first.includes(uid(id)),id+' exported');
  return Object.assign(c,{first});
}
test('V500 a past task, open or personal, is not cancelled on the next export',()=>{
  const c=setup();go(c,'2027-11-28');c.downloadICS();
  assert.deepEqual(cancelled(c.download.body),[]);assert.equal(c.lastToast,'Calendar ready');
  assert.ok(!c.download.body.includes(uid('game')),'a past task is not re-sent either');
});
test('V501 a finished task stays as history, a removed or un-timed one is cancelled',()=>{
  const c=setup();
  c.hubEdit('done',(s,k)=>{s.tasks[k].status='done';});
  c.hubEdit('drop',(s,k)=>{s.tasks[k].status='removed';});
  c.hubEdit('untime',(s,k)=>{s.tasks[k].when=undefined;});
  go(c,'2027-11-21');c.downloadICS();
  assert.deepEqual(cancelled(c.download.body).sort(),[uid('drop'),uid('untime')]);
  assert.match(c.lastToast,/^Calendar ready · 2 removed items marked cancelled/);
});
test('V502 a task deleted from the hub entirely is still cancelled',()=>{
  const c=setup();const s=c.hubLoad();s.tasks=s.tasks.filter(t=>t.id!=='call');c.save('bth_hub_tasks_v1',s);
  go(c,'2027-11-21');c.downloadICS();assert.deepEqual(cancelled(c.download.body),[uid('call')]);
});
test('V505 a past task he removed, or whose time he took off, is still cancelled',()=>{
  const c=setup();
  c.hubEdit('call',(s,k)=>{s.tasks[k].status='removed';});
  c.hubEdit('done',(s,k)=>{s.tasks[k].when=undefined;});
  go(c,'2027-11-28');c.downloadICS();
  assert.deepEqual(cancelled(c.download.body).sort(),[uid('call'),uid('done')]);
});
test('V506 rent with a month in it is a personal bill, like the gym membership',()=>{
  const c=setup(),p=title=>c.ckPersonal({id:'x',title,importance:'money'});
  for(const t of ['Pay the February rent $1200','pay my March rent $1200','Pay the Sept. rent $1200',"pay next month's rent $1200",'Pay the rent $1200'])assert.equal(p(t),true,t);
  for(const t of ['Pay the BTH studio rent $300','Send the February invoice $400'])assert.equal(p(t),false,t);
});
test('V503 an unchanged routine keeps its first start and SEQUENCE across weekly exports',()=>{
  const c=setup(),gym=b=>events(b).find(e=>prop(e,'UID')==='bth-schedule-gym@built-to-hoop.com');
  const s0=prop(gym(c.first),'DTSTART'),q0=prop(gym(c.first),'SEQUENCE');
  go(c,'2027-11-27');c.downloadICS();go(c,'2027-12-04');c.downloadICS();
  const g=gym(c.download.body);assert.equal(prop(g,'DTSTART'),s0);
  // The past tasks left the file, so the file changed once; a second export a week later changes nothing more.
  const q1=prop(g,'SEQUENCE');go(c,'2027-12-11');c.downloadICS();assert.equal(prop(gym(c.download.body),'SEQUENCE'),q1);
  assert.ok(Number(q1)>=Number(q0));
});
test('V504 a changed routine time moves the start and raises SEQUENCE',()=>{
  const c=setup(),gym=b=>events(b).find(e=>prop(e,'UID')==='bth-schedule-gym@built-to-hoop.com');
  go(c,'2027-11-27');c.downloadICS();const before=gym(c.download.body);
  c.save('bth_schedule',[{id:'gym',label:'Gym',time:'06:30',days:[2,4]}]);c.downloadICS();const after=gym(c.download.body);
  assert.match(prop(after,'DTSTART'),/T063000$/);assert.ok(prop(after,'DTSTART')>'20271127');
  assert.ok(Number(prop(after,'SEQUENCE'))>Number(prop(before,'SEQUENCE')));
});
