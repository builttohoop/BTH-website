// Trial loop 60: round 31 nights C1, dollar rows survive REMOVE ALL OLD. Real page script, fake clock.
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
const NOW='2027-08-04T21:00:00-04:00';
const T=(id,title,date)=>({id,title,status:'open',importance:'normal',date,addedAt:'2026-12-03T12:00:00-05:00',fieldsAt:{}});
const ids=c=>Array.from(c.hubLoad().tasks,t=>t.id).sort().join(',');

test('V440 REMOVE ALL OLD never deletes a row that names a dollar amount (round 31 nights C1)',()=>{
  let said='';const yes=c=>{c.confirm=m=>{said=m;return true;};return c;};
  const budget=T('budget','$500 launch ad budget check','2026-12-03');
  const chores=[1,2,3,4,5,6].map(i=>T('chore'+i,'Old chore '+i,'2027-0'+(i%5+1)+'-1'+i));
  const c=yes(app(hub(plain([budget,...chores])),NOW));
  assert.equal(c.parseQuickAdd('$500 launch ad budget check').importance,'normal','the round 54 rule stands: a budget is a limit, not money owed');
  assert.equal(c.rankRemoveAllOld(),5);
  assert.equal(said,'Remove 5 of the 6 old tasks for good? This cannot be undone. The 1 with a dollar amount stays: $500 launch ad budget check. Open it to remove it. The 1 old task on your first screen stays.');
  assert.equal(c.lastToast,'5 removed · 1 with a dollar amount kept · 1 old on your first screen kept');
  assert.equal(ids(c),'budget,chore4','the $500 check survives');
  // only the $500 row is behind the line now: nothing removed, nothing asked, and the toast says why
  said='';
  assert.equal(c.rankRemoveAllOld(),0);assert.equal(said,'','no question when nothing would go');
  assert.equal(c.lastToast,'Nothing removed. The 1 with a dollar amount stays: $500 launch ad budget check. Open it to remove it.');
  assert.equal(ids(c),'budget,chore4');
  // several dollar rows: two named, the rest counted, every one kept
  const cash=[T('a','$40 gym bag','2026-12-01'),T('b','Pay $90 hosting','2026-12-02'),T('d','$15 tape','2026-12-03')];
  const m=yes(app(hub(plain([...cash,...chores])),NOW));
  const removed=m.rankRemoveAllOld();assert.ok(removed>0,'the chores behind the line go');
  assert.match(said,/^Remove \d+ of the \d+ old tasks for good\? This cannot be undone\. The 3 with a dollar amount stay: [^·]+ · [^·]+ and 1 more\. Open each to remove it\./);
  assert.match(m.lastToast,/^\d+ removed · 3 with a dollar amount kept/);
  assert.ok(['a','b','d'].every(id=>ids(m).split(',').includes(id)),ids(m));
  // no dollar rows: the words are unchanged
  const n=yes(app(hub(plain(chores)),NOW));
  const gone=n.rankRemoveAllOld();assert.ok(gone>0);assert.match(said,/^Remove (all )?\d+ old tasks?( on your list)? for good\? This cannot be undone\.( The \d+ old tasks? on your first screen stays?\.)?$/);assert.doesNotMatch(n.lastToast,/dollar/);
  // BRING ALL BACK still brings the dollar row back
  const b=yes(app(hub(plain([budget,...chores])),NOW));
  assert.ok(b.rankBringAllBack()>0);assert.equal(b.hubLoad().tasks.find(t=>t.id==='budget').date,'');
});
