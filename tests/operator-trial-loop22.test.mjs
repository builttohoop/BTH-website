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

test('V184 I1 overdue personal tasks stay on today only, oldest first and actionable',()=>{
  const c=app(hub([]));go(c,'2026-12-12');const today=c.ckToday(),old='2026-12-01';
  const tasks=[
    {id:'mom',title:'Call mom',date:old},
    {id:'done',title:'Call dad',date:old,status:'done'},
    {id:'today',title:'Dentist today',date:today},
    {id:'undated',title:'Call grandma'},
    {id:'work',title:'Edit the reel',date:old},
    {id:'timed',title:'Dentist overdue',date:'2026-12-02',when:{start:'2026-12-03T10:00:00-05:00',end:'2026-12-03T11:00:00-05:00'}}
  ].map(t=>({...c.hubClean({status:'open',...t}),status:t.status||'open'}));
  c.save(c.HUB_KEY,{version:1,schema:2,tasks});
  const h=c.ckDayHtml(today,tasks),section=h.split('<div class="ck-sub">Personal, still open</div>')[1];
  assert.equal((h.match(/Personal, still open/g)||[]).length,1);
  assert.ok(section.includes('<span class="ck-time">LATE · '+c.dayLabel(old)+'</span><span class="ck-chip-title">Call mom</span>'),section);
  assert.ok(section.includes('LATE · '+c.dayLabel('2026-12-03')),'timed day overrides its date');
  assert.ok(section.indexOf('Call mom')<section.indexOf('Dentist overdue'));
  assert.doesNotMatch(section,/Call dad|Dentist today|Call grandma|Edit the reel/);
  assert.doesNotMatch(c.ckDayHtml(c.ckAddDays(today,1),tasks),/Personal, still open|Call mom|Dentist overdue/);
  assert.doesNotMatch(c.ckDayHtml(today,tasks.filter(t=>t.id==='today')),/Personal, still open/);
  assert.ok(!c.rankView().ranked.some(t=>t.id==='mom'||t.id==='timed'));
  c.cockpitOpenTask='d:mom';const detail=c.ckDayHtml(today,tasks);
  assert.ok(detail.includes('onclick="ckTask(\'d\',\'mom\')"'));
  assert.match(detail,/id="ck-detail-d-mom"/);assert.match(detail,/>MARK DONE<\/button>/);assert.match(detail,/>REMOVE<\/button>/);
});

test('V185 I2 same-day timed LATE tags follow start times and block ends without reordering',()=>{
  const c=app(hub([]));go(c,'2026-11-27');const day=c.ckToday();
  c.calCache=()=>({events:[{id:'block',title:'BTH work',start:day+'T16:00:00-05:00',end:day+'T19:00:00-05:00'}]});
  const tasks=[
    {id:'editor',title:'Call the editor',when:{start:day+'T15:00:00-05:00',end:day+'T15:30:00-05:00'}},
    {id:'slot',title:'Edit the reel',when:{start:day+'T16:30:00-05:00',end:day+'T17:00:00-05:00'}},
    {id:'edge',title:'Cut the trailer',when:{start:day+'T16:00:00-05:00',end:day+'T16:30:00-05:00'}},
    {id:'after',title:'Text the editor',when:{start:day+'T19:30:00-05:00',end:day+'T19:45:00-05:00'}},
    {id:'all',title:'Film the drill',when:{start:day+'T00:00:00-05:00',end:day+'T23:59:00-05:00'}},
    {id:'fallback',title:'Email the leads',estimateMin:45,when:{start:day+'T13:00:00-05:00'}},
    {id:'default',title:'Review the reel',when:{start:day+'T13:45:00-05:00'}},
    {id:'done',title:'Post the clip',status:'done',when:{start:day+'T12:00:00-05:00',end:day+'T12:30:00-05:00'}}
  ].map(t=>({...c.hubClean({date:day,status:'open',addedAt:day+'T10:00:00-05:00',...t}),status:t.status||'open'}));
  c.save(c.HUB_KEY,{version:1,schema:2,tasks});
  const at=time=>{c.clock(day+'T'+time+':00-05:00');c.autoRollover();};
  const late=id=>/<span class="ck-tag">LATE<\/span>/.test(c.rankTagsHtml(tasks.find(t=>t.id===id)));
  at('13:40');assert.equal(late('fallback'),true,'the start has passed even with a 45 minute estimate');
  at('14:00');const order=plain(c.rankView().ranked.map(t=>t.id));assert.equal(late('editor'),false);assert.equal(late('fallback'),true);assert.equal(late('default'),true);
  at('17:00');assert.equal(late('editor'),true);assert.equal(late('default'),true);
  assert.deepEqual(plain(c.rankView().ranked.map(t=>t.id)),order);
  at('17:30');assert.equal(late('slot'),false,'a task in a running BTH block is not late until the block ends');assert.equal(late('edge'),false,'a task at the block start sits in that block');
  at('19:20');assert.equal(late('after'),false,'a block that ended before the task does not make it late');
  at('19:30');assert.equal(late('slot'),true);assert.equal(late('edge'),true);assert.equal(late('all'),false);assert.equal(late('done'),false);
  assert.deepEqual(plain(c.rankView().ranked.map(t=>t.id)),order);
  c.clock(c.ckAddDays(day,1)+'T01:00:00-05:00');c.autoRollover();assert.equal(c.ckToday(),day,'1 AM is still the same operator day');
  assert.equal(late('all'),false,'an all-day task is not late after midnight of its own day');
  const oldDone={...tasks.find(t=>t.id==='done'),date:'2026-11-20',when:{start:'2026-11-20T12:00:00-05:00'}};assert.doesNotMatch(c.rankTagsHtml(oldDone),/>LATE/);
});

test('V186 I3 whole habit rows are single keyboard-accessible toggle controls',()=>{
  const c=app({bth_schedule:[{id:'read',label:'Reading',time:'20:00',days:[1]},{id:'work',label:'Work shift',time:'22:00',days:[1]},{id:'gym',label:'Gym',time:'18:00',days:[1]}]});c.activeLogKey=c.OPERATOR_STATE.activeDayId;c.setLog(c.activeLogKey,{habitsV:1});
  for(const [key,label] of [['reading','Reading'],['working','Working today'],['gym','Gym session']]){
    const h=c.originalToday(),rows=h.match(/<div class="input-row" role="button"[^>]*>[\s\S]*?<\/div><div style="font-size:22px;">[^<]*<\/div><\/div>/g)||[];
    const matches=rows.filter(row=>row.includes("toggleField('"+key+"')"));assert.equal(matches.length,1,h);const row=matches[0],tag=row.slice(0,row.indexOf('>')+1);
    assert.match(tag,/role="button" tabindex="0"/);assert.ok(tag.includes('aria-label="'+label+'"'));assert.match(tag,/aria-pressed="false"/);assert.match(tag,/cursor:pointer/);
    assert.equal((row.match(/toggleField\(/g)||[]).length,1);assert.match(row,/<div style="font-size:22px;">○<\/div>/);
    assert.doesNotMatch(row.slice(tag.length),/onclick=|role="button"/);
    c.toggleField(key);assert.equal(c.getLog(c.activeLogKey)[key],true);
    assert.ok(c.originalToday().includes('aria-pressed="true" aria-label="'+label+'"'));
  }
  assert.ok(mainSource.includes("event.target.matches('[role=\"button\"]')"));
  assert.ok(mainSource.includes("event.key==='Enter'||event.key===' '"));
});

test('V187 I4 only due habits earn points and rest days retain full credit',()=>{
  const c=app(),today=c.OPERATOR_STATE.activeDayId;
  const log={habitsV:2,habits:{bthBlock:true},gymDay:false,postDay:true,gym:true,posted:false};
  assert.equal(c.scoreParts(log,today).bth,20,'BTH work 20 of 30, a missed Content costs 10 (round 32 breaks C1)');
  assert.equal(c.scoreParts({...log,posted:true},today).bth,30);
  assert.equal(c.scoreParts({habitsV:2,habits:{bthBlock:true},gymDay:false,postDay:false},today).bth,30);
});
