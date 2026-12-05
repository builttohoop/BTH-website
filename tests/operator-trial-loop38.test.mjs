// Trial loop 38: fixes from the Codex review (lane AB) of the offline remove. Real page script, fake clock.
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


const NOW='2027-11-08T21:00:00-05:00';
const task=(id='review-task',extra={})=>({id,title:'BTH film the campaign',date:'2027-09-09',status:'open',source:'app',importance:'normal',fieldsAt:{},...extra});
const enabled=tasks=>app({...hub(tasks),bth_hub_sync_v1:{key:'review-only-fake-key-0001'}},NOW);
const response=(status,data={ok:true})=>({status,ok:status>=200&&status<300,json:async()=>data});
const settle=async()=>{for(let i=0;i<6;i++)await new Promise(r=>setImmediate(r));};
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
const quiet=c=>{c.calPull=async()=>false;c.goalsSync=async()=>false;};
const link=(c,data)=>{c.hubDecode=()=>JSON.stringify(data);return c.importHubFromHash('#hub=YWJj');};
const waiting=c=>Object.keys(c.hubRemovedLoad()).length;

test('V316 a remove the server confirmed is not undone by an answer already on its way (review AB1)',async()=>{
  {
    // An older list read: the sync asked for the list, he removed the task, the remove was confirmed, and
    // only then did the list answer arrive, still naming the task.
    const t=task(),c=enabled([t]),get=deferred();let reading=false;quiet(c);
    c.fetch=async(url,req)=>{if(req.method==='GET'){reading=true;return get.promise;}return response(200);};
    const sync=c.hubSync();await settle();assert.equal(reading,true);
    c.hubRemove(t.id);await settle();assert.equal(c.hubFind(t.id),null);assert.equal(waiting(c),0);
    get.resolve(response(200,{ok:true,tasks:[t],removed:[]}));await sync;
    assert.equal(c.hubFind(t.id),null);
    // Nor by any later answer this visit.
    c.hubMerge({tasks:[t],removed:[]});assert.equal(c.hubFind(t.id),null);
  }
  {
    // A place that was sent before the remove and answered after it.
    const t=task(),c=enabled([t]),place=deferred();
    c.fetch=async(url,req)=>url.endsWith('/place')?place.promise:response(200);
    c.outboxAdd('place',{id:t.id,date:'2027-11-16',upsert:true});
    const flush=c.outboxFlush();await settle();
    c.hubRemove(t.id);await settle();assert.equal(waiting(c),0);
    place.resolve(response(200,{ok:true,task:{...t,date:'2027-11-16'}}));await flush;
    assert.equal(c.hubFind(t.id),null);
  }
  {
    // "Not found" confirms a remove too.
    const t=task(),c=enabled([t]);c.fetch=async()=>response(404,{ok:false,error:'not_found'});
    c.hubRemove(t.id);await settle();assert.equal(waiting(c),0);
    c.hubMerge({tasks:[t],removed:[]});assert.equal(c.hubFind(t.id),null);
  }
  {
    // A remove the server did not take is held by the record, not by the confirmed list.
    const t=task(),c=enabled([t]);c.fetch=async()=>response(500);
    c.hubRemove(t.id);await settle();assert.equal(waiting(c),1);assert.equal(c.hubGone[t.id],undefined);
  }
  {
    // Turning sync off forgets both, so a list read with a new key is taken as it is.
    const t=task(),c=enabled([t]);c.fetch=async()=>response(200);
    c.hubRemove(t.id);await settle();assert.equal(c.hubGone[t.id],1);
    c.localStorage.removeItem=k=>c.localStorage.setItem(k,'null');c.hubForgetSync();
    assert.equal(Object.keys(c.hubGone).length,0);
    c.hubMerge({tasks:[t],removed:[]});assert.equal(c.hubFind(t.id).id,t.id);
  }
});

test('V317 a link to a task he removed does not bring it back, and the app says so (review AB2)',async()=>{
  const SAID='You removed that task. It stays removed.',LATER='You removed that task before. It stays removed.';
  {
    // Removed with no signal, then the same link pasted: nothing added, nothing uploaded.
    const t=task(),c=enabled([t]);c.fetch=async()=>{throw Error('offline');};c.hubRemove(t.id);await settle();
    let puts=0;c.fetch=async(url,req)=>{if(req.method==='PUT')puts++;return response(200);};
    assert.equal(link(c,t),0);assert.equal(c.lastToast,SAID);assert.equal(c.hubFind(t.id),null);
    await settle();assert.equal(puts,0);assert.equal(waiting(c),1);
  }
  {
    // Removed and confirmed this visit.
    const t=task(),c=enabled([t]);c.fetch=async()=>response(200);c.hubRemove(t.id);await settle();
    assert.equal(waiting(c),0);assert.equal(link(c,t),0);assert.equal(c.lastToast,SAID);assert.equal(c.hubFind(t.id),null);
  }
  {
    // A link with two tasks, one of them removed: the other is added and uploaded alone.
    const t=task(),other=task('kept-task',{title:'BTH email the leads'}),c=enabled([t]);
    c.fetch=async()=>{throw Error('offline');};c.hubRemove(t.id);await settle();
    const sent=[];c.fetch=async(url,req)=>{if(req.method==='PUT')sent.push(JSON.parse(req.body).tasks.map(x=>x.id).join());return response(200,{ok:true});};
    assert.equal(link(c,[t,other]),1);assert.equal(c.lastToast,'Added to BTH: BTH email the leads');
    assert.equal(c.hubFind(t.id),null);assert.equal(c.hubFind('kept-task').id,'kept-task');
    await settle();assert.equal(sent.join('|'),'kept-task');
  }
  {
    // A task he never removed is added as before, and stays when the upload gets no answer.
    const t=task(),c=enabled([]);c.fetch=async()=>response(200,{ok:true,added:1,updated:0,ids:[t.id],keptRemoved:[]});
    assert.equal(link(c,t),1);await settle();assert.equal(c.hubFind(t.id).id,t.id);assert.match(c.lastToast,/^Added to BTH/);
    const off=enabled([]);off.fetch=async()=>{throw Error('offline');};
    assert.equal(link(off,t),1);await settle();assert.equal(off.hubFind(t.id).id,t.id);
  }
  {
    // Removed on another visit, so this phone holds no note of it. The server names the id in its answer:
    // the copy just added goes at once, with the reason, and another task on the list is left alone.
    const t=task(),other=task('kept-task',{title:'BTH email the leads'}),c=enabled([other]),put=deferred();
    let drawn=0;c.renderToday=()=>{drawn++;};
    c.fetch=async(url,req)=>req.method==='PUT'?put.promise:response(200);
    assert.equal(link(c,t),1);assert.equal(c.hubFind(t.id).id,t.id);const before=drawn;
    put.resolve(response(200,{ok:true,added:0,updated:0,ids:[],keptRemoved:[t.id]}));await settle();
    assert.equal(c.hubFind(t.id),null);assert.equal(c.hubFind('kept-task').id,'kept-task');
    assert.equal(c.lastToast,LATER);assert.equal(drawn,before+1);
    // The same link again this visit is refused outright, and a late list answer cannot return it.
    assert.equal(link(c,t),0);assert.equal(c.lastToast,SAID);
    c.hubMerge({tasks:[t,other],removed:[]});assert.equal(c.hubFind(t.id),null);
  }
  {
    // An id this phone does not hold: noted, nothing drawn, nothing said. An answer with no list is ignored.
    const c=enabled([task('kept-task')]);let drawn=0;c.renderToday=()=>{drawn++;};c.lastToast='';
    c.hubStayRemoved({ok:true,keptRemoved:['not-here']});assert.equal(c.hubGone['not-here'],1);
    c.hubStayRemoved(null);c.hubStayRemoved({ok:true});c.hubStayRemoved({ok:true,keptRemoved:'kept-task'});c.hubStayRemoved({ok:true,keptRemoved:[]});
    assert.equal(drawn,0);assert.equal(c.lastToast,'');assert.equal(c.hubFind('kept-task').id,'kept-task');
  }
});

test('V318 a bulk remove with no signal rewrites the sync line and never redraws Today (review AB3)',async()=>{
  const tasks=Array.from({length:12},(_,i)=>task('old-'+i)),c=enabled(tasks),fail=deferred();c.hubSyncState='ok';
  c.fetch=async()=>fail.promise;const removed=c.rankRemoveAllOld();assert.ok(removed>1);
  let draws=0;c.renderToday=()=>{draws++;};const line={outerHTML:''},asked=[];
  c.document.querySelectorAll=sel=>{asked.push(sel);return sel==='.ck-syncline'?[line]:[];};
  fail.resolve(response(500));await settle();
  assert.equal(draws,0);assert.equal(waiting(c),removed);assert.equal(asked.length,removed);
  assert.match(line.outerHTML,new RegExp('^<div class="input-sub ck-syncline"[^>]*>'+removed+' waiting to sync'));
  // Both places the line can stand (under the list and in the sync form) are rewritten.
  const a={outerHTML:''},b={outerHTML:''};c.document.querySelectorAll=()=>[a,b];c.hubSyncLineDraw();
  assert.equal(a.outerHTML,c.hubSyncLine());assert.equal(b.outerHTML,c.hubSyncLine());
  // A page without the line, or a lookup that throws, is not an error.
  c.document.querySelectorAll=()=>[];c.hubSyncLineDraw();
  c.document.querySelectorAll=()=>{throw Error('no dom');};c.hubSyncLineDraw();
  // A remove that went out rewrites the line once as well (review AC2; V320 has the bulk case). Today is not redrawn.
  const ok=enabled([task()]);ok.hubSyncState='ok';ok.fetch=async()=>response(200);let looked=0,redrawn=0;
  ok.hubRemove('review-task');ok.renderToday=()=>{redrawn++;};ok.document.querySelectorAll=()=>{looked++;return[];};await settle();
  assert.equal(looked,1);assert.equal(redrawn,0);
  // Today's own markup carries the class the rewrite looks for.
  ok.document.querySelectorAll=()=>[];assert.match(ok.originalToday(),/class="input-sub ck-syncline"/);
});
