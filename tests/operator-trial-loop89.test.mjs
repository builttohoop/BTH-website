// Trial loop 89 / V620: year-sized boot and Today work, with deterministic operation budgets.
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
process.env.TZ='America/New_York';
const html=readFileSync(new URL('../bth-operator-v2.html',import.meta.url),'utf8');
const source=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1].split("document.addEventListener('keydown'")[0];
const at='2027-12-05T21:00:00-05:00';
const key=d=>d.toISOString().slice(0,10);
export function fixture(n,lag=0){
  const days={},order=[],seen=[],opens=[],asked={},ledger={},seed={};
  for(let i=0;i<n;i++){
    const d=new Date('2027-12-05T12:00:00-05:00');d.setDate(d.getDate()-(n-1-i)-lag);
    const k=key(d),id='op-'+k,off=i%23===5,gap=i%19===8;
    const log=off?{off:true,gymDay:false}:gap?{stub:true,gymDay:false}:{habitsV:2,habits:{bthBlock:true,content:true},bthHrs:'4',gym:true,gymDay:true,reading:true,postDay:true,sleep:'7',energy:'5',protein:'160',water:'80'};
    days[id]={id,labelDate:k,createdAt:k+'T18:00:00.000Z',submitted:i<n-1,log,tasks:null};order.push(id);
    if(!gap){seen.push(k);opens.push(k);}else seed['bth_d_'+k]=log;
  }
  const tasks=[];
  for(let i=0;i<Math.round(n/365*150)+50;i++){
    const done=i>=50,age=done?(i-50)%(n-1)+1:i%20;
    const d=new Date(at);d.setDate(d.getDate()-age);const k=key(d);
    const t={id:'task-'+i,title:'Build the basketball content plan '+i,status:done?'done':'open',source:'app',addedAt:k+'T18:00:00.000Z',fieldsAt:{},importance:i%9===0?'money':'normal',date:done?k:'2027-12-'+String(5+i%14).padStart(2,'0')};
    if(done){t.doneAt=k+'T22:00:00.000Z';ledger[t.id]=k;}tasks.push(t);
  }
  const minimums=[{id:'m-bth',src:'tyweek:bth',label:'BTH deep work',unit:'hrs',target:4}],weeks={};
  for(let i=0;i<Math.ceil(n/7);i++){
    const d=new Date('2027-11-29T12:00:00-05:00');d.setDate(d.getDate()-i*7);
    weeks[key(d)]={checks:{},hours:{0:{'m-bth':4}},money:[],snapshot:{goals:[],minimums,moneyGoal:null}};
  }
  return Object.assign(seed,{bth_cockpit_migrated_v1:true,bth_opday_cutoff:'06:00',bth_operator_state_v3:{version:3,days,order,activeDayId:order.at(-1),reminders:{fired:{}}},bth_hub_tasks_v1:{version:1,schema:2,tasks},bth_seen_days:seen,bth_gap_opens:opens,bth_gap_asked:asked,bth_done_ledger:ledger,bth_best_bth:n,bth_best_gym:n,bth_best_read:n,bth_tyweek_v1:{version:1,seeded:'tyweek-v1',goals:[],minimums,moneyGoal:null,weeks},bth_schedule_mine:true,bth_schedule:[{id:'gym',label:'Training',time:'17:00',days:[1,3,5]},{id:'bth',label:'BTH work',time:'18:00',days:[0,1,2,3,4,5,6]}],bth_sched_hist:[],bth_off_planned:[],bth_claude_notes:Array.from({length:Math.ceil(n/7)},(_,i)=>({text:'Weekly review '+i,ts:at}))});
}
export function app(seed,profile=false,appSource=source){
  let now=+new Date(at),seq=0,reads=0,parses=0;
  const storage=new Map(Object.entries(seed).map(([k,v])=>[k,JSON.stringify(v)])),elements=new Map(),calls={},times={};
  class Clock extends Date{constructor(...a){super(...(a.length?a:[now]));}static now(){return now;}}
  const el=id=>{if(!elements.has(id))elements.set(id,{innerHTML:'',textContent:'',value:'',style:{},classList:{add(){},remove(){},toggle(){}},querySelectorAll(){return[];}});return elements.get(id);};
  const c=vm.createContext({Date:Clock,console,JSON:{parse(s){parses++;return JSON.parse(s);},stringify:JSON.stringify},localStorage:{getItem(k){reads++;return storage.get(k)||null;},setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k),key:i=>[...storage.keys()][i],get length(){return storage.size;}},document:{getElementById:el,querySelectorAll:()=>[],querySelector:()=>null},setTimeout:()=>++seq,clearTimeout(){},confirm:()=>true,window:{matchMedia:()=>({matches:false,addEventListener(){}})},Notification:{permission:'default'}});
  const start=performance.now();vm.runInContext(appSource,c);const initialized=performance.now();
  c.document.addEventListener=()=>{};c.document.body={};c.window.addEventListener=()=>{};c.navigator={};c.location={protocol:'file:',hash:''};c.setInterval=()=>{};
  if(profile)for(const name of ['canonicalDate','findOperatorDay','firstOperatorDate','hubLoad','gapRecentLogged','gapRuns','gapQuietMake','updateBests','bthRun','rankView','renderWeekReview']){
    const fn=c[name];c[name]=function(...args){calls[name]=(calls[name]||0)+1;const t=performance.now();try{return fn(...args);}finally{times[name]=(times[name]||0)+performance.now()-t;}};
  }
  // The startup data path from the footer, including reminderTick's autoRollover and real Today HTML.
  c.reminderTick();c.importHubFromHash();c.cockpitMigrate();const ready=performance.now();c.renderToday();
  const ms=performance.now()-start;
  return {c,storage,html:el('tab-today').innerHTML,reads,parses,ms,calls,times,phases:{init:initialized-start,rollover:ready-initialized,today:ms-(ready-start)},clock:s=>now=+new Date(s)};
}
test('V620 boot + real Today stays bounded after a year of retained history',()=>{
  const month=app(fixture(30),true),year=app(fixture(365),true);
  console.log('V620 profile',JSON.stringify({month:{ms:month.ms,reads:month.reads,parses:month.parses,calls:month.calls,times:month.times},year:{ms:year.ms,reads:year.reads,parses:year.parses,calls:year.calls,times:year.times}}));
  assert.match(year.html,/RUNNING LIST/);
  assert.ok(year.reads<=month.reads*2,`${year.reads} year reads / ${month.reads} month reads`);
  assert.ok(year.parses<=month.parses*2,`${year.parses} year parses / ${month.parses} month parses`);
  assert.ok(year.parses<200,'cutoff is parsed once per draw, rather than once per historical task/day');
  assert.ok(year.calls.canonicalDate<12000,'historical date lookups must not rescan the year for every date');
  assert.equal(year.c.OPERATOR_STATE.order.length,365);
  const retained=JSON.parse(year.storage.get('bth_hub_tasks_v1')).tasks;
  assert.equal(retained.filter(t=>t.status==='done').length,150);
  assert.equal(retained.filter(t=>t.status==='open').length,50);
  assert.deepEqual(JSON.parse(year.storage.get('bth_claude_notes')),fixture(365).bth_claude_notes);
  assert.equal(year.c.OPERATOR_LOOKUP,null,'the index ends with this synchronous draw');
  const rollover=app(fixture(365,1),true);
  assert.equal(rollover.c.OPERATOR_STATE.order.length,366);
  assert.equal(rollover.c.dayLabelOf(rollover.c.activeLogKey),'2027-12-05');
  assert.ok(rollover.calls.canonicalDate<24000,'rollover updateBests shares the indexed read pass');
  assert.ok(rollover.parses<400,'rollover and Today avoid per-task cutoff parses');
});

test('V620 the draw index refreshes on writes and state swaps and is released on errors',()=>{
  const {c}=app(fixture(30));
  const first=c.OPERATOR_STATE.order[0],day=c.OPERATOR_STATE.days[first];
  c.operatorReadPass(()=>{
    assert.equal(c.findOperatorDay(day.labelDate),day);
    day.labelDate='2027-01-01';c.persistOperator();
    assert.equal(c.findOperatorDay('2027-01-01'),day);
    c.save('bth_opday_cutoff','09:00');assert.equal(c.cutoffTime(),'09:00');
    c.save('bth_opday_cutoff','07:00');assert.equal(c.cutoffTime(),'07:00');
    const original=c.OPERATOR_STATE;
    c.OPERATOR_STATE=JSON.parse(JSON.stringify(original));
    assert.equal(c.findOperatorDay('2027-01-01'),c.OPERATOR_STATE.days[first]);
    c.OPERATOR_STATE=original;assert.equal(c.findOperatorDay('2027-01-01'),day);
  });
  assert.equal(c.OPERATOR_LOOKUP,null);
  assert.throws(()=>c.operatorReadPass(()=>{throw new Error('draw failed');}),/draw failed/);
  assert.equal(c.OPERATOR_LOOKUP,null);
  // An edit before persist must also be visible on the next pass (no cross-render cache).
  day.labelDate='2027-01-02';
  c.operatorReadPass(()=>assert.equal(c.findOperatorDay('2027-01-02'),day));
});
test('V620 c the BTH run is worked out once per draw and never carried into the next draw',()=>{
  const a=app(fixture(30));let n=0;const real=a.c.bthRunContent;a.c.bthRunContent=function(){n++;return real();};
  a.c.renderToday();const one=n;
  assert.ok(one>=1&&one<=2,`one Today draw worked out the BTH run ${one} times`);
  a.c.renderToday();
  assert.equal(n,one*2,'a second draw in the same minute with no save still works the BTH run out again');
});
