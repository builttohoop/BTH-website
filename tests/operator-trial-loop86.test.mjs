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


test('V617 a personal bill untouched for a month asks STILL OWED? and says how late it is',()=>{
  const c=app({bth_cockpit_migrated_v1:true},'2026-12-18T21:00:00-05:00');
  c.placeTask=()=>Promise.resolve(false);
  const add=line=>{c.document.getElementById('qa-input').value=line;return c.quickAdd();};
  const bill=add('pay the gym membership $45 today');
  assert.equal(bill.date,'2026-12-18');assert.equal(bill.importance,'money');assert.equal(c.ckPersonal(bill),true);
  const box=()=>c.rankBillsHtml();
  const unranked=()=>assert.equal(c.rankView().ranked.some(t=>t.id===bill.id),false,'the personal bill has no BTH rank');
  assert.match(box(),/id="ck-bills"/);assert.match(text(box()),/Personal bill due · not BTH work DUE TODAY/);unranked();
  go(c,'2026-12-28');
  assert.match(text(box()),/LATE · Fri, Dec 18/);assert.doesNotMatch(box(),/STILL OWED/);
  assert.equal(c.RANK_MONEY_IDLE,30);
  go(c,'2027-01-18');
  assert.match(box(),/id="ck-bills"/);assert.match(text(box()),/Personal bill due · not BTH work STILL OWED\? · 31 days late/);unranked();
  assert.ok(box().includes("ckTask('b','"+bill.id+"')"),'the bill opens in place');
  c.ckTask('b',bill.id);
  assert.ok(box().includes('id="ck-detail-b-'+bill.id+'"'));
  assert.match(text(box()),/Untouched for 30 days\. Still owed\?/);
  assert.ok(box().includes("onclick=\"rankOwed('"+bill.id+"')\">STILL OWED</button>"));
  c.rankOwed(bill.id);
  assert.equal(c.hubFind(bill.id).fieldsAt.owed,new c.Date().toISOString(),'STILL OWED records the renewed answer');
  assert.equal(c.rankMoneyIdle(c.hubFind(bill.id),c.Date.now()),false);
  assert.match(text(box()),/LATE · Fri, Dec 18, 2026/);assert.doesNotMatch(box(),/STILL OWED/);
  go(c,'2027-02-17');
  assert.match(text(box()),/LATE · Fri, Dec 18, 2026/);assert.doesNotMatch(box(),/STILL OWED/,'the answer lasts through the idle limit');
  go(c,'2027-02-18');
  assert.match(box(),/id="ck-bills"/);assert.match(text(box()),/STILL OWED\? · 62 days late/);unranked();
  c.hubDone(bill.id);
  assert.equal(box(),'');assert.doesNotMatch(c.rankListHtml(),/id="ck-bills"/,'paid bills leave the box');
  const spend=add('new gym shoes $60 today');
  assert.equal(c.ckPersonal(spend),true);assert.equal(spend.importance,'money');
  assert.equal(box(),'');assert.doesNotMatch(c.rankListHtml(),/id="ck-bills"/,'personal spend stays out');
});
