// Trial loop 19: Today stays fast after a year of logs (round 13, nights C8). Real page script, fake clock.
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

test('V192 K1 no-block wording names typed days and repeats in full only on a new operator day',async()=>{
  const c=app(hub([]));c.hubSyncKey=()=> 'test';c.hubApi=()=>Promise.resolve({status:200,data:{ok:false,reason:'no_block'}});
  const add=async line=>{c.el('qa-input').value=line;const t=c.quickAdd();await Promise.resolve();return t;};
  const t=await add('Tue: plan the week content');
  const full="No free BTH block in the next 14 days. It's on your list.";
  assert.equal(c.lastToast,'Set for '+c.dayLabel(t.date)+'. '+full);
  const t2=await add('Tue: edit the dunk clip');assert.equal(c.lastToast,'Set for '+c.dayLabel(t2.date)+'. Still no free block.');
  await add('film the warmup');assert.equal(c.lastToast,'On your list. Still no free block.');
  c.clock('2026-11-17T02:00:00-05:00');c.autoRollover();
  await add('write the caption');assert.equal(c.lastToast,'On your list. Still no free block.','calendar midnight does not reset the operator day');
  go(c,'2026-11-17');await add('edit the reset reel');assert.equal(c.lastToast,full);
  const n=app(hub([{id:'first',title:'Film',status:'open'}]));n.placeNoRoom('first',{reason:'no_block'},{},false,false);assert.equal(n.lastToast,full);
  const d=app(hub([{id:'dated',title:'Film',status:'open',date:'2026-11-18'}]));d.placeNoRoom('dated',{reason:'no_block'},{date:'2026-11-18'},false,false);
  assert.equal(d.lastToast,full,'a day he did not type is not named');
});

test('V193 K2 task reminders and BTH banners distinguish one minute from ten minutes late',()=>{
  for(const minutes of [1,2,10])for(const kind of ['task','block']){
    const start='2026-11-16T16:45:00-05:00',end='2026-11-16T17:45:00-05:00';
    const c=app(hub(kind==='task'?[{id:'clip',title:'Edit the dunk clip',status:'open',date:'2026-11-16',when:{start,end}}]:[]));
    c.clock('2026-11-16T16:'+String(45+minutes).padStart(2,'0')+':00-05:00');c.autoRollover();c.notify=()=>false;
    if(kind==='block')c.calCache=()=>({events:[{id:'block',title:'BTH content',start,end}]});
    c.reminderTick();
    const title=kind==='task'?'Edit the dunk clip —':'BTH content',tail=minutes>=2?' started '+minutes+' min ago':' starts now';
    assert.equal(c.lastToast,title+tail+(kind==='task'?'.':''));
    if(minutes>=2)assert.doesNotMatch(c.lastToast,/starts now/);
    const count=c.toasts;c.reminderTick();assert.equal(c.toasts,count,'only shown once');
  }
});

test('V194 K3 BTH weekly row explains typed and finished-task hours without changing its total',()=>{
  const c=app(hub([]));const m={id:'bth-min',src:'tyweek:bth',label:'BTH deep work',unit:'hrs',target:4};c.TW.minimums=[m];c.TW.goals=[];c.twOffset=0;
  const monday=c.OPERATOR_STATE.activeDayId;c.activeLogKey=monday;
  const tasks=Array.from({length:4},(_,i)=>({id:'done'+i,title:'BTH edit '+i,status:'open',estimateMin:30,date:c.dayLabelOf(monday)}));
  c.save(c.HUB_KEY,{version:1,schema:2,tasks});for(const t of tasks)c.hubDone(t.id);
  go(c,'2026-11-22');const sunday=c.OPERATOR_STATE.activeDayId;c.setLog(sunday,{bthHrs:'1.5'});c.twBridgeIn('bthHrs','1.5',sunday);
  let w=c.twRead(0),total=c.twMinValue(w,m),h=c.twWeekHtml();assert.equal(total,3.5);assert.match(text(h),/BTH deep work 1\.5 typed \+ 2 from finished tasks.*3\.5\/4 hrs/);
  const split=text(h).match(/([\d.]+) typed \+ ([\d.]+) from finished tasks/);assert.equal(Number(split[1])+Number(split[2]),total);assert.equal((h.match(/from finished tasks/g)||[]).length,1);
  // Typing the same hours for Monday overrides its task estimate: the total is unchanged, the note goes away.
  c.setLog(monday,{bthHrs:'2'});c.twBridgeIn('bthHrs','2',monday);assert.equal(c.twMinValue(c.twRead(0),m),3.5);assert.doesNotMatch(c.twWeekHtml(),/from finished tasks/);
  c.setLog(monday,{bthHrs:'0'});c.twBridgeIn('bthHrs','0',monday);c.setLog(sunday,{bthHrs:'0'});c.twBridgeIn('bthHrs','0',sunday);assert.equal(c.twMinValue(c.twRead(0),m),0);assert.doesNotMatch(c.twWeekHtml(),/from finished tasks/);
});

test('V195 K4 a held streak above best explains its unbanked days on that streak only',()=>{
  const c=app({bth_best_bth:1,bth_best_gym:20,bth_best_read:3});
  c.setLog(c.OPERATOR_STATE.activeDayId,FULL);go(c,'2026-11-17');c.setLog(c.OPERATOR_STATE.activeDayId,FULL);
  go(c,'2026-11-20');c.setLog(c.OPERATOR_STATE.activeDayId,FULL);
  const sb=c.updateBests();assert.ok(sb.held);assert.ok(sb.cur.bth>sb.best.bth);assert.equal(sb.cur.read,sb.best.read);assert.ok(sb.cur.gym<sb.best.gym);
  const h=c.renderWeekReview(),rows=[...h.matchAll(/<div class="streak-stat">([\s\S]*?)<\/div><\/div>/g)].map(m=>text(m[1]));assert.equal(rows.length,3);
  assert.match(rows[0],new RegExp('BTH best '+sb.best.bth+' · not banked yet'));assert.match(rows[1],/Gym best 20$/);assert.match(rows[2],/Read best 3$/);
  assert.equal((h.match(/not banked yet/g)||[]).length,1);assert.match(h,/id="review-held"[^>]*>Held while days are not answered:/);
});
