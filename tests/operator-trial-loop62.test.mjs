// Trial loop 62: round 31 quick C2, a part-timer's normal 4-day gap is not asked about. Real page script, fake clock.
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


// Round 31 quick C2 (major): a 2-3 day a week logger whose usual gap is 2-3 days was asked about every 4-day gap
// (Thu-Sun, Tue-Fri), so "N days not answered" never cleared and the days lapsed to days off. His real days from
// the trial: Feb 1 to Apr 5, 2027, opened Sat Apr 10.
const LOGGED=['2027-02-01','2027-02-02','2027-02-04','2027-02-08','2027-02-11','2027-02-15','2027-02-18','2027-02-22','2027-02-25','2027-02-28',
  '2027-03-01','2027-03-03','2027-03-04','2027-03-06','2027-03-09','2027-03-12','2027-03-16','2027-03-20','2027-03-24','2027-03-28','2027-03-31','2027-04-05'];
const LOG={habitsV:2,habits:{bthBlock:true},reading:true};
function seed(c,from,to,logged){const d=new c.Date(from+'T12:00:00');while(c.dateKey(d)<to){const k=c.dateKey(d),day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,logged.includes(k)?LOG:{});d.setDate(d.getDate()+1);}
  c.activeLogKey=c.OPERATOR_STATE.activeDayId;return c;}
const at=(day,logged,from='2027-02-01')=>seed(app({},day+'T20:00:00-04:00'),from,day,logged);
const span=(a,b)=>{const out=[];const d=new Date(a+'T12:00:00');while(d.toISOString().slice(0,10)<=b){out.push(d.toISOString().slice(0,10));d.setDate(d.getDate()+1);}return out;};

test('V444 a 4-day gap is his normal rhythm when his usual gap is 3: not asked, the count clears (round 31 quick C2)',()=>{
  const c=at('2027-04-10',LOGGED);
  const q=c.gapQuietFn();
  for(const k of [...span('2027-04-01','2027-04-04'),...span('2027-04-06','2027-04-09')])assert.equal(q(k),true,k+' is a usual skip');
  assert.deepEqual(Object.keys(c.gapPending()),[],'nothing to answer');
  assert.equal(c.unansweredCounts().total,0);
  // The away card uses the same slack: four days is his rhythm, five is time away.
  assert.equal(c.gapLongRun(span('2027-04-06','2027-04-09'),c.gapActive()),false,'4 days is not an absence');
  assert.equal(c.gapLongRun(span('2027-04-06','2027-04-10'),c.gapActive()),true,'5 days is');
});

test('V445 a real absence is still asked about: 9 days away, and a daily logger\'s 2-day gap',()=>{
  // He stops after Mar 31 and comes back Apr 10: nine days is not his rhythm.
  const c=at('2027-04-10',LOGGED.filter(k=>k<'2027-04-01'));
  assert.deepEqual(Object.keys(c.gapPending()).sort(),span('2027-04-01','2027-04-09'));
  // A daily logger who skips single days (his usual gap is 1) is still asked about two days in a row.
  const skips=['2027-02-03','2027-02-10','2027-02-17','2027-02-24','2027-03-03','2027-03-10','2027-03-17','2027-03-24','2027-03-31'];
  const all=span('2027-02-01','2027-04-09').filter(k=>!skips.includes(k)&&k!=='2027-04-07'&&k!=='2027-04-08');
  const d=at('2027-04-10',all);
  assert.equal(d.gapQuietFn()('2027-03-24'),true,'his single skip stays quiet');
  assert.deepEqual(Object.keys(d.gapPending()).sort(),['2027-04-07','2027-04-08'],'two in a row is asked about');
});
