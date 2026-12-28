// Trial loop 77: Round 36 heavy C13, keep the clean running list in view after bulk removal.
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


const hub=tasks=>({bth_cockpit_migrated_v1:true,bth_hub_tasks_v1:{version:1,schema:2,tasks}});
const task=(id,date)=>({id,title:'Film drill '+id,status:'open',importance:'normal',date,addedAt:'2027-01-01T12:00:00-05:00',fieldsAt:{}});
function setup(count=234){
  const tasks=[...Array.from({length:3},(_,i)=>task('fresh'+i,'2027-05-09')),...Array.from({length:count},(_,i)=>task('old'+i,'2027-01-01'))];
  const c=app(hub(tasks),'2027-05-09T12:00:00-04:00');
  c.cockpitShowOld=true;c.scrolls=[];c.draws=0;
  // Install the scroll observer only after rendering, so an early scroll fails.
  c.el('ck-list').scrollIntoView=()=>assert.fail('scroll must follow the render');
  c.renderToday=()=>{
    c.draws++;c.originalToday();
    c.el('ck-list').scrollIntoView=options=>c.scrolls.push({id:'ck-list',options:JSON.parse(JSON.stringify(options)),draws:c.draws});
  };
  return c;
}
test('V520 REMOVE ALL OLD brings the clean running list into view after rendering 234 removals',()=>{
  const c=setup();
  assert.match(c.originalToday(),/REMOVE ALL OLD/);
  assert.equal(c.rankRemoveAllOld(),234);
  assert.deepEqual(c.scrolls,[{id:'ck-list',options:{block:'start'},draws:1}]);
  assert.equal(c.hubLoad().tasks.length,3);assert.equal(c.cockpitShowOld,false);
  assert.match(c.el('tab-today').innerHTML,/id="ck-list"><div class="card-title">RUNNING LIST · 3/);
  assert.doesNotMatch(c.el('tab-today').innerHTML,/REMOVE ALL OLD/);
});
test('V521 removing ONE old row re-renders without bringing the list into view',()=>{
  const c=setup();c.hubRemove('old0');
  assert.equal(c.hubFind('old0'),null);assert.equal(c.draws,1);
  assert.deepEqual(c.scrolls,[]);
});
test('V522 cancelling REMOVE ALL OLD leaves the list and scroll alone',()=>{
  const c=setup();c.confirm=()=>false;
  assert.equal(c.rankRemoveAllOld(),0);assert.equal(c.draws,0);
  assert.equal(c.hubLoad().tasks.length,237);assert.deepEqual(c.scrolls,[]);
});
test('V523 REMOVE ALL OLD with nothing old leaves scroll alone',()=>{
  const c=setup(0);
  assert.equal(c.rankRemoveAllOld(),0);assert.equal(c.draws,0);assert.deepEqual(c.scrolls,[]);
});
