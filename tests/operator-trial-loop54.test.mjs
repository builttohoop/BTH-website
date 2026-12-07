// Trial loop 39: fixes from the second Codex review (lane AC) of the offline remove. Real page script, fake clock.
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
const go=(c,day)=>{c.clock(day+'T21:00:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;c.welcomeBackHtml();c.todayHoldHtml();c.todayHoldHtml(true);};


const limits=['Review ad spend $300 cap','$500 launch ad budget check','$300 cap','cap of $300','budget $500','$500 budget','under $50','keep ads under $300','$300 limit','limit of $300','$300 ceiling','ceiling $300','$300 max','max $300','$300 maximum','maximum $300','$300 or less','up to $300','at most $300','$1,500.50 cap','Review $300 cap and $500 budget'];
const owed=['pay the editor $200','invoice Dana $450','$45 domain renewal','refund $27','$300 ad spend','budget meeting: pay $200 deposit','$300 cap, pay $50 now','$300 cap, order the banner $50','Order $50, budget $300','capstone $300','budget meeting: order banner $200','$300 capstone course','$300 budgeting course','$300 limited edition print'];
const add=(c,line)=>{c.el('qa-input').value=line;c.lastToast='';return c.quickAdd();};

test('V382 heavy C4 local spending limits keep their amounts and file like tasks without amounts',()=>{
  const c=app();
  for(const line of limits){
    const p=c.parseQuickAdd(line);assert.equal(p.importance,'normal',line);
    assert.equal(p.title,line.charAt(0).toUpperCase()+line.slice(1),line+' keeps title');
    assert.equal(p.date,null,line);assert.equal(p.time,null,line);
  }
});

test('V383 heavy C4 payments, other amounts and explicit money markers stay money',()=>{
  const c=app();
  for(const line of [...owed,'$$ Review ad spend $300 cap','$: Review ad spend $300 cap','money: Review ad spend $300 cap'])
    assert.equal(c.parseQuickAdd(line).importance,'money',line);
});

test('V384 heavy C4 actual quick adds keep caps normal and payments money a month later',()=>{
  for(const line of [...limits,...owed]){
    const c=app(hub([]));c.placeTask=()=>Promise.resolve(true);
    const t=add(c,line);assert.ok(t,line);assert.equal(t.importance,limits.includes(line)?'normal':'money',line);
    c.clock('2026-12-17T21:00:00-05:00');
    assert.equal(c.rankMoneyIdle(t,c.Date.now()),limits.includes(line)?false:true,line+' stale money check');
  }
});

const workWords=['DM','DMs','inbox','comment','comments','replies','customer','customers','subscriber','subscribers','follower','followers','analytics','invoice','invoices','checkout link','checkout page','website','funnel','ad','ads'];
test('V385 change C2 work escapes vacation, trip and holiday references with and without spend',()=>{
  const c=app();
  for(const word of workWords)for(const reference of ['after vacation','before the trip','before holiday gifts']){
    for(const importance of ['normal','money'])assert.equal(c.ckPersonal({id:'x',title:'Review '+word+' '+reference,importance}),false,word+' '+reference+' '+importance);
  }
});

test('V386 change C2 dated DMs quick add stays BTH and personal tasks keep their toast',()=>{
  const c=app(hub([]));const placed=[];c.placeTask=id=>{placed.push(id);return Promise.resolve(true);};
  const t=add(c,'Jul 19: catch up on DMs after vacation');assert.ok(t);
  assert.equal(t.date,'2027-07-19');assert.equal(t.title,'Catch up on DMs after vacation');
  assert.equal(c.ckPersonal(t),false);assert.doesNotMatch(c.lastToast,/Personal, so it stays out/);assert.equal(placed.length,1);
  for(const line of ['book the vacation hotel','pack for vacation','vacation with the kids','dentist','take out the trash','kid time at the park','email the dentist']){
    const p=add(c,line);assert.ok(p,line);assert.equal(c.ckPersonal(p),true,line);
    assert.match(c.lastToast,/Personal, so it stays out of your BTH blocks/,line);
  }
  assert.equal(placed.length,1,'personal tasks never ask for a BTH block');
});

test('V387 change C2 work escapes keep whole-word boundaries and first-half personal rules',()=>{
  const c=app();
  for(const title of ['pack for vacation with adsorbed notes','book the vacation hotel with websitely','email the dentist','review analytics with the kids','reply to customers with family'])
    assert.equal(c.ckPersonal({id:'x',title,importance:'normal'}),true,title);
  // Claude's trims on the lane: a hotel checkout and a flight refund are personal, and "money" alone is no marker.
  for(const title of ['hotel checkout at 11','get the flight refund','vacation refund from the airline','checkout from the hotel before the trip','pharmacy checkout before 6','airbnb checkout at 10'])
    assert.equal(c.ckPersonal({id:'x',title,importance:'normal'}),true,title);
  assert.equal(c.parseQuickAdd('money mindset reel').importance,'normal');
  for(const title of ['reply to DMs','review website after vacation','check ads before the trip','fix the checkout link before vacation'])
    assert.equal(c.ckPersonal({id:'x',title,importance:'normal'}),false,title);
});
