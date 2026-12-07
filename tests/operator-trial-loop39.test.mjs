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


const NOW='2027-11-08T21:00:00-05:00',KEY1='review-only-fake-key-0001',KEY2='review-only-fake-key-0002';
const task=(id='review-task',extra={})=>({id,title:'BTH film the campaign',date:'2027-09-09',status:'open',source:'app',importance:'normal',fieldsAt:{},...extra});
const enabled=tasks=>app({...hub(tasks),bth_hub_sync_v1:{key:KEY1}},NOW);
const response=(status,data={ok:true})=>({status,ok:status>=200&&status<300,json:async()=>data});
const settle=async()=>{for(let i=0;i<6;i++)await new Promise(r=>setImmediate(r));};
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
const quiet=c=>{c.calPull=async()=>false;c.goalsSync=async()=>false;};
const link=(c,data)=>{c.hubDecode=()=>JSON.stringify(data);return c.importHubFromHash('#hub=YWJj');};
const waiting=c=>Object.keys(c.hubRemovedLoad()).length;
const list=(tasks=[],removed=[])=>response(200,{ok:true,tasks,removed});
const forget=c=>{c.localStorage.removeItem=k=>c.localStorage.setItem(k,'null');c.hubForgetSync();};
const rekey=(c,k)=>{c.hubDraft={key:k};return c.hubSaveSync();};
const SAID='You removed that task. It stays removed.';

test('V319 an answer that belongs to a sync key he forgot or replaced is not acted on (review AC1)',async()=>{
  {
    // A remove is on its way. He forgets the key and saves a different one, whose list holds a task with
    // the same id. The old answer lands after that: the new key's task stays, now and on the next sync.
    const c=enabled([task()]),post=deferred();quiet(c);
    c.fetch=async(url,req)=>req.method==='POST'?post.promise:list();
    c.hubRemove('review-task');await settle();assert.equal(waiting(c),1);
    forget(c);assert.equal(waiting(c),0);
    c.fetch=async(url,req)=>req.method==='GET'?list([task()]):response(200);
    assert.equal(rekey(c,KEY2),true);await settle();assert.equal(c.hubFind('review-task').id,'review-task');
    post.resolve(response(200));await settle();
    assert.equal(c.hubGone['review-task'],undefined);assert.equal(waiting(c),0);
    await c.hubSync();await settle();assert.equal(c.hubFind('review-task').id,'review-task');
    c.lastToast='';link(c,task('review-task',{title:'BTH film the campaign again'}));assert.notEqual(c.lastToast,SAID);assert.equal(c.hubFind('review-task').id,'review-task');
  }
  {
    // The same with a 404 answer, and with the key replaced without FORGET KEY first.
    const c=enabled([task()]),post=deferred();quiet(c);
    c.fetch=async(url,req)=>req.method==='POST'?post.promise:list([task()]);
    c.hubRemove('review-task');await settle();
    assert.equal(rekey(c,KEY2),true);await settle();assert.equal(waiting(c),0);assert.equal(c.hubFind('review-task').id,'review-task');
    post.resolve(response(404,{ok:false,error:'not_found'}));await settle();
    assert.equal(c.hubGone['review-task'],undefined);assert.equal(c.hubFind('review-task').id,'review-task');
  }
  {
    // An upload sent under the old key answers "kept removed" after the key changed: nothing is dropped
    // and nothing is said.
    const t=task(),c=enabled([t]),put=deferred();quiet(c);
    c.fetch=async(url,req)=>req.method==='PUT'?put.promise:list([t]);
    c.hubPush(['review-task']);await settle();
    forget(c);c.fetch=async(url,req)=>req.method==='GET'?list([t]):response(200);
    rekey(c,KEY2);await settle();c.lastToast='';
    put.resolve(response(200,{ok:true,keptRemoved:['review-task']}));await settle();
    assert.equal(c.hubFind('review-task').id,'review-task');assert.equal(c.hubGone['review-task'],undefined);assert.equal(c.lastToast,'');
  }
  {
    // A list read sent under the old key answers after the key changed: it is not merged.
    const c=enabled([task('mine')]),get=deferred();quiet(c);let gets=0;
    c.fetch=async(url,req)=>{if(req.method==='GET'){gets++;return get.promise;}return response(200);};
    const reading=c.hubSync();await settle();assert.equal(gets,1);
    rekey(c,KEY2);await settle();
    get.resolve(list([task('old-key-task')],['mine']));await reading;await settle();
    assert.equal(c.hubFind('mine').id,'mine');assert.equal(c.hubFind('old-key-task'),null);assert.equal(c.hubGone['mine'],undefined);
  }
  {
    // Forget, then the SAME key again: it is the same server, so the answer still counts.
    const c=enabled([task()]),post=deferred();quiet(c);
    c.fetch=async(url,req)=>req.method==='POST'?post.promise:list();
    c.hubRemove('review-task');await settle();
    forget(c);rekey(c,KEY1);await settle();
    post.resolve(response(200));await settle();assert.equal(c.hubGone['review-task'],1);
  }
  {
    // Saving the same key again keeps the removes still waiting and the confirmed list. A different key
    // clears both: they belonged to the old key's list.
    const both=[task('a-task'),task('b-task')],c=enabled(both);quiet(c);
    c.fetch=async(url,req)=>req.method==='POST'?response(500):list(both);
    c.hubRemove('a-task');await settle();assert.equal(waiting(c),1);c.hubGone['b-task']=1;
    assert.equal(rekey(c,KEY1),true);await settle();
    assert.equal(waiting(c),1);assert.equal(c.hubGone['b-task'],1);assert.equal(c.hubFind('a-task'),null);assert.equal(c.hubFind('b-task'),null);
    assert.equal(rekey(c,KEY2),true);await settle();
    assert.equal(waiting(c),0);assert.equal(Object.keys(c.hubGone).length,0);
    assert.equal(c.hubFind('a-task').id,'a-task');assert.equal(c.hubFind('b-task').id,'b-task');
    // A key that is not a key changes nothing.
    c.hubGone['b-task']=1;assert.equal(rekey(c,'short'),false);assert.equal(c.hubGone['b-task'],1);assert.equal(c.hubSyncKey(),KEY2);
  }
});

test('V320 after a bulk remove that went out, the sync line stops saying "waiting" (review AC2)',async()=>{
  {
    const tasks=Array.from({length:12},(_,i)=>task('old-'+i)),c=enabled(tasks),gate=deferred();c.hubSyncState='ok';
    c.fetch=async()=>gate.promise;const removed=c.rankRemoveAllOld();assert.ok(removed>1);assert.equal(waiting(c),removed);
    let draws=0;c.renderToday=()=>{draws++;};const line={outerHTML:c.hubSyncLine()};
    assert.match(line.outerHTML,new RegExp('ck-syncline[^>]*>'+removed+' waiting to sync'));
    c.document.querySelectorAll=sel=>sel==='.ck-syncline'?[line]:[];
    gate.resolve(response(200));await settle();
    assert.equal(draws,0);assert.equal(waiting(c),0);assert.equal(line.outerHTML,c.hubSyncLine());assert.match(line.outerHTML,/ck-syncline[^>]*>Synced/);
  }
  {
    // Some went out and some did not: the line ends on the number still waiting.
    const tasks=Array.from({length:12},(_,i)=>task('old-'+i)),c=enabled(tasks);c.hubSyncState='ok';let n=0,draws=0;
    c.fetch=async()=>response(n++%3===0?500:200);const line={outerHTML:''};
    c.document.querySelectorAll=sel=>sel==='.ck-syncline'?[line]:[];
    const removed=c.rankRemoveAllOld();c.renderToday=()=>{draws++;};await settle();
    const left=Math.ceil(removed/3);assert.equal(waiting(c),left);assert.equal(draws,0);
    assert.match(line.outerHTML,new RegExp('ck-syncline[^>]*>'+left+' waiting to sync'));
  }
  {
    // One remove that went out: the line is rewritten, Today is not.
    const c=enabled([task()]);c.hubSyncState='ok';c.fetch=async()=>response(200);let draws=0;const line={outerHTML:''};
    c.hubRemove('review-task');c.renderToday=()=>{draws++;};c.document.querySelectorAll=sel=>sel==='.ck-syncline'?[line]:[];await settle();
    assert.equal(draws,0);assert.match(line.outerHTML,/ck-syncline[^>]*>Synced/);
  }
});

test('V321 a remove the server list confirmed stays removed against a late answer and its old link (review AC3)',async()=>{
  {
    // The remove's own answer failed. The next list read names the id as removed: that confirms it.
    const t=task(),c=enabled([t]);quiet(c);
    c.fetch=async(url,req)=>req.method==='POST'?response(500):list([],['review-task']);
    c.hubRemove('review-task');await settle();assert.equal(waiting(c),1);assert.equal(c.hubGone['review-task'],undefined);
    await c.hubSync();await settle();assert.equal(waiting(c),0);assert.equal(c.hubGone['review-task'],1);
    // A place answer sent before the remove arrives now: the task does not come back.
    assert.equal(c.hubAdopt({...t,needsPlace:false,when:{start:'2027-11-09T15:00:00-05:00',end:'2027-11-09T16:00:00-05:00'}}),false);
    assert.equal(c.hubFind('review-task'),null);
    // An older list read that still names it: the same.
    assert.equal(c.hubMerge({tasks:[t],removed:[]}).changed,false);assert.equal(c.hubFind('review-task'),null);
    // Its old link is refused, and says why.
    c.lastToast='';assert.equal(link(c,t),0);assert.equal(c.lastToast,SAID);assert.equal(c.hubFind('review-task'),null);
  }
  {
    // A task removed on another phone: the list says so, and the link is refused here too. Another task
    // in the same list read is untouched.
    const t=task(),c=enabled([t,task('kept-task')]);quiet(c);
    assert.equal(c.hubMerge({tasks:[task('kept-task')],removed:['review-task']}).changed,true);
    assert.equal(c.hubGone['review-task'],1);assert.equal(c.hubGone['kept-task'],undefined);
    assert.equal(link(c,t),0);assert.equal(c.lastToast,SAID);assert.equal(c.hubFind('kept-task').id,'kept-task');
    // A list with no removed ids, or a broken one, adds nothing.
    const d=enabled([t]);d.hubMerge({tasks:[t]});d.hubMerge({tasks:[t],removed:'review-task'});d.hubMerge(null);
    assert.equal(Object.keys(d.hubGone).length,0);assert.equal(d.hubFind('review-task').id,'review-task');
  }
});

test('V322 a task whose id is a built-in name is a task like any other (review AC4)',async()=>{
  for(const id of ['constructor','to-string','has-own-property','valueof','--proto--']){
    // Never removed: its link adds it.
    const t=task(id,{title:'BTH call the gym'}),c=app(hub([]),NOW);
    c.lastToast='';assert.equal(link(c,t),1,id);assert.equal(c.hubFind(id).id,id);assert.match(c.lastToast,/^Added to BTH/);
  }
  {
    const id='constructor',t=task(id,{title:'BTH call the gym'}),c=enabled([t]);quiet(c);
    // The server does not have it: it is kept and sent up.
    const m=c.hubMerge({tasks:[],removed:[]});assert.equal(c.hubFind(id).id,id);assert.equal(m.up.map(x=>x.id).join(),id);
    // The server has it: it is kept and not sent up again.
    const n=c.hubMerge({tasks:[t],removed:[]});assert.equal(c.hubFind(id).id,id);assert.equal(n.up.length,0);
    // Another task's remove does not take it.
    c.hubMerge({tasks:[t],removed:['some-other-task']});assert.equal(c.hubFind(id).id,id);
    // Removed for real, it stays removed like any other.
    c.fetch=async()=>response(200);c.hubRemove(id);await settle();assert.equal(c.hubGone[id],1);
    assert.equal(link(c,t),0);assert.equal(c.lastToast,SAID);
  }
});
