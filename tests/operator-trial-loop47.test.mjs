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


const date='2026-12-07',iso=t=>date+'T'+t+':00-05:00';
const events=[{id:'block',title:'BTH deep work',kind:'block',date,start:iso('15:00'),end:iso('18:00')}];
const mk=(id,title,extra={})=>({id,title,date,status:'open',source:'app',importance:'normal',estimateMin:30,...extra});
const live=(tasks,at='15:05',blocks=events)=>app({...hub(tasks),bth_cal_cache_v1:{events:blocks,pulledAt:iso('15:00')}},iso(at));
const lines=c=>[text(c.ckNowHtml()),text(c.ckDayHtml(date,c.hubLoad().tasks))];
const leads=c=>lines(c).map(h=>(h.match(/Nothing placed(?: here)?\. ([^.]+\.)/)||[])[1]||'');

test('V348 live empty blocks prefer today needing a block over ranked money, with list fallback',()=>{
  const money=mk('money','Invoice the camp parents $450',{date:'2026-12-08',importance:'money'});
  const night=[{...events[0],start:iso('16:00'),end:iso('19:00')}];
  const c=live([money,mk('email','Email leads')],'18:30',night);
  assert.equal(c.rankView().shown[0].id,'money');
  for(const lead of leads(c))assert.equal(lead,'Start with: Email leads.');
  const fallback=live([money],'18:30',night);
  for(const lead of leads(fallback))assert.equal(lead,'Start with: Invoice the camp parents $450.');
  const needs=live([money,mk('needs','BTH prepare session',{needsPlace:true,when:{start:iso('19:00'),end:iso('19:30')}})]);
  for(const lead of leads(needs))assert.equal(lead,'Start with: BTH prepare session.');
});

test('V349 on-now loose work wins and a TIME TAKEN task is never suggested, including after the call',()=>{
  const tasks=[mk('call','BTH call editor',{when:{start:iso('14:45'),end:iso('15:15')}}),mk('fix','Fix the checkout link',{importance:'money',when:{start:iso('15:00'),end:iso('15:30')}}),mk('email','Email leads')];
  const c=live(tasks);
  assert.equal(c.dayAgenda(date,events,c.hubLoad().tasks).clash.fix,'taken');
  for(const lead of leads(c)){assert.equal(lead,'On now: BTH call editor.');assert.doesNotMatch(lead,/Fix the checkout link/);}
  assert.match(lines(c)[1],/3:00 PM · TIME TAKEN/);
  c.clock(iso('15:20'));
  for(const lead of leads(c)){assert.equal(lead,'Start with: Email leads.');assert.doesNotMatch(lead,/On now|Fix the checkout link/);}
  const overlap=live([mk('later','BTH later call',{when:{start:iso('14:50'),end:iso('15:20')}}),mk('early','BTH earlier call',{when:{start:iso('14:40')},estimateMin:40})]);
  for(const lead of leads(overlap))assert.equal(lead,'On now: BTH earlier call.');
  overlap.clock(iso('15:20'));
  for(const lead of leads(overlap))assert.doesNotMatch(lead,/On now/);
  const full=live([mk('full','BTH too long',{when:{start:iso('17:00'),end:iso('19:00')}})],'17:05');
  assert.equal(full.dayAgenda(date,events,full.hubLoad().tasks).clash.full,'full');
  for(const h of lines(full)){assert.doesNotMatch(h,/Nothing placed(?: here)?\. (?:Start with|On now):/);}
});

test('V350 done and personal work stay out of suggestions; placed chips and non-live empty text remain',()=>{
  const tasks=[mk('done','BTH finished session',{status:'done'}),mk('personal','Dentist appointment'),mk('work','BTH film drill')];
  const c=live(tasks);assert.equal(c.ckPersonal(c.hubFind('personal')),true);
  for(const lead of leads(c))assert.equal(lead,'Start with: BTH film drill.');
  const empty=live(tasks.slice(0,2));
  assert.match(lines(empty)[0],/Nothing placed in this block yet\./);
  assert.match(lines(empty)[1],/Nothing in this block yet\. Add a task below and name the day\./);
  for(const lead of leads(empty))assert.equal(lead,'');
  const placed=live([...tasks,mk('placed','BTH placed work',{blockEventId:'block',when:{start:iso('15:00'),end:iso('15:30')}})]);
  for(const h of [placed.ckNowHtml(),placed.ckDayHtml(date,placed.hubLoad().tasks)]){assert.match(h,/class="ck-chip/);assert.match(h,/BTH placed work/);assert.doesNotMatch(h,/Nothing placed|Start with:|On now:/);}
  const later=live([mk('work','BTH film drill')],'14:00');
  assert.equal(later.ckNowHtml(),'');
  // Round 33 breaks C1: a block later today names the first list row (was "Nothing in this block yet"), never "On now".
  assert.match(lines(later)[1],/Nothing placed here\. Start with: BTH film drill\./);
  assert.doesNotMatch(lines(later)[1],/On now:|Nothing in this block yet/);
});

// Controls for two cases the mutation run showed untested: a finished or a personal task that is "on now" by
// its typed time. The day view passes every task of the day, so the lead itself has to leave them out.
test('V359 a finished or personal task that is on now by its typed time is never the live block\'s suggestion',()=>{
  const now={when:{start:iso('14:45'),end:iso('15:15')}};
  const done=live([mk('done','BTH call editor',{...now,status:'done'}),mk('email','Email leads')]);
  for(const lead of leads(done)){assert.equal(lead,'Start with: Email leads.');assert.doesNotMatch(lead,/BTH call editor/);}
  const personal=live([mk('dentist','Dentist appointment',now),mk('email','Email leads')]);
  assert.equal(personal.ckPersonal(personal.hubFind('dentist')),true);
  for(const lead of leads(personal)){assert.equal(lead,'Start with: Email leads.');assert.doesNotMatch(lead,/Dentist/);}
  const only=live([mk('done','BTH call editor',{...now,status:'done'}),mk('dentist','Dentist appointment',now)]);
  for(const lead of leads(only))assert.equal(lead,'');
  // The same open BTH task at that time is offered: the two cases above are left out for what they are.
  const open=live([mk('call','BTH call editor',now),mk('email','Email leads')]);
  for(const lead of leads(open))assert.equal(lead,'On now: BTH call editor.');
});
