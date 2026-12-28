// Trial loop 61: round 31 heavy C1, a retype that moves a BTH task to a new day places it. Real page script, fake clock.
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
const NOW='2026-12-06T20:00:00-05:00';
const T=(id,title,date,extra={})=>({id,title,status:'open',importance:'normal',date,estimateMin:30,source:'app',addedAt:'2026-12-01T12:00:00-05:00',fieldsAt:{},...extra});
const tick=()=>new Promise(r=>setImmediate(r));
const live=(tasks)=>{const c=app(hub(plain(tasks)),NOW);c.hubSyncKey=()=>'test-key';c.calls=[];
  c.hubApi=async(m,p,b)=>{c.calls.push({m,p,b:plain(b||{})});if(p!=='/place')return null;
    const t=b.task||c.hubFind(b.id);return{status:200,data:{ok:true,task:{...plain(t),date:b.date,when:{start:b.date+'T21:00:00-05:00',end:b.date+'T21:30:00-05:00'},blockEventId:'thu-deep',fieldsAt:{...(t.fieldsAt||{}),place:'2026-12-06T20:00:05-05:00'}},block:{title:'BTH deep work'}}};};
  return c;};

test('V441 a retype that moves a LATE BTH task to a new day places it in that day\'s block (round 31 heavy C1)',async()=>{
  const c=live([T('news','Outline the newsletter','2026-12-04')]);
  c.el('qa-input').value='Thu: outline the newsletter';const tw=c.quickAdd();
  assert.equal(tw.id,'news','the same task moved, no copy');assert.equal(c.hubLoad().tasks.length,1);
  assert.match(c.lastToast,/^Already on your list · now set for Thu, Dec 10/);
  await tick();
  const place=c.calls.filter(x=>x.p==='/place');
  assert.equal(place.length,1,'one placement asked for');
  assert.equal(place[0].b.date,'2026-12-10');assert.equal(place[0].b.task.id,'news','upsert carries the task');
  const t=c.hubFind('news');assert.equal(t.date,'2026-12-10');assert.equal(t.when.start,'2026-12-10T21:00:00-05:00');assert.equal(t.blockEventId,'thu-deep');
  assert.match(c.lastToast,/^In BTH deep work · Thu, Dec 10 9:00 PM/);
});

test('V442 retypes that must not place: same day, a typed time, a personal task, no sync key',async()=>{
  // same day again: an exact repeat stays a repeat
  const a=live([T('news','Outline the newsletter','2026-12-10')]);
  a.el('qa-input').value='Thu: outline the newsletter';a.quickAdd();await tick();
  assert.equal(a.calls.filter(x=>x.p==='/place').length,0,'no move, no placement');
  // a typed time keeps the typed time on the task
  const b=live([T('news','Outline the newsletter','2026-12-04')]);
  b.el('qa-input').value='Thu: outline the newsletter at 7pm';const bt=b.quickAdd();await tick();
  assert.equal(b.calls.filter(x=>x.p==='/place').length,0);assert.equal(b.hubFind(bt.id).when.start.slice(0,16),'2026-12-10T19:00');
  // a personal errand stays out of BTH blocks
  const p=live([T('wrap','Wrap the gifts','2026-12-04')]);
  p.el('qa-input').value='Thu: wrap the gifts';p.quickAdd();await tick();
  assert.equal(p.calls.filter(x=>x.p==='/place').length,0,'personal is never placed');assert.equal(p.hubFind('wrap').date,'2026-12-10');
  // no sync key: the move is saved and the toast is not replaced
  const o=app(hub(plain([T('news','Outline the newsletter','2026-12-04')])),NOW);
  o.el('qa-input').value='Thu: outline the newsletter';o.quickAdd();await tick();
  assert.equal(o.hubFind('news').date,'2026-12-10');assert.match(o.lastToast,/^Already on your list · now set for Thu, Dec 10/);
});

test('V443 a moved task with no room gets the same answer a fresh add gets',async()=>{
  const c=live([T('news','Outline the newsletter','2026-12-04')]);
  c.hubApi=async(m,p,b)=>p==='/place'?{status:200,data:{ok:false,reason:'no_block',date:b.date,suggestion:null}}:null;
  c.el('qa-input').value='Thu: outline the newsletter';c.quickAdd();await tick();
  assert.equal(c.hubFind('news').date,'2026-12-10','the day he typed is kept, never undated');
  assert.equal(c.lastToast,"Set for Thu, Dec 10. No free BTH block in the next 14 days. It's on your list.");
});
