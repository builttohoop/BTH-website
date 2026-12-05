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

const task=(id,extra={})=>({id,title:id,status:'open',importance:'normal',fieldsAt:{},...extra});
const suggestion=day=>({blockId:'bth',blockTitle:'BTH deep work',date:day,start:day+'T21:00:00-05:00'});

test('V188 J1 a later block keeps the typed day as the primary choice',()=>{
  const c=app(hub([task('call',{date:'2026-11-28'})]));go(c,'2026-11-27');
  for(const [typed,day,keepFirst] of [[true,'2026-12-02',true],[true,'2026-11-28',false],[false,'2026-12-02',false]]){
    c.ckShowSheet({id:'call',reason:'no_block',date:'2026-11-28',typed,suggestion:suggestion(day)});
    const h=c.placeSheetHtml(),buttons=h.match(/<button[^>]*>[^<]*<\/button>/g);
    assert.equal(buttons.length,2);assert.equal((h.match(/KEEP FOR/g)||[]).length,1);assert.equal((h.match(/PUT IT IN/g)||[]).length,1);
    assert.match(buttons[0],/class="btn-primary"/);assert.match(buttons[1],/class="btn-secondary"/);
    assert.ok(buttons[0].includes(keepFirst?'KEEP FOR':'PUT IT IN'));assert.ok(buttons[1].includes(keepFirst?'PUT IT IN':'KEEP FOR'));
    for(const b of buttons)assert.doesNotMatch(b.match(/onclick="([^"]*)"/)[1],/'/);
  }
});

test('V189 J2 empty live blocks show one NOW card and a text-only starting hint',()=>{
  const c=app(hub([task('invoice',{title:'Pay <editor> & invoice'})]));go(c,'2026-11-27');
  const today=c.dayLabelOf(c.OPERATOR_STATE.activeDayId),b={id:'bth',title:'BTH deep work',start:today+'T20:00:00-05:00',end:today+'T22:00:00-05:00'};
  c.calCache=()=>({events:[b,{...b,id:'overlap',title:'BTH second block'}]});
  let h=c.ckNowHtml();assert.equal((h.match(/id="ck-now"/g)||[]).length,1);assert.match(h,/NOW · BTH deep work/);
  assert.ok(h.includes('Start with: '+c.esc(c.rankView().shown[0].title)+'.'));assert.doesNotMatch(h,/<button|ck-chip|Pay <editor>/);
  c.save('bth_hub_tasks_v1',{version:1,schema:2,tasks:[]});assert.match(c.ckNowHtml(),/Nothing placed in this block yet\./);
  c.clock(today+'T23:00:00-05:00');c.autoRollover();assert.equal(c.ckNowHtml(),'');
  c.clock(today+'T21:00:00-05:00');c.autoRollover();
  c.save('bth_hub_tasks_v1',{version:1,schema:2,tasks:[task('placed',{date:today,when:{start:today+'T20:30:00-05:00'},blockEventId:'bth'})]});
  h=c.ckNowHtml();assert.match(h,/class="ck-chip/);assert.match(h,/>placed<\/span>/);assert.doesNotMatch(h,/Nothing placed/);assert.equal((h.match(/id="ck-now"/g)||[]).length,1);
});

test('V190 J3 today and tomorrow stay visible without changing ranked order or hidden count',()=>{
  const c=app();go(c,'2026-11-27');const today=c.dayLabelOf(c.OPERATOR_STATE.activeDayId),tomorrow=c.ckAddDays(today,1),later=c.ckAddDays(today,5);
  const older={addedAt:'2026-11-20T12:00:00-05:00',rankOverride:9999,fieldsAt:{rank:'2026-11-27T20:00:00-05:00'}};
  const tasks=[task('due-today',{...older,date:today}),task('due-tomorrow',{...older,date:tomorrow}),task('due-later',{...older,date:later}),...Array.from({length:10},(_,i)=>task('undated'+i,{addedAt:'2026-11-26T'+String(10+i).padStart(2,'0')+':00:00-05:00'}))];
  c.save('bth_hub_tasks_v1',{version:1,schema:2,tasks});const v=c.rankView(),ids=plain(v.shown.map(t=>t.id));
  assert.ok(ids.includes('due-today'));assert.ok(ids.includes('due-tomorrow'));assert.ok(!ids.includes('due-later'));
  assert.deepEqual(plain(v.ranked.map(t=>t.id)),plain(c.rankTasks(c.hubLoad().tasks).map(t=>t.id)));
  assert.deepEqual(ids,plain(v.ranked.filter(t=>ids.includes(t.id)).map(t=>t.id)));
  assert.equal(v.hidden,v.fresh.length-v.shown.length);assert.match(c.rankListHtml(),new RegExp('SHOW ALL · '+v.hidden+' more'));
  c.cockpitShowAll=true;assert.equal(c.rankView().shown.length-v.shown.length,v.hidden);assert.equal(c.rankView().hidden,0);
});

test('V191 J4 KEEP and replaced questions confirm the same saved result',()=>{
  for(const [date,typed,expected] of [['',false,'on your list'],['2026-11-27',false,'on your list'],['2026-11-27',true,'for today'],['2026-11-28',true,'for Sat, Nov 28']]){
    const seed=hub([task('first',{title:'Call the gym',date}),task('second')]);
    const setup=()=>{const c=app(seed);go(c,'2026-11-27');c.ckShowSheet({id:'first',reason:'no_block',date,typed,suggestion:suggestion('2026-12-02')});return c;};
    const closed=setup();closed.placeSheetClose();assert.equal(closed.lastToast,'Kept '+expected+'.');assert.equal(closed.cockpitSheet,null);
    const c=setup();let renders=0;c.renderToday=()=>renders++;
    c.placeNoRoom('second',{reason:'no_block',suggestion:suggestion('2026-12-02')},{date:'2026-11-27'},false,false);
    assert.equal(c.lastToast,'Call the gym: kept '+expected+'.');assert.deepEqual(plain(c.hubFind('first')),plain(closed.hubFind('first')));
    assert.equal(c.cockpitSheet.id,'second');assert.equal(renders,1);assert.match(c.placeSheetHtml(),/second/);
    const quiet=setup();quiet.renderToday=()=>{throw Error('quiet replacement rendered');};quiet.placeNoRoom('second',{reason:'no_block',suggestion:suggestion('2026-12-02')},{},true,false);
    assert.equal(quiet.lastToast,'Call the gym: kept '+expected+'.');assert.deepEqual(plain(quiet.hubFind('first')),plain(closed.hubFind('first')));
    const same=setup(),before=plain(same.hubFind('first'));same.lastToast='';same.ckShowSheet({id:'first',reason:'no_block',date,typed,suggestion:suggestion('2026-12-02')});
    assert.equal(same.lastToast,'','the same question shown again is not a replaced one');assert.deepEqual(plain(same.hubFind('first')),before);assert.equal(same.cockpitSheet.id,'first');
  }
});
