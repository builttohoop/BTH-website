// Trial loop 15: a weekday in front of a closing amount is the due day (round 13, quick C1). Real page script, fake clock.
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.TZ='America/New_York';
const html=readFileSync(new URL('../bth-operator-v2.html',import.meta.url),'utf8');
const mainSource=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
const source=mainSource.split("document.addEventListener('keydown'")[0];
function app(seed={}, instant='2026-11-26T21:40:00-05:00'){
  let now=+new Date(instant), seq=0, timers=new Map(), storage=new Map(Object.entries(seed).map(([k,v])=>[k,JSON.stringify(v)]));
  class Clock extends Date { constructor(...a){super(...(a.length?a:[now]));} static now(){return now;} }
  const elements=new Map();
  const el=id=>{if(!elements.has(id))elements.set(id,{innerHTML:'',textContent:'',value:'',style:{},classList:{add(){},remove(){},toggle(){}},querySelectorAll(){return[];}});return elements.get(id);};
  const c=vm.createContext({Date:Clock,console,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),key:i=>[...storage.keys()][i],get length(){return storage.size;}},document:{getElementById:el,querySelectorAll:()=>[],querySelector:()=>null},setTimeout:fn=>{timers.set(++seq,fn);return seq;},clearTimeout:id=>timers.delete(id),confirm:()=>true,window:{matchMedia:()=>({matches:false}),navigator:{}},Notification:class{static permission='granted';constructor(){c.shown++;}},shown:0});
  vm.runInContext(source,c);c.window.Notification=c.Notification;
  c.document.addEventListener=()=>{};c.document.body={};c.window.addEventListener=()=>{};c.navigator={};c.location={protocol:'file:'};c.setInterval=()=>{};c.MutationObserver=class{observe(){}};
  c.toast=msg=>{c.lastToast=msg;};c.renderToday=()=>{};c.renderWeek=()=>{};c.renderNutrition=()=>{};c.renderMicroSummary=()=>{};c.twRefreshSum=()=>{};c.schedRerender=()=>{};
  return Object.assign(c,{clock:s=>now=+new Date(s),el});
}

// Thu Nov 26 2026, 21:40: the trial's own line and its neighbours.
for(const [n,line,date,title] of [
 [120,'pay the editor invoice Fri $300','2026-11-27','pay the editor invoice $300'],
 [121,'pay the editor invoice Friday $300.','2026-11-27','pay the editor invoice $300.'],
 [122,'renew the domain Mon $24','2026-11-30','renew the domain $24'],
 [123,'refund the camp parent Tue $1,250.50','2026-12-01','refund the camp parent $1,250.50'],
 [124,'send the sponsor invoice Sat $2k','2026-11-28','send the sponsor invoice $2k']
])test(`V${n} "${line}" is due that day and drops the day word`,()=>{
 const c=app(),p=c.parseQuickAdd(line);
 assert.equal(p.date,date);assert.equal(p.title.toLowerCase(),title.toLowerCase());assert.equal(p.importance,'money');
});
test('V125 the saved task is dated, goes LATE the day after, and is not STILL OWED',()=>{
 const c=app();c.placeTask=()=>{};c.el('qa-input').value='pay the editor invoice Fri $300';const t=c.quickAdd();
 assert.equal(t.date,'2026-11-27');assert.doesNotMatch(t.title,/\bFri\b/);
 c.clock('2026-11-28T21:00:00-05:00');c.autoRollover();assert.match(c.rankTagsHtml(t),/LATE/);assert.doesNotMatch(c.rankTagsHtml(t),/STILL OWED/);
});
test('V126 a day word inside the title still stays in the title',()=>{
 const c=app();
 for(const line of ['hooks for Friday carousel','post the Sat $5 deal','Black Friday email $20 off','film the Friday $5 drill promo']){
  const p=c.parseQuickAdd(line);assert.equal(p.date,null,line);
 }
 assert.equal(c.parseQuickAdd('pay the editor invoice $300').date,null,'no day word, no date');
 assert.equal(c.parseQuickAdd('pay the editor invoice Fri 5pm $300').date,'2026-11-27','time before the amount');
});
