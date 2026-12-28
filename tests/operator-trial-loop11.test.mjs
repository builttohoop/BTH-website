// Trial loop 11: lane C running-list view fixes. Real page script, fake clock.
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
const task=(id,extra={})=>({id,title:id,status:'open',importance:'normal',fieldsAt:{},...extra});

test('V85 OLD tasks retain LATE with overdue days; fresh late stays plain',()=>{
 const c=app();assert.match(text(c.rankTagsHtml(task('old',{date:'2026-11-02'}))),/LATE · 14 DAYS/);
 const fresh=text(c.rankTagsHtml(task('fresh',{date:'2026-11-15'})));assert.match(fresh,/LATE/);assert.doesNotMatch(fresh,/LATE ·/);
});

test('V86 three most recently due OLD rows show after seven fresh rows with accurate counts',()=>{
 const fresh=Array.from({length:9},(_,i)=>task('fresh'+i)),old=['01','02','03','04','05'].map(d=>task('old'+d,{date:'2026-11-'+d}));
 const c=app(hub([...fresh,...old])),v=c.rankView();
 // Round 20 (change C2): OLD rows rank under dated work but over work with no day, so here they lead.
 assert.deepEqual(plain(v.shown.map(t=>t.id)),['old05','old04','old03',...plain(v.fresh.slice(0,7).map(t=>t.id))]);
 assert.equal(v.oldHidden,2);assert.equal(v.hidden,2);assert.match(c.rankListHtml(),/OLD · 2 more/);
 assert.match(c.rankListHtml(),/ck-rank-row ck-rank-old" data-id="old05"/);
 c.cockpitShowOld=true;assert.equal(c.rankView().oldHidden,0);assert.equal(c.rankView().shown.length,12);
 c.cockpitShowAll=true;assert.equal(c.rankView().shown.length,14);
 const mixed=app(hub([...fresh,...old,task('low-recent',{date:'2026-11-06',importance:'low'})])),mv=mixed.rankView();
 assert.deepEqual(plain(mv.shown.map(t=>t.id)),['old05','old04',...plain(mv.fresh.slice(0,7).map(t=>t.id)),'low-recent'],'normal OLD over normal no-day work; low OLD under it');assert.equal(mv.oldHidden,3);
});

function blockFixture(){
 const date='2026-11-16',b={id:'content',title:'BTH deep work · Content',start:date+'T21:00:00-05:00',end:date+'T23:30:00-05:00'};
 const timed=(id,time,extra={})=>task(id,{date,when:{start:date+'T'+time+':00-05:00'},...extra});
 return {b,tasks:[timed('later','22:30'),timed('earlier','21:00'),timed('personal','22:00',{title:'Kid soccer practice'}),timed('finished','21:30',{status:'done'}),timed('end','23:30'),timed('linked-outside','20:00',{blockEventId:b.id})]};
}

test('V87 live BTH card precedes list, uses time order and existing task details',()=>{
 const {b,tasks}=blockFixture(),c=app(hub(tasks),'2026-11-16T23:20:00-05:00');c.calCache=()=>({events:[b]});
 const before=plain(c.rankView().shown.map(t=>t.id)),h=c.renderCockpitHtml({}),start=h.indexOf('NOW · BTH deep work · Content'),list=h.indexOf('RUNNING LIST');
 assert.ok(start>=0&&start<list,'live block must be above running list');
 const card=c.ckNowHtml();assert.ok(card.indexOf('earlier')<card.indexOf('later'));assert.match(card,/9:00 PM/);assert.match(card,/10:30 PM/);
 for(const title of ['Kid soccer practice','finished','linked-outside','end'])assert.ok(!card.includes('>'+title+'<'),title);
 const handler=[...card.matchAll(/onclick="([^"]+)"/g)].find(m=>m[1].includes('earlier'));assert.ok(handler);
 vm.runInContext(handler[1],c);assert.match(c.ckNowHtml(),/MARK DONE/);
 assert.deepEqual(plain(c.rankView().shown.map(t=>t.id)),before);
});

test('V88 live BTH card is absent outside block and names empty live blocks',()=>{
 const {b,tasks}=blockFixture(),c=app(hub(tasks),'2026-11-16T20:59:00-05:00');c.calCache=()=>({events:[b]});
 assert.equal(typeof c.ckNowHtml,'function');assert.equal(c.ckNowHtml(),'');
 c.clock('2026-11-16T23:30:00-05:00');assert.equal(c.ckNowHtml(),'');
 c.clock('2026-11-16T21:00:00-05:00');assert.match(c.ckNowHtml(),/NOW ·/);
 c.calCache=()=>({events:[]});assert.equal(c.ckNowHtml(),'');
 for(const ts of [[],tasks.filter(t=>t.id==='personal')]){
  const empty=app(hub(ts),'2026-11-16T22:00:00-05:00');empty.calCache=()=>({events:[b]});assert.match(empty.ckNowHtml(),/Nothing placed in this block yet\./);
 }
});

test('V89 three oldest idle money rows show at ranked places with correct hidden count',()=>{
 const normal=Array.from({length:10},(_,i)=>task('normal'+i)),money=['01','02','03','04','05'].map(d=>task('money'+d,{importance:'money',addedAt:'2026-10-'+d+'T12:00:00-04:00'}));
 const c=app(hub([...normal,...money])),v=c.rankView();
 assert.deepEqual(plain(v.shown.filter(t=>t.importance==='money').map(t=>t.id)),['money01','money02','money03']);
 assert.deepEqual(plain(v.shown.map(t=>t.id)),plain(v.ranked.filter(t=>v.shown.includes(t)).map(t=>t.id)));
 assert.equal(v.hidden,5);assert.match(c.rankListHtml(),/STILL OWED\?/);
 c.cockpitShowAll=true;assert.equal(c.rankView().hidden,0);assert.equal(c.rankView().shown.length,15);
 const only=app(hub(money));assert.deepEqual(plain(only.rankView().shown.map(t=>t.id)),['money01','money02','money03']);assert.equal(only.rankView().hidden,2);
});
