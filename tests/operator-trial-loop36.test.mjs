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

test('V312 a possessive day word stays in the title (round 26 heavy C6)',()=>{
  const c=app({},'2026-12-10T01:30:00-05:00');
  for(const word of ['today','tonight','tomorrow','tmrw','tmr','Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','sun','mon','tue','tues','wed','thu','thur','thurs','fri','sat'].flatMap(day=>[day+"'s",day+'’s'])){
    for(const line of ['write '+word+' hook list',word+' hook list','next '+word+' hook list','this '+word+' hook list',word+': hook list','write '+word+' morning hook list']){
      const p=c.parseQuickAdd(line);
      assert.equal(p.title,(line.charAt(0).toUpperCase()+line.slice(1)).replace(/’/g,"'"),line);
      assert.equal(p.date,null,line+' names no day');
      assert.equal(p.dayRel,null);assert.equal(p.dayWk,false);assert.equal(p.blockHint,null);
      assert.equal(c.qaDate(p),c.qaDate(c.parseQuickAdd('write the hook list')),'follows the no-day rule');
    }
  }
  for(const word of ["tomorrow's","tomorrow’s"]){
    const p=c.parseQuickAdd('Fri: write '+word+' hook list');
    const typed=word.replace(/’/g,"'");
    assert.equal(p.date,'2026-12-11');assert.equal(p.title,'Write '+typed+' hook list');
    const later=c.parseQuickAdd('write '+word+' hook list tomorrow');
    assert.equal(later.date,'2026-12-10');assert.equal(later.title,'Write '+typed+' hook list');
    const after=c.parseQuickAdd('write the day after '+word+' hook list');
    assert.equal(after.date,null);assert.equal(after.title,'Write the day after '+typed+' hook list');
  }
  for(const [line,title,date] of [
    ['write the hook list tomorrow','Write the hook list','2026-12-10'],
    ['tomorrow: film the drill','Film the drill','2026-12-10'],
    ['Friday film the drill','Film the drill','2026-12-11']
  ]){const p=c.parseQuickAdd(line);assert.equal(p.date,date);assert.equal(p.title,title);}
});

test('V313 the preview refuses a date that does not exist, like the toast (round 26 quick C6)',()=>{
  const c=app({},'2027-02-02T15:00:00-05:00');
  c.qaPreview('Feb 29: file the quarterly taxes');
  assert.equal(c.el('qa-preview').textContent,'No Feb 29 in 2027. Fix the date.');
  c.qaPreview('Feb 28: file the quarterly taxes');
  assert.match(c.el('qa-preview').textContent,/Feb 28/);
  assert.doesNotMatch(c.el('qa-preview').textContent,/No Feb/);
  c.clock('2028-02-02T15:00:00-05:00');
  c.qaPreview('Feb 29: file the quarterly taxes');
  assert.match(c.el('qa-preview').textContent,/Feb 29/);
  assert.doesNotMatch(c.el('qa-preview').textContent,/No Feb/);
  c.qaPreview('');assert.equal(c.el('qa-preview').textContent,'');assert.equal(c.qaText,'');
  // A redraw of Today builds the same line: the refusal does not flip back to a day.
  c.clock('2027-02-02T15:00:00-05:00');c.qaText='Feb 29: file the quarterly taxes';
  assert.match(c.quickAddHtml(),/id="qa-preview"[^>]*>No Feb 29 in 2027\. Fix the date\.</);
  assert.doesNotMatch(c.quickAddHtml(),/next free|30 min/);
  c.qaText='Feb 28: file the quarterly taxes';
  assert.match(c.quickAddHtml(),/id="qa-preview"[^>]*>[^<]*Feb 28/);
  // ADD says the same thing and saves nothing.
  c.qaText='Feb 29: file the quarterly taxes';c.el('qa-input').value=c.qaText;
  const before=c.hubLoad().tasks.length;c.quickAdd();
  assert.equal(c.lastToast,'No Feb 29 in 2027. Fix the date and add it again.');
  assert.equal(c.hubLoad().tasks.length,before);
});
