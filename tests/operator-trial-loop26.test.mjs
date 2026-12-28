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
const store=(c,tasks)=>c.save(c.HUB_KEY,{version:1,schema:2,tasks});
const saved=c=>Object.fromEntries(Array.from({length:c.localStorage.length},(_,i)=>{const k=c.localStorage.key(i);return [k,JSON.parse(c.localStorage.getItem(k))];}));
const labels=(c,id,personal)=>{
  const h=c.taskDetailHtml(c.hubFind(id),'d');
  assert.equal((h.match(/>COUNT AS BTH WORK<\/button>/g)||[]).length,personal?1:0,h);
  assert.equal((h.match(/>NOT BTH WORK<\/button>/g)||[]).length,personal?0:1,h);
  const handler=h.match(/onclick="(ckSetPersonal[^\"]*)"/)[1];assert.doesNotMatch(handler,/'/);
  assert.equal((h.match(/ckSetPersonal\(/g)||[]).length,1);
  return h;
};

test('V199 M1a life chores stay personal while guarded content and money stay BTH work',()=>{
  const c=app(hub([]));let placements=0;c.placeTask=()=>placements++;
  for(const title of ['Sat: clean the garage','Thu: oil change','Tue: car wash','Wed: pick up the dry cleaning','Fri: take the trash out','Thu: barber at 1pm','book flights for the trip']){
    c.el('qa-input').value=title;const t=c.quickAdd();assert.equal(c.ckPersonal(t),true,title);assert.match(c.lastToast,/Personal/);assert.ok(t.date,title);
  }
  assert.equal(placements,0);
  for(const title of ['wash the car','dry clean','dry cleaner','garbage','recycling','hotel','vacation','vacuum','dishes','mow','lawn','yard work','plumber','mechanic','take the dog to the vet','vet appointment','trash day','taking out the trash','sweep out the garage','pharmacy','prescription','DMV','car registration','car insurance','car inspection','tires',...['house','kitchen','bathroom','room','apartment','car'].map(x=>'clean the '+x)])assert.equal(c.ckPersonal(task(title)),true,title);
  for(const title of ['film the car wash skit','post the garage gym clip','email the barber shop promo','BTH: clean the garage gym','edit the reel','vet the new editor','trash talk carousel','garage workout carousel','garbage time highlights','bank','rent','taxes','invoice','pay','call'])assert.equal(c.ckPersonal(task(title)),false,title);
  assert.equal(c.ckPersonal(task('money',{title:'oil change invoice',importance:'money'})),false);
});

test('V200 M1b personal override keeps the day, removes BTH placement, survives reload and excludes done credit',async()=>{
  const c=app(hub([]));go(c,'2026-11-27');const day=c.dayLabelOf(c.OPERATOR_STATE.activeDayId);
  c.calCache=()=>({events:[{id:'block',title:'BTH deep work',start:day+'T20:00:00-05:00',end:day+'T22:00:00-05:00'}]});
  store(c,[task('odd',{title:'Sort the toolbox',date:day,blockEventId:'block',calEventId:'event',when:{start:day+'T21:00:00-05:00',end:day+'T21:30:00-05:00'}}),task('undated'),task('mom',{title:'call mom'})]);
  c.save('bth_personal_over',{gone:true});labels(c,'odd',false);c.cockpitOpenTask='d:odd';
  assert.equal(await c.ckSetPersonal('odd'),true);const t=c.hubFind('odd');
  assert.equal(t.date,day);assert.equal(t.when.start,'');assert.equal(t.blockEventId,'');assert.equal(t.calEventId,'');assert.equal(t.needsPlace,false);assert.ok(t.fieldsAt.place);
  assert.equal(c.cockpitOpenTask,null);assert.equal(c.lastToast,'Personal. It stays out of your BTH blocks.');
  assert.ok(!c.rankView().ranked.some(x=>x.id==='odd'));assert.doesNotMatch(c.ckNowHtml(),/Sort the toolbox/);
  assert.match(c.ckDayHtml(day,c.hubLoad().tasks),/Planned, not placed[\s\S]*Sort the toolbox/);labels(c,'odd',true);
  assert.deepEqual(plain(c.load('bth_personal_over')),{odd:true});
  await c.ckSetPersonal('undated');assert.equal(c.hubFind('undated').date,day);
  c.cockpitOpenTask='d:mom';await c.ckSetPersonal('mom');assert.equal(c.cockpitOpenTask,null);assert.equal(c.ckPersonal(c.hubFind('mom')),false);assert.ok(c.rankView().ranked.some(x=>x.id==='mom'));labels(c,'mom',false);assert.equal(c.lastToast,'Back on your BTH list.');
  const reload=app(saved(c));go(reload,day);assert.equal(reload.ckPersonal(reload.hubFind('odd')),true);assert.equal(reload.ckPersonal(reload.hubFind('mom')),false);
  go(c,c.ckAddDays(day,1));assert.match(c.ckDayHtml(c.dayLabelOf(c.OPERATOR_STATE.activeDayId),c.hubLoad().tasks),/Personal, still open[\s\S]*Sort the toolbox/);
  c.hubDoneDayMap();c.hubDone('odd');assert.equal(c.lastToast,'Done');assert.equal(c.hubDoneDayMap()[c.dayLabelOf(c.OPERATOR_STATE.activeDayId)]||0,0);
  const done=c.taskDetailHtml(c.hubFind('odd'),'d');assert.equal((done.match(/>REMOVE<\/button>/g)||[]).length,1);assert.doesNotMatch(done,/ckSetPersonal|BTH WORK</);
  // A finished task cannot be switched: the answer and the saved map stay as they were.
  const kept=JSON.stringify(c.load('bth_personal_over'));assert.equal(await c.ckSetPersonal('odd'),false);assert.equal(JSON.stringify(c.load('bth_personal_over')),kept);assert.equal(c.ckPersonal(c.hubFind('odd')),true);
  // The override write itself invalidates cached answers, including for an already finished task.
  c.save('bth_personal_over',{odd:false});assert.equal(c.hubDoneDayMap()[c.dayLabelOf(c.OPERATOR_STATE.activeDayId)],1);
  c.save('bth_personal_over',{odd:true});assert.equal(c.hubDoneDayMap()[c.dayLabelOf(c.OPERATOR_STATE.activeDayId)]||0,0);
});

test('V200b M1b inferred blocks clear, standalone appointments keep time, explicit overrides beat money and BTH',async()=>{
  const c=app(hub([]));go(c,'2026-11-27');const day=c.dayLabelOf(c.OPERATOR_STATE.activeDayId);
  c.calCache=()=>({events:[{id:'block',title:'BTH deep work',start:day+'T20:00:00-05:00',end:day+'T22:00:00-05:00'}]});
  const when={start:day+'T13:00:00-05:00',end:day+'T13:30:00-05:00'};
  store(c,[task('inferred',{date:day,when:{start:day+'T20:30:00-05:00'}}),task('appointment',{title:'BTH appointment',date:day,when}),task('money',{title:'BTH oil change invoice',importance:'money'})]);
  await c.ckSetPersonal('inferred');assert.equal(c.hubFind('inferred').when.start,'');assert.equal(c.hubFind('inferred').date,day);
  await c.ckSetPersonal('appointment');assert.deepEqual(plain(c.hubFind('appointment').when),when);
  await c.ckSetPersonal('money');assert.equal(c.ckPersonal(c.hubFind('money')),true);assert.ok(!c.rankView().ranked.some(t=>t.id==='money'));
  await c.ckSetPersonal('money');assert.equal(c.ckPersonal(c.hubFind('money')),false);assert.ok(c.rankView().ranked.some(t=>t.id==='money'));assert.equal(c.hubFind('money').blockEventId,undefined);
});

test('V200c M1b sync unplaces before editing, keeps the day on replay and leaves refused requests unchanged',async()=>{
  for(const mode of ['online','offline','refused']){
    const c=app(hub([]));go(c,'2026-11-27');const day=c.dayLabelOf(c.OPERATOR_STATE.activeDayId);
    const t=task('odd',{date:day,blockEventId:'block',calEventId:'event',when:{start:day+'T21:00:00-05:00'},fieldsAt:{place:day+'T21:00:00-05:00'}});store(c,[t]);
    c.hubSyncKey=()=> 'test';const calls=[],pushed=[];c.hubPush=ids=>pushed.push(plain(ids));let resolve;
    c.hubApi=(method,path,body)=>{calls.push({method,path,body:plain(body)});return new Promise(r=>resolve=r);};
    const pending=c.ckSetPersonal('odd');assert.deepEqual(plain(c.hubFind('odd').when),t.when);assert.equal(c.load('bth_personal_over'),null);
    assert.deepEqual(calls,[{method:'POST',path:'/unplace',body:{id:'odd'}}]);
    const response={status:200,data:{ok:true,task:{...t,date:'',when:{start:'',end:''},blockEventId:'',calEventId:''}}};
    resolve(mode==='online'?response:mode==='offline'?null:{status:502});assert.equal(await pending,mode!=='refused');
    if(mode==='refused'){assert.equal(c.load('bth_personal_over'),null);assert.equal(c.hubFind('odd').blockEventId,'block');continue;}
    assert.equal(c.hubFind('odd').date,day);assert.equal(c.hubFind('odd').when.start,'');assert.ok(Date.parse(c.hubFind('odd').fieldsAt.place)>Date.parse(t.fieldsAt.place));
    assert.equal(c.ckPersonal(c.hubFind('odd')),true);
    if(mode==='offline'){
      assert.equal(c.outboxLoad().items.length,1);c.hubApi=async(method,path,body)=>{calls.push({method,path,body:plain(body)});return response;};
      assert.equal(await c.outboxFlush(),1);assert.deepEqual(calls[1].body,{id:'odd'});assert.equal(c.hubFind('odd').date,day);assert.equal(c.outboxLoad().items.length,0);
    }
    assert.deepEqual(pushed,[['odd']]);assert.ok(!JSON.stringify(calls).includes('bth_personal_over'));
  }
});

test('V201 M2 custom workout exercise counts use singular only for one',()=>{
  const c=app({bth_custom_workouts:[{name:'One',exercises:[{name:'Squat'}]},{name:'Two',exercises:[{name:'Squat'},{name:'Jump'}]}]});
  const h=text(c.renderMyWorkoutsView());assert.match(h,/1 EXERCISE /);assert.match(h,/2 EXERCISES/);assert.doesNotMatch(h,/1 EXERCISES/);
});

test('V202 M3 far dates carry the year in toasts, detail and row tags; nearby New Year dates do not',async()=>{
  const c=app(hub([]));go(c,'2027-01-03');c.hubSyncKey=()=> 'test';c.hubPush=()=>{};c.hubApi=async()=>({status:200,data:{ok:false,reason:'no_block'}});
  c.el('qa-input').value='Dec 30: invoice the gym';const t=c.quickAdd();await Promise.resolve();
  assert.equal(t.date,c.ckAddDays(c.dayLabelOf(c.OPERATOR_STATE.activeDayId),361));assert.match(c.lastToast,/, 2027/);
  assert.match(c.taskDetailHtml(c.hubFind(t.id),'l'),/Planned for [^<]*, 2027/);assert.match(c.rankTagsHtml(t),/, 2027/);
  // quickAdd's own personal and duplicate toasts also use the far label.
  c.el('qa-input').value='Dec 30: clean the garage';c.quickAdd();assert.match(c.lastToast,/, 2027/);
  store(c,[task('twin',{title:'Invoice the gym'})]);c.el('qa-input').value='Dec 30: invoice the gym';c.quickAdd();assert.match(c.lastToast,/, 2027/);
  c.placeNoRoom('twin',{reason:'no_block'},{time:'13:00'},false,true); // timed no-room path is tested below with a time
  const timed={...c.hubFind('twin'),when:{start:t.date+'T13:00:00-05:00'}};store(c,[timed]);c.placeNoRoom('twin',{reason:'no_block'},{time:'13:00'},false,true);assert.match(c.lastToast,/, 2027/);
  const n=app(hub([]));go(n,'2026-12-20');const near=n.ckAddDays(n.dayLabelOf(n.OPERATOR_STATE.activeDayId),20);assert.equal(near,'2027-01-09');
  store(n,[task('near',{date:near})]);n.placeNoRoom('near',{reason:'no_block'},{},false,true);assert.doesNotMatch(n.lastToast,/2027/);
  assert.doesNotMatch(n.taskDetailHtml(n.hubFind('near'),'l').match(/class="input-sub ck-when">([^<]*)/)[1],/2027/);assert.doesNotMatch(n.rankTagsHtml(n.hubFind('near')),/2027/);
  assert.match(n.dayLabel(near),/2027/,'other date labels retain their existing behavior');
  assert.doesNotMatch(n.dayLabelFar(n.ckAddDays(n.ckToday(),180)),/2027/);assert.match(n.dayLabelFar(n.ckAddDays(n.ckToday(),181)),/2027/);
});

test('V203 M4 pin toast and expired explanation use the existing lifetime without changing order',()=>{
  const c=app(hub([]));go(c,'2026-11-27');const now=c.Date.now(),iso=n=>new c.Date(n).toISOString();
  store(c,[task('a',{title:'Edit the reel'}),task('b',{title:'Film the drill'}),task('expired',{rankOverride:-100,fieldsAt:{rank:iso(now-c.RANK_PIN_DAYS*86400000)}}),task('live',{rankOverride:-200,fieldsAt:{rank:iso(now-86400000)}})]);
  const before=plain(c.rankView().ranked.map(t=>t.id));assert.deepEqual(before,plain(c.rankTasks(c.hubLoad().tasks).map(t=>t.id)));
  const line='Your pin ended after '+c.RANK_PIN_DAYS+' days.';
  const expired=c.taskDetailHtml(c.hubFind('expired'),'l');assert.equal(text(expired).split(line).length-1,1);assert.ok(expired.indexOf(line)<expired.indexOf('>MOVE TO TOP<'));
  for(const id of ['live','a'])assert.ok(!c.taskDetailHtml(c.hubFind(id),'l').includes(line));
  assert.deepEqual(plain(c.rankView().ranked.map(t=>t.id)),before);assert.deepEqual(before,['live','a','b','expired']);
  c.rankMove('b',0);assert.equal(c.lastToast,'On top for '+c.RANK_PIN_DAYS+' days.');assert.equal(c.rankView().ranked[0].id,'b');assert.equal(c.rankPinned(c.hubFind('b'),now),true);
  // A move to any other row says nothing about a pin.
  c.lastToast='';const n=c.toasts.length;c.rankMove('a',2);assert.equal(c.toasts.length,n);assert.equal(c.lastToast,'');assert.equal(c.rankView().ranked[2].id,'a');
});
