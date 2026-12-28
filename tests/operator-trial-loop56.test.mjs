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



const add=(c,line)=>{c.el('qa-input').value=line;return c.quickAdd();};
const task=(id,date,time,extra={})=>({id,title:id,date,status:'open',source:'app',importance:'normal',addedAt:'2026-09-08T12:00:00-04:00',fieldsAt:{},...(time?{when:{start:date+'T'+time+':00-04:00',end:date+'T'+time+':30-04:00'}}:{}),...extra});
const ids=(c,ts)=>plain(c.rankTasks(ts,c.Date.now())).map(t=>t.id);

test('V407 launch call entered after stream sorts first at 3 PM',()=>{
 const c=app({},'2027-09-08T15:00:00-04:00');
 const stream=add(c,'go live on the launch stream at 7pm');c.clock('2027-09-08T15:01:00-04:00');const call=add(c,'call the venue at 4pm');
 assert.equal(stream.importance,'normal');assert.equal(call.importance,'normal');assert.deepEqual(ids(c,[stream,call]),[call.id,stream.id]);
});
test('V408 six December tasks order by clock even when editor added last',()=>{
 const c=app({},'2026-12-04T15:00:00-05:00');const ts=[];
 for(const [i,time] of ['6:15pm','5:15pm','4pm','7pm','8pm','5pm'].entries()){c.clock('2026-12-04T15:0'+i+':00-05:00');ts.push(add(c,(i===5?'call the editor':'task '+i)+' at '+time));}
 assert.deepEqual(ids(c,ts),[ts[2].id,ts[5].id,ts[1].id,ts[0].id,ts[3].id,ts[4].id]);
});
test('V409 operator midnight sorts 11 PM then 1 AM, before tomorrow 9 AM',()=>{
 const c=app({},'2026-12-06T21:00:00-05:00');const ts=['Mon: evening task at 11pm','Mon: night task at 1am','Tue: morning task at 9am'].map(l=>add(c,l));
 assert.equal(ts[1].date,'2026-12-07');assert.equal(c.dateKey(c.opDate(new c.Date(ts[1].when.start))),'2026-12-07');
 assert.deepEqual(ids(c,ts.slice().reverse()),ts.map(t=>t.id));
});
test('V410 tiers pins OLD FAR idle and no-time keys retain their bands',()=>{
 const c=app({},'2026-09-08T15:00:00-04:00'),now=c.Date.now();
 const early=task('early','2026-09-08','16:00'),late=task('late','2026-09-08','23:00'),money=task('money','2026-09-08','23:30',{importance:'money'}),pin=task('pin','2026-09-08','23:45',{rankOverride:-2,fieldsAt:{rank:new c.Date().toISOString()}}),tom=task('tom','2026-09-09','09:00');
 assert.deepEqual(ids(c,[late,tom,pin,money,early]),['pin','money','early','late','tom']);assert.equal(c.rankKey(pin,now),-2);
 const undated=task('undated','',''),allDay=task('all','2026-09-08','',{when:{start:'2026-09-08T00:00:00',end:'2026-09-08T23:59:00'}});
 const age=(Date.parse(early.addedAt)-c.RANK_REF)/864e9*0.039;
 assert.equal(c.rankAuto(undated,now),1000+c.RANK_NO_DAY+age);assert.equal(c.rankAuto(allDay,now),1000+c.rankDays('2026-09-08','2020-01-01')*.04+age);
 const old=task('old','2026-08-01','23:00'),far=task('far','2026-12-01','09:00'),idle=task('idle','2026-07-01','09:00',{importance:'money',addedAt:'2026-07-01T12:00:00Z'});
 assert.ok(c.rankIsOld(old,now));assert.ok(c.rankFar(far,now));assert.ok(c.rankMoneyIdle(idle,now));
 assert.deepEqual(ids(c,[far,idle,undated,old,early]),['early','old','undated','idle','far']);
 for(const t of [early,late,tom,far]){const base=c.rankDays(t.date,'2020-01-01')*.04+(c.rankFar(t,now)?c.RANK_FAR:0)+1000;assert.ok(c.rankAuto(t,now)>=base&&c.rankAuto(t,now)<base+c.RANK_DAY_STEP);}
});
test('V411 weekly gym preserves Monday time and adds Thursday, repeat creates no third',()=>{
 const c=app({},'2026-12-06T21:00:00-05:00');const mon=add(c,'Mon: gym legs 2pm'),before=plain(c.hubFind(mon.id));
 c.qaPreview('Thu: gym legs 2pm');assert.match(c.el('qa-preview').textContent,/Mon, Dec 7 is still on your list/);
 const thu=add(c,'Thu: gym legs 2pm');assert.notEqual(mon.id,thu.id);assert.equal(thu.date,'2026-12-10');assert.deepEqual(plain(c.hubFind(mon.id)),before);assert.equal(new c.Date(mon.when.start).getHours(),14);assert.equal(c.ckPersonal(thu),true);
 assert.equal(c.lastToast,'Added for Thu, Dec 10 · Mon, Dec 7 is still on your list');
 assert.equal(add(c,'Thu: gym legs 2pm'),null);assert.equal(c.hubLoad().tasks.length,2);assert.equal(c.lastToast,'Already saved as personal');
});
test('V412 BTH sessions use normal placement and preservation notice survives async placement',async()=>{
 const c=app({},'2026-12-06T21:00:00-05:00');const mon=add(c,'Mon: film the BTH drill at 2pm');await Promise.resolve();const before=plain(c.hubFind(mon.id));let req;
 c.placeTask=(id,r)=>{req=r;return Promise.resolve().then(()=>c.toast('Placement result'));};
 const thu=add(c,'Thu: film the BTH drill at 2pm');assert.equal(c.ckPersonal(thu),false);assert.equal(req.date,'2026-12-10');assert.equal(req.time,'14:00');await Promise.resolve();await Promise.resolve();
 assert.deepEqual(plain(c.hubFind(mon.id)),before);assert.equal(c.hubLoad().tasks.length,2);assert.equal(c.lastToast,'Added for Thu, Dec 10 · Mon, Dec 7 is still on your list');
});
test('V413 late and undated twins still move, same-day time edit and done twin unchanged',()=>{
 for(const date of ['2026-12-01','']){const c=app(hub([task('one',date,'',{title:'Gym legs'})]),'2026-12-06T21:00:00-05:00');assert.equal(add(c,'Thu: gym legs 2pm').id,'one');assert.equal(c.hubLoad().tasks.length,1);assert.equal(c.hubFind('one').date,'2026-12-10');assert.match(c.lastToast,/Already saved as personal · now set for/);}
 const c=app({},'2026-12-06T21:00:00-05:00');const t=add(c,'Mon: gym legs 2pm');assert.equal(add(c,'Mon: gym legs 3pm').id,t.id);assert.equal(c.hubLoad().tasks.length,1);assert.equal(new c.Date(c.hubFind(t.id).when.start).getHours(),15);
 c.hubEdit(t.id,(s,i)=>{s.tasks[i].status='done';});assert.notEqual(add(c,'Mon: gym legs 3pm').id,t.id);assert.equal(c.hubFind(t.id).status,'done');
});
test('V414 explicit dates and today twins preserve sessions; no-day retype still matches',()=>{
 const c=app({},'2026-12-07T12:00:00-05:00');const mon=add(c,'today: pay the editor at 5pm');const thu=add(c,'Dec 10: pay the editor at 5pm');assert.notEqual(thu.id,mon.id);assert.equal(c.hubFind(mon.id).date,'2026-12-07');assert.equal(thu.importance,'money');assert.equal(c.hubLoad().tasks.length,2);
 assert.equal(add(c,'pay the editor'),null);assert.equal(c.hubLoad().tasks.length,2);
});
// Claude review of lane AR (mutants that survived the lane's own tests): clock time outranks age even by a minute, seconds count,
// the far-out band keeps clock order, and a personal task added beside a kept twin still goes up to the hub.
test('V415 clock beats age by a minute, seconds count, far days keep clock order, a personal second session is pushed',()=>{
 const c=app({},'2026-09-08T15:00:00-04:00');
 const at=(id,d,hms,added)=>({...task(id,d,''),addedAt:added,when:{start:d+'T'+hms+'-04:00',end:d+'T23:00:00-04:00'}});
 assert.deepEqual(ids(c,[at('a','2026-09-08','09:01:00','2026-08-01T12:00:00Z'),at('b','2026-09-08','09:00:00','2026-09-08T12:00:00Z')]),['b','a'],'a minute earlier wins over five weeks older');
 assert.deepEqual(ids(c,[at('a','2026-09-08','09:15:45','2026-08-01T12:00:00Z'),at('b','2026-09-08','09:15:30','2026-09-08T12:00:00Z')]),['b','a'],'fifteen seconds earlier wins');
 const far=[at('a','2026-11-20','18:00:00','2026-08-01T12:00:00Z'),at('b','2026-11-20','09:00:00','2026-09-08T12:00:00Z')];
 assert.ok(far.every(t=>c.rankFar(t,c.Date.now())));assert.deepEqual(ids(c,far),['b','a'],'a far-out day keeps clock order');
 const p=app(hub([task('p','2026-11-18','',{title:'Dentist appointment'})])),sent=[];p.hubPush=ids=>sent.push(...ids);
 const r=add(p,'fri: dentist appointment');
 assert.notEqual(r.id,'p');assert.equal(r.date,'2026-11-20');assert.equal(p.hubFind('p').date,'2026-11-18');
 assert.ok(sent.includes(r.id),'the new personal session goes up to the hub');assert.equal(p.lastToast,'Added for Fri, Nov 20 · Wed, Nov 18 is still on your list');
});
// A line with no day keeps the old matching even when its time is already past and it lands tomorrow: today's twin moves.
test('V416 no day, a time already past: today\'s task moves to tomorrow at that time, no second session',()=>{
 const c=app(hub([task('v','2026-11-16','',{title:'call the venue'})]),'2026-11-16T15:00:00-05:00');
 assert.equal(c.qaDate(c.parseQuickAdd('call the venue at 2pm')),'2026-11-17');
 assert.doesNotMatch(c.qaSummary(c.parseQuickAdd('call the venue at 2pm')),/still on your list/);
 const r=add(c,'call the venue at 2pm');
 assert.equal(r.id,'v');assert.equal(r.date,'2026-11-17');assert.equal(c.hubLoad().tasks.length,1);
 assert.equal(new c.Date(r.when.start).getHours(),14);
});
