// Operator cockpit, pure layer: task v2, ranking, block placement, Calendar kinds, the day agenda,
// quick add and the one-time migration. Real page script, fake clock and localStorage, Eastern time.
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.TZ='America/New_York';
const html=readFileSync(new URL('../bth-operator-v2.html',import.meta.url),'utf8');
const mainSource=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
const source=mainSource.split("document.addEventListener('keydown'")[0];
function app(seed={}, instant='2026-11-18T10:00:00-05:00'){
  let now=+new Date(instant);
  const storage=new Map(Object.entries(seed).map(([k,v])=>[k,typeof v==='string'?v:JSON.stringify(v)]));
  class Clock extends Date { constructor(...a){super(...(a.length?a:[now]));} static now(){return now;} }
  const elements=new Map();
  const el=id=>{if(!elements.has(id))elements.set(id,{innerHTML:'',textContent:'',value:'',style:{},classList:{add(){},remove(){},toggle(){}},querySelectorAll(){return[];}});return elements.get(id);};
  const c=vm.createContext({Date:Clock,console,atob,TextDecoder,localStorage:{getItem:k=>storage.has(k)?storage.get(k):null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k),key:i=>[...storage.keys()][i],get length(){return storage.size;}},document:{getElementById:el,querySelectorAll:()=>[],querySelector:()=>null},setTimeout:()=>0,clearTimeout:()=>{},confirm:()=>true,window:{matchMedia:()=>({matches:false}),navigator:{}},Notification:class{static permission='granted';}});
  vm.runInContext(source,c);
  c.toast=msg=>{c.lastToast=msg;};c.renderToday=()=>{};c.renderMicroSummary=()=>{};
  return Object.assign(c,{storage,setNow:i=>{now=+new Date(i);},now:()=>now});
}
const plain=o=>JSON.parse(JSON.stringify(o));
const ms=s=>+new Date(s);
const task=(id,extra={})=>({id,title:id,when:{start:'',end:''},steps:[],links:[],status:'open',addedAt:'2026-11-18T12:00:00.000Z',...extra});

test('C1 hubClean keeps the cockpit fields, cleans junk, and dates a 1 AM start on the night before',()=>{
  const c=app();
  const t=plain(c.hubClean({id:'hub-a',title:'A',when:{start:'2026-11-24T01:00:00-05:00',end:'2026-11-24T01:30:00-05:00'},importance:'money',rankOverride:'12.5',estimateMin:'45',source:'voice',blockEventId:'evt_1@built-to-hoop.com',calEventId:'<script>',fieldsAt:{rank:'2026-11-18T10:00:00Z',place:'nope',x:'2026-11-18T10:00:00Z'},needsPlace:true,doneAt:'garbage'}));
  assert.equal(t.date,'2026-11-23','01:00 belongs to the operator day that started the evening before');
  assert.equal(t.importance,'money');assert.equal(t.rankOverride,12.5);assert.equal(t.estimateMin,45);assert.equal(t.source,'voice');
  assert.equal(t.blockEventId,'evt_1@built-to-hoop.com');assert.equal(t.calEventId,'','unsafe id dropped');
  assert.deepEqual(t.fieldsAt,{rank:'2026-11-18T10:00:00Z'});assert.equal(t.needsPlace,true);assert.equal(t.doneAt,'');
  const d=plain(c.hubClean({id:'hub-b',title:'B',importance:'HIGH',rankOverride:'x',estimateMin:9999,source:'evil',steps:[{text:'one',min:20},{text:'two',min:25}]}));
  assert.equal(d.importance,'normal');assert.equal(d.rankOverride,null);assert.equal(d.estimateMin,480);assert.equal(d.source,'link');assert.equal(d.date,'');
  assert.equal(plain(c.hubClean({id:'hub-c',title:'C',steps:[{text:'one',min:20},{text:'two',min:25}]})).estimateMin,45,'steps time the task when no estimate is given');
  assert.equal(plain(c.hubClean({id:'hub-d',title:'D'})).estimateMin,30,'default 30 min');
  assert.equal(plain(c.hubClean({id:'hub-e',title:'E',when:{start:'2026-11-23T00:00:00',end:'2026-11-23T23:59:00'}})).date,'2026-11-23','an all-day task keeps its own date');
  assert.equal(plain(c.hubClean({id:'hub-f',title:'F',date:'2026-11-30',when:{start:'2026-11-24T15:00:00-05:00'}})).date,'2026-11-30','an explicit date wins');
});

test('C2 hubLoad upgrades a v1 store in place: no task or field lost, version stays 1, idempotent',()=>{
  const v1={version:1,tasks:[{id:'hub-20261120-revenue',title:'Revenue: talk to your leads',when:{start:'2026-11-20T14:30:00-05:00',end:'2026-11-20T15:15:00-05:00'},why:'w',steps:[{text:'s',min:20,done:true}],doneWhen:'d',links:[],status:'open',addedAt:'2026-11-20T01:00:00.000Z',source:'claude',extraField:'kept'}]};
  const c=app({bth_hub_tasks_v1:v1});
  const s=plain(c.hubLoad());assert.equal(s.version,1);assert.equal(s.schema,2);assert.equal(s.tasks.length,1);
  const t=s.tasks[0];assert.equal(t.title,'Revenue: talk to your leads');assert.equal(t.steps[0].done,true,'ticks survive');assert.equal(t.extraField,'kept','unknown fields are not dropped');
  assert.equal(t.date,'2026-11-20');assert.equal(t.importance,'normal');assert.equal(t.estimateMin,20);assert.equal(t.source,'claude');
  assert.deepEqual(plain(c.hubLoad()),s,'loading twice gives the same tasks');
  assert.deepEqual(JSON.parse(c.storage.get('bth_hub_tasks_v1')),v1,'a load alone never writes');
  const bad=app({bth_hub_tasks_v1:{version:1,tasks:[null,{nope:1},v1.tasks[0]]}});assert.equal(bad.hubLoad().tasks.length,1);
});

test('C3 rankTasks: money first, then due day, then age; undated after dated; done left out; ties by id; over a week late sinks to OLD, a task with no day never does',()=>{
  const c=app(),now=c.now();
  const list=[
    task('n-undated'),task('n-due-fri',{date:'2026-11-20'}),task('n-due-thu',{date:'2026-11-19'}),
    task('m-undated',{importance:'money'}),task('m-due-mon',{importance:'money',date:'2026-11-23'}),
    task('l-due-today',{importance:'low',date:'2026-11-18'}),task('n-done',{date:'2026-11-18',status:'done'}),
    task('n-old',{addedAt:'2026-10-01T12:00:00.000Z'}),task('n-overdue',{date:'2026-11-10'}),
    task('b-tie'),task('a-tie'),
  ].map(t=>c.hubV2(t,t));
  assert.deepEqual(c.rankTasks(list,now).map(t=>t.id),['m-due-mon','m-undated','n-due-thu','n-due-fri','n-overdue','n-old','a-tie','b-tie','n-undated','l-due-today'],'round 20 (change C2): OLD sits under fresh dated work, over no-day work of its tier');
  assert.deepEqual(c.rankTasks(list,now).map(t=>t.id),c.rankTasks([...list].reverse(),now).map(t=>t.id),'input order never matters');
});

test('C4 a drag to #1 survives Claude re-ranking and a second device',()=>{
  const c=app(),now=c.now();
  let list=[task('lead-call',{importance:'money',date:'2026-11-18'}),task('invoice',{importance:'money'}),task('film'),task('logo',{importance:'low'})].map(t=>c.hubV2(t,t));
  const ranked=c.rankTasks(list,now);assert.equal(ranked[0].id,'lead-call');
  const pin=(id,k)=>{const t=list.find(x=>x.id===id);t.rankOverride=k;t.fieldsAt={...t.fieldsAt,rank:new Date(now).toISOString()};};
  const top=c.rankDropKey(ranked,'logo',0,now);pin('logo',top);
  assert.equal(c.rankTasks(list,now)[0].id,'logo','dragged to the top');
  list.forEach(t=>{if(t.id!=='logo')t.importance='money';});list.push(c.hubV2(task('overdue-money',{importance:'money',date:'2026-10-01'})));
  assert.equal(c.rankTasks(list,now)[0].id,'logo','still #1 after Claude marks everything money and adds an overdue money task');
  const mid=c.rankDropKey(c.rankTasks(list,now),'film',1,now);pin('film',mid);
  assert.equal(c.rankTasks(list,now)[1].id,'film','a middle drop lands between its neighbours');
  const bottom=c.rankDropKey(c.rankTasks(list,now),'lead-call',99,now);assert.ok(bottom>=3000);
  assert.equal(c.rankDropKey([list[0]],list[0].id,0,now),null,'nothing to rank against');
  // Second device: the server copy is older for the rank group, so the local drag stays and goes up.
  const phone=app({bth_hub_tasks_v1:{version:1,schema:2,tasks:[{...task('logo',{importance:'low'}),rankOverride:top,fieldsAt:{rank:'2026-11-18T15:00:00.000Z'}}]}});
  let m=phone.hubMerge({tasks:[{...task('logo',{importance:'money'}),rankOverride:null,fieldsAt:{rank:'2026-11-18T14:00:00.000Z'}}]});
  let t=phone.hubLoad().tasks[0];assert.equal(t.rankOverride,top);assert.equal(t.importance,'money','importance is Claude\'s and comes down');
  assert.equal(phone.rankTasks([t,phone.hubV2(task('other-money',{importance:'money',date:'2026-11-18'}))],phone.now())[0].id,'logo','the drag still wins');assert.deepEqual(plain(m.up.map(x=>x.id)),['logo'],'the newer local rank is sent up');
  // A newer server rank wins.
  m=phone.hubMerge({tasks:[{...task('logo',{importance:'money'}),rankOverride:-50,fieldsAt:{rank:'2026-11-18T16:00:00.000Z'}}]});
  t=phone.hubLoad().tasks[0];assert.equal(t.rankOverride,-50);assert.equal(t.importance,'money');assert.equal(m.up.length,0);
});

test('C5 placeInBlock finds the first free gap on 5-minute marks, never in the past, null when full',()=>{
  const c=app();const block={start:'2026-11-19T14:00:00-05:00',end:'2026-11-19T16:00:00-05:00'};
  assert.deepEqual(plain(c.placeInBlock(block,[],30)),{start:'2026-11-19T14:00:00-05:00',end:'2026-11-19T14:30:00-05:00'});
  const busy=[task('x',{when:{start:'2026-11-19T14:00:00-05:00',end:'2026-11-19T14:50:00-05:00'}}),task('y',{when:{start:'2026-11-19T15:10:00-05:00',end:'2026-11-19T15:30:00-05:00'}}),task('done',{status:'done',when:{start:'2026-11-19T15:30:00-05:00',end:'2026-11-19T16:00:00-05:00'}})];
  assert.equal(c.placeInBlock(block,busy,30).start,'2026-11-19T15:30:00-05:00','skips 14:50-15:10 (20 min) and ignores the done task');
  assert.equal(c.placeInBlock(block,busy,20).start,'2026-11-19T14:50:00-05:00');
  assert.equal(c.placeInBlock(block,busy,45),null);
  assert.equal(c.placeInBlock(block,[],30,ms('2026-11-19T14:07:00-05:00')).start,'2026-11-19T14:10:00-05:00','not before now, rounded up');
  assert.equal(c.placeInBlock({start:'x',end:'y'},[],30),null);
});

const cal=[
  {id:'blk-wed',title:'BTH block',start:'2026-11-18T14:00:00-05:00',end:'2026-11-18T15:00:00-05:00'},
  {id:'blk-thu-am',title:'BTH · content block',start:'2026-11-19T09:00:00-05:00',end:'2026-11-19T10:00:00-05:00'},
  {id:'blk-thu-pm',title:'BTH block',start:'2026-11-19T14:00:00-05:00',end:'2026-11-19T14:30:00-05:00'},
  {id:'blk-thu-late',title:'BTH evening',start:'2026-11-19T20:00:00-05:00',end:'2026-11-19T21:00:00-05:00'},
  {id:'blk-mon',title:'BTH block',start:'2026-11-23T14:00:00-05:00',end:'2026-11-23T16:00:00-05:00'},
  {id:'dentist',title:'Dentist',start:'2026-11-19T11:00:00-05:00',end:'2026-11-19T12:00:00-05:00'},
  {id:'task-evt',title:'BTH · Email the leads',bthHubId:'hub-x',start:'2026-11-19T14:00:00-05:00',end:'2026-11-19T14:30:00-05:00'},
  {id:'gone',title:'BTH block',cancelled:true,start:'2026-11-20T14:00:00-05:00',end:'2026-11-20T16:00:00-05:00'},
];
test('C6 planPlacement: places, reports block_full / no_block with the next free slot, honours hints and times',()=>{
  const c=app();const now=c.now();
  let r=plain(c.planPlacement({date:'2026-11-19',estimateMin:30},cal,[],now));assert.equal(r.ok,true);assert.equal(r.block.id,'blk-thu-am');assert.equal(r.start,'2026-11-19T09:00:00-05:00');
  r=plain(c.planPlacement({date:'2026-11-19',estimateMin:30,blockHint:'afternoon'},cal,[],now));assert.equal(r.block.id,'blk-thu-pm');
  const full=[task('in-pm',{when:{start:'2026-11-19T14:00:00-05:00',end:'2026-11-19T14:30:00-05:00'}})];
  r=plain(c.planPlacement({date:'2026-11-19',estimateMin:30,blockHint:'afternoon'},cal,full,now));
  assert.equal(r.ok,false);assert.equal(r.reason,'block_full');assert.equal(r.suggestion.block.id,'blk-thu-am','another block the same day first');
  r=plain(c.planPlacement({date:'2026-11-19',estimateMin:90},cal,[],now));assert.equal(r.reason,'block_full');assert.equal(r.suggestion.block.id,'blk-mon','next block big enough, days later');
  r=plain(c.planPlacement({date:'2026-11-20',estimateMin:30},cal,[],now));assert.equal(r.reason,'no_block','a cancelled block is no block');assert.equal(r.suggestion.block.id,'blk-mon');
  r=plain(c.planPlacement({date:'2026-11-19',estimateMin:30,blockHint:'content'},cal,[],now));assert.equal(r.block.id,'blk-thu-am','named block');
  r=plain(c.planPlacement({date:'2026-11-19',estimateMin:30,time:'20:30'},cal,[],now));assert.equal(r.ok,true);assert.equal(r.start,'2026-11-19T20:30:00-05:00','the time Ty said, inside a block');
  r=plain(c.planPlacement({date:'2026-11-19',estimateMin:30,time:'11:00'},cal,[],now));assert.equal(r.ok,false);assert.equal(r.reason,'no_block');assert.equal(r.at,'2026-11-19T11:00:00-05:00');assert.ok(r.suggestion);
  r=plain(c.planPlacement({date:'2026-11-18',estimateMin:30},cal,[],ms('2026-11-18T14:45:00-05:00')));assert.equal(r.ok,false,'only 15 min of today\'s block is left');assert.equal(r.suggestion.block.id,'blk-thu-am');
  r=plain(c.planPlacement({date:'2026-12-20',estimateMin:30},cal,[],now));assert.equal(r.suggestion,null,'nothing within 14 days');
  r=plain(c.planPlacement({date:'2026-11-01',estimateMin:30},cal,[],now));assert.equal(r.date,'2026-11-18','a past date plans from today');
});

test('C7 calKind: BTH title = block, unless it is a hub task event or a rundown',()=>{
  const c=app();
  assert.equal(c.calKind({title:'BTH block'}),'block');assert.equal(c.calKind({title:'  bth: content'}),'block');assert.equal(c.calKind({title:'BTH · Film'}),'block');
  assert.equal(c.calKind({title:'BTH · Email the leads',bthHubId:'hub-x'}),'task');
  assert.equal(c.calKind({title:'BTH · Revenue',description:'Open: https://built-to-hoop.com/bth-operator-v2.html#hub=eyJ'}),'task','older skill events are adopted as tasks');
  assert.equal(c.calKind({title:'Block starts: BTH',bthRundown:true}),'rundown');
  assert.equal(c.calKind({title:'BTHX party'}),'other');assert.equal(c.calKind({title:'Dentist'}),'other');assert.equal(c.calKind(null),'other');
});

test('C8 dayAgenda groups tasks into their blocks, keeps loose ones, lists other events, and splits at 6 AM',()=>{
  const c=app();
  const ev=[...cal,{id:'late-night',title:'BTH late',start:'2026-11-20T01:00:00-05:00',end:'2026-11-20T02:00:00-05:00'}];
  const tasks=[task('by-id',{date:'2026-11-19',blockEventId:'blk-thu-pm',when:{start:'2026-11-19T14:00:00-05:00',end:'2026-11-19T14:30:00-05:00'}}),task('by-time',{date:'2026-11-19',when:{start:'2026-11-19T09:30:00-05:00',end:'2026-11-19T10:00:00-05:00'}}),task('loose',{date:'2026-11-19',when:{start:'2026-11-19T17:00:00-05:00'}}),task('other-day',{date:'2026-11-20'})];
  const a=plain(c.dayAgenda('2026-11-19',ev,tasks));
  assert.deepEqual(a.blocks.map(b=>b.block.id),['blk-thu-am','blk-thu-pm','blk-thu-late','late-night'],'a 1 AM block belongs to the night before');
  assert.deepEqual(a.blocks.map(b=>b.tasks.map(t=>t.id)),[['by-time'],['by-id'],[],[]]);
  assert.deepEqual(a.loose.map(t=>t.id),['loose']);assert.deepEqual(a.other.map(e=>e.id),['dentist'],'hub task events and blocks are not listed as other events');
});

const NOW='2026-11-18T10:00:00-05:00';// a Wednesday
const phrases=[
  ['Tue BTH block: email the leads',{title:'Email the leads',date:'2026-11-24',importance:'normal'}],
  // The add box's placeholder form (round-1 demo rehearsal found "BTH:" left in the title).
  ['Tue BTH: email the leads',{title:'Email the leads',date:'2026-11-24',importance:'normal'}],
  ['today BTH: film the drill',{title:'Film the drill',date:'2026-11-18'}],
  ['add a task for me to film 3 clips tomorrow during my BTH block',{title:'Film 3 clips',date:'2026-11-19'}],
  ['Remind me to call Mike on Friday at 3pm',{title:'Call Mike',date:'2026-11-20',time:'15:00'}],
  ['money: send the Stay Ready invoice today',{title:'Send the Stay Ready invoice',date:'2026-11-18',importance:'money'}],
  ['write the welcome email next Monday 45 min',{title:'Write the welcome email',date:'2026-11-23',estimateMin:45}],
  ['Post the carousel tonight',{title:'Post the carousel',date:'2026-11-18',blockHint:'evening'}],
  ['follow up with leads Thursday morning',{title:'Follow up with leads',date:'2026-11-19',blockHint:'morning',importance:'normal'}],
  ['edit clips 11/25 for 1 hour',{title:'Edit clips',date:'2026-11-25',estimateMin:60}],
  ['Dec 3 review ad numbers',{title:'Review ad numbers',date:'2026-12-03'}],
  ["plan next week's content in my BTH content block on Wednesday",{title:"Plan next week's content",date:'2026-11-25',blockHint:'content'}],
  ['someday: redo the logo',{title:'Redo the logo',date:null,importance:'low'}],
  ['urgent fix the checkout link',{title:'Fix the checkout link',importance:'normal',urgent:true}],
  ['Saturday at 10am shoot the drill video for 90 minutes',{title:'Shoot the drill video',date:'2026-11-21',time:'10:00',estimateMin:90}],
  ['the 28th send the monthly recap',{title:'Send the monthly recap',date:'2026-11-28'}],
  ['add review the funnel',{title:'Review the funnel',date:null,time:null,blockHint:null,importance:'normal',estimateMin:null}],
  ['in 3 days check the TikTok numbers',{title:'Check the TikTok numbers',date:'2026-11-21'}],
  ['BTH block tomorrow afternoon: outline Rise week 2',{title:'Outline Rise week 2',date:'2026-11-19',blockHint:'afternoon'}],
  ['at noon tomorrow call the attorney',{title:'Call the attorney',date:'2026-11-19',time:'12:00'}],
  ['day after tomorrow update the website hero',{title:'Update the website hero',date:'2026-11-20'}],
  ['Wed: reply to member questions half an hour',{title:'Reply to member questions',date:'2026-11-25',estimateMin:30}],
  ['tuesday bth block email the leads',{title:'Email the leads',date:'2026-11-24'}],
  ['decide 3 hooks for the week',{title:'Decide 3 hooks for the week',date:null,estimateMin:null}],
  ["make the thumbnail for Friday's video",{title:"Make the thumbnail for Friday's video",date:null}],
  ['Nov 30 at 9:30 send the renewal check',{title:'Send the renewal check',date:'2026-11-30',time:'09:30'}],
  ['check email at 3',{title:'Check email',time:'15:00'}],
  ['Hey Claude, can you add a reminder to batch film this weekend',{title:'Batch film',date:'2026-11-21'}],
  ['!! send the coaching follow-up',{title:'Send the coaching follow-up',importance:'normal',urgent:true}],
  ['next Friday at 14:00 record the podcast intro',{title:'Record the podcast intro',date:'2026-11-27',time:'14:00'}],
  // Year trials TR-20261124: named days stay in the title, explicit dates win, "5pm:" is a time.
  ['write 3 hooks for Friday carousel',{title:'Write 3 hooks for Friday carousel',date:null}],
  ['Mon: post the Black Friday recap',{title:'Post the Black Friday recap',date:'2026-11-23'}],
  ['money: black friday 2027 offer draft',{title:'Black friday 2027 offer draft',date:null,importance:'money'}],
  ['Nov 30: black friday email 1',{title:'Black friday email 1',date:'2026-11-30'}],
  ['$ black friday plan',{title:'Black friday plan',date:null,importance:'money'}],
  ['check Black Friday sales numbers',{title:'Check Black Friday sales numbers',date:null}],
  ['Thu: film Black Friday promo',{title:'Film Black Friday promo',date:'2026-11-19'}],
  ['Thu at 5pm: call with the web guy',{title:'Call with the web guy',date:'2026-11-19',time:'17:00'}],
  ['Thu 9pm: call the web guy back',{title:'Call the web guy back',date:'2026-11-19',time:'21:00'}],
  ['post Cyber Monday deal reminder',{title:'Post Cyber Monday deal reminder',date:null}],
  ['Monday motivation post',{title:'Monday motivation post',date:null}],
  ['call mom friday',{title:'Call mom',date:'2026-11-20'}],
];
test('C9 parseQuickAdd reads '+phrases.length+' typed and spoken phrasings',()=>{
  const c=app({},NOW);
  for(const [text,want] of phrases){const got=plain(c.parseQuickAdd(text,c.now()));for(const k of Object.keys(want))assert.deepEqual(got[k],want[k],`"${text}" -> ${k}: got ${JSON.stringify(got[k])}`);}
  assert.equal(c.parseQuickAdd('',c.now()).title,'');
});

test('C10 the 6 AM split and the DST fall-back night',()=>{
  const c=app({},'2026-11-24T01:00:00-05:00');// 1 AM Tuesday = still Monday's operator day
  assert.equal(c.parseQuickAdd('tomorrow film',c.now()).date,'2026-11-24');assert.equal(c.parseQuickAdd('today film',c.now()).date,'2026-11-23');
  // 2026-11-01: clocks fall back at 2 AM, so 1:00-2:00 happens twice. A block across it places
  // tasks with the right offset and never the same instant twice.
  const d=app({},'2026-10-31T20:00:00-04:00'),block={id:'b',title:'BTH night',start:'2026-11-01T00:30:00-04:00',end:'2026-11-01T02:30:00-05:00'},placed=[];
  for(let i=0;i<6;i++){const s=d.placeInBlock(block,placed,30);if(!s)break;placed.push(task('t'+i,{when:s}));}
  assert.deepEqual(placed.map(t=>t.when.start),['2026-11-01T00:30:00-04:00','2026-11-01T01:00:00-04:00','2026-11-01T01:30:00-04:00','2026-11-01T01:00:00-05:00','2026-11-01T01:30:00-05:00','2026-11-01T02:00:00-05:00']);
  assert.equal(new Set(placed.map(t=>Date.parse(t.when.start))).size,6);
  assert.equal(d.dayAgenda('2026-10-31',[block],[]).blocks.length,1,'the whole night counts on Oct 31');
});

test('C11 the migration copies open plain tasks once, upgrades the hub, and deletes nothing',()=>{
  const c=app({bth_hub_tasks_v1:{version:1,tasks:[{id:'hub-old',title:'Film clips',when:{start:'',end:''},steps:[],links:[],status:'open',addedAt:'2026-11-01T00:00:00.000Z',source:'app'}]}});
  c.setTasks(c.activeLogKey,{tasks:['Email the leads','Film clips','Done already','  ',42],completed:[false,false,true,false,false],origin:['2026-11-15',null,null,null,null]});
  const dayBefore=c.storage.get('bth_operator_state_v3');
  const r=plain(c.cockpitMigrate());assert.equal(r.copied,1,'only the one open task that is not already a hub task');assert.equal(r.tasks,2);
  const s=JSON.parse(c.storage.get('bth_hub_tasks_v1'));assert.equal(s.schema,2);assert.equal(s.version,1);
  const t=s.tasks.find(x=>x.source==='day');assert.equal(t.title,'Email the leads');assert.match(t.id,/^[a-z0-9-]{3,80}$/);assert.equal(t.date,'','goes on the running list');assert.equal(t.addedAt.slice(0,10),'2026-11-15','keeps its age');
  assert.ok(s.tasks.find(x=>x.id==='hub-old'),'the v1 task is still there');
  assert.equal(c.storage.get('bth_operator_state_v3'),dayBefore,'the day arrays are untouched');
  assert.equal(c.cockpitMigrate(),null,'runs once');assert.equal(JSON.parse(c.storage.get('bth_hub_tasks_v1')).tasks.length,2);
});

test('C12 year trials: late work sinks to OLD, a drag holds 14 days, a pin made on old work holds, a task added today always shows',()=>{
  // NOW = Wed 2026-11-18 10:00 ET. 'late' is due Nov 10 (8 days, past the 7-day line); 'slip' is due Nov 15 (3 days: LATE, still fresh).
  const pinAt='2026-11-18T15:00:00.000Z';
  const tasks=[task('late',{date:'2026-11-10'}),task('slip',{date:'2026-11-15'}),task('fresh-a'),task('fresh-b'),
    task('held',{importance:'low',rankOverride:-5,fieldsAt:{rank:pinAt}}),
    task('stale-pin',{importance:'low',rankOverride:-9,fieldsAt:{rank:'2026-10-20T15:00:00.000Z'}}),
    ...Array.from({length:8},(_,i)=>task('filler-'+i,{importance:'money',addedAt:'2026-11-17T12:00:00.000Z'})),
    task('added-today',{importance:'low',addedAt:'2026-11-18T14:30:00.000Z'})].map(t=>t.id==='added-today'||t.id.startsWith('filler')?t:{...t,addedAt:'2026-11-16T12:00:00.000Z'});
  const c=app({bth_hub_tasks_v1:{version:1,schema:2,tasks}}),now=c.now(),L=c.hubLoad().tasks,get=id=>L.find(t=>t.id===id);
  assert.equal(c.rankIsOld(get('late'),now),true,'8 days late is OLD');assert.equal(c.rankIsOld(get('slip'),now),false,'3 days late is not');
  const ids=c.rankTasks(L,now).map(t=>t.id);assert.ok(ids.indexOf('late')>ids.indexOf('slip')&&ids.indexOf('late')===ids.indexOf('fresh-a')-1,'round 20 (change C2): OLD sorts under fresh dated work, over no-day work');assert.equal(ids[0],'held','a fresh drag holds');
  assert.equal(c.rankPinned(get('stale-pin'),now),false,'a drag from 29 days ago no longer holds');assert.ok(ids.indexOf('stale-pin')>ids.indexOf('fresh-b'),'it ranks itself again (low)');
  // Pin the OLD task to the top now: it went old before the pin, so the pin holds and the task leaves OLD.
  const lateT=get('late');lateT.rankOverride=-20;lateT.fieldsAt={rank:new Date(now).toISOString()};
  assert.equal(c.rankPinned(lateT,now),true);assert.equal(c.rankTasks(L,now)[0].id,'late');assert.equal(c.rankIsOld(lateT,now),false);
  // ...and 14 days on, the pin lapses and it sinks again.
  c.setNow('2026-12-02T10:00:00-05:00');assert.equal(c.rankPinned(lateT,c.now()),false);assert.equal(c.rankIsOld(lateT,c.now()),true);
  // The view keeps fresh work and now surfaces the three most recently due OLD rows too.
  c.setNow('2026-11-18T10:00:00-05:00');
  const v=c.rankView(c.now());assert.ok(v.shown.some(t=>t.id==='added-today'),'a task added today is on screen even below the top 7');
  assert.ok(v.shown.some(t=>t.id==='slip'),'a task 3 days late is on screen behind eight money rows');
  assert.equal(v.shown.length,15,'all 14 fresh rows plus the OLD row show');assert.deepEqual(plain(v.old.map(t=>t.id)),['late']);assert.ok(v.shown.some(t=>t.id==='late'),'recently due OLD work stays visible');
  let h=c.rankListHtml();assert.match(h,/RUNNING LIST · 15/,'round 10 (quick C2): the title counts every open task, OLD included');assert.doesNotMatch(h,/OLD · 1/);assert.doesNotMatch(h,/SHOW ALL/);
  assert.match(c.rankTagsHtml(get('slip')),/LATE/);assert.doesNotMatch(c.rankTagsHtml(get('fresh-a')),/LATE/);
  assert.doesNotMatch(c.rankTagsHtml(get('stale-pin')),/PINNED/,'a lapsed drag is not called pinned');
  c.cockpitShowOld=true;h=c.rankListHtml();assert.match(h,/RUNNING LIST · 15/);assert.match(h,/ck-rank-row ck-rank-old" data-id="late"/);assert.match(h,/HIDE OLD/);
  assert.match(h,/data-id="late"[\s\S]*?Tue, Nov 10/,'same-year dates carry no year');
  c.setNow('2027-01-05T10:00:00-05:00');assert.match(c.dayLabel('2026-11-10'),/2026/,'a date from another year says which');
});
