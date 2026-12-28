// Trial loop 41: round 27 breaks C1. "urgent" means on top for 14 days, never money. Real page script, fake clock.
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



const NOW='2026-12-07T21:00:00-05:00',KEY='review-only-fake-key-0001',LINK='Fix the checkout link';
const open=(id,title,extra={})=>({id,title,status:'open',source:'app',importance:'normal',estimateMin:30,addedAt:'2026-12-01T12:00:00.000Z',fieldsAt:{},...extra});
const adder=c=>line=>{c.el('qa-input').value=line;const r=c.quickAdd();return r?plain(r):r;};
const response=(status,data={ok:true})=>({status,ok:status>=200&&status<300,json:async()=>data});
const settle=async()=>{for(let i=0;i<6;i++)await new Promise(r=>setImmediate(r));};
const now=c=>c.Date.now();
const first=c=>c.rankView(now(c)).ranked[0].id;
const preview=(c,line)=>String(c.qaSummary(c.parseQuickAdd(line)));
// The running list as drawn, without the "How it ranks" note (the note itself names STILL OWED?).
const rows=c=>text(String(c.rankListHtml()).replace(/<details class="input-sub ck-list-note"[\s\S]*?<\/details>/,''));

test('V326 "urgent", "asap", "!!" and "top priority" mean do it first: never money, and the mark leaves the title (round 27 breaks C1)',()=>{
  const c=app(hub([]),NOW);
  for(const line of ['urgent: fix the checkout link','urgent fix the checkout link','URGENT: fix the checkout link','asap fix the checkout link','fix the checkout link !!','!! fix the checkout link','high priority: fix the checkout link','top priority fix the checkout link']){
    const p=plain(c.parseQuickAdd(line));
    assert.equal(p.urgent,true,line);assert.equal(p.importance,'normal',line);assert.equal(p.title,LINK,line);
  }
  // A money word or an amount on the same line still makes it money. It is then both.
  for(const line of ['urgent: pay the editor $150','asap send the invoice to the gym','!! refund the camp deposit']){
    const p=plain(c.parseQuickAdd(line));assert.equal(p.urgent,true,line);assert.equal(p.importance,'money',line);
  }
  // No mark, no urgent: plain work, and money work.
  assert.equal(plain(c.parseQuickAdd('fix the checkout link')).urgent,false);
  const m=plain(c.parseQuickAdd('pay the editor $150'));assert.equal(m.urgent,false);assert.equal(m.importance,'money');
  // The line under the add box says what will happen, and never says money for an urgent line with no money in it.
  assert.match(preview(c,'urgent: fix the checkout link'),/^Fix the checkout link → .* · 30 min · on top 14 days$/);
  assert.doesNotMatch(preview(c,'urgent: fix the checkout link'),/money/i);
  assert.match(preview(c,'urgent: pay the editor $150'),/ · money · on top 14 days$/);
  assert.doesNotMatch(preview(c,'fix the checkout link'),/on top/);
  // A personal item is not on the BTH running list, so the preview does not promise it a place there.
  assert.equal(c.ckPersonal({title:'Dentist',importance:'normal'}),true);
  assert.doesNotMatch(preview(c,'urgent: dentist'),/on top/);
});

test('V327 an urgent task is added on top of the running list, pinned for 14 days, with no money tag and no money question later',()=>{
  {
    const c=app(hub([open('a','Write the launch email',{date:'2026-12-07'}),open('m','Send the invoice to the gym',{importance:'money'}),open('z','Cut three reels')]),NOW),add=adder(c);
    assert.equal(first(c),'m');
    const t=add('urgent: fix the checkout link'),got=plain(c.hubFind(t.id)),top=c.rankKey(c.hubFind('m'),now(c));
    assert.equal(got.title,LINK);assert.equal(got.importance,'normal');
    assert.equal(Number.isFinite(got.rankOverride),true);assert.equal(got.rankOverride<=-1,true);assert.equal(got.rankOverride,top-1<-1?top-1:-1);
    assert.equal(got.rankOverride<top,true);
    assert.equal(isNaN(Date.parse(got.fieldsAt.rank)),false);
    assert.equal(c.rankPinned(c.hubFind(t.id),now(c)),true);assert.equal(first(c),t.id);
    // A second urgent task goes above the first one.
    const u=add('asap email the camp list');assert.equal(first(c),u.id);
    assert.equal(c.hubFind(u.id).rankOverride<c.hubFind(t.id).rankOverride,true);
    // A plain add is not pinned.
    const p=add('film the drill');assert.equal(p.rankOverride==null,true);assert.equal(c.rankPinned(c.hubFind(p.id),now(c)),false);
    assert.equal(first(c),u.id);
  }
  {
    // The first task on an empty list: the pin is the top key itself.
    const c=app(hub([]),NOW),t=adder(c)('!! fix the checkout link');
    assert.equal(c.hubFind(t.id).rankOverride,-1);assert.equal(c.rankPinned(c.hubFind(t.id),now(c)),true);
  }
  {
    // A personal task on the list is not counted when the top key is worked out, and an urgent personal item is not pinned.
    const c=app(hub([open('d','Dentist',{rankOverride:-50,fieldsAt:{rank:'2026-12-07T12:00:00.000Z'}})]),NOW),add=adder(c);
    const t=add('urgent: fix the checkout link');assert.equal(c.hubFind(t.id).rankOverride,-1);
    const g=add('urgent: haircut');assert.equal(c.ckPersonal(c.hubFind(g.id)),true);assert.equal(g.rankOverride==null,true);assert.equal(g.importance,'normal');
  }
  {
    // What he sees: PINNED on the row, never MONEY. The pin ends after 14 days, and a month on it still asks nothing about money.
    const c=app(hub([open('a','Write the launch email'),open('z','Cut three reels')]),NOW),t=adder(c)('urgent: fix the checkout link');
    let h=rows(c);assert.match(h,/1 Fix the checkout link PINNED/);assert.doesNotMatch(h,/MONEY|STILL OWED/);
    c.clock('2026-12-21T20:00:00-05:00');assert.equal(c.rankPinned(c.hubFind(t.id),now(c)),true);
    c.clock('2026-12-22T09:00:00-05:00');c.autoRollover();assert.equal(c.rankPinned(c.hubFind(t.id),now(c)),false);
    c.clock('2027-01-12T21:00:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;
    h=rows(c);assert.match(h,/Fix the checkout link/);assert.doesNotMatch(h,/MONEY|STILL OWED|PINNED/);
    assert.equal(c.rankMoneyIdle(c.hubFind(t.id),now(c)),false);
  }
});

test('V328 the pin is in the first upload and is kept when the server answers with the placed task',async()=>{
  const c=app({...hub([open('a','Write the launch email')]),bth_hub_sync_v1:{key:KEY}},NOW),calls=[];
  c.calPull=async()=>false;c.goalsSync=async()=>false;
  c.fetch=async(url,req)=>{const body=req.body?JSON.parse(req.body):null;calls.push([String(url),body]);
    if(String(url).endsWith('/place'))return response(200,{ok:true,block:{title:'BTH deep work'},task:{...body.task,blockEventId:'blk-1',when:{start:'2026-12-08T15:00:00-05:00',end:'2026-12-08T15:30:00-05:00'},date:'2026-12-08',fieldsAt:{...body.task.fieldsAt,place:'2026-12-08T02:00:01.000Z'}}});
    return response(200,{ok:true,tasks:[],removed:[]});};
  const t=adder(c)('urgent: fix the checkout link');await settle();
  const place=calls.filter(x=>x[0].endsWith('/place'));assert.equal(place.length,1);
  assert.equal(place[0][1].task.id,t.id);assert.equal(place[0][1].task.rankOverride,t.rankOverride);assert.equal(place[0][1].task.fieldsAt.rank,t.fieldsAt.rank);
  assert.equal(place[0][1].task.importance,'normal');
  const got=plain(c.hubFind(t.id));assert.equal(got.blockEventId,'blk-1');assert.equal(got.rankOverride,t.rankOverride);
  assert.equal(c.rankPinned(c.hubFind(t.id),now(c)),true);assert.equal(first(c),t.id);
});

test('V329 "urgent" typed on a task that is already on the list pins that task: no twin, and the words say so',async()=>{
  const seed=()=>[open('a','Write the launch email',{date:'2026-12-07'}),open('b',LINK),open('z','Cut three reels')];
  {
    // The exact line again, with the mark.
    const c=app(hub(seed()),NOW),add=adder(c);assert.notEqual(first(c),'b');
    assert.equal(preview(c,'urgent: fix the checkout link'),'Already on your list · goes on top for 14 days');
    const r=add('urgent: fix the checkout link');assert.equal(r.id,'b');assert.equal(c.lastToast,'Already on your list · now on top for 14 days');
    assert.equal(c.hubLoad().tasks.length,3);assert.equal(first(c),'b');assert.equal(c.rankPinned(c.hubFind('b'),now(c)),true);
    assert.equal(c.hubFind('b').importance,'normal');assert.equal(c.el('qa-input').value,'');
  }
  {
    // Control: the same line with no mark is only a repeat.
    const c=app(hub(seed()),NOW),add=adder(c);
    assert.equal(preview(c,'fix the checkout link'),'Already on your list');
    assert.equal(add('fix the checkout link'),null);assert.equal(c.lastToast,'Already on your list');assert.equal(c.rankPinned(c.hubFind('b'),now(c)),false);
  }
  {
    // Retyped with a new day and the mark: the task moves to that day and is pinned, in one answer.
    const tasks=seed();tasks[1].date='2026-12-08';const c=app(hub(tasks),NOW),add=adder(c);
    const r=add('urgent thu: fix the checkout link');assert.notEqual(r.id,'b');assert.equal(c.hubFind('b').date,'2026-12-08');assert.equal(r.date,'2026-12-10');
    assert.equal(c.lastToast,'Added for Thu, Dec 10 · Tue, Dec 8 is still on your list');
    assert.equal(c.hubLoad().tasks.length,4);assert.equal(first(c),r.id);assert.equal(c.rankPinned(c.hubFind(r.id),now(c)),true);
    // Control: the same retype with no mark moves the day and pins nothing.
    const d=app(hub(tasks),NOW);adder(d)('thu: fix the checkout link');
    assert.equal(d.hubFind('b').date,'2026-12-08');assert.equal(d.hubLoad().tasks.length,4);assert.doesNotMatch(d.lastToast,/on top/);assert.equal(d.rankPinned(d.hubFind('b'),now(d)),false);
  }
  {
    // The only open BTH task: nothing to move past, so it gets the pin directly and a later task does not go above it.
    const c=app(hub([open('b',LINK),open('d','Dentist')]),NOW),add=adder(c);
    const r=add('asap fix the checkout link');assert.equal(r.id,'b');assert.equal(c.lastToast,'Already on your list · now on top for 14 days');
    assert.equal(c.hubFind('b').rankOverride,-1);assert.equal(c.rankPinned(c.hubFind('b'),now(c)),true);
    add('pay the editor $150');assert.equal(first(c),'b');
  }
  {
    // A personal item already saved is not pinned and is not called "on your list".
    const c=app(hub([open('a','Write the launch email'),open('d','Dentist')]),NOW),add=adder(c);
    assert.equal(preview(c,'urgent: dentist'),'Already saved as personal');
    assert.equal(add('urgent: dentist'),null);assert.equal(c.lastToast,'Already saved as personal');assert.equal(c.hubFind('d').rankOverride==null,true);
  }
  {
    // With sync on, the pin goes to the server by the rank route, for a list of three and for the only task.
    for(const tasks of [seed(),[open('b',LINK)]]){
      const c=app({...hub(tasks),bth_hub_sync_v1:{key:KEY}},NOW),calls=[];c.calPull=async()=>false;c.goalsSync=async()=>false;
      c.fetch=async(url,req)=>{calls.push([String(url),req.body?JSON.parse(req.body):null]);return response(200,{ok:true,tasks:[],removed:[]});};
      adder(c)('urgent: fix the checkout link');await settle();
      const rank=calls.filter(x=>x[0].endsWith('/rank')&&x[1].id==='b');assert.equal(rank.length,1,String(tasks.length));
      assert.equal(rank[0][1].rankOverride,c.hubFind('b').rankOverride);assert.equal(Number.isFinite(rank[0][1].rankOverride),true);
    }
  }
});
