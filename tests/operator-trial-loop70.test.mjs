// Trial loop 70: round 33 quick C3 + heavy C1 -- a no-day task nobody touched for 6 weeks goes OLD, named as such.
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
const AT='2027-04-20T21:00:00-04:00';
const T=(id,o)=>Object.assign({id,title:id,status:'open',source:'app',importance:'normal',date:'',addedAt:'2027-04-12T12:00:00-04:00',fieldsAt:{},when:{start:'',end:''}},o);
// quick C3: seven no-day rows typed in December held rows 1-7 for a year; work typed in April sat behind SHOW ALL.
function pile(){
  const t=[];
  ['Film the drill','Edit the warmup clip','Reply to the gym owner','Script the crossover voiceover','Clean the drive','Order new cones']
    .forEach((id,i)=>t.push(T(id,{addedAt:'2026-12-0'+(i+1)+'T12:00:00-05:00'})));
  t.push(T('$300 camera budget',{addedAt:'2026-12-07T12:00:00-05:00'}));
  t.push(T('Late A',{date:'2027-04-05',addedAt:'2027-04-01T12:00:00-04:00'}));
  t.push(T('Dead B',{date:'2027-03-20',addedAt:'2027-03-15T12:00:00-04:00'}));
  for(let i=0;i<8;i++)t.push(T('April job '+i,{addedAt:'2027-04-1'+i+'T12:00:00-04:00'}));
  t.push(T('Collect the partner fee',{importance:'money',addedAt:'2027-03-01T12:00:00-05:00'}));
  t.push(T('Touched in April',{addedAt:'2026-12-01T12:00:00-05:00',fieldsAt:{title:'2027-04-01T12:00:00-04:00'}}));
  return t;
}
const DEC=['Film the drill','Edit the warmup clip','Reply to the gym owner','Script the crossover voiceover','Clean the drive','Order new cones','$300 camera budget'];

test('V459 quick C3: a no-day task untouched 6 weeks goes OLD under late dated work, and the screen says why',()=>{
  const c=app(hub(pile()),AT),now=c.Date.now(),v=c.rankView(),find=id=>v.ranked.find(t=>t.id===id);
  for(const id of DEC)assert.equal(c.rankIsOld(find(id),now),true,id+' is OLD');
  assert.equal(c.rankIsOld(find('Collect the partner fee'),now),false,'money never goes OLD');
  assert.equal(c.rankIsOld(find('Touched in April'),now),false,'an edit 19 days ago is a touch');
  assert.equal(c.rankIsOld(find('April job 0'),now),false);
  // 41 idle days is fresh, 42 is OLD
  assert.equal(c.rankIsOld(T('edge',{addedAt:'2027-03-10T12:00:00-05:00'}),+new Date('2027-04-20T11:00:00-04:00')),false,'41 days');
  assert.equal(c.rankIsOld(T('edge',{addedAt:'2027-03-09T12:00:00-05:00'}),+new Date('2027-04-20T13:00:00-04:00')),true,'42 days');
  // order: late dated OLD rows first, the idle no-day rows at the bottom of OLD
  const ids=v.ranked.map(t=>t.id),last=Math.max(ids.indexOf('Late A'),ids.indexOf('Dead B'));
  for(const id of DEC)assert.ok(ids.indexOf(id)>last,id+' sits under the late dated rows: '+ids.join(', '));
  const keys=v.ranked.map(t=>c.rankKey(t,now));for(let i=1;i<keys.length;i++)assert.ok(keys[i]>=keys[i-1],'rows in key order at '+i);
  // first screen: April work, money, the touched row; the December rows wait behind the question
  const shown=v.shown.map(t=>t.id);
  for(let i=0;i<8;i++)assert.ok(shown.includes('April job '+i),'April job '+i+' on the first screen: '+shown.join(', '));
  assert.ok(shown.includes('Collect the partner fee')&&shown.includes('Touched in April'));
  for(const id of DEC)assert.ok(!shown.includes(id),id+' waits behind OLD');
  assert.equal(v.idleHidden,7);assert.equal(v.deadHidden,1);
  const h=text(c.rankListHtml());
  assert.match(h,/OLD · \d+ more, 1 of them 3\+ weeks late, 7 with no day, untouched 6\+ weeks: still on\?/,h.slice(-400));
  assert.match(h,/A no-day task nobody has edited, moved or dated for 6 weeks goes OLD too, at its bottom\. Money never goes OLD\./);
  // the row tag says how long it sat
  c.cockpitShowOld=true;const film=c.rankView().ranked.find(t=>t.id==='Film the drill');
  assert.match(text(c.rankTagsHtml(film)),/UNTOUCHED 20 WEEKS/);
  assert.doesNotMatch(text(c.rankTagsHtml(find('April job 0'))),/UNTOUCHED/);
  assert.doesNotMatch(text(c.rankTagsHtml(find('Late A'))),/UNTOUCHED/,'late dated work says LATE, not untouched');
});

test('V459b only idle rows left: the list says so, one shows, the rest wait behind a named OLD line',()=>{
  const c=app(hub(pile().filter(t=>DEC.includes(t.id))),AT),v=c.rankView(),h=text(c.rankListHtml());
  assert.equal(v.fresh.length,0);assert.equal(v.shown.length,1,'one old row keeps a place');
  assert.match(h,/Every task left is late or untouched 6\+ weeks/);assert.doesNotMatch(h,/over a week past its day/);
  assert.match(h,/OLD · 6 more, no day, untouched 6\+ weeks: still on\?/,h);
  const d=app(hub([T('Dead B',{date:'2027-03-20',addedAt:'2027-03-15T12:00:00-04:00'})]),AT);
  assert.match(text(d.rankListHtml()),/Every task left is over a week past its day/,'dated-only keeps the old words');
});

test('V459c BRING ALL BACK makes idle rows new; REMOVE ALL OLD keeps a row that names a dollar amount',()=>{
  const c=app(hub(pile()),AT);
  assert.ok(c.rankBringAllBack()>0);const now=c.Date.now(),v=c.rankView();
  for(const id of DEC)assert.equal(c.rankIsOld(v.ranked.find(t=>t.id===id),now),false,id+' is new again');
  const r=app(hub(pile()),AT);r.rankRemoveAllOld();const left=r.hubLoad().tasks.map(t=>t.id);
  assert.ok(left.includes('$300 camera budget'),'a budget row is never bulk-deleted');
  assert.ok(!left.includes('Film the drill')&&!left.includes('Order new cones'),'idle chores go');
  assert.ok(left.includes('Collect the partner fee')&&left.includes('April job 0'));
});

test('V459d the week review counts late dated tasks only, not idle no-day rows',()=>{
  const c=app(hub(pile()),AT);
  for(const k of ['2027-04-18','2027-04-19','2027-04-20']){const d=c.ensureOperatorDay(k);d.submitted=true;c.setLog(d.id,{sleep:'8',energy:'7',water:'8',working:true,posted:true,filmed:true,edited:true,engaged:true,planned:true,recovery:true,gym:true});}
  const line=(c.renderWeekReview().match(/<div class="input-sub" id="review-list-late"[^>]*>(.*?)<\/div>/)||[])[1]||'';
  assert.match(line,/2 tasks are more than a week late, 1 of them 3\+ weeks\./,line);
  assert.match(line,/ 1 waits under OLD on Today./,line+': the seven idle no-day rows are not counted as waiting late work');
});
