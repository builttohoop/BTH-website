// Trial loop 81: Round 36 nights C7 / change C7 (stale IN DAYS OFF chip) and change C3 (untouched New item row).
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

const tags=(c,id)=>text(c.rankTagsHtml(c.hubFind(id)));
test('V580 IN DAYS OFF shows through the last day of the break, then the task is just late',()=>{
  const c=setup(),t=add(c);c.placeSheetClose();
  assert.match(tags(c,t.id),/IN DAYS OFF/);
  go(c,'2027-04-12');assert.match(tags(c,t.id),/IN DAYS OFF/);
  go(c,'2027-04-18');assert.match(tags(c,t.id),/IN DAYS OFF/,'last day of the break');
  assert.deepEqual(plain(c.offRunFor('2027-04-12')),{start:'2027-04-10',end:'2027-04-18',n:9},'days he never opened are still part of the break');
  assert.match(text(c.taskDetailHtml(c.hubFind(t.id),'list')),/In your days off/);
  go(c,'2027-04-19');assert.doesNotMatch(tags(c,t.id),/IN DAYS OFF/);assert.match(tags(c,t.id),/LATE/);assert.match(tags(c,t.id),/NEEDS A BLOCK/);
  assert.doesNotMatch(text(c.taskDetailHtml(c.hubFind(t.id),'list')),/In your days off/);
  go(c,'2027-08-20');assert.doesNotMatch(tags(c,t.id),/IN DAYS OFF/,'four months on it has not come back');
});
test('V581 the chip reads the same whether or not he opened the app during the break',()=>{
  const a=setup(),ta=add(a);a.placeSheetClose();
  for(const k of ['2027-04-10','2027-04-11','2027-04-12','2027-04-13','2027-04-14','2027-04-15','2027-04-16','2027-04-17','2027-04-18','2027-04-19','2027-04-20'])go(a,k);
  const b=setup(),tb=add(b);b.placeSheetClose();go(b,'2027-04-20');
  assert.equal(tags(a,ta.id).replace(/\d+ DAYS?/,''),tags(b,tb.id).replace(/\d+ DAYS?/,''));assert.doesNotMatch(tags(a,ta.id),/IN DAYS OFF/);
});
const ROUTINE=()=>({bth_cockpit_migrated_v1:true,bth_schedule_mine:true,bth_schedule:[{id:'wake',label:'Wake up',time:'07:00'},{id:'gym',label:'Gym',time:'18:00',days:[2,4,6]}]});
const editor=(seed,at)=>{const c=app(seed,at);c.schedRerender=()=>{};c.schedRedraw=()=>{};return c;};
const labels=c=>plain(c.getSchedule()).map(i=>i.label);
test('V582 + ADD ITEM then DONE with nothing typed keeps the routine as it was and says so',()=>{
  const c=editor(ROUTINE(),'2026-12-10T12:00:00-05:00');go(c,'2026-12-10');c.schedSetEditing(true);
  c.schedAdd();assert.deepEqual(labels(c),['Wake up','Gym','New item']);
  c.lastToast='';c.schedSetEditing(false);assert.deepEqual(labels(c),['Wake up','Gym']);
  assert.match(c.lastToast,/Schedule saved ✓ · the unnamed new item was not kept/);
});
test('V583 + ADD ITEM then closing the app: the untouched row is gone on the next open',()=>{
  const c=editor(ROUTINE(),'2026-12-10T12:00:00-05:00');go(c,'2026-12-10');c.schedSetEditing(true);c.schedAdd();
  const stored=plain(c.load('bth_schedule'));assert.equal(stored.length,3);
  const next=editor({...ROUTINE(),bth_schedule:stored},'2026-12-11T08:00:00-05:00');go(next,'2026-12-11');
  assert.deepEqual(labels(next),['Wake up','Gym']);
});
test('V584 a row he named, or only re-timed, is kept and loses nothing',()=>{
  const c=editor(ROUTINE(),'2026-12-10T12:00:00-05:00');go(c,'2026-12-10');c.schedSetEditing(true);
  c.schedAdd();c.schedRename(2,'Dinner');c.schedAdd();c.updateSchedTime(3,'18:30');
  c.lastToast='';c.schedSetEditing(false);assert.deepEqual(labels(c),['Wake up','Gym','Dinner','New item']);
  assert.doesNotMatch(c.lastToast,/not kept/);assert.ok(plain(c.getSchedule()).every(i=>!('fresh' in i)));
  go(c,'2026-12-11');assert.deepEqual(labels(c),['Wake up','Gym','Dinner','New item']);
});
test('V585 a day rolling over while the editor is open does not pull the new row out from under him',()=>{
  const c=editor(ROUTINE(),'2026-12-10T12:00:00-05:00');go(c,'2026-12-10');c.schedSetEditing(true);c.schedAdd();
  go(c,'2026-12-11');assert.deepEqual(labels(c),['Wake up','Gym','New item']);
  c.schedRename(2,'Stretch');c.schedSetEditing(false);assert.deepEqual(labels(c),['Wake up','Gym','Stretch']);
});
test('V586 an older saved row called New item (no fresh mark) is never removed',()=>{
  const seed=ROUTINE();seed.bth_schedule.push({id:'c1',label:'New item',time:'09:00'});
  const c=editor(seed,'2026-12-10T12:00:00-05:00');go(c,'2026-12-10');c.schedSetEditing(true);c.schedSetEditing(false);go(c,'2026-12-11');
  assert.deepEqual(labels(c),['Wake up','Gym','New item']);
  // Even when another row was added in the same sitting, only the row added just now can be dropped.
  c.schedSetEditing(true);c.schedAdd();c.schedSetEditing(false);assert.deepEqual(labels(c),['Wake up','Gym','New item']);
  assert.match(c.lastToast,/not kept/);
});
test('V587 a thought typed with no day on a day off waits on the list with no day and never reads late',()=>{
  const c=setup('2027-04-12'),n=c.placements.length,t=add(c,'idea: 12 days of handles series');
  assert.equal(t.date,'');assert.equal(c.hubFind(t.id).date,'');assert.equal(c.cockpitSheet,null);assert.equal(c.placements.length,n,'nothing is placed on a day off');
  assert.match(c.lastToast,/^On your list with no day · today is a day off/);
  for(const k of ['2027-04-14','2027-04-19','2027-06-01']){go(c,k);assert.doesNotMatch(tags(c,t.id),/LATE|IN DAYS OFF|OLD/,k);}
});
test('V588 on a day off, today: or a time still asks KEEP or MOVE; a personal item and a normal day are unchanged',()=>{
  const c=setup('2027-04-12'),t=add(c,'today: send launch email 2');assert.equal(t.date,'2027-04-12');assert.match(text(c.placeSheetHtml()),/KEEP IT THERE/);c.placeSheetClose();
  const u=add(c,'call the sponsor at 9pm');assert.match(c.hubFind(u.id).date,/^2027-04-1[23]$/,'a typed time keeps its day');assert.match(text(c.placeSheetHtml()),/KEEP IT THERE/);c.placeSheetClose();
  const p=add(c,'family beach day');assert.equal(c.ckPersonal(p),true);assert.equal(c.hubFind(p.id).date,'2027-04-12','a personal item keeps today');assert.equal(c.cockpitSheet,null);
  const d=setup('2027-04-05'),m=d.placements.length,v=add(d,'film the drill');assert.equal(v.date,'2027-04-05');assert.equal(d.placements.length,m+1,'a normal day still places it today');
});
