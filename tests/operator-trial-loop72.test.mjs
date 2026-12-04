// Trial loop 72: booked days off warn on BTH quick adds and offer a one-tap move.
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
const go=(c,day)=>{c.clock(day+'T21:00:00-04:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;};

const plain=x=>JSON.parse(JSON.stringify(x));
function setup(day='2027-04-05'){
  const c=app({bth_cockpit_migrated_v1:true},'2027-04-02T21:00:00-04:00');
  go(c,'2027-04-02');let asked='';c.confirm=msg=>{asked=msg;return true;};
  assert.equal(c.setOffRange('2027-04-10','2027-04-18'),9);assert.match(asked,/Mark 9 days off\?/);
  assert.equal(c.offPlanned().length,9);go(c,day);
  c.hubPush=()=>{};c.hubSyncKey=()=> 'test-key';c.placements=[];
  c.unplaces=[];c.hubApi=async(method,path,body)=>{
    if(path==='/unplace'){c.unplaces.push(plain(body));return {status:200,data:{ok:true,task:{...plain(c.hubFind(body.id)),date:'',when:undefined}}};}
    assert.equal(path,'/place');c.placements.push(plain(body));
    const task={...plain(c.hubFind(body.task?body.task.id:body.id)),date:body.date,blockEventId:'free-block',when:{start:body.date+'T21:00:00-04:00',end:body.date+'T21:30:00-04:00'}};
    return {status:200,data:{ok:true,task,block:{title:'BTH deep work'}}};
  };
  c.lastToast='';return c;
}
const add=(c,line='Mon Apr 12: send launch email 2')=>{c.document.getElementById('qa-input').value=line;return c.quickAdd();};
const warning=c=>text(c.placeSheetHtml());
function unplaced(c,id,date){const t=c.hubFind(id);assert.equal(t.date,date);assert.ok(!t.blockEventId);assert.ok(!t.calEventId);assert.ok(!t.when||!t.when.start);}

test('V470 booked Apr 10-18 warns for Apr 12 and skips placement',()=>{
  const c=setup(),t=add(c);unplaced(c,t.id,'2027-04-12');assert.equal(c.placements.length,0);
  assert.deepEqual(plain(c.offRunFor(t.date)),{start:'2027-04-10',end:'2027-04-18',n:9});
  assert.match(warning(c),/Mon, Apr 12 is in your days off \(Sat, Apr 10 - Sun, Apr 18\)\./);
  assert.match(warning(c),/KEEP IT THERE MOVE TO FRI, APR 9/);
  assert.match(c.placeSheetHtml(),/class="card ck-sheet".*role="dialog"/);
  assert.doesNotMatch(c.lastToast,/No free BTH block/);
});
test('V470b MOVE re-dates to Apr 9 and runs normal placement',async()=>{
  const c=setup(),t=add(c);await c.placeSheetAccept();assert.equal(c.cockpitSheet,null);
  assert.equal(c.placements.length,1);assert.equal(c.placements[0].date,'2027-04-09');assert.equal(c.placements[0].task.date,'2027-04-09');
  assert.equal(c.hubFind(t.id).date,'2027-04-09');assert.equal(c.hubFind(t.id).blockEventId,'free-block');
});
test('V470c KEEP preserves Apr 12 without placing',()=>{
  const c=setup(),t=add(c);c.placeSheetClose();assert.equal(c.cockpitSheet,null);
  unplaced(c,t.id,'2027-04-12');assert.equal(c.placements.length,0);assert.equal(c.lastToast,'Kept for Mon, Apr 12.');
});
test('V470d personal beach day and Apr 19 BTH work do not warn',async()=>{
  const c=setup(),p=add(c,'Apr 12: family beach day');assert.equal(c.ckPersonal(p),true);assert.equal(c.cockpitSheet,null);assert.equal(c.placements.length,0);
  assert.doesNotMatch(c.taskDetailHtml(p,'l'),/In your days off/);
  const t=add(c,'Apr 19: send launch email 2');await new Promise(resolve=>setImmediate(resolve));
  assert.equal(c.cockpitSheet,null);assert.equal(c.placements.length,1);assert.equal(c.hubFind(t.id).date,'2027-04-19');
});
test('V470e past day-before offers Apr 19, and MOVE places there',async()=>{
  const c=setup('2027-04-12'),t=add(c,'today: send launch email 2');assert.match(warning(c),/MOVE TO MON, APR 19/);
  c.placeSheetClose();unplaced(c,t.id,'2027-04-12');assert.equal(c.placements.length,0);
  const d=setup('2027-04-12'),u=add(d,'today: send launch email 2');await d.placeSheetAccept();assert.equal(d.hubFind(u.id).date,'2027-04-19');assert.equal(d.placements[0].date,'2027-04-19');
});
test('V470f explicit logs extend planned runs, offAuto days do not count',async()=>{
  const c=setup();c.setOffDays(['2027-04-09'],true);c.setLog('2027-04-08',{off:true,offAuto:true});
  assert.deepEqual(plain(c.offRunFor('2027-04-12')),{start:'2027-04-09',end:'2027-04-18',n:10});assert.equal(c.offRunFor('2027-04-08'),null);
  const t=add(c,'Apr 8: draft launch email');await new Promise(resolve=>setImmediate(resolve));assert.equal(c.cockpitSheet,null);assert.equal(c.hubFind(t.id).blockEventId,'free-block');
  c.save('bth_off_planned',[]);assert.deepEqual(plain(c.offRunFor('2027-04-09')),{start:'2027-04-09',end:'2027-04-09',n:1});
});
test('V470g task detail names the break only for a BTH date inside it',()=>{
  const c=setup(),t=add(c),h=c.taskDetailHtml(t,'l');
  assert.match(h,/<div class="input-sub">In your days off \(Sat, Apr 10 - Sun, Apr 18\)\.<\/div>/);
  assert.doesNotMatch(c.taskDetailHtml({...t,date:'2027-04-19'},'l'),/In your days off/);
});
test('V470h moving a late twin into booked leave warns and keeps its identity',async()=>{
  const c=setup(),uploads=[];c.hubPush=ids=>uploads.push(plain(c.hubFind(ids[0])));
  c.save(c.HUB_KEY,{version:1,schema:2,tasks:[c.hubClean({id:'late',title:'Send launch email 2',date:'2027-04-04',status:'open',estimateMin:45,blockEventId:'old-block',calEventId:'old-event',when:{start:'2027-04-04T21:00:00-04:00'}})]});
  const t=add(c);assert.equal(t.id,'late');assert.equal(c.hubLoad().tasks.length,1);unplaced(c,t.id,'2027-04-12');assert.equal(c.placements.length,0);assert.match(warning(c),/MOVE TO FRI, APR 9/);
  // the old Calendar block is taken off his calendar, then the day is kept (not the Worker's back-to-list copy)
  await new Promise(resolve=>setImmediate(resolve));assert.deepEqual(c.unplaces,[{id:'late'}]);
  assert.equal(uploads.length,1);assert.equal(uploads[0].blockEventId,'');assert.equal(uploads[0].calEventId,'');assert.equal(uploads[0].date,'2027-04-12');
  unplaced(c,t.id,'2027-04-12');
  await c.placeSheetAccept();assert.equal(c.hubFind(t.id).date,'2027-04-09');assert.equal(c.placements[0].estimateMin,45);
});
test('V470h2 offline: the unplace waits in the outbox with the day kept',async()=>{
  const c=setup();c.hubApi=async()=>null;
  c.save(c.HUB_KEY,{version:1,schema:2,tasks:[c.hubClean({id:'late',title:'Send launch email 2',date:'2027-04-04',status:'open',blockEventId:'old-block',calEventId:'old-event'})]});
  add(c);await new Promise(resolve=>setImmediate(resolve));
  const box=c.outboxLoad().items;
  assert.ok(box.some(it=>it.op==='unplace'&&it.body.id==='late'&&it.body.keepDay==='2027-04-12'),JSON.stringify(box));
});
// a fresh add has no block, so nothing is unplaced
test('V470h3 a fresh add into the break never calls unplace',()=>{const c=setup();add(c);assert.equal(c.unplaces.length,0);});
test('V470l a past day the app marked off by itself is not a booked break; one he marked is',()=>{
  const c=setup(),a=c.ensureOperatorDay('2027-04-03');c.setLog(a.id,{off:true,offAuto:true});assert.equal(c.offRunFor('2027-04-03'),null);
  const b=c.ensureOperatorDay('2027-04-02');c.setLog(b.id,{off:true});assert.deepEqual(plain(c.offRunFor('2027-04-02')),{start:'2027-04-02',end:'2027-04-02',n:1});
});
test('V470m a personal twin moved into the break is not warned',()=>{
  const c=setup();c.save(c.HUB_KEY,{version:1,schema:2,tasks:[c.hubClean({id:'beach',title:'Family beach day',date:'2027-04-04',status:'open'})]});
  const t=add(c,'Apr 12: family beach day');assert.equal(t.id,'beach');assert.equal(c.ckPersonal(t),true);assert.equal(c.hubFind('beach').date,'2027-04-12');assert.equal(c.cockpitSheet,null);
});
test('V470i no day means today and explicitly off today is warned; replacement keeps it dated',()=>{
  const c=setup();c.setOffDays(['2027-04-05'],true);const t=add(c,'Send launch email 2');
  assert.equal(t.date,'2027-04-05');assert.match(warning(c),/Mon, Apr 5 is in your days off/);assert.match(warning(c),/MOVE TO TUE, APR 6/);
  add(c,'Apr 12: draft BTH newsletter');unplaced(c,t.id,'2027-04-05');assert.match(c.lastToast,/kept for Mon, Apr 5/);
});
test('V470j typed time skips placement on leave and survives MOVE with its duration',async()=>{
  const c=setup(),t=add(c,'Apr 12: send launch email at 9pm');assert.equal(c.placements.length,0);assert.equal(t.date,'2027-04-12');
  await c.placeSheetAccept();assert.equal(c.placements[0].date,'2027-04-09');assert.equal(c.placements[0].time,'21:00');assert.match(c.placements[0].task.when.start,/2027-04-09T21:00/);
});
test('V470k MOVE with no free block keeps its new date and the usual add feedback',async()=>{
  const c=setup(),t=add(c);
  c.hubApi=async(method,path,body)=>({status:200,data:{ok:false,reason:'no_block',date:body.date,suggestion:null}});
  await c.placeSheetAccept();unplaced(c,t.id,'2027-04-09');assert.equal(c.cockpitSheet,null);
  assert.equal(c.lastToast,"Set for Fri, Apr 9. No free BTH block in the next 14 days. It's on your list.");
});
test('V470n a task kept inside the break says IN DAYS OFF, not NEEDS A BLOCK',()=>{
  const c=setup(),t=add(c);c.placeSheetClose();
  const tags=text(c.rankTagsHtml(c.hubFind(t.id)));assert.match(tags,/IN DAYS OFF/);assert.doesNotMatch(tags,/NEEDS A BLOCK/);
  c.hubEdit(t.id,(st,k)=>{st.tasks[k].status='done';});assert.doesNotMatch(text(c.rankTagsHtml(c.hubFind(t.id))),/IN DAYS OFF/);
});
test('V470o a BTH task dated after the break still says NEEDS A BLOCK',()=>{
  const c=setup(),id=add(c,'Mon Apr 19: send launch email 3').id;
  c.hubEdit(id,(st,k)=>{st.tasks[k].blockEventId='';st.tasks[k].when=undefined;});
  const tags=text(c.rankTagsHtml(c.hubFind(id)));assert.match(tags,/NEEDS A BLOCK/);assert.doesNotMatch(tags,/IN DAYS OFF/);
});
