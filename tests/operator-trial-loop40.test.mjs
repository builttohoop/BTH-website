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


const NOW='2026-12-13T21:00:00-05:00';
const schedule=[{id:'gym',label:'Gym',time:'06:00',days:[1,3,5]},{id:'post',label:'Post content',time:'17:00',days:[1,2,3,4,5]}];
const done=(id,key,title='BTH film the drill')=>({id,title,date:key,status:'done',doneAt:key+'T14:00:00-05:00',source:'app',importance:'normal'});
const seed=tasks=>({...hub(tasks),bth_schedule:plain(schedule),bth_schedule_mine:true});
const row=(c,h,k)=>{const body=h.split('DAY BREAKDOWN</div>')[1];return text(body.split(c.formatDayLabel(k)+'</div>')[1].split('border-bottom:')[0]);};

test('V323 finished BTH tasks alone grade two past days and feed the week and points',()=>{
  const c=app(seed([done('mon','2026-12-07'),done('tue','2026-12-08')]),NOW);
  // Round 32 breaks C1: Mon (gym + post day) 20 Habits + 10 Gym = 60; Tue (post day) 20 + 20 = 80.
  for(const [k,expected] of [['2026-12-07',60],['2026-12-08',80]]){
    assert.equal(c.hasLogData(c.getLog(k)),false);
    assert.equal(c.scoreDay(c.getLog(k),k),expected);
    const id=c.ensureOperatorDay(k).id;
    assert.equal(c.scoreDay(c.getLog(id),id),expected);
    assert.equal(c.scoreDay(c.getLog(k)),null,'without a date the old empty-log rule stays');
  }
  const h=c.renderWeekReview();assert.doesNotMatch(h,/Log at least 2 days/);assert.match(h,/class="grade-letter"/);assert.match(h,/2 days logged/);
  for(const k of ['2026-12-07','2026-12-08']){const r=row(c,h,k);assert.doesNotMatch(r,/No data|IN PROGRESS/);assert.match(r,/BTH/);assert.match(r,/\d+\/100/);}
  assert.match(h,/color:var\(--gold-text\);">BTH<\/span>/);
  assert.equal((h.match(/Avg points per logged day: Sleep —\/20 · Energy —\/10 · Habits 20\/30 [^·]*· Gym 10\/20 on gym days/)||['NO MATCH '+h.slice(h.indexOf('Avg points'),h.indexOf('Avg points')+260)])[0],'Avg points per logged day: Sleep —/20 · Energy —/10 · Habits 20/30 (Content not done Mon, Tue) · Gym 10/20 on gym days'); 
  const wg=c.weekGrade(['2026-12-07','2026-12-08'],{},()=>false,c.hubDoneDayMap());assert.equal(wg.avg,70);
});

test('V324 task-only scoring matches the BTH habit on gym, rest and no-post days with either flag',()=>{
  for(const [k,expected] of [['2026-12-07',60],['2026-12-08',80],['2026-12-13',100]]){
    {
      const c=app(seed([done('work',k)]),NOW);
      const tick=app(seed([]),NOW);tick.setLog(k,plain({habitsV:2,habits:{bthBlock:true}}));
      assert.equal(c.scoreDay(c.getLog(k),k),tick.scoreDay(tick.getLog(k),k));assert.equal(c.scoreDay(c.getLog(k),k),expected);
    }
    {
      const c=app({...seed([done('work',k)]),bth_cockpit_migrated_v1:false},NOW);
      assert.equal(c.load(c.COCKPIT_FLAG),false);assert.equal(c.scoreDay(c.getLog(k),k),expected,'three-habit BTH credit even with cockpit off; empty six-box scores 20 gym / 40 rest');
    }
  }
});

test('V325 empty, off, personal and logged controls stay intact and today stays in progress',()=>{
  {
    const c=app(seed([]),NOW);assert.equal(c.scoreDay(c.getLog('2026-12-07'),'2026-12-07'),null);
    assert.doesNotMatch(row(c,c.renderWeekReview(),'2026-12-07'),/\d+\/100/);
  }
  {
    const c=app({...seed([done('off','2026-12-07')]),'bth_d_2026-12-07':{off:true}},NOW);
    assert.equal(c.scoreDay(c.getLog('2026-12-07'),'2026-12-07'),null);
  }
  {
    const c=app(seed([done('personal','2026-12-07','Dentist appointment')]),NOW);
    assert.equal(c.ckPersonal(c.hubFind('personal')),true);assert.equal(c.scoreDay(c.getLog('2026-12-07'),'2026-12-07'),null);
  }
  {
    const c=app(seed([]),NOW);c.setLog('2026-12-07',plain({habitsV:2,habits:{bthBlock:true},gym:true,posted:true,sleep:'8',energy:'7',protein:'150',water:'8'}));
    assert.equal(c.scoreDay(c.getLog('2026-12-07'),'2026-12-07'),96,'unchanged logged score (150g protein is below the goal)');
  }
  {
    const c=app(seed([done('one','2026-12-07')]),NOW);assert.match(c.renderWeekReview(),/Log at least 2 days/);
    // One task-only day is one day: the week itself has no grade, with or without a blank day beside it.
    assert.equal(c.weekGrade(['2026-12-07'],{},()=>false,c.hubDoneDayMap()),null);
    assert.equal(c.weekGrade(['2026-12-07','2026-12-08','2026-12-09'],{},()=>false,c.hubDoneDayMap()),null);
  }
  {
    const c=app(seed([done('today','2026-12-13')]),NOW),id=c.OPERATOR_STATE.activeDayId,k=c.dateKey(c.operatorDate(id));
    assert.equal(k,'2026-12-13');assert.equal(c.dayInProgress(k),true);assert.equal(c.scoreDay(c.getLog(id),id),100);
    const r=row(c,c.renderWeekReview(),k);assert.match(r,/IN PROGRESS/);assert.match(r,/100\/100 so far/);assert.doesNotMatch(r,/A\+/);
  }
});
