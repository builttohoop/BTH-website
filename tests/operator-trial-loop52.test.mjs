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



const DAY='2026-12-04',iso=t=>DAY+'T'+t+':00-05:00';
const block={id:'deep',title:'BTH deep work',kind:'block',date:DAY,start:iso('15:00'),end:iso('19:15')};
const task=(id,start,extra={})=>({id,title:'BTH '+id,date:DAY,status:'open',source:'app',importance:'normal',estimateMin:30,when:{start:iso(start)},...extra});
const live=(tasks,events=[block])=>app({...hub(tasks),bth_cal_cache_v1:{events,pulledAt:iso('14:00')}},iso('14:00'));
const capture=c=>{c.toast=(msg,ms)=>{c.lastToast=msg;c.lastToastMs=ms;};};

test('V370 a free typed time past the block end says PAST BLOCK END and occupied times stay TIME TAKEN',()=>{
  const c=live([task('promo','23:45'),task('placed','21:00',{blockEventId:'deep'}),task('taken','21:00')],[{...block,start:iso('21:00'),end:'2026-12-05T00:00:00-05:00'}]);
  const h=text(c.ckDayHtml(DAY,c.hubLoad().tasks));
  assert.match(h,/1 task · 30 of 180 min/);
  assert.match(h,/11:45 PM · PAST BLOCK END BTH promo/);
  assert.match(h,/9:00 PM · TIME TAKEN BTH taken/);
  assert.doesNotMatch(h,/BLOCK FULL/);
});

test('V371 typed-time toasts distinguish block end, earlier suggestions, full and taken times',()=>{
  const c=live([task('promo','19:00'),task('placed','16:15',{blockEventId:'deep'})]);capture(c);
  const req={date:DAY,time:'19:00'},answer={reason:'block_full',date:DAY,at:iso('19:00'),suggestion:{date:DAY,start:iso('16:45')}};
  c.placeNoRoom('promo',answer,req);
  assert.equal(c.lastToast,'Kept at Fri, Dec 4 7:00 PM on your list. That time runs past the end of the block. Free earlier: 4:45 PM.');
  assert.equal(c.lastToastMs,5200);
  c.placeNoRoom('promo',{...answer,suggestion:{start:iso('16:45')}},req);assert.match(c.lastToast,/Free earlier: 4:45 PM\.$/);
  c.placeNoRoom('promo',{...answer,suggestion:{date:DAY,start:iso('20:00')}},req);assert.match(c.lastToast,/Next free: 8:00 PM\.$/);
  c.placeNoRoom('promo',{...answer,suggestion:{date:'2026-12-05',start:'2026-12-05T09:00:00-05:00'}},req);assert.match(c.lastToast,/Next free: Sat, Dec 5 9:00 AM\.$/);
  const full=live([task('wall','15:00',{estimateMin:255,blockEventId:'deep'}),task('call','16:00')]);capture(full);
  full.placeNoRoom('call',{reason:'block_full',date:DAY,at:iso('16:00'),suggestion:null},{date:DAY,time:'16:00'});
  assert.equal(full.lastToast,'Kept at Fri, Dec 4 4:00 PM on your list. That block is full from that time on.');assert.equal(full.lastToastMs,3600);
  full.placeNoRoom('call',{reason:'slot_taken',date:DAY,at:iso('16:00'),suggestion:{date:DAY,start:iso('16:30')}},{date:DAY,time:'16:00'});
  assert.equal(full.lastToast,'Kept at Fri, Dec 4 4:00 PM on your list. That time is taken in the block. Next free: 4:30 PM.');
  full.placeNoRoom('missing',{reason:'block_full'},req);assert.equal(full.lastToast,'Its time is kept on your list. That block is full from that time on.');
});

test('V372 next-week flag explains sheets and no-suggestion toasts through quick add and offline replay',async()=>{
  const date='2026-12-14',instant='2026-12-07T14:00:00-05:00',t={id:'reel',title:'Cut the reel',date,status:'open',source:'app',importance:'normal',estimateMin:30};
  const sg={date:'2026-12-15',start:'2026-12-15T15:00:00-05:00',blockTitle:'BTH deep work',blockId:'later'};
  for(const flag of [false,true]){
    const c=app(hub([t]),instant);capture(c);
    c.placeNoRoom(t.id,{reason:'no_block',date,suggestion:sg},{date},false,true,flag);
    assert.equal(c.cockpitSheet.nextWk,flag);
    const h=c.placeSheetHtml();assert.match(text(h),flag?/Cut the reel · next Mon, Dec 14/:/Cut the reel · Mon, Dec 14/);
    if(flag)assert.match(h,/<div class="input-sub">Meant today\? Type today: \.\.\.<\/div>/);else assert.doesNotMatch(h,/Meant today|next Mon/);
    assert.match(text(h),/KEEP FOR MON, DEC 14/);
    c.placeNoRoom(t.id,{reason:'no_block',date,suggestion:null},{date},false,true,flag);
    assert.equal(c.lastToast,'Set for '+(flag?'next ':'')+'Mon, Dec 14. No free BTH block in the next 14 days. It\'s on your list.'+(flag?' Meant today? Type today: ...':''));assert.equal(c.lastToastMs,flag?4600:3600);
    c.placeNoRoom(t.id,{reason:'no_block',date,suggestion:null},{date},false,true,flag);
    assert.equal(c.lastToast,'Set for '+(flag?'next ':'')+'Mon, Dec 14. Still no free block.'+(flag?' Meant today? Type today: ...':''));
  }
  const c=app(hub([]),instant);capture(c);c.hubSyncKey=()=> 'test-key';
  c.hubApi=async()=>({status:200,data:{ok:false,reason:'no_block',date,suggestion:sg}});
  c.el('qa-input').value='Mon: cut the reel';const added=c.quickAdd();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(added.date,date);assert.equal(c.cockpitSheet.id,added.id);assert.equal(c.cockpitSheet.nextWk,true);assert.match(text(c.placeSheetHtml()),/Cut the reel · next Mon, Dec 14/);assert.doesNotMatch(c.lastToast||'',/Set for next/,'no toast over the sheet');
  const offline=app(hub([]),instant);offline.hubSyncKey=()=> 'test-key';offline.hubApi=async()=>null;
  offline.el('qa-input').value='Mon: cut the reel';const queued=offline.quickAdd();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(offline.outboxLoad().items[0].body.nextWk,true);assert.equal(offline.outboxLoad().items[0].body.typedDay,true);
  offline.hubApi=async()=>({status:200,data:{ok:false,reason:'no_block',date,suggestion:sg}});
  await offline.outboxFlush();assert.equal(offline.cockpitSheet.id,queued.id);assert.equal(offline.cockpitSheet.nextWk,true);assert.match(text(offline.placeSheetHtml()),/next Mon, Dec 14/);assert.equal(offline.outboxLoad().items.length,0);
});

test('V373 another operator day banner says Back to today',()=>{
  const c=app({},'2026-12-07T14:00:00-05:00');c.activeLogKey=c.ensureOperatorDay('2026-12-06').id;
  const h=c.originalToday();assert.match(h,/← Back to today/);assert.doesNotMatch(h,/← Active Day/);
});
