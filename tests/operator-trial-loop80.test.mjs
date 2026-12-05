// Trial loop 80: Round 36 calendar cancellation and booked breaks. Real page script, fake clock.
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


const events=b=>b.replace(/\r\n /g,'').split('BEGIN:VEVENT').slice(1).map(e=>e.split('END:VEVENT')[0]);
const prop=(e,k)=>{const m=e.match(new RegExp('(?:^|\\r\\n)'+k+'[:;]([^\\r\\n]*)'));return m?m[1]:undefined;};
const uid=id=>'bth-schedule-'+id+'@built-to-hoop.com';
const cancelled=c=>events(c.download.body).filter(e=>/STATUS:CANCELLED/.test(e)).map(e=>prop(e,'UID')).sort();
const go=(c,k)=>{c.clock(k+'T12:00:00-04:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;};
const seed=items=>({bth_cockpit_migrated_v1:true,bth_schedule_mine:true,bth_schedule:items});
const routine=[{id:'wake',label:'Wake',time:'08:00'},{id:'gym',label:'Gym',time:'15:00',days:[2,4,6]}];
const event=(c,id)=>events(c.download.body).find(e=>prop(e,'UID')===uid(id));
const ex=(c,id)=>event(c,id).split('\r\n').filter(l=>l.startsWith('EXDATE'));
function removed(){
  const c=app(seed([...routine,{id:'lunch',label:'Lunch',time:'12:00'},{id:'stretch',label:'Stretch',time:'20:00'}]),'2027-05-09T12:00:00-04:00');
  c.downloadICS();go(c,'2027-05-10');c.save('bth_schedule',routine);go(c,'2027-05-11');c.downloadICS();
  assert.deepEqual(cancelled(c),[uid('lunch'),uid('stretch')]);return c;
}
test('V570 May 10 removals survive May 11, May 27 and export three, then expire at 60 days',()=>{
  const c=removed();go(c,'2027-05-27');c.downloadICS();assert.deepEqual(cancelled(c),[uid('lunch'),uid('stretch')]);
  go(c,'2027-07-09');c.downloadICS();assert.equal(cancelled(c).length,2,'59 days since cancellation');
  go(c,'2027-07-10');c.downloadICS();assert.deepEqual(cancelled(c),[],'60 days without resetting the clock');
});
test('V571 Aug 25 removal remains cancelled Sep 15',()=>{
  const c=app(seed(routine),'2027-08-24T12:00:00-04:00');c.downloadICS();go(c,'2027-08-25');c.save('bth_schedule',[routine[0]]);c.downloadICS();assert.deepEqual(cancelled(c),[uid('gym')]);
  go(c,'2027-09-15');c.downloadICS();assert.deepEqual(cancelled(c),[uid('gym')]);
});
test('V572 restoring the same id removes its cancellation immediately',()=>{
  const c=removed();c.save('bth_schedule',[...routine,{id:'lunch',label:'Lunch',time:'12:00'}]);c.downloadICS();assert.deepEqual(cancelled(c),[uid('stretch')]);assert.doesNotMatch(event(c,'lunch'),/STATUS:CANCELLED/);
});
test('V573 unchanged cancellation files keep SEQUENCE and signature on the same and later day',()=>{
  const c=removed(),q=c.load('bth_ics_seq'),sig=c.load('bth_ics_sig');c.downloadICS();assert.equal(c.load('bth_ics_seq'),q);assert.equal(c.load('bth_ics_sig'),sig);
  go(c,'2027-05-27');c.downloadICS();assert.equal(c.load('bth_ics_seq'),q);assert.equal(c.load('bth_ics_sig'),sig);
});
test('V574 May 8 booking May 17-24 excludes eight daily dates and only Tue Thu Sat gym dates',()=>{
  const c=app(seed(routine),'2027-05-08T12:00:00-04:00');assert.equal(c.setOffRange('2027-05-17','2027-05-24'),8);assert.equal(c.lastToast,'8 off days saved');c.downloadICS();
  assert.deepEqual(ex(c,'wake'),Array.from({length:8},(_,i)=>'EXDATE:202705'+(17+i)+'T080000'));
  assert.deepEqual(ex(c,'gym'),['EXDATE:20270518T150000','EXDATE:20270520T150000','EXDATE:20270522T150000']);
  const q=c.load('bth_ics_seq');c.downloadICS();assert.equal(c.load('bth_ics_seq'),q);
});
test('V575 past breaks, non-occurring weekdays and dates beyond 120 days have no EXDATE',()=>{
  const c=app(seed([...routine,{id:'wed',label:'Wednesday',time:'10:00',days:[3]}]),'2027-05-08T12:00:00-04:00');c.setOffRange('2027-05-01','2027-05-07');c.setOffRange('2027-05-17','2027-05-17');
  const last=c.ckAddDays('2027-05-08',120),later=c.ckAddDays(last,1);c.setOffRange(last,later);c.downloadICS();
  assert.deepEqual(ex(c,'wake'),['EXDATE:20270517T080000','EXDATE:'+last.replaceAll('-','')+'T080000']);assert.deepEqual(ex(c,'wed'),[]);
});
test('V576 night items exclude the next calendar date for the booked operator day',()=>{
  const c=app(seed([{id:'night',label:'Night',time:'02:00',days:[1]}]),'2027-05-08T12:00:00-04:00');c.setOffRange('2027-05-17','2027-05-17');c.downloadICS();
  assert.match(event(c,'night'),/DTSTART:20270511T020000/);assert.match(event(c,'night'),/BYDAY=TU/);assert.deepEqual(ex(c,'night'),['EXDATE:20270518T020000']);
});
test('V577 booking changing and clearing show the stale line until re-export',()=>{
  const c=app(seed(routine),'2027-05-08T12:00:00-04:00');c.setOffRange('2027-05-17','2027-05-24');assert.equal(c.icsStale(),false,'no export yet');c.offPlannedClear();c.downloadICS();assert.equal(c.icsStale(),false);
  c.setOffRange('2027-05-17','2027-05-24');assert.equal(c.icsStale(),true);assert.match((c.renderClaude(),c.el('tab-claude').innerHTML),/id="ics-stale"/);c.downloadICS();assert.equal(c.icsStale(),false);assert.doesNotMatch((c.renderClaude(),c.el('tab-claude').innerHTML),/id="ics-stale"/);
  c.setOffRange('2027-05-25','2027-05-25');assert.equal(c.icsStale(),true);c.downloadICS();assert.equal(c.icsStale(),false);c.offPlannedClear();assert.equal(c.icsStale(),true);c.downloadICS();assert.equal(c.icsStale(),false);
});
test('V578 past bookings do not stale an export and old signature values still load',()=>{
  const c=app(seed(routine),'2027-05-08T12:00:00-04:00');c.downloadICS();c.save('bth_ics_sched',c.schedSig(c.getSchedule()));assert.equal(c.icsStale(),false);c.setOffRange('2027-05-01','2027-05-07');assert.equal(c.icsStale(),false);
  c.setOffRange('2027-05-08','2027-05-08');assert.equal(c.icsStale(),true);c.downloadICS();go(c,'2027-05-09');assert.equal(c.icsStale(),false,'passing into history is not an edit');
});
test('V579 one-off tasks stay unchanged and ended cancellations still drop immediately',()=>{
  const c=app({...seed([...routine,{id:'ended',label:'Ended',time:'10:00',until:'2027-05-09'}]),bth_hub_tasks_v1:{version:1,schema:2,tasks:[{id:'call',title:'Call',status:'open',date:'2027-05-18',when:{start:'2027-05-18T10:00:00-04:00'}}]}},'2027-05-08T12:00:00-04:00');c.downloadICS();const before=event(c,'task-call');c.setOffRange('2027-05-17','2027-05-24');c.downloadICS();assert.equal(event(c,'task-call').replace(/SEQUENCE:\d+/,''),before.replace(/SEQUENCE:\d+/,''));assert.deepEqual(ex(c,'task-call'),[]);
  c.save('bth_schedule',routine);c.downloadICS();assert.ok(cancelled(c).includes(uid('ended')));go(c,'2027-05-10');c.downloadICS();assert.ok(!cancelled(c).includes(uid('ended')));
});

test('V590 legacy string export history is retained and survives loading another app instance',()=>{
  const c=app({...seed(routine),bth_ics_exported:['lunch']},'2027-05-11T12:00:00-04:00');c.downloadICS();assert.deepEqual(cancelled(c),[uid('lunch')]);
  const d=app({...seed(routine),bth_ics_exported:JSON.parse(JSON.stringify(c.load('bth_ics_exported'))),bth_ics_seq:c.load('bth_ics_seq'),bth_ics_sig:c.load('bth_ics_sig'),bth_ics_sched:c.load('bth_ics_sched')},'2027-05-27T12:00:00-04:00');d.downloadICS();assert.deepEqual(cancelled(d),[uid('lunch')]);assert.equal(d.load('bth_ics_seq'),c.load('bth_ics_seq'));
});
test('V591 retained task cancellations still obey the existing history check',()=>{
  const c=app({...seed(routine),bth_hub_tasks_v1:{version:1,schema:2,tasks:[{id:'call',title:'Call',status:'open',date:'2027-05-18',when:{start:'2027-05-18T10:00:00-04:00'}}]}},'2027-05-08T12:00:00-04:00');c.downloadICS();c.hubEdit('call',(s,k)=>{s.tasks[k].status='removed';});c.downloadICS();assert.deepEqual(cancelled(c),[uid('task-call')]);
  c.hubEdit('call',(s,k)=>{s.tasks[k].status='done';});c.downloadICS();assert.deepEqual(cancelled(c),[]);
});
test('V592 bounded recurring items only exclude occurrences through their own until date',()=>{
  const c=app(seed([{id:'week',label:'Week',time:'08:00',until:'2027-05-19'}]),'2027-05-08T12:00:00-04:00');c.setOffRange('2027-05-17','2027-05-24');c.downloadICS();assert.deepEqual(ex(c,'week'),['EXDATE:20270517T080000','EXDATE:20270518T080000','EXDATE:20270519T080000']);
});

test('V593 spring DST gap uses the same intended floating wall time as DTSTART',()=>{
  const c=app(seed([{id:'night',label:'Night',time:'02:30',days:[6]}]),'2027-03-13T12:00:00-05:00');c.setOffRange('2027-03-13','2027-03-13');c.downloadICS();assert.match(event(c,'night'),/DTSTART:20270314T023000/);assert.deepEqual(ex(c,'night'),['EXDATE:20270314T023000']);
});
test('V594 the toast names a removal once; later files still cancel it without saying so again',()=>{
  const c=removed();assert.match(c.lastToast,/^Calendar ready · 2 removed items marked cancelled/);
  c.downloadICS();assert.equal(c.lastToast,'Calendar ready');assert.equal(cancelled(c).length,2);
  go(c,'2027-05-27');c.save('bth_schedule',[routine[0]]);c.downloadICS();
  assert.match(c.lastToast,/^Calendar ready · 1 removed item marked cancelled/);assert.equal(cancelled(c).length,3);
});
const week=[...routine,{id:'orient',label:'School orientation',time:'17:30',until:'2027-08-15'}];
test('V595 a one-week item running out, then being dropped, never reads as a routine change',()=>{
  const c=app(seed(week),'2027-08-12T12:00:00-04:00');c.downloadICS();assert.equal(c.icsStale(),false);
  for(const k of ['2027-08-15','2027-08-16','2027-08-22']){go(c,k);assert.equal(c.icsStale(),false,k);}
  go(c,'2027-08-23');c.schedPrune();assert.equal(c.getSchedule().some(i=>i.id==='orient'),false,'dropped a week after its last day');
  assert.equal(c.icsStale(),false,'dropped item');go(c,'2027-09-05');assert.equal(c.icsStale(),false,'three weeks on');
  assert.doesNotMatch((c.renderClaude(),c.el('tab-claude').innerHTML),/id="ics-stale"/);
});
test('V596 a real edit still reads as a change: removed early, extended, or re-timed',()=>{
  const a=app(seed(week),'2027-08-12T12:00:00-04:00');a.downloadICS();a.save('bth_schedule',routine);assert.equal(a.icsStale(),true,'removed before its last day');
  const l=app(seed(week),'2027-08-12T12:00:00-04:00');l.downloadICS();go(l,'2027-08-15');l.save('bth_schedule',routine);assert.equal(l.icsStale(),true,'removed on its last day');
  const b=app(seed(week),'2027-08-12T12:00:00-04:00');b.downloadICS();go(b,'2027-08-17');b.save('bth_schedule',[...routine,{...week[2],until:'2027-08-29'}]);assert.equal(b.icsStale(),true,'extended after it ended');
  const d=app(seed(week),'2027-08-12T12:00:00-04:00');d.downloadICS();go(d,'2027-08-17');d.save('bth_schedule',[{...routine[0],time:'09:00'},routine[1],week[2]]);assert.equal(d.icsStale(),true,'another item re-timed');
  const e=app(seed(week),'2027-08-12T12:00:00-04:00');e.downloadICS();e.save('bth_ics_sched',e.schedSig(e.getSchedule()));go(e,'2027-08-23');e.schedPrune();assert.equal(e.icsStale(),false,'old saved shape');
});
test('V597 the toast counts open tasks with a day but no time; timed, done, past and no-day tasks are not counted',()=>{
  const T=(id,o)=>({id,title:id,status:'open',importance:'normal',addedAt:'2027-05-01T12:00:00-04:00',fieldsAt:{},...o});
  const tasks=[T('timed',{date:'2027-05-10',when:{start:'2027-05-10T18:00:00-04:00',end:'2027-05-10T18:30:00-04:00'}}),T('dayonly',{date:'2027-05-11'}),T('today',{date:'2027-05-08'}),
    T('done',{date:'2027-05-12',status:'done'}),T('past',{date:'2027-05-02'}),T('noday',{date:''}),T('gone',{date:'2027-05-12',status:'removed'})];
  const c=app({...seed(routine),bth_hub_tasks_v1:{version:1,schema:2,tasks}},'2027-05-08T12:00:00-04:00');c.downloadICS();
  assert.equal(c.lastToast,'Calendar ready · 2 tasks with a day but no time are not in the file');assert.ok(event(c,'wake'));assert.equal(events(c.download.body).filter(e=>/task-timed/.test(e)).length,1);
  const s=c.hubLoad();s.tasks=s.tasks.filter(t=>t.id!=='today');c.save('bth_hub_tasks_v1',s);c.downloadICS();assert.equal(c.lastToast,'Calendar ready · 1 task with a day but no time is not in the file');
  c.save('bth_schedule',[routine[0]]);c.downloadICS();assert.match(c.lastToast,/^Calendar ready · 1 removed item marked cancelled\. If one stays, delete it in your calendar app\. 1 task with a day but no time is not in the file$/);
});
