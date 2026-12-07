// Trial loop 85: round 37 (change C1) — an expired urgent pin asks for 30 days, then ranks like any other task.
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
const go=(c,day)=>{c.clock(day+'T21:00:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;};


test('V616 an expired urgent pin asks Keep on top for 30 days, then ranks like any other task',()=>{
  const c=app({bth_cockpit_migrated_v1:true},'2026-12-01T21:00:00-05:00');
  c.placeTask=()=>Promise.resolve(false);
  const add=line=>{c.document.getElementById('qa-input').value=line;return c.quickAdd();};
  const a=add('urgent: resend the access emails');
  // Older no-day work whose automatic keys rank ahead of the urgent task once nothing holds it up.
  const s=c.hubLoad();for(let i=0;i<5;i++)s.tasks.push(c.hubClean({id:'other-'+i,title:'Other BTH work '+i,addedAt:'2026-11-28T12:00:00Z'}));
  s.tasks.forEach(t=>{t.date='';t.when={start:'',end:''};if(t.id.startsWith('other-'))t.addedAt='2026-11-28T12:00:00Z';});c.save(c.HUB_KEY,s);
  assert.equal(c.RANK_URGENT_ASK_DAYS,30);
  const order=()=>c.rankTasks(c.hubLoad().tasks,c.Date.now()).map(t=>t.id);
  // Day 43 after the pin (29 days after it ran out): still asking, still on top.
  go(c,'2027-01-13');
  assert.equal(c.rankUrgentExpired(c.hubFind(a.id),c.Date.now()),true,'inside the ask window');
  assert.match(c.rankListHtml(),/Urgent pin ran out/);assert.equal(order()[0],a.id,'the ask leads the unpinned list');
  // Day 45: the ask is over. No notice, and the task takes its normal place behind older work.
  go(c,'2027-01-15');
  assert.equal(c.rankUrgentExpired(c.hubFind(a.id),c.Date.now()),false,'the ask ends 30 days after the pin ran out');
  assert.doesNotMatch(c.rankListHtml(),/Urgent pin ran out/,'no permanent notice');
  assert.ok(order().indexOf(a.id)>0,'no longer held on top');
  assert.ok(c.hubFind(a.id).status!=='removed'&&c.hubFind(a.id).status!=='done','the task itself stays on the list');
  // Half a year on, still nothing on top from it.
  go(c,'2027-06-01');assert.doesNotMatch(c.rankListHtml(),/Urgent pin ran out/);assert.ok(order().indexOf(a.id)>0);
});
