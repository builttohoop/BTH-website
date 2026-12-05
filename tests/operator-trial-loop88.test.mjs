// Trial loop 88: round 38 (change C1, quick C3) — idle money asks STILL OWED? on the first screen for 30 days, then waits under the list.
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


test('V619 idle money asks STILL OWED? on the first screen for 30 days, then waits on the line under the list',()=>{
  const c=app({bth_cockpit_migrated_v1:true},'2027-01-04T21:00:00-05:00');
  c.placeTask=()=>Promise.resolve(false);
  const add=line=>{c.document.getElementById('qa-input').value=line;return c.quickAdd();};
  const inv=add('pay the editor invoice $200 today');
  assert.equal(inv.importance,'money');assert.equal(c.ckPersonal(inv),false);
  assert.equal(c.RANK_MONEY_IDLE,30);assert.equal(c.RANK_URGENT_ASK_DAYS,30);
  const on=()=>c.rankView().shown.some(t=>t.id===inv.id);
  const line=()=>{const h=c.rankListHtml(),m=h.match(/<div[^>]*id="ck-owed-hidden"[\s\S]*?<\/div>/);return m?text(m[0]):'';};
  go(c,'2027-02-03');
  assert.equal(c.rankMoneyIdle(c.hubFind(inv.id),c.Date.now()),false);assert.equal(on(),true,'late money shows');
  go(c,'2027-02-05');
  assert.equal(c.rankMoneyIdle(c.hubFind(inv.id),c.Date.now()),true);
  assert.equal(on(),true,'the question shows on the first screen');assert.match(text(c.rankListHtml()),/pay the editor invoice \$200 STILL OWED\?/i);
  assert.equal(line(),'','not named twice');
  go(c,'2027-03-04');
  assert.equal(on(),true,'still asking inside the month');
  go(c,'2027-03-07');
  assert.equal(on(),false,'after a month of asking it leaves the first screen');
  assert.match(line(),/Still owed\? Money untouched 30 days: .*pay the editor invoice/i,'it is named under the list');
  go(c,'2027-12-01');
  assert.equal(on(),false,'an ignored question never takes the first screen back');assert.match(line(),/pay the editor invoice/i);
  c.rankOwed(inv.id);
  assert.equal(c.rankMoneyIdle(c.hubFind(inv.id),c.Date.now()),false);assert.equal(on(),true,'STILL OWED puts it back with money');
  assert.equal(line(),'');
  go(c,'2028-01-02');
  assert.equal(c.rankMoneyIdle(c.hubFind(inv.id),c.Date.now()),true);assert.equal(on(),true,'a fresh STILL OWED answer asks again for a month');
  c.hubDone(inv.id);assert.equal(on(),false);assert.equal(line(),'');
});
