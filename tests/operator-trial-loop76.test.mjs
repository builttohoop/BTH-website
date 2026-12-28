// Trial loop 76: Round 35 heavy C9, timed BTH adds on booked days off (fixed by 3a6a406; these lock it in). Real page script, fake clock.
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
const go=(c,day)=>{c.clock(day+'T21:00:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;};
function setup(){
  const c=app(hub([]),'2026-12-19T21:00:00-05:00');
  c.setOffRange('2026-12-24','2026-12-26');go(c,'2026-12-20');
  c.hubSyncKey=()=> 'test-key';c.hubPush=()=>Promise.resolve(true);c.calls=[];
  c.hubApi=async(method,path,body)=>{c.calls.push({method,path,body});return {status:200,data:{ok:false,reason:'no_block',date:body.date,at:body.date+'T16:00:00-05:00'}};};
  return c;
}
const add=(c,line)=>{c.el('qa-input').value=line;return c.quickAdd();};
test('V510 Christmas timed BTH add asks KEEP or MOVE and names the booked run',()=>{
  const c=setup(),t=add(c,'Fri: call the editor at 4pm');
  assert.equal(t.date,'2026-12-25');assert.equal(c.cockpitSheet?.reason,'days_off');
  assert.match(text(c.placeSheetHtml()),/Fri, Dec 25 is in your days off \(Thu, Dec 24 - Sat, Dec 26\)/);
  assert.match(text(c.placeSheetHtml()),/KEEP IT THERE MOVE TO WED, DEC 23/);
  assert.equal(c.calls.length,0,'wait for the choice before placing');
});
test('V511 KEEP keeps Christmas at the typed 4 PM',()=>{
  const c=setup(),t=add(c,'Fri: call the editor at 4pm');
  assert.equal(c.cockpitSheet?.reason,'days_off');c.placeSheetClose();
  const kept=c.hubFind(t.id);assert.equal(c.cockpitSheet,null);assert.equal(kept.date,'2026-12-25');
  assert.equal(kept.when.start,'2026-12-25T16:00:00-05:00');assert.equal(c.calls.length,0);
});
test('V512 MOVE uses the suggested day and keeps 4 PM',async()=>{
  const c=setup(),t=add(c,'Fri: call the editor at 4pm');
  assert.equal(c.cockpitSheet?.reason,'days_off');const target=c.cockpitSheet.move;
  await c.placeSheetAccept();const moved=c.hubFind(t.id);
  assert.equal(moved.date,target);assert.equal(moved.when.start,target+'T16:00:00-05:00');
  assert.equal(c.calls[0].body.date,target);assert.equal(c.calls[0].body.time,'16:00');
});
test('V513 personal timed item on Christmas stays silent about days off',()=>{
  const c=setup(),t=add(c,'Fri: dentist at 4pm');
  assert.equal(c.cockpitSheet,null);assert.equal(t.date,'2026-12-25');
  assert.equal(t.when.start,'2026-12-25T16:00:00-05:00');
  assert.equal(c.lastToast,'On Fri, Dec 25 4:00 PM. Personal, so it stays out of your BTH blocks');assert.equal(c.calls.length,0);
});
test('V514 timed BTH add on a normal day keeps the existing no-block toast',async()=>{
  const c=setup(),t=add(c,'Tue: call the editor at 4pm');await Promise.resolve();
  assert.equal(c.cockpitSheet,null);assert.equal(t.date,'2026-12-22');assert.equal(t.when.start,'2026-12-22T16:00:00-05:00');
  assert.equal(c.lastToast,'Kept at Tue, Dec 22 4:00 PM on your list. No BTH block covers that time.');
});
test('V515 a personal item retyped onto a day off stays silent, a BTH one retyped there asks',()=>{
  const c=setup();add(c,'dentist');add(c,'film the drill');c.placeSheetClose&&c.cockpitSheet&&c.placeSheetClose();
  const p=add(c,'Fri: dentist at 4pm');assert.equal(c.cockpitSheet,null,'personal twin: no sheet');assert.equal(p.date,'2026-12-25');
  add(c,'Fri: film the drill at 4pm');assert.equal(c.cockpitSheet?.reason,'days_off','BTH twin: sheet');
});
