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

function acrossGap(){
  const c=app(hub([]));c.setLog(c.OPERATOR_STATE.activeDayId,{...FULL,gymDay:true});
  go(c,'2026-11-17');c.setLog(c.OPERATOR_STATE.activeDayId,{...FULL,gymDay:true});
  go(c,'2026-11-19');c.setLog(c.OPERATOR_STATE.activeDayId,{...FULL,gymDay:true});
  c.setLog('2026-11-18',{gymDay:true});return c;
}

test('V226 S1 late sleep or hours names each streak cut and restores the log and cache',()=>{
  for(const field of ['sleep','bthHrs']){
    const c=acrossGap(),before=plain(c.streaksNow());assert.equal(before.bth,3);
    assert.equal(c.catchUpDay('2026-11-18'),true);c.el('late-streak-note').remove=()=>{};c.el('late-banner').insertAdjacentHTML=(where,h)=>{assert.equal(where,'afterend');c.noteMarkup=h;};c.db(field,'6');c.flushFieldSaves();assert.match(c.noteMarkup,/late-streak-note/);
    const current=plain(c.streaksNow()),saved=plain(c.getLog(c.activeLogKey));assert.equal(current.bth,field==='sleep'?3:4,'typed BTH hours are BTH work (round 16 breaks C5); sleep alone leaves BTH unanswered, so it holds (round 22 nights C2)');
    const holdBefore=c.todayHoldHtml(),note=c.lateStreakNote(),cache=c.KEEP,version=c.KEEP_V,storage=c.localStorage.getItem(c.OPERATOR_STATE_KEY);
    assert.deepEqual(plain(c.streaksNow()),current,'the Off preview leaks nothing into the next read');assert.equal(c.todayHoldHtml(),holdBefore,'hold answers unchanged by the preview');
    assert.equal(c.lateStreakNote(),note);assert.equal(c.KEEP,cache);assert.equal(c.KEEP_V,version);assert.equal(c.localStorage.getItem(c.OPERATOR_STATE_KEY),storage);
    const page=c.originalToday();assert.match(page,/id="late-streak-note"/);
    for(const [key,label,word] of [['bth','BTH','BTH'],['read','Read','reading']].filter(x=>x[0]!=='bth'))assert.ok(text(page).includes('No '+word+' ticked: '+label+' streak '+before[key]+' → '+current[key]+'.'));
    assert.doesNotMatch(page,/No gym ticked/,'round 18 nights C1: the Nov 17 and Nov 19 sessions cover the late day, Gym is not cut');assert.equal(current.gym,before.gym);
    assert.ok(text(page).includes('This day now counts. No reading ticked:'));assert.doesNotMatch(page,/No BTH ticked/);assert.equal((page.match(/This day now counts/g)||[]).length,1,'said once');
    assert.ok(text(page).includes('Tick what you did, or mark the day Off to keep them.'));assert.doesNotMatch(page.split('late-streak-note')[1].split('</label></div>')[0],/<button/);
    assert.deepEqual(plain(c.streaksNow()),current);assert.deepEqual(plain(c.getLog(c.activeLogKey)),saved);assert.equal(Object.hasOwn(c.getLog(c.activeLogKey),'off'),false);
    let draws=0;c.renderToday=()=>{draws++;c.originalToday();};c.toggleHabit('bthBlock');assert.ok(draws>0);assert.doesNotMatch(c.el('tab-today').innerHTML,/No BTH ticked/);
    c.toggleField('gym');c.toggleField('reading');assert.doesNotMatch(c.originalToday(),/late-streak-note/);
    c.toggleOffDay();assert.doesNotMatch(c.originalToday(),/late-streak-note/);
  }
});

test('V227 S1 empty, Off, today and days behind a later break have no note',()=>{
  const c=acrossGap();c.catchUpDay('2026-11-18');assert.doesNotMatch(c.originalToday(),/late-streak-note/);
  c.setLog(c.activeLogKey,{sleep:'6',off:true});assert.doesNotMatch(c.originalToday(),/late-streak-note/);
  c.returnToToday();c.setLog(c.activeLogKey,{sleep:'6',gymDay:true});assert.doesNotMatch(c.originalToday(),/late-streak-note/);
  go(c,'2026-11-20');c.setLog(c.OPERATOR_STATE.activeDayId,{...FULL,gymDay:true});c.setLog('2026-11-18',{sleep:'6'});c.catchUpDay('2026-11-18');assert.doesNotMatch(c.originalToday(),/late-streak-note/);
});

test('V229 S1 ticking the BTH checklist on a late day redraws the note in place',()=>{
  const c=acrossGap();c.catchUpDay('2026-11-18');let markup='';c.el('late-streak-note').remove=()=>{};c.el('late-banner').insertAdjacentHTML=(where,h)=>{markup=h;};
  c.db('sleep','6');c.flushFieldSaves();assert.doesNotMatch(markup,/No BTH ticked/,'no BTH answer yet: BTH holds (round 22 nights C2)');assert.match(markup,/No reading ticked/);assert.doesNotMatch(markup,/No gym ticked/,'sessions either side cover the late day (round 18)');
  const items=vm.runInContext('BTH_ITEMS.map(function(it){return it.key;})',c);assert.ok(items.length>0);
  items.forEach(k=>c.toggleBTH(k));assert.doesNotMatch(markup,/No BTH ticked/,'all BTH items ticked: the day counts for BTH');assert.match(markup,/^<div[^>]*id="late-streak-note"[^>]*><div>This day now counts\. No reading ticked/);
});

test('V228 S2 clear toast separates old finished records from the tasks just cleared',()=>{
  const fresh=[{id:'new1',title:'Film',status:'done',doneAt:'2026-11-16T10:00:00-05:00'},{id:'new2',title:'Edit',status:'done',doneAt:'2026-11-16T11:00:00-05:00'}];
  const old=[{id:'old1',title:'Old film',status:'done',doneAt:'2026-07-01T10:00:00-04:00'},{id:'old2',title:'Old edit',status:'done',doneAt:'2026-07-02T10:00:00-04:00'}];
  const c=app({...hub([...fresh,...old]),bth_hub_cleared:['old1','old2']});
  assert.equal(c.hubClearDone(),2);assert.equal(c.lastToast,'2 cleared · 2 older finished records (90+ days) also removed');
  assert.deepEqual(Array.from(c.hubLoad().tasks,t=>t.id),['new1','new2']);
  const d=app(hub(fresh));assert.equal(d.hubClearDone(),2);assert.equal(d.lastToast,'2 cleared');
});

