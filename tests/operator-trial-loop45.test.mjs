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


const NOW='2026-12-03T21:00:00-05:00',DAY='2026-12-04';
const iso=time=>DAY+'T'+time+':00-05:00';
const block={id:'deep',title:'BTH deep work',kind:'block',date:DAY,start:iso('15:00'),end:iso('18:00')};
const second={id:'next',title:'BTH next block',kind:'block',date:DAY,start:iso('18:00'),end:iso('19:00')};
const task=(id,start,end,extra={})=>({id,title:'BTH '+id,date:DAY,status:'open',source:'app',importance:'normal',estimateMin:30,when:{start:iso(start),end:end?iso(end):''},...extra});
const agendaSeed=(tasks,events=[block])=>({...hub(tasks),bth_cal_cache_v1:{events,pulledAt:NOW}});
const ids=tasks=>tasks.map(t=>t.id).join(',');
const agenda=c=>c.dayAgenda(DAY,c.calCache().events,c.hubLoad().tasks);

test('V342 earlier loose time holds the block slot; later outside time stays untagged',()=>{
  const c=app(agendaSeed([task('candidate','15:00','15:30'),task('outside','14:45','15:15')]),NOW),before=JSON.stringify(c.hubLoad().tasks),ag=agenda(c);
  assert.equal(ag.blocks[0].tasks.length,0);assert.equal(ids(ag.loose),'outside,candidate');assert.equal(ag.clash.candidate,'taken');assert.equal(ag.clash.outside,undefined);
  const parts=c.ckDayHtml(DAY,c.hubLoad().tasks).split('Outside a block');
  assert.match(text(parts[0]),/0 tasks · 0 of 180 min/);assert.doesNotMatch(parts[0],/BTH candidate|BTH outside/);
  assert.match(text(parts[1]),/2:45 PM BTH outside 3:00 PM · TIME TAKEN BTH candidate/);assert.equal(JSON.stringify(c.hubLoad().tasks),before);
  const d=app(agendaSeed([task('outside-later','18:00','18:30'),task('inside-earlier','17:45','18:15',{blockEventId:'deep'})]),NOW),dg=agenda(d);
  assert.equal(ids(dg.blocks[0].tasks),'inside-earlier');assert.equal(ids(dg.loose),'outside-later');assert.equal(Object.keys(dg.clash).length,0);
  assert.match(text(d.ckDayHtml(DAY,d.hubLoad().tasks).split('Outside a block')[1]),/6:00 PM BTH outside-later/);
});

test('V343 server time spanning blocks refuses a candidate and preserves server overlaps',()=>{
  const c=app(agendaSeed([task('candidate','18:00','18:30'),task('spanning','17:45','18:15',{blockEventId:'deep'})],[block,second]),NOW),ag=agenda(c);
  assert.equal(ids(ag.blocks[0].tasks),'spanning');assert.equal(ag.blocks[1].tasks.length,0);assert.equal(ids(ag.loose),'candidate');assert.equal(ag.clash.candidate,'taken');assert.equal(ag.clash.spanning,undefined);
  c.cockpitOpenBlock='deep';
  const parts=c.ckDayHtml(DAY,c.hubLoad().tasks).split('Outside a block'),header=text(parts[0]);
  assert.match(header,/BTH deep work 1 task · 30 of 180 min/);assert.match(header,/5:45 PM BTH spanning/);assert.match(header,/BTH next block 0 tasks · 0 of 60 min/);assert.doesNotMatch(parts[0],/BTH candidate/);
  assert.match(text(parts[1]),/6:00 PM · TIME TAKEN BTH candidate/);
  const d=app(agendaSeed([task('server-a','17:45','18:15',{blockEventId:'deep'}),task('server-b','18:00','18:30',{blockEventId:'next'})],[block,second]),NOW),dg=agenda(d);
  assert.equal(ids(dg.blocks[0].tasks),'server-a');assert.equal(ids(dg.blocks[1].tasks),'server-b');assert.equal(Object.keys(dg.clash).length,0);
});

test('V344 personal, done and refused tasks do not hold BTH time; earlier inferred placement does',()=>{
  for(const extra of [{title:'Dentist appointment'},{title:'Dentist appointment',blockEventId:'deep'},{status:'done'},{status:'done',blockEventId:'deep'}]){
    const c=app(agendaSeed([task('candidate','18:00','18:30'),task('control','17:45','18:15',extra)],[block,second]),NOW),ag=agenda(c);
    assert.equal(ids(ag.blocks[1].tasks),'candidate');assert.equal(Object.keys(ag.clash).length,0);
    assert.match(text(c.ckDayHtml(DAY,c.hubLoad().tasks)),/BTH next block 1 task · 30 of 60 min/);
  }
  const c=app(agendaSeed([task('third','15:15','15:45'),task('loser','15:00','15:30'),task('outside','14:45','15:15')]),NOW),ag=agenda(c);
  assert.equal(ids(ag.blocks[0].tasks),'third');assert.equal(ids(ag.loose),'outside,loser');assert.equal(ag.clash.loser,'taken');assert.equal(ag.clash.third,undefined);
  c.cockpitOpenBlock='deep';
  const parts=c.ckDayHtml(DAY,c.hubLoad().tasks).split('Outside a block');assert.match(text(parts[0]),/1 task · 30 of 180 min/);assert.match(text(parts[0]),/3:15 PM BTH third/);assert.match(text(parts[1]),/3:00 PM · TIME TAKEN BTH loser/);
  const other={...second,start:iso('16:00')};
  const d=app(agendaSeed([task('earlier','17:45','18:15'),task('later','18:00','18:30')],[block,other]),NOW),dg=agenda(d);
  assert.equal(ids(dg.blocks[1].tasks),'earlier');assert.equal(dg.clash.later,'taken');
});
