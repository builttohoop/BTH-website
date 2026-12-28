// Operator cockpit, the screen: timeline (Day / Week), quick add, the place sheet, the offline outbox,
// the ranked list, habits, goals, the calendar status line and block-start banners.
// Real page script against a fake /api/hub server, fake clock and localStorage, Eastern time.
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.TZ='America/New_York';
const html=readFileSync(new URL('../bth-operator-v2.html',import.meta.url),'utf8');
const mainSource=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
const source=mainSource.split("document.addEventListener('keydown'")[0];
const KEY='k'.repeat(24);
const BASE='https://bth-mail-os.tyrell-38b.workers.dev/api/hub';

// The fake Worker. routes['POST /place'] = (body, srv) => [status, json]. offline=true rejects every call.
function server(){
  const srv={tasks:new Map(),calls:[],offline:false,routes:{}};
  srv.fetch=(url,opts={})=>{
    const path=String(url).replace(BASE,''),method=opts.method||'GET',body=opts.body?JSON.parse(opts.body):null;
    srv.calls.push({method,path,body});
    if(srv.offline)return Promise.reject(new TypeError('Failed to fetch'));
    if(opts.headers?.['x-bth-hub-token']!==KEY)return Promise.resolve(res(401,{error:'unauthorized'}));
    const route=srv.routes[method+' '+path];
    if(route){const [st,js]=route(body,srv);return Promise.resolve(res(st,js));}
    if(path==='/tasks'&&method==='GET')return Promise.resolve(res(200,{ok:true,tasks:[...srv.tasks.values()],removed:[]}));
    if(path==='/tasks'&&method==='PUT'){(body.tasks||[]).forEach(t=>srv.tasks.set(t.id,t));return Promise.resolve(res(200,{ok:true}));}
    if(path==='/tasks/state')return Promise.resolve(res(200,{ok:true}));
    if(path==='/calendar/pull')return Promise.resolve(res(200,{ok:true,events:[],changed:false}));
    if(path==='/goals')return Promise.resolve(res(200,{ok:true,goals:method==='PUT'?body.goals:[],targets:null}));
    return Promise.resolve(res(404,{error:'not_found'}));
  };
  return srv;
}
function res(status,json){return{status,ok:status>=200&&status<300,json:()=>Promise.resolve(json)};}

function app(seed={},instant='2026-11-23T10:00:00-05:00',{sync=true}={}){
  let now=+new Date(instant);
  const storage=new Map(Object.entries(seed).map(([k,v])=>[k,typeof v==='string'?v:JSON.stringify(v)]));
  if(sync&&!storage.has('bth_hub_sync_v1'))storage.set('bth_hub_sync_v1',JSON.stringify({key:KEY}));
  class Clock extends Date { constructor(...a){super(...(a.length?a:[now]));} static now(){return now;} }
  const elements=new Map();
  const el=id=>{if(!elements.has(id))elements.set(id,{id,innerHTML:'',textContent:'',value:'',style:{},classList:{add(){},remove(){},toggle(){}},querySelectorAll(){return[];},setAttribute(){}});return elements.get(id);};
  const srv=server(),notes=[];
  class Note{static permission='granted';constructor(title,o){notes.push({title,...o});}}
  const c=vm.createContext({Date:Clock,console,atob,TextDecoder,localStorage:{getItem:k=>storage.has(k)?storage.get(k):null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k),key:i=>[...storage.keys()][i],get length(){return storage.size;}},document:{getElementById:el,querySelectorAll:()=>[],querySelector:()=>null},setTimeout:()=>0,clearTimeout:()=>{},confirm:()=>true,window:{matchMedia:()=>({matches:false}),navigator:{}},Notification:Note,fetch:(u,o)=>srv.fetch(u,o)});
  vm.runInContext(source,c);c.window.Notification=Note;
  let renders=0;
  c.toast=msg=>{c.lastToast=msg;};c.renderToday=()=>{renders++;};c.renderMicroSummary=()=>{};c.twRefreshSum=()=>{};c.schedRerender=()=>{};c.renderWeek=()=>{};
  const todayFn=source.match(/function renderToday\(\)\{[\s\S]*?\n\}/)[0];
  return Object.assign(c,{storage,srv,notes,el,setNow:i=>{now=+new Date(i);},renders:()=>renders,
    today:()=>{vm.runInContext('('+todayFn+')()',c);return el('tab-today').innerHTML;},
    cockpit:()=>c.renderCockpitHtml(c.getLog(c.activeLogKey)),
    hub:()=>JSON.parse(storage.get('bth_hub_tasks_v1')||'{"tasks":[]}').tasks,
    outbox:()=>JSON.parse(storage.get('bth_hub_outbox_v1')||'{"items":[]}').items,
    posts:p=>srv.calls.filter(x=>x.method==='POST'&&x.path===p)});
}
const plain=o=>JSON.parse(JSON.stringify(o));
// Monday 2026-11-23: a 9:00-10:30 BTH block (live at 10:00), a 14:00-15:00 BTH content block, a dentist visit.
const EVENTS=[
  {id:'blk-am',title:'BTH deep work',start:'2026-11-23T09:00:00-05:00',end:'2026-11-23T10:30:00-05:00',kind:'block',date:'2026-11-23'},
  {id:'blk-pm',title:'BTH content',start:'2026-11-23T14:00:00-05:00',end:'2026-11-23T15:00:00-05:00',kind:'block',date:'2026-11-23'},
  {id:'dent',title:'Dentist <b>',start:'2026-11-23T12:00:00-05:00',end:'2026-11-23T13:00:00-05:00',kind:'other',date:'2026-11-23'},
  {id:'blk-tue',title:'BTH block',start:'2026-11-24T09:00:00-05:00',end:'2026-11-24T10:00:00-05:00',kind:'block',date:'2026-11-24'},
];
const CAL={events:EVENTS,pulledAt:'2026-11-23T14:55:00.000Z'};
const placed=(id,title,start,end,extra={})=>({id,title,date:'2026-11-23',when:{start,end},blockEventId:'',steps:[],links:[],status:'open',addedAt:'2026-11-20T12:00:00.000Z',estimateMin:30,...extra});
const migrated={bth_cockpit_migrated_v1:{at:'2026-11-23T14:00:00.000Z',tasks:0,copied:0}};

test('U1 the open day leads with the cockpit; health and the log sit below it; the old hub card and plain task card are gone once migrated',()=>{
  const c=app({...migrated,bth_cal_cache_v1:CAL});
  const h=c.today();
  // Round 6 (change C2): Training counts only on a gym day, so the total follows the app's own answer.
  const habits='HABITS · 0/'+(c.logIsGymDay({},c.activeLogKey)?3:2);
  for(const s of ['id="cockpit"','SCHEDULE','aria-label="Add a task"','aria-label="Say a task"','RUNNING LIST · 0',habits,'GOALS','HEALTH + LOG'])assert.ok(h.includes(s),s);
  assert.ok(h.indexOf('id="cockpit"')<h.indexOf('HEALTH + LOG'),'BTH first, rest behind');
  assert.doesNotMatch(h,/id="hub-card"/,'the old BTH TASKS card is not on the open day');
  assert.doesNotMatch(h,/BTH CHECKLIST/,'the six boxes became three habits');
  assert.doesNotMatch(h,/TODAY'S TASKS/,'the running list replaced the plain task card');
  assert.doesNotMatch(h,/toggleField\('gym'\)/,'Training in the habits row is the one gym control');
  const un=app({bth_cal_cache_v1:CAL}).today();
  assert.match(un,/BTH CHECKLIST/,'not migrated yet: the old six boxes still show');
  assert.match(un,/TODAY'S TASKS/,'not migrated yet: the plain task card still shows');
});

test('U2 Day view: blocks by time, the live block open with its tasks, other events listed, all escaped',()=>{
  const c=app({...migrated,bth_cal_cache_v1:CAL,bth_hub_tasks_v1:{version:1,schema:2,tasks:[placed('hub-a','Email the <leads>','2026-11-23T09:00:00-05:00','2026-11-23T09:30:00-05:00',{importance:'money'}),placed('hub-b','Cut clip','2026-11-23T14:00:00-05:00','2026-11-23T14:45:00-05:00',{estimateMin:45})]}});
  const h=c.timelineHtml();
  assert.match(h,/Today · Mon, Nov 23/);
  assert.ok(h.indexOf('BTH deep work')<h.indexOf('BTH content'),'blocks in time order');
  assert.match(h,/BTH deep work<span class="ck-now">NOW<\/span>/,'the block running now is marked');
  assert.match(h,/1 task · 30 of 90 min/);assert.match(h,/1 task · 45 of 60 min/);
  assert.match(h,/Email the &lt;leads&gt;/,'the live block opens itself and shows its task, escaped');
  assert.doesNotMatch(h,/Cut clip/,'the later block stays shut');
  assert.match(h,/Also on your calendar/);assert.match(h,/Dentist &lt;b&gt;/);
  assert.match(h,/Updated /);
  c.ckBlock('blk-pm');const h2=c.timelineHtml();assert.match(h2,/Cut clip/);assert.doesNotMatch(h2,/Email the/,'one block open at a time');
  c.ckBlock('blk-pm');assert.doesNotMatch(c.timelineHtml(),/Cut clip/,'a second tap closes it');
  c.ckTask('d','hub-a');c.cockpitOpenBlock=null;const h3=c.timelineHtml();
  assert.match(h3,/MARK DONE/);assert.match(h3,/TAKE OFF CALENDAR/);assert.match(h3,/MOVE TO TOP/);assert.match(h3,/Mon, Nov 23 · 9:00 AM – 9:30 AM · 30 min/);
});

test('U3 a day with no BTH block says what a block is; ‹ › walk the days; Week shows the next 7 days',()=>{
  const c=app({...migrated,bth_cal_cache_v1:CAL});
  c.ckShift(2);assert.equal(c.cockpitDate,'2026-11-25');
  let h=c.timelineHtml();assert.match(h,/Wed, Nov 25/);assert.match(h,/No BTH block on this day\. A block is any Calendar event whose title starts with BTH\./);assert.match(h,/BACK TO TODAY/);
  c.ckGoToday();assert.equal(c.cockpitDate,null);
  c.ckSetView('week');h=c.timelineHtml();
  assert.match(h,/Next 7 days/);assert.equal((h.match(/class="ck-week-row/g)||[]).length,7);
  assert.match(h,/Mon, Nov 23 · TODAY<\/span><span class="input-sub">2 blocks · first 9:00 AM – 10:30 AM/);
  assert.match(h,/Tue, Nov 24<\/span><span class="input-sub">1 block · 9:00 AM – 10:00 AM · 0 tasks/);
  c.ckOpenDay('2026-11-24');assert.equal(c.cockpitView,'day');assert.equal(c.cockpitDate,'2026-11-24');
  c.ckSetView('week');c.ckShift(1);assert.match(c.timelineHtml(),/From Tue, Dec 1/,'week pages 7 days from the day that was open');
});

test('U3b on a Sunday, Week opens on today and the six days ahead, not the week that just ended',()=>{
  const c=app({...migrated,bth_cal_cache_v1:CAL},'2026-11-22T21:00:00-05:00');
  c.ckSetView('week');const h=c.timelineHtml();
  const days=[...h.matchAll(/class="ck-week-day">([^<]+)</g)].map((m)=>m[1]);
  assert.deepEqual(days,['Sun, Nov 22 · TODAY','Mon, Nov 23','Tue, Nov 24','Wed, Nov 25','Thu, Nov 26','Fri, Nov 27','Sat, Nov 28']);
  assert.match(h,/Next 7 days/);assert.doesNotMatch(h,/BACK TO TODAY/);assert.doesNotMatch(h,/Nov 16/);
  c.ckShift(-1);assert.match(c.timelineHtml(),/From Sun, Nov 15/);assert.match(c.timelineHtml(),/BACK TO TODAY/);
});

test('U4 quick add with a day places it in that day\'s block through /place and says where it went',async()=>{
  const c=app(migrated);
  c.srv.routes['POST /place']=(b)=>[200,{ok:true,task:{...b.task,date:'2026-11-24',when:{start:'2026-11-24T09:00:00-05:00',end:'2026-11-24T09:30:00-05:00'},blockEventId:'blk-tue',calEventId:'evt-1',fieldsAt:{place:'2026-11-23T15:00:01.000Z'}},block:{id:'blk-tue',title:'BTH block'}}];
  c.el('qa-input').value='Tue BTH block email the leads';
  const t=c.quickAdd();assert.equal(t.title,'Email the leads');assert.equal(t.importance,'normal','"leads" alone is not money work (round 3)');assert.equal(t.source,'app');
  assert.match(t.id,/^hub-20261124-email-the-leads-[a-z0-9]{1,4}$/);
  await new Promise(r=>setImmediate(r));await new Promise(r=>setImmediate(r));
  const p=c.posts('/place');assert.equal(p.length,1);assert.equal(p[0].body.date,'2026-11-24');assert.equal(p[0].body.task.id,t.id,'a brand-new task goes up with the place (upsert)');
  const s=c.hub().find(x=>x.id===t.id);assert.equal(s.when.start,'2026-11-24T09:00:00-05:00');assert.equal(s.calEventId,'evt-1');
  assert.equal(c.lastToast,'In BTH block · Tue, Nov 24 9:00 AM');
  assert.equal(c.el('qa-input').value,'','the box clears');
});

test('U5 a full block asks, with the next free slot as the answer; accepting places it there; keeping leaves it on the list',async()=>{
  const c=app(migrated);
  const sug={blockId:'blk-tue',blockTitle:'BTH block',date:'2026-11-24',start:'2026-11-24T09:30:00-05:00',end:'2026-11-24T10:00:00-05:00'};
  c.srv.routes['POST /place']=(b)=>b.slot?[200,{ok:true,task:{...c.hub().find(x=>x.id===b.id),when:{start:sug.start,end:sug.end},blockEventId:'blk-tue',calEventId:'evt-2',fieldsAt:{place:'2026-11-23T15:00:09.000Z'}},block:{id:'blk-tue',title:'BTH block'}}]
    :[200,{ok:false,id:b.task?.id||b.id,reason:'block_full',date:'2026-11-23',at:null,suggestion:sug}];
  c.el('qa-input').value='today BTH block film the drill';const t=c.quickAdd();
  await c.posts('/place').length;await new Promise(r=>setImmediate(r));await new Promise(r=>setImmediate(r));
  let h=c.cockpit();assert.match(h,/role="dialog"/);assert.match(h,/Not enough room in that block/);assert.match(h,/PUT IT IN BTH BLOCK · Tue, Nov 24 9:30 AM/);assert.match(h,/KEEP FOR TODAY/,'he typed today, so keep keeps today (heavy round 7 C1)');
  await c.placeSheetAccept();
  const last=c.posts('/place').at(-1).body;assert.deepEqual(plain(last.slot),{blockId:'blk-tue',start:sug.start});assert.equal(last.id,t.id);
  assert.equal(c.hub().find(x=>x.id===t.id).when.start,sug.start);assert.doesNotMatch(c.cockpit(),/role="dialog"/);
  c.srv.routes['POST /place']=(b)=>[200,{ok:false,id:b.id,reason:'no_block',date:'2026-11-29',suggestion:null}];
  await c.placeTask(t.id,{date:'2026-11-29'});
  // Round 4: with no block to suggest there is nothing to choose, so it is one line, not a one-button sheet.
  assert.doesNotMatch(c.cockpit(),/role="dialog"/);assert.equal(c.lastToast,"No free BTH block in the next 14 days. It's on your list.");
  assert.ok(c.hub().find(x=>x.id===t.id),'the task stays');
});

test('U6 offline adds wait in the outbox and go out exactly once on the next sync',async()=>{
  const c=app(migrated);c.srv.offline=true;
  c.srv.routes['POST /place']=(b)=>[200,{ok:true,task:{...(b.task||c.hub().find(x=>x.id===b.id)),when:{start:'2026-11-24T09:00:00-05:00',end:'2026-11-24T09:30:00-05:00'},blockEventId:'blk-tue',fieldsAt:{place:'2026-11-23T16:00:00.000Z'}},block:{id:'blk-tue',title:'BTH block'}}];
  c.el('qa-input').value='tomorrow send the invoice';const t=c.quickAdd();
  await new Promise(r=>setImmediate(r));await new Promise(r=>setImmediate(r));
  assert.equal(c.lastToast,'Saved. It goes in your block when you\'re back online');
  assert.equal(c.outbox().length,1);assert.equal(c.outbox()[0].op,'place');
  assert.equal(c.hubSyncState,'','a calendar call offline never says the task sync failed');
  await c.outboxFlush();assert.equal(c.outbox().length,1,'still offline: kept');
  // Ty fixes the title while still offline; the queued add must carry the fixed one.
  const sv=JSON.parse(c.storage.get('bth_hub_tasks_v1'));sv.tasks.find(x=>x.id===t.id).title='Send the December invoice';c.storage.set('bth_hub_tasks_v1',JSON.stringify(sv));
  c.srv.offline=false;c.srv.calls.length=0;
  c.srv.routes['POST /place']=(b)=>c.srv.tasks.has(b.id||b.task?.id)||b.task?[200,{ok:true,task:{...(b.task||c.srv.tasks.get(b.id)),when:{start:'2026-11-24T09:00:00-05:00',end:'2026-11-24T09:30:00-05:00'},blockEventId:'blk-tue',fieldsAt:{place:'2026-11-23T16:00:00.000Z'}},block:{id:'blk-tue',title:'BTH block'}}]:[404,{error:'not_found'}];
  await c.hubSync();
  const places=c.posts('/place');assert.equal(places.length,1,'a task added offline goes up whole on the first try - no 404 round trip');
  assert.equal(places[0].body.task.title,'Send the December invoice','built from the phone\'s copy at send time');
  assert.equal(places[0].body.upsert,undefined,'the queue flag never reaches the server');assert.equal(c.outbox().length,0);
  assert.equal(c.hub().find(x=>x.id===t.id).when.start,'2026-11-24T09:00:00-05:00');
  c.srv.calls.length=0;await c.hubSync();assert.equal(c.posts('/place').length,0,'nothing goes twice');
  // An id-only item for a task the server never saw still recovers: 404, then once more with the task.
  c.srv.tasks.delete(t.id);c.outboxAdd('place',{id:t.id,date:'2026-11-24'});c.srv.calls.length=0;await c.outboxFlush();
  const again=c.posts('/place');assert.equal(again.length,2);assert.ok(!again[0].body.task&&again[1].body.task,'the retry carries the task');assert.equal(c.outbox().length,0);
  c.outboxAdd('rank',{id:'a',rankOverride:1});c.outboxAdd('rank',{id:'a',rankOverride:2});c.outboxAdd('place',{id:'a',date:'2026-11-24'});c.outboxAdd('unplace',{id:'a'});
  assert.deepEqual(c.outbox().map(x=>x.op+':'+(x.body.rankOverride??'')),['rank:2','unplace:'],'a newer rank replaces an older one; place and unplace replace each other');
});

test('U7 quick add with no day goes in today\'s next BTH block (Ty 2026-11-23); a blank box asks for the task',async()=>{
  const c=app(migrated);
  c.el('qa-input').value='   ';assert.equal(c.quickAdd(),null);assert.equal(c.lastToast,'Type the task first');
  assert.match(c.qaSummary(c.parseQuickAdd('film the drill')),/^Film the drill → .* · next free BTH block, if one is open · 30 min$/,'the preview says where it goes before Ty adds it');
  c.srv.routes['POST /place']=(b)=>[200,{ok:true,task:{...b.task,when:{start:'2026-11-23T15:00:00-05:00',end:'2026-11-23T15:30:00-05:00'},blockEventId:'blk-mon',fieldsAt:{place:'2026-11-23T16:00:00.000Z'}},block:{id:'blk-mon',title:'BTH deep work'}}];
  c.el('qa-input').value='low: tidy the drive';const t=c.quickAdd();await new Promise(r=>setImmediate(r));await new Promise(r=>setImmediate(r));
  assert.equal(t.date,c.ckToday(),'no day said = today');assert.equal(t.importance,'low');
  const pl=c.posts('/place');assert.equal(pl.length,1,'it is placed, not parked on the list');assert.equal(pl[0].body.date,c.ckToday());assert.equal(pl[0].body.task.id,t.id);
  assert.match(c.lastToast,/^In BTH deep work/);assert.equal(c.hub().find(x=>x.id===t.id).when.start,'2026-11-23T15:00:00-05:00');
  // Today's block is full: the sheet offers the next free slot instead of dropping the task.
  c.srv.routes['POST /place']=(b)=>[200,{ok:false,reason:'block_full',date:b.date,suggestion:{blockId:'blk-tue',blockTitle:'BTH deep work',date:'2026-11-24',start:'2026-11-24T13:00:00-05:00',end:'2026-11-24T13:30:00-05:00'}}];
  c.el('qa-input').value='email the leads';c.quickAdd();await new Promise(r=>setImmediate(r));await new Promise(r=>setImmediate(r));
  assert.match(c.placeSheetHtml(),/Not enough room in that block/);assert.match(c.placeSheetHtml(),/PUT IT IN BTH DEEP WORK/);
  const off=app(migrated,undefined,{sync:false});off.el('qa-input').value='fri post the clip';off.quickAdd();
  assert.equal(off.lastToast,'Saved on this phone. Turn on sync to put it on your calendar');assert.equal(off.hub().length,1);
  assert.match(off.timelineHtml(),/Calendar is off on this phone/);
});

test('U8 ranking: the list is ranked, MOVE TO TOP pins it and tells the server; offline it waits; BACK TO AUTO RANK clears it',async()=>{
  const c=app({...migrated,bth_hub_tasks_v1:{version:1,schema:2,tasks:[
    {id:'hub-money',title:'Call the lead',importance:'money',date:'2026-11-23',when:{start:'',end:''},steps:[],links:[],status:'open',addedAt:'2026-11-20T12:00:00.000Z'},
    {id:'hub-film',title:'Film',when:{start:'',end:''},steps:[],links:[],status:'open',addedAt:'2026-11-21T12:00:00.000Z'},
    {id:'hub-logo',title:'Logo <x>',importance:'low',when:{start:'',end:''},steps:[],links:[],status:'open',addedAt:'2026-11-22T12:00:00.000Z'}]}});
  c.srv.routes['POST /rank']=(b)=>[200,{ok:true,task:{...c.hub().find(x=>x.id===b.id),rankOverride:b.rankOverride,fieldsAt:{rank:'2026-11-23T15:00:05.000Z'}}}];
  let h=c.rankListHtml();assert.ok(h.indexOf('Call the lead')<h.indexOf('Film')&&h.indexOf('Film')<h.indexOf('Logo &lt;x&gt;'),'money, then normal, then low');
  assert.match(h,/Ranked: money first, then due day and clock time, then age\. Money due over 2 weeks out waits with the rest\. A drag on ≡ holds 14 days\. Over a week past its day, a task drops to OLD: under dated work, over no-day tasks\. A no-day task nobody has edited, moved or dated for 6 weeks goes OLD too, at its bottom\. Money never goes OLD\. Money untouched for 30 days asks STILL OWED\? for a month, then waits on the Still owed\? line under the list\./);
  assert.match(h,/aria-label="Reorder Logo &lt;x&gt;\. Arrow keys move it"/);
  assert.ok(c.rankMove('hub-logo',0));await new Promise(r=>setImmediate(r));await new Promise(r=>setImmediate(r));
  assert.equal(c.posts('/rank').length,1);assert.equal(typeof c.posts('/rank')[0].body.rankOverride,'number');
  h=c.rankListHtml();assert.ok(h.indexOf('Logo')<h.indexOf('Call the lead'),'pinned to #1');assert.match(h,/PINNED/);
  c.srv.offline=true;c.rankMove('hub-film',0);await new Promise(r=>setImmediate(r));
  assert.equal(c.outbox().length,1);assert.equal(c.outbox()[0].op,'rank');assert.equal(c.rankTasks(c.hub())[0].id,'hub-film','the drag holds on the phone offline');
  c.srv.offline=false;c.srv.routes['POST /rank']=(b)=>[200,{ok:true,task:{...c.hub().find(x=>x.id===b.id),rankOverride:b.rankOverride,fieldsAt:{rank:'2026-11-23T15:00:09.000Z'}}}];
  c.rankClear('hub-logo');await new Promise(r=>setImmediate(r));await new Promise(r=>setImmediate(r));
  assert.equal(c.posts('/rank').at(-1).body.rankOverride,null);assert.equal(c.hub().find(x=>x.id==='hub-logo').rankOverride,null);
});

test('U8b touch drag (round 1 FAIL): holding ≡ never scrolls the page, the row follows the finger and drops in place; MOVE UP / MOVE DOWN step one place',async()=>{
  const c=app({...migrated,bth_hub_tasks_v1:{version:1,schema:2,tasks:[
    {id:'hub-money',title:'Call the lead',importance:'money',date:'2026-11-23',when:{start:'',end:''},steps:[],links:[],status:'open',addedAt:'2026-11-20T12:00:00.000Z'},
    {id:'hub-film',title:'Film',when:{start:'',end:''},steps:[],links:[],status:'open',addedAt:'2026-11-21T12:00:00.000Z'},
    {id:'hub-logo',title:'Logo',importance:'low',when:{start:'',end:''},steps:[],links:[],status:'open',addedAt:'2026-11-22T12:00:00.000Z'}]}});
  c.srv.routes['POST /rank']=(b)=>[200,{ok:true,task:{...c.hub().find(x=>x.id===b.id),rankOverride:b.rankOverride,fieldsAt:{rank:'2026-11-23T15:00:05.000Z'}}}];
  const cls=()=>{const s=new Set();return{add:x=>s.add(x),remove:x=>s.delete(x),contains:x=>s.has(x),toggle(){}};};
  const rows=['hub-money','hub-film','hub-logo'].map((id,i)=>({id,style:{},classList:cls(),getBoundingClientRect:()=>({top:100+i*50,height:50,bottom:150+i*50})}));
  c.el('ck-rank-list').querySelectorAll=()=>rows;
  const tab=c.el('tab-today');tab.scrollTop=0;tab.classList=cls();tab.getBoundingClientRect=()=>({top:0,bottom:700});
  const handle={getAttribute:()=>'hub-logo'};handle.closest=s=>s==='.ck-handle'?handle:rows[2];
  let prevented=0;const ev=(type,y,target=handle)=>({type,cancelable:true,target,changedTouches:[{clientY:y,identifier:7}],preventDefault(){prevented++;}});
  c.rankTouchStart(ev('touchstart',225));
  assert.equal(prevented,1,'touchstart is cancelled, so the phone never starts a page scroll or the long-press menu');
  assert.ok(tab.classList.contains('ck-dragging'),'the page is locked while the finger is down');assert.ok(rows[2].classList.contains('dragging'));
  c.rankTouchMove(ev('touchmove',110));assert.equal(prevented,2,'every move is cancelled too');assert.equal(rows[2].style.transform,'translateY(-115px)','the row follows the finger');
  assert.equal(c.rankDrag.to,0,'hovering above #1 targets slot 1');
  assert.deepEqual([rows[0].style.transform,rows[1].style.transform],['translateY(56px)','translateY(56px)'],'the rows it passed slide down one slot while it hovers (round 2 ask)');
  c.rankTouchMove(ev('touchmove',150));assert.equal(c.rankDrag.to,1,'back between #1 and #2 targets slot 2');
  assert.deepEqual([rows[0].style.transform,rows[1].style.transform],['','translateY(56px)'],'#1 slides back home, only the passed row stays shifted');
  c.rankTouchMove(ev('touchmove',110));
  c.rankTouchEnd(ev('touchend',110));await new Promise(r=>setImmediate(r));await new Promise(r=>setImmediate(r));
  assert.ok(!tab.classList.contains('ck-dragging'),'the page unlocks on release');assert.deepEqual(rows.map(r=>r.style.transform),['','',''],'every shift is cleared on release');
  assert.equal(c.rankTasks(c.hub())[0].id,'hub-logo','dropped above #1 is #1');assert.equal(c.posts('/rank').length,1);
  const before=prevented;c.rankTouchStart(ev('touchstart',300,{closest:()=>null}));assert.equal(prevented,before,'a touch anywhere else still scrolls the page');assert.equal(c.rankDrag,null);
  c.rankDragStart({pointerType:'touch',button:0,clientY:200,pointerId:1,currentTarget:handle,preventDefault(){}});assert.equal(c.rankDrag,null,'touch pointers belong to the touch path, never two drags at once');
  // The buttons: logo, money, film -> film up one -> logo, film, money.
  assert.ok(c.rankStep('hub-film',-1));assert.deepEqual(c.rankTasks(c.hub()).map(t=>t.id),['hub-logo','hub-film','hub-money']);
  assert.equal(c.rankStep('hub-logo',-1),false,'#1 cannot go up');assert.equal(c.rankStep('hub-money',1),false,'last cannot go down');
  const top=c.taskDetailHtml(c.hub().find(t=>t.id==='hub-logo'),'l');assert.match(top,/disabled onclick="rankStep\('hub-logo',-1,1\)">MOVE UP/);assert.match(top,/onclick="rankStep\('hub-logo',1,1\)">MOVE DOWN/);
  const mid=c.taskDetailHtml(c.hub().find(t=>t.id==='hub-film'),'l');assert.doesNotMatch(mid,/disabled/);
});

test('U9 TAKE OFF CALENDAR sends /unplace and puts the task back on the running list',async()=>{
  const c=app({...migrated,bth_cal_cache_v1:CAL,bth_hub_tasks_v1:{version:1,schema:2,tasks:[placed('hub-a','Email','2026-11-23T09:00:00-05:00','2026-11-23T09:30:00-05:00',{blockEventId:'blk-am',calEventId:'evt-9'})]}});
  c.srv.routes['POST /unplace']=(b)=>[200,{ok:true,task:{...c.hub()[0],date:'',when:{start:'',end:''},blockEventId:'',calEventId:'',needsPlace:false,fieldsAt:{place:'2026-11-23T15:01:00.000Z'}}}];
  await c.ckUnplace('hub-a');
  assert.equal(c.posts('/unplace').length,1);const t=c.hub()[0];assert.equal(t.when.start,'');assert.equal(t.calEventId,'');assert.equal(t.date,'');
  assert.equal(c.lastToast,'Back on your running list');assert.doesNotMatch(c.timelineHtml(),/>Email</);
  c.srv.routes['POST /unplace']=()=>[502,{error:'bridge_error'}];
  const c2=app({...migrated,bth_hub_tasks_v1:{version:1,schema:2,tasks:[placed('hub-b','B','2026-11-23T09:00:00-05:00','2026-11-23T09:30:00-05:00')]}});c2.srv.routes=c.srv.routes;
  assert.equal(await c2.ckUnplace('hub-b'),false);assert.equal(c2.lastToast,'Calendar is not answering. Try again in a minute');assert.equal(c2.hub()[0].when.start,'2026-11-23T09:00:00-05:00','nothing changes when Calendar did not answer');
});

test('U10 habits: Training is the gym log, Content is posted, BTH block is its own; the day becomes v2; another day is read-only',()=>{
  const c=app(migrated);
  let h=c.habitsHtml(c.getLog(c.activeLogKey));assert.match(h,/HABITS · 0\/3/);assert.match(h,/aria-pressed="false"[^>]*onclick="toggleHabit\('training'\)"/);
  assert.ok(c.toggleHabit('training'));assert.ok(c.toggleHabit('content'));
  let log=c.getLog(c.activeLogKey);assert.equal(log.gym,true);assert.equal(log.posted,true);assert.equal(log.habitsV,2);
  c.toggleHabit('bthBlock');log=c.getLog(c.activeLogKey);assert.equal(log.habits.bthBlock,true);
  h=c.habitsHtml(log);assert.match(h,/HABITS · 3\/3/);assert.match(h,/FULL BTH DAY — LOCKED IN/);
  c.toggleHabit('training');assert.equal(c.getLog(c.activeLogKey).gym,false,'a second tap undoes it');
  c.activeLogKey='2020-01-01';assert.equal(c.toggleHabit('content'),false,'a closed day is not edited');
});

test('U11 goals: live BTH numbers as a bar, own goals saved to the server, − and + step by size',async()=>{
  const c=app(migrated);
  c.srv.routes['GET /goals']=()=>[200,{ok:true,goals:[],targets:{at:'2026-11-23T14:00:00.000Z',paying:7,mrr:189,list:85,northStar:1000}}];
  let h=c.goalsCardHtml();assert.match(h,/Live BTH numbers load on the next sync/);
  await c.goalsSync();h=c.goalsCardHtml();
  assert.match(h,/Stay Ready members/);assert.match(h,/7 \/ 1,000/);assert.match(h,/\$189\/mo · 85 on the list/);
  c.srv.routes['PUT /goals']=(b)=>[200,{ok:true,goals:b.goals,targets:null}];
  c.goalOpen('new');c.goalDraft.title='Post 20 clips';c.goalDraft.current='3';c.goalDraft.target='20';c.goalDraft.unit='clips';
  const g=c.goalSave();assert.match(g.id,/^g-post-20-clips-[a-z0-9]{1,4}$/);
  await new Promise(r=>setImmediate(r));await new Promise(r=>setImmediate(r));
  const put=c.srv.calls.filter(x=>x.method==='PUT'&&x.path==='/goals');assert.equal(put.length,1);assert.equal(put[0].body.goals[0].title,'Post 20 clips');
  assert.equal(JSON.parse(c.storage.get('bth_work_goals_v1')).dirty,false,'the server took it');
  h=c.goalsCardHtml();assert.match(h,/Post 20 clips/);assert.match(h,/3 \/ 20 clips/);
  c.goalStep(g.id,1);assert.equal(c.goalsLoad().goals[0].current,4,'step 1 under a target of 100');
  assert.equal(c.goalStepSize(5000),100);
  c.goalOpen('new');c.goalDraft={title:'x',target:'0'};assert.equal(c.goalSave(),null);assert.equal(c.lastToast,'Set a target above 0');
  assert.ok(c.goalRemove(g.id));assert.equal(c.goalsLoad().goals.length,0);
  const off=app(migrated,undefined,{sync:false});assert.match(off.goalsCardHtml(),/Live BTH numbers show once sync is on/);
});

test('U12 the calendar status line: not set up, did not load (with RETRY), updated; a changed pull re-reads the tasks',async()=>{
  const c=app(migrated);
  c.srv.routes['POST /calendar/pull']=()=>[503,{error:'bridge_not_configured'}];
  await c.calPull(true);assert.equal(c.calState,'off');assert.match(c.calStatusHtml(),/Calendar link is not set up yet/);
  c.srv.routes['POST /calendar/pull']=()=>[502,{error:'bridge_error'}];
  await c.calPull(true);assert.match(c.calStatusHtml(),/Calendar did not load ·<button class="ck-inline" onclick="calPull\(true\)">RETRY/);
  assert.equal(c.hubSyncState,'','a calendar failure is not a task sync failure');
  c.srv.tasks.set('hub-moved',{id:'hub-moved',title:'Moved in Calendar',date:'2026-11-24',when:{start:'2026-11-24T09:00:00-05:00',end:'2026-11-24T09:30:00-05:00'},steps:[],links:[],status:'open',addedAt:'2026-11-20T12:00:00.000Z'});
  c.srv.routes['POST /calendar/pull']=()=>[200,{ok:true,events:EVENTS,changed:true}];
  c.srv.calls.length=0;await c.calPull(true);
  assert.equal(c.calState,'ok');assert.match(c.calStatusHtml(),/Updated /);assert.equal(c.calCache().events.length,4);
  assert.ok(c.srv.calls.some(x=>x.method==='GET'&&x.path==='/tasks'),'a change on the server is read back');
  assert.ok(c.hub().some(t=>t.id==='hub-moved'));
  c.srv.calls.length=0;assert.equal(await c.calPull(false),false,'a normal pull waits a minute');assert.equal(c.srv.calls.length,0);
});

test('U13 a BTH block starting shows one banner, never twice, and never for a block 20 minutes old',()=>{
  const c=app({...migrated,bth_cal_cache_v1:CAL,bth_notifications_enabled:true},'2026-11-23T14:03:00-05:00');
  c.reminderTick();assert.equal(c.notes.filter(n=>n.body==='BTH content started 3 min ago').length,1);assert.equal(c.notes[0].tag,'bth-blk:blk-pm:2026-11-23T14:00:00-05:00');
  c.reminderTick();assert.equal(c.notes.filter(n=>n.body==='BTH content started 3 min ago').length,1,'fired once');
  assert.equal(c.notes.filter(n=>/deep work/.test(n.body)).length,0,'the 9:00 block is long past');
  const t=app({bth_cal_cache_v1:CAL},'2026-11-23T09:05:00-05:00');t.reminderTick();assert.equal(t.lastToast,'BTH deep work started 5 min ago','no notification permission: a banner in the app');
  const e=app({},'2026-11-23T09:05:00-05:00');e.reminderTick();assert.equal(e.lastToast,undefined,'no calendar yet: nothing');
});

test('U14 hubApi: no key, offline and server errors resolve quietly; only a refused key changes the sync line',async()=>{
  const c=app(migrated);
  c.srv.offline=true;assert.equal(await c.hubApi('POST','/rank',{id:'x'}),null);assert.equal(c.hubSyncState,'');
  c.srv.offline=false;c.srv.routes['POST /rank']=()=>[500,{error:'boom'}];const r=await c.hubApi('POST','/rank',{id:'x'});assert.equal(r.status,500);assert.equal(c.hubSyncState,'');
  c.storage.set('bth_hub_sync_v1',JSON.stringify({key:'w'.repeat(24)}));assert.equal(await c.hubApi('POST','/rank',{id:'x'}),null);assert.equal(c.hubSyncState,'bad-key');
  const off=app(migrated,undefined,{sync:false});assert.equal(await off.hubApi('GET','/goals'),null);assert.equal(off.srv.calls.length,0,'no key, no call');
  assert.equal(c.jsArg("a'b\"c<d>e)f;g blk_1@built-to-hoop.com"),'abcdefgblk_1@built-to-hoop.com','ids in an onclick are plain characters only');
});

test('U15 the yesterday view keeps its read-only shape: no cockpit, habits disabled, the amber hero up top',()=>{
  const c=app({...migrated,bth_operator_amber:'1'});
  c.submitDay&&0;
  const prev=c.activeLogKey;c.activeLogKey='2026-11-22';
  const h=c.today();
  assert.doesNotMatch(h,/id="cockpit"/);assert.doesNotMatch(h,/HEALTH \+ LOG/);
  assert.doesNotMatch(h,/onclick="toggleHabit/,'handlers are stripped on another day');
  c.activeLogKey=prev;
});

// Round 3 year trials (TR-20261125-01..05): a full hub and a typed time.
const tick=()=>new Promise(r=>setImmediate(r));

test('U16 a full task hub says so in plain words, on the toast and the sync line, and the task stays on the phone',async()=>{
  const c=app(migrated);
  c.srv.routes['POST /place']=()=>[409,{error:'hub_full',max:500}];
  c.el('qa-input').value='Tue: film the drill';const t=c.quickAdd();
  await tick();await tick();
  assert.equal(c.lastToast,'Task hub is full (500 open tasks). Finish or remove some to make room. This task is saved on this phone only.');
  assert.equal(c.hubSyncState,'full');
  assert.match(c.hubSyncLine(),/Task hub is full: 500 open tasks\. Finish or remove some to make room/);
  assert.ok(c.hub().find(x=>x.id===t.id),'the task is not lost');
});

test('U17 a refused upload sets the full state only for a full hub; any other refusal reads as a retry',async()=>{
  const c=app(migrated);
  c.srv.routes['PUT /tasks']=()=>[409,{error:'hub_full',max:500}];
  assert.equal(await c.hubFetch('PUT','',{tasks:[]}),null);assert.equal(c.hubSyncState,'full');
  c.srv.routes['PUT /tasks']=()=>[409,{error:'conflict'}];
  assert.equal(await c.hubFetch('PUT','',{tasks:[]}),null);assert.equal(c.hubSyncState,'error');
  assert.match(c.hubSyncLine(),/Sync failed, will retry/);
});

test('U18 a typed time goes up with the task: the place call carries the time and the task its start',async()=>{
  const c=app(migrated);
  c.srv.routes['POST /place']=(b)=>[200,{ok:true,task:{...b.task,calEventId:'evt-9',fieldsAt:{place:'2026-11-23T15:00:01.000Z'}}}];
  c.el('qa-input').value='call Dre at 9am';const t=c.quickAdd();
  assert.equal(t.title,'Call Dre');
  await tick();await tick();
  const p=c.posts('/place');assert.equal(p.length,1);
  assert.equal(p[0].body.time,'09:00');assert.equal(p[0].body.date,'2026-11-24','9 AM has passed on Monday, so Tuesday');
  assert.equal(p[0].body.task.when.start,'2026-11-24T09:00:00-05:00');assert.equal(p[0].body.task.when.end,'2026-11-24T09:30:00-05:00');
  const s=c.hub().find(x=>x.id===t.id);assert.equal(s.when.start,'2026-11-24T09:00:00-05:00','the time is still on the task after the server answers');
  assert.equal(s.date,'2026-11-24');
});

test('U19 round-6 nights C1: KEEP ON THE LIST on a no-day add leaves no day, through every sync',async()=>{
  const c=app(migrated,'2026-11-28T02:10:00-05:00');
  const sug={blockId:'blk-thu',blockTitle:'BTH deep work',date:'2026-12-03',start:'2026-12-03T20:00:00-05:00',end:'2026-12-03T20:30:00-05:00'};
  // The Worker keeps the task on the day it was asked for while Ty picks (as the real /place does).
  c.srv.routes['POST /place']=(b,srv)=>{const t={...(b.task||srv.tasks.get(b.id))};t.date=b.date||t.date;srv.tasks.set(t.id,t);return [200,{ok:false,id:t.id,reason:'no_block',date:b.date,suggestion:sug}];};
  const tick=async()=>{for(let i=0;i<6;i++)await new Promise(r=>setImmediate(r));};
  c.el('qa-input').value='think about merch';const t=c.quickAdd();await tick();
  assert.match(c.cockpit(),/KEEP ON THE LIST/);
  c.placeSheetClose();await tick();
  const mine=()=>c.hub().find(x=>x.id===t.id);
  assert.equal(mine().date,'','no day on the phone');assert.equal(mine().needsPlace,false);
  assert.equal(c.srv.tasks.get(t.id).date,'','the Worker copy has no day either');
  await c.hubSync();await tick();assert.equal(mine().date,'','still no day after a sync');
  c.setNow('2026-11-29T21:00:00-05:00');await c.hubSync();await tick();
  assert.equal(mine().date,'');assert.doesNotMatch(c.cockpit(),/LATE[^<]*Think about merch|Think about merch[\s\S]{0,200}LATE/);
});

test('U20 round-6 nights C1: PLACE on today then KEEP ON THE LIST leaves no day; a later day says KEEP FOR it',async()=>{
  const c=app(migrated,'2026-11-28T02:10:00-05:00');
  const sug={blockId:'blk-thu',blockTitle:'BTH deep work',date:'2026-12-03',start:'2026-12-03T20:00:00-05:00',end:'2026-12-03T20:30:00-05:00'};
  c.srv.routes['POST /place']=(b,srv)=>{const t={...(b.task||srv.tasks.get(b.id))};t.date=b.date||t.date;srv.tasks.set(t.id,t);return [200,{ok:false,id:t.id,reason:'no_block',date:b.date,suggestion:sug}];};
  const tick=async()=>{for(let i=0;i<6;i++)await new Promise(r=>setImmediate(r));};
  c.el('qa-input').value='think about merch';const t=c.quickAdd();await tick();
  c.placeSheetClose();await tick();
  const mine=()=>c.hub().find(x=>x.id===t.id);assert.equal(mine().date,'');
  c.el('ck-pd-list-'+t.id).value=c.ckToday();c.ckPlace('list',t.id);await tick();
  assert.match(c.cockpit(),/KEEP ON THE LIST/);
  c.placeSheetClose();await tick();
  assert.equal(mine().date,'','KEEP ON THE LIST takes today back off');assert.equal(c.srv.tasks.get(t.id).date,'');
  await c.hubSync();await tick();assert.equal(mine().date,'');
  c.el('ck-pd-list-'+t.id).value='2026-12-01';c.ckPlace('list',t.id);await tick();
  assert.match(c.cockpit(),/KEEP FOR TUE, DEC 1/i);
  c.placeSheetClose();await tick();assert.equal(mine().date,'2026-12-01','a later day Ty picked stays');
});

test('U21 heavy round 7 C1: a day Ty typed stays when he taps KEEP, even when it is today',async()=>{
  const c=app(migrated,'2026-11-27T21:00:00-05:00');
  const sug={blockId:'blk-thu',blockTitle:'BTH deep work',date:'2026-12-03',start:'2026-12-03T20:00:00-05:00',end:'2026-12-03T20:30:00-05:00'};
  c.srv.routes['POST /place']=(b,srv)=>{const t={...(b.task||srv.tasks.get(b.id))};t.date=b.date||t.date;srv.tasks.set(t.id,t);return [200,{ok:false,id:t.id,reason:'no_room',date:b.date,suggestion:sug}];};
  const tick=async()=>{for(let i=0;i<6;i++)await new Promise(r=>setImmediate(r));};
  c.el('qa-input').value='pay the editor invoice today';const t=c.quickAdd();await tick();
  const mine=()=>c.hub().find(x=>x.id===t.id);
  assert.equal(mine().date,'2026-11-27','typed today on Friday = today');
  assert.match(c.cockpit(),/KEEP FOR TODAY/);assert.doesNotMatch(c.cockpit(),/KEEP ON THE LIST/);
  c.placeSheetClose();await tick();
  assert.equal(mine().date,'2026-11-27','the typed day is kept');
  assert.equal(c.srv.tasks.get(t.id).date,'2026-11-27','the Worker copy keeps it too');
  await c.hubSync();await tick();assert.equal(mine().date,'2026-11-27');
  // A no-day add on the same evening still comes back off (round 6 nights C1).
  c.el('qa-input').value='think about merch';const u=c.quickAdd();await tick();
  assert.match(c.cockpit(),/KEEP ON THE LIST/);c.placeSheetClose();await tick();
  assert.equal(c.hub().find(x=>x.id===u.id).date,'');
});

test('U22 heavy round 7 C2: an old finished task the Worker no longer lists is not sent back up; a new one is',()=>{
  const c=app(migrated,'2026-11-27T21:00:00-05:00');
  const mk=(id,status,doneAt)=>Object.assign(c.hubClean({id,title:'Task '+id,date:'2026-08-01'}),{status,doneAt});
  c.save('bth_hub_tasks_v1',{version:1,schema:2,tasks:[mk('hub-old-done','done','2026-07-01T12:00:00.000Z'),mk('hub-new-done','done','2026-11-26T12:00:00.000Z'),mk('hub-local-open','open','')]});
  const up=c.hubMerge({tasks:[],removed:[]}).up.map(t=>t.id).sort();
  assert.deepEqual(plain(up),['hub-local-open','hub-new-done']);
  assert.equal(c.hub().length,3,'nothing is deleted on the phone');
});
