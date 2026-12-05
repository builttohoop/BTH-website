// Trial loop 83: a done made with no signal reaches the server on the next sync (round 36, quick C1).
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

const KEY='bth_hub_unsent_state_v1',NOW='2027-01-13T21:00:00-05:00';
const T=(id,title)=>({id,title,date:'2027-01-13',status:'open',source:'app',importance:'normal',fieldsAt:{},steps:[{text:'call',done:false}]});
const enable=c=>c.save(c.HUB_SYNC_KEY,{key:'review-only-fake-key-0001'});
const settle=async()=>{for(let i=0;i<8;i++)await new Promise(r=>setImmediate(r));};
const response=(status,data)=>({status,ok:status<300,json:async()=>data});
const offline=c=>{c.fetch=async()=>{throw Error('offline');};};
const server=(c,tasks,state=200)=>{const req=[];c.fetch=async(url,r)=>{const b=r.body?JSON.parse(r.body):null;req.push({url,method:r.method,body:b});
  if(r.method==='POST'&&url.endsWith('/tasks/state'))return response(state,{ok:state<300});return response(200,r.method==='GET'?{ok:true,tasks,removed:[]}:{ok:true});};return req;};
test('V605 a done made with no signal waits, survives a reload, and goes up before the next list read',async()=>{
  const pay=T('pay','Pay the videographer $400'),c=app(hub([pay]),NOW);enable(c);offline(c);
  c.hubDone('pay');await settle();
  assert.equal(c.hubLoad().tasks.find(t=>t.id==='pay').status,'done');
  assert.deepEqual(plain(c.load(KEY).pay),{id:'pay',status:'done',steps:[false]});
  assert.match(text(c.hubSyncLine()),/Sync failed, will retry/);
  const f=app({...hub([{...pay,status:'done'}]),[KEY]:plain(c.load(KEY))},NOW);enable(f);
  const req=server(f,[pay]);await f.hubSync();await settle();
  const post=req.findIndex(r=>r.method==='POST'&&r.url.endsWith('/tasks/state')&&r.body.id==='pay'&&r.body.status==='done'),get=req.findIndex(r=>r.method==='GET');
  assert.ok(post>=0,'state sent');assert.ok(get>post,'before the list read');
  assert.equal(Object.keys(f.load(KEY)||{}).length,0);assert.match(text(f.hubSyncLine()),/Synced/);
  assert.equal(f.hubLoad().tasks.find(t=>t.id==='pay').status,'done','server open copy does not reopen it');
});
test('V606 the sync line counts an unsent done as waiting, and a refused send keeps it',async()=>{
  const c=app(hub([T('a','Email the leads')]),NOW);enable(c);const req=server(c,[],500);
  c.hubDone('a');await settle();assert.equal(Object.keys(c.load(KEY)).length,1);
  c.hubSyncState='ok';assert.match(text(c.hubSyncLine()),/1 waiting to sync/);
  await c.hubSync();await settle();assert.equal(Object.keys(c.load(KEY)).length,1,'server error keeps it');
  server(c,[],404);await c.hubSync();await settle();assert.equal(Object.keys(c.load(KEY)||{}).length,0,'server no longer has it');
  assert.ok(req.some(r=>r.url.endsWith('/tasks/state')));
});
test('V607 a newer state replaces the older one; a remove drops it; a new key or forget clears it',async()=>{
  const c=app(hub([T('s','Film the drill'),T('r','Old errand')]),NOW);enable(c);offline(c);
  c.hubStep('s',0);await settle();assert.deepEqual(plain(c.load(KEY).s.steps),[true]);
  c.hubStep('s',0);await settle();assert.deepEqual(plain(c.load(KEY).s.steps),[false]);assert.equal(Object.keys(c.load(KEY)).length,1);
  c.hubDone('r');await settle();assert.ok(c.load(KEY).r);c.hubRemove('r');await settle();assert.equal(c.load(KEY).r,undefined,'remove wins');
  assert.ok(c.load('bth_hub_unsent_removed_v1').r);
  c.localStorage.removeItem=k=>c.localStorage.setItem(k,'null');c.hubForgetSync();assert.equal(Object.keys(c.load(KEY)).length,0);assert.equal(c.hubSyncKey(),'');
  enable(c);c.hubStep('s',0);await settle();assert.equal(Object.keys(c.load(KEY)).length,1);
  c.hubDraft={key:'another-fake-key-00000002'};c.hubSaveSync();await settle();assert.equal(Object.keys(c.load(KEY)||{}).length,0);
});
test('V608 with signal a done goes up at once and nothing waits',async()=>{
  const c=app(hub([T('n','Pay rent')]),NOW);enable(c);const req=server(c,[]);
  c.hubSyncState='error';c.hubDone('n');await settle();assert.match(text(c.hubSyncLine()),/Synced/,'a send that went through clears the failed line');
  assert.ok(req.some(r=>r.url.endsWith('/tasks/state')&&r.body.id==='n'&&r.body.status==='done'));assert.equal(Object.keys(c.load(KEY)||{}).length,0);
});
