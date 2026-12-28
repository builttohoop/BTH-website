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


test('V315 a removal that did not reach the server stays removed and is sent again (review Z1)',async()=>{
  const KEY='bth_hub_unsent_removed_v1',NOW='2027-11-08T21:00:00-05:00';
  const T=(id,title='BTH film the campaign',date='2027-09-09')=>({id,title,date,status:'open',source:'app',importance:'normal',fieldsAt:{}});
  const task=T('removed-task'),enable=c=>c.save(c.HUB_SYNC_KEY,{key:'review-only-fake-key-0001'});
  const settle=async()=>{for(let i=0;i<6;i++)await new Promise(r=>setImmediate(r));};
  const response=(status,data)=>({status,ok:status<300,json:async()=>data});
  const count=c=>Object.keys(c.load(KEY)||{}).length;
  const offline=async(c,id)=>{enable(c);c.fetch=async()=>{throw Error('offline');};c.hubRemove(id);await settle();};
  {
    const c=app(hub([task]),NOW);await offline(c,task.id);
    assert.equal(c.hubLoad().tasks.length,0);assert.ok(c.load(KEY)[task.id]);
    const m=c.hubMerge({tasks:[task],removed:[]});
    assert.equal(c.hubLoad().tasks.length,0);assert.equal(m.up.length,0);assert.equal(count(c),1);
    // A page reload must retain the pending removal, including its timestamp.
    const fresh=app({...hub([]),[KEY]:plain(c.load(KEY))},NOW);enable(fresh);
    fresh.hubMerge({tasks:[task],removed:[]});assert.equal(fresh.hubLoad().tasks.length,0);
    assert.equal(typeof fresh.load(KEY)[task.id],'number');
  }
  {
    const tasks=[T('christmas','Christmas dinner','2026-12-25'),T('gifts','Christmas gift wrapping','2026-12-20')];
    const c=app(hub(tasks),NOW);enable(c);c.fetch=async()=>{throw Error('offline');};
    c.ckRemoveAllOldPersonal();await settle();assert.equal(c.hubLoad().tasks.length,0);assert.equal(count(c),2);
    c.hubMerge({tasks,removed:[]});assert.equal(c.hubLoad().tasks.length,0);
  }
  {
    const c=app(hub([task]),NOW);await offline(c,task.id);const requests=[];
    c.fetch=async(url,req)=>{requests.push({url,method:req.method,body:req.body?JSON.parse(req.body):null});return response(200,req.method==='GET'?{ok:true,tasks:[task],removed:[]}:{ok:true});};
    await c.hubSync();await settle();
    const post=requests.findIndex(r=>r.method==='POST'&&r.body.id===task.id&&r.body.status==='removed');
    const get=requests.findIndex(r=>r.method==='GET');assert.ok(post>=0&&get>post);
    assert.ok(requests[post].url.endsWith('/tasks/state'));assert.equal(c.hubLoad().tasks.length,0);assert.equal(count(c),0);
  }
  for(const status of [404,500]){
    const c=app(hub([task]),NOW);await offline(c,task.id);let got=false;
    c.fetch=async(url,req)=>{if(req.method==='GET'){got=true;return response(200,{ok:true,tasks:[task],removed:[]});}return response(status,{ok:false});};
    await c.hubSync();await settle();assert.equal(got,true);assert.equal(count(c),status===404?0:1);
    assert.equal(c.hubLoad().tasks.length,0);
    if(status===500){c.hubMerge({tasks:[task],removed:[]});assert.equal(c.hubLoad().tasks.length,0);}
  }
  {
    const c=app(hub([task]),NOW);enable(c);let recorded=false;
    c.fetch=async()=>{recorded=!!c.load(KEY)[task.id];return response(200,{ok:true});};
    c.hubRemove(task.id);assert.equal(recorded,true);await settle();assert.equal(count(c),0);
  }
  {
    const c=app(hub([]),NOW);c.hubMerge({tasks:[task],removed:[]});assert.equal(c.hubLoad().tasks.length,1);
    c.hubMerge({tasks:[],removed:[task.id]});assert.equal(c.hubLoad().tasks.length,0);
    await offline(c,task.id);c.hubMerge({tasks:[task],removed:[task.id]});
    assert.equal(count(c),0);assert.equal(c.hubLoad().tasks.length,0);
  }
  {
    const c=app(hub([task]),NOW);await offline(c,task.id);c.hubSyncState='ok';
    assert.equal(c.outboxLoad().items.length,0);assert.match(c.hubSyncLine(),/1 waiting to sync/);
    c.outboxAdd('rank',{id:'other'});assert.match(c.hubSyncLine(),/2 waiting to sync/);
    c.save(c.OUTBOX_KEY,{items:[]});c.hubRemovedDrop(task.id);assert.match(c.hubSyncLine(),/Synced/);
  }
  {
    const c=app(hub([task]),NOW);c.hubRemove(task.id);await settle();
    assert.equal(c.hubLoad().tasks.length,0);assert.equal(count(c),0);
  }
  {
    const c=app(hub([]),NOW);enable(c);
    for(let i=0;i<602;i++){c.clock(new Date(Date.parse(NOW)+i).toISOString());c.hubRemovedAdd('pending-'+i);}
    assert.equal(count(c),600);assert.equal(c.load(KEY)['pending-0'],undefined);assert.ok(c.load(KEY)['pending-601']);
    let sent=0,active=0,maxActive=0;
    c.fetch=async(url,req)=>{if(req.method==='POST'&&url.endsWith('/tasks/state')){sent++;active++;maxActive=Math.max(maxActive,active);await new Promise(r=>setImmediate(r));active--;return response(200,{ok:true});}return response(200,{ok:true,tasks:[],removed:[]});};
    await c.hubSync();assert.equal(sent,40);assert.equal(maxActive,1);assert.equal(count(c),560);
    await c.hubSync();assert.equal(sent,80);assert.equal(count(c),520);
    let failed=0,got=false;
    c.fetch=async(url,req)=>{if(req.method==='POST'&&url.endsWith('/tasks/state')){failed++;return response(500,{});}if(req.method==='GET')got=true;return response(200,{ok:true,tasks:[],removed:[]});};
    await c.hubSync();assert.equal(failed,1);assert.equal(got,true);assert.equal(count(c),520);
    // The harness omits removeItem; supply the browser method for this check.
    c.localStorage.removeItem=k=>c.localStorage.setItem(k,'null');c.hubForgetSync();assert.equal(count(c),0);assert.equal(c.hubSyncKey(),'');
  }
  {
    // A remove that did not go out rewrites the sync line where it stands, so it says "1 waiting to sync"
    // without another tap. Today itself is not redrawn (review AB3; the bulk case is V318).
    const c=app(hub([task]),NOW);enable(c);c.hubSyncState='ok';let drawn=0;c.renderToday=()=>{drawn++;};
    const line={outerHTML:''};c.document.querySelectorAll=sel=>sel==='.ck-syncline'?[line]:[];
    c.fetch=async()=>{throw Error('offline');};c.hubRemove(task.id);const before=drawn;await settle();
    assert.equal(drawn,before);assert.match(line.outerHTML,/ck-syncline[^>]*>1 waiting to sync/);assert.match(c.hubSyncLine(),/1 waiting to sync/);
    // One that went out draws nothing more.
    const ok=app(hub([task]),NOW);enable(ok);ok.hubSyncState='ok';let again=0;ok.renderToday=()=>{again++;};
    ok.fetch=async()=>response(200,{ok:true});ok.hubRemove(task.id);const sent=again;await settle();
    assert.equal(again,sent);assert.match(ok.hubSyncLine(),/Synced/);
  }
  {
    // A copy still held on this phone (put back by a late answer to an offline place) goes at the next merge
    // and is not uploaded again.
    const c=app(hub([task,T('other-task','BTH email the leads','2027-11-08')]),NOW);enable(c);c.hubRemovedAdd(task.id);
    const m=c.hubMerge({tasks:[task],removed:[]});
    assert.equal(c.hubLoad().tasks.map(t=>t.id).join(),'other-task');assert.equal(m.changed,true);
    assert.equal(m.up.map(t=>t.id).join(),'other-task');assert.equal(count(c),1);
  }
});
