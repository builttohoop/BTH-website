// Trial loop 53: Lane AN restart cards, updated by lane AS for held empty opens. Real page script, fake clock.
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



function history({n=18,seen=true,open='2026-12-21',blank=0,logged=false}={}){
  const c=app({bth_cockpit_migrated_v1:true,bth_seen_days:seen?['2026-12-20']:[]},'2026-12-01T21:00:00-05:00');
  const end=new c.Date('2026-12-20T12:00:00');end.setDate(end.getDate()-blank);
  const start=new c.Date(end);start.setDate(start.getDate()-n);
  for(let d=new c.Date(start);d<end;d.setDate(d.getDate()+1)){const k=c.dateKey(d),day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,plain(FULL));}
  for(let d=new c.Date(end);c.dateKey(d)<='2026-12-20';d.setDate(d.getDate()+1))c.ensureOperatorDay(c.dateKey(d)).submitted=true;
  if(logged)c.setLog('2026-12-20',plain({habitsV:2,habits:{bthBlock:false},reading:true,gym:true}));
  go(c,open);return c;
}

test('V374 seen empty sick Sunday holds and both answers preserve the run',()=>{
  let c=history();assert.equal(c.bthStreak(),18);assert.equal(!!c.gapActive()['2026-12-20'],false);
  assert.equal(c.bthCutKey(),null);assert.ok(c.gapPending()['2026-12-20']);
  assert.equal(c.bthCutHtml(),'');assert.doesNotMatch(c.bthCutHtml(),/opened with nothing logged|id="bth-cut-yes"|id="bth-cut-off"/);
  assert.equal(c.bthAnswer('2026-12-20','yes'),true);assert.equal(c.getLog('2026-12-20').habits.bthBlock,true);assert.equal(c.getLog('2026-12-20').habitsV,2);assert.equal(c.bthStreak(),19);assert.equal(c.bthCutHtml(),'');
  c=history();c.bthCutOff('2026-12-20');assert.equal(c.getLog('2026-12-20').off,true);assert.equal(c.bthStreak(),18);assert.equal(c.readStreak(),18);assert.equal(c.bthCutHtml(),'');
});

test('V375 unseen, old, short and explicitly missed days do not get a restart card',()=>{
  let c=history({seen:false});assert.equal(!!c.gapActive()['2026-12-20'],false);assert.equal(c.bthStreak(),18);assert.equal(c.bthCutKey(),null);assert.equal(c.bthCutHtml(),'');
  c=history({open:'2026-12-29'});assert.ok('2026-12-20'<c.catchUpMin());assert.equal(c.bthCutKey(),null);
  c=history({n:2});assert.equal(c.bthCutKey(),null);
  c=history();c.dismissGap('2026-12-20');assert.equal(c.gapFloor(),'2026-12-20');assert.equal(c.bthCutKey(),null);
});

test('V376 logged cuts retain wording and run lengths get the right article',()=>{
  for(const n of [7,8,10,11,18,20,80,81,82,83,84,85,86,87,88,89]){
    const c=history({n,logged:true}),cut=c.bthCutKey();assert.equal(cut.n,n);assert.equal(Object.hasOwn(cut,'seen'),false);
    const article=[8,11,18].includes(n)||n>=80&&n<=89?'an':'a';assert.ok(text(c.bthCutHtml()).includes('logged with no BTH work, after '+article+' '+n+'-day run.'));
  }
  // The article follows how the number is said: eight, eleven, eighteen, eighty-something, eight hundred.
  const c=history();
  for(const [n,article] of [[3,'a'],[28,'a'],[38,'a'],[108,'a'],[110,'a'],[111,'a'],[118,'a'],[180,'a'],[181,'a'],[280,'a'],[800,'an'],[811,'an'],[888,'an']]){
    c.bthCutKey=()=>({k:'2026-12-20',n,blank:[]});
    assert.ok(text(c.bthCutHtml()).includes('logged with no BTH work, after '+article+' '+n+'-day run.'),n+' takes "'+article+'"');
  }
});

test('V377 logged cut with unanswered days names the whole off-day batch',()=>{
  // Natural blank predecessors remain held in the tried histories; exercise the specified renderer contract.
  const c=history();c.bthCutKey=()=>({k:'2026-12-20',n:18,blank:['2026-12-19','2026-12-18']});
  const h=c.bthCutHtml();assert.match(text(h),/logged with no BTH work, after an 18-day run, and Fri, Dec 18 and Sat, Dec 19 before it were never answered/);assert.match(h,/MARK THE 3 DAYS OFF/);assert.ok(h.includes("bthCutOff('2026-12-20,2026-12-18,2026-12-19')"));
  c.bthCutKey=()=>({k:'2026-12-20',n:8,blank:['2026-12-19']});assert.match(text(c.bthCutHtml()),/logged with no BTH work, after an 8-day run/);assert.match(c.bthCutHtml(),/MARK THE 2 DAYS OFF/);
  c.bthCutKey=()=>({k:'2026-12-20',n:20,blank:['2026-12-19']});assert.match(text(c.bthCutHtml()),/logged with no BTH work, after a 20-day run/);
});

// Seen empty days keep the same asked-day window even when logging resumes.
const after378=open=>{const c=history();for(let d=new c.Date('2026-12-21T12:00:00');c.dateKey(d)<open;d.setDate(d.getDate()+1)){const day=c.ensureOperatorDay(c.dateKey(d));day.submitted=true;c.setLog(day.id,plain(FULL));}go(c,open);return c;};
test('V378 the opened empty day stays held beyond the catch-up week until its ask expires',()=>{
  let c=after378('2026-12-27');assert.equal(c.catchUpMin(),'2026-12-20');assert.deepEqual(Object.keys(c.gapPending()),['2026-12-20']);
  assert.equal(c.bthStreak(),24);assert.equal(c.bthCutKey(),null);assert.equal(c.bthCutHtml(),'');
  c.bthCutOff('2026-12-20');assert.equal(c.bthStreak(),24);assert.equal(c.bthCutHtml(),'');
  c=after378('2026-12-28');assert.equal(c.catchUpMin(),'2026-12-21');assert.deepEqual(Object.keys(c.gapPending()),['2026-12-20']);
  assert.equal(c.bthStreak(),25);assert.equal(c.bthCutKey(),null);assert.equal(c.bthCutHtml(),'');
  assert.equal(c.bthLateOk('2026-12-20',c.hubDoneDayMap()),true,'the existing late-answer predicate is unchanged');
});

const short379=run=>{const c=app({bth_cockpit_migrated_v1:true,bth_seen_days:['2026-12-20']},'2026-12-01T21:00:00-05:00');
  for(let n=13;n<=20;n++){const k='2026-12-'+n,day=c.ensureOperatorDay(k);day.submitted=true;if(n<20)c.setLog(day.id,plain(n>=20-run?FULL:{habitsV:2,habits:{bthBlock:false},reading:true}));}
  go(c,'2026-12-21');return c;};
test('V379 an opened empty day holds both two-day and three-day runs through the unanswered flow',()=>{
  for(const n of [2,3]){const c=short379(n);assert.equal(!!c.gapActive()['2026-12-20'],false);assert.deepEqual(Object.keys(c.gapPending()),['2026-12-20']);
    assert.equal(c.bthStreak(),n);assert.equal(c.bthCutKey(),null);assert.equal(c.bthCutHtml(),'');assert.match(text(c.todayHoldHtml()+c.welcomeBackHtml()),/not answered|Was it a day off/);}
});

// The way back from another day is one short line: at phone width it used to break after "Back to".
test('V380 the back-to-today link never wraps',()=>{
  assert.match(html,/\.yesterday-back\{[^}]*white-space:nowrap;flex:none;/);
  assert.match(html,/class="yesterday-back" role="button" tabindex="0" onclick="returnToToday\(\)">← Back to today</);
});

// Codex review AO1: "Mon: cut the reel" typed offline on a Monday is saved for next Monday and queued. Sent a week
// later, the no-block sheet used to say "next Mon, Dec 14" and "Meant today?" on Dec 14 itself.
const queued381=async(sendOn)=>{
  const c=app(hub([]),'2026-12-07T14:00:00-05:00');c.hubSyncKey=()=>'test-key';c.hubApi=async()=>null;
  c.el('qa-input').value='Mon: cut the reel';const t=c.quickAdd();await new Promise(r=>setImmediate(r));
  assert.equal(t.date,'2026-12-14');assert.equal(c.outboxLoad().items[0].body.nextWk,true);
  if(sendOn!=='2026-12-07')go(c,sendOn);
  c.hubApi=async()=>({status:200,data:{ok:false,reason:'no_block',date:'2026-12-14',suggestion:{date:'2026-12-15',start:'2026-12-15T15:00:00-05:00',blockTitle:'BTH deep work',blockId:'later'}}});
  await c.outboxFlush();assert.equal(c.outboxLoad().items.length,0);assert.equal(c.cockpitSheet.id,t.id);
  return text(c.placeSheetHtml());
};
test('V381 a queued next-week task sent on a later day is not called next week',async()=>{
  const same=await queued381('2026-12-07');
  assert.match(same,/Cut the reel · next Mon, Dec 14/);assert.match(same,/Meant today\? Type today:/);
  for(const day of ['2026-12-10','2026-12-14']){
    const late=await queued381(day);
    assert.match(late,/Cut the reel · /);assert.doesNotMatch(late,/next Mon/);assert.doesNotMatch(late,/Meant today\?/);
  }
});
