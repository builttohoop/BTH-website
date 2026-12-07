// Trial loop 16: days that lapse to days off stay in his skip pattern (round 13, change C1 + breaks C1). Real page script, fake clock.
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
// A daily logger (Nov 30 to Dec 25) who turns into an every-other-day owner. He logs every open fully and never
// answers the not-logged question. Round 13 (change C1, breaks C1): BTH 11 fell to 3 and BTH 33 fell to 3 between
// two normal opens, under "your streaks keep going". The first skipped days were asked about and, 14 days later,
// counted as days off. Days off were left out of his skip pattern, so the later skips stopped being "usual" and,
// never asked about, read as missed.
const OPENS=[];for(let d=new Date('2026-12-27T12:00:00-05:00');d<new Date('2027-03-16T00:00:00-04:00');d.setDate(d.getDate()+2))OPENS.push(d.toLocaleDateString('en-CA'));
const partTimer=last=>{
  const c=app({},'2026-11-30T21:00:00-05:00');
  for(let d=new Date('2026-11-30T12:00:00-05:00');d<new Date('2026-12-26T00:00:00-05:00');d.setDate(d.getDate()+1)){const k=d.toLocaleDateString('en-CA');c.clock(k+'T21:00:00-05:00');c.autoRollover();c.setLog(k,FULL);}
  const seen=[];
  for(const k of OPENS){if(k>last)break;go(c,k);const lapse=text(c.lapseHtml()),hold=text(c.todayHoldHtml());c.setLog(k,FULL);seen.push([k,plain(c.updateBests().cur),hold,lapse]);}
  c.seen=seen;return c;
};
const skipped=(from,to)=>{const out=[];for(let d=new Date(from+'T12:00:00-05:00');d.toLocaleDateString('en-CA')<=to;d.setDate(d.getDate()+2))out.push(d.toLocaleDateString('en-CA'));return out;};

test('V130 change C1: a streak never falls on its own while he logs every open and answers nothing',()=>{
  const c=partTimer('2027-03-15');let prev=null;
  for(const [k,cur] of c.seen){
    if(prev)for(const h of ['bth','gym','read'])assert.ok(cur[h]>prev[1][h],h+' did not grow on '+k+': '+JSON.stringify(prev[1])+' ('+prev[0]+') -> '+JSON.stringify(cur));
    prev=[k,cur];
  }
  assert.equal(prev[1].bth,26+c.seen.length,'the run from Nov 30 is still counted: '+JSON.stringify(prev[1]));
});

// Round 19: the lapse notice shows on 3 opened days (was 7), so the tests find the open where it first shows.
const firstLapse=c=>c.seen.findIndex(s=>/COUNTED AS DAYS OFF/.test(s[3]));
test('V131 change C1: the open after his first asked days turn into days off keeps the streak',()=>{
  const c=partTimer('2027-01-28'),i=firstLapse(c);
  assert.ok(i>0,'the notice showed on some open');
  const [k,cur,,lapse]=c.seen[i],prev=c.seen[i-1];
  assert.match(lapse,/It ends no streak and is left out of the week grade/);
  assert.equal(cur.bth,prev[1].bth+1,prev[0]+' '+JSON.stringify(prev[1])+' -> '+k+' '+JSON.stringify(cur));
  const first=lapse.match(/[A-Z][a-z]{2} \d+\b/)[0];
  assert.match(c.seen[i+2][3],new RegExp(first),'days that lapse later join the notice it already shows');
  assert.ok(!c.seen.slice(i+3).some(s=>s[3].includes(first)),first+' is gone after 3 opened days');
  assert.match(c.seen[i+3][3],/COUNTED AS DAYS OFF/,'a day that lapses on the 4th open starts its own notice, it is not wiped unseen');
});

test('V132 a day that lapsed to a day off is still a gap in his pattern, so his usual skip days stay usual',()=>{
  const c=partTimer('2027-01-28');
  const lapsed=skipped('2026-12-26','2027-01-03').filter(k=>c.getLog(k).offAuto);
  assert.deepEqual(lapsed,skipped('2026-12-26','2027-01-03'),'the five asked days lapsed to days off');
  assert.ok(c.gapRuns('2027-01-15').length>=5,'they still count as gaps before Jan 15: '+c.gapRuns('2027-01-15').length+' runs');
  const q=c.gapQuietFn(),held=c.gapPending();
  for(const k of skipped('2027-01-05','2027-01-27')){
    assert.ok(q(k)||held[k]||c.getLog(k).off,k+' is a usual skip, held or off, never a silent miss');
    if(!q(k))assert.notEqual(c.dayState(k),'missed',k+' is not a usual skip and does not read Missed');
  }
});

test('V133 THEY WERE MISSED still ends the streak: his own answer counts',()=>{
  const k1=partTimer('2027-01-28');const c=partTimer(k1.seen[firstLapse(k1)][0]),before=c.updateBests().cur.bth;
  assert.ok(c.gapLapsed().length>=1);assert.equal(c.lapseMissed(),true);
  const after=c.updateBests().cur.bth;
  assert.ok(after<before,'BTH fell after THEY WERE MISSED: '+before+' -> '+after);
  for(const k of skipped('2026-12-26','2027-01-03'))assert.ok(!c.getLog(k).off,k+' is no longer a day off');
});

test('V134 a planned day off is still left out of his pattern',()=>{
  const c=app({},'2026-11-30T21:00:00-05:00');
  for(const d of ['2026-11-30','2026-12-01','2026-12-02']){c.clock(d+'T21:00:00-05:00');c.autoRollover();c.setLog(d,FULL);}
  c.clock('2026-12-06T21:00:00-05:00');c.autoRollover();c.setLog('2026-12-06',FULL);
  assert.equal(c.gapRuns('2026-12-07')[0],3,'Dec 3-5 is one 3-day gap');
  c.setLog('2026-12-04',{off:true});
  assert.equal(c.gapRuns('2026-12-07')[0],2,'a day he marked off himself is not a gap');
  c.setLog('2026-12-04',{off:true,offAuto:true});
  assert.equal(c.gapRuns('2026-12-07')[0],3,'a day that lapsed to a day off still is');
});
