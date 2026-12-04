// Trial loop 68: round 33 quick C2 -- the NOW card shows three rows and folds the rest behind "+N more".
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
const task=(id,extra={})=>({id,title:id,status:'open',importance:'normal',fieldsAt:{},...extra});
const rowsOf=h=>[...String(h).matchAll(/ck-chip[^"]*" data-id="([^"]+)"|data-id="([^"]+)"/g)].map(m=>m[1]||m[2]);

test('V456 NOW card shows the live row and the next two; the rest fold behind +N more; SHOW opens them',()=>{
 const date='2026-12-04',b={id:'blk',title:'BTH deep work',start:date+'T21:00:00-05:00',end:date+'T23:30:00-05:00'};
 const at=(id,time,min)=>task(id,{date,estimateMin:min,blockEventId:'blk',when:{start:date+'T'+time+':00-05:00'}});
 // Six placed rows: two already over by 21:50, one live now, three still to come.
 const tasks=[at('r2100','21:00',20),at('r2120','21:20',20),at('r2140','21:40',30),at('r2210','22:10',20),at('r2230','22:30',20),at('r2250','22:50',30)];
 const c=app(hub(tasks.slice().reverse()),"2026-12-04T21:50:00-05:00");c.calCache=()=>({events:[b]});
 const card=c.ckNowHtml(),has=id=>card.includes(id);
 assert.match(card,/NOW · BTH deep work/);
 assert.equal(c.CK_NOW_ROWS,3);
 // The live row and the next two show, in time order; rows already over are folded.
 assert.ok(has('r2140')&&has('r2210')&&has('r2230'),'live + next two show');
 assert.ok(!has('r2250')&&!has('r2100')&&!has('r2120'),'later and finished rows wait behind the fold');
 assert.ok(card.indexOf('r2140')<card.indexOf('r2210')&&card.indexOf('r2210')<card.indexOf('r2230'),'time order');
 assert.match(card,/\+3 more in this block/);assert.match(card,/onclick="ckNowToggle\(\)"/);
 // SHOW opens every row (over ones last) and offers Show fewer; a second tap folds it again.
 c.ckNowToggle();const all=c.ckNowHtml();
 for(const t of tasks)assert.ok(all.includes(t.id),t.id+' shows when opened');
 assert.ok(all.indexOf('r2250')<all.indexOf('r2100'),'rows already over go last');
 assert.match(all,/Show fewer/);assert.doesNotMatch(all,/more in this block/);
 c.ckNowToggle();assert.match(c.ckNowHtml(),/\+3 more in this block/);
 // Three or fewer rows: no fold control at all.
 const few=app(hub(tasks.slice(2,5)),'2026-12-04T21:50:00-05:00');few.calCache=()=>({events:[b]});
 const fh=few.ckNowHtml();for(const t of tasks.slice(2,5))assert.ok(fh.includes(t.id));assert.doesNotMatch(fh,/ck-now-more/);
 few.ckNowToggle();assert.doesNotMatch(few.ckNowHtml(),/ck-now-more/,'opened with three rows: no Show fewer');
});
