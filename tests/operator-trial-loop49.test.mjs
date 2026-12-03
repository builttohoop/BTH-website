// Trial loop 49: round 28 gym majors (the restart card after time away, the seven-day deadline).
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



// Round 28 majors: breaks C1 and quick C7 (Gym gone to 0 or 1 after time away, and the restart card silent) and change
// C1 (a weekend-only routine told to train by a rest day, then losing a 49-session streak one day late).
const GYM_MWF=[{id:'wake',label:'Wake up',time:'07:00'},{id:'gym',label:'Gym',time:'17:00',days:[1,3,5]}];
const GYM_TS=[{id:'wake',label:'Wake up',time:'07:00'},{id:'gym',label:'Gym',time:'17:00',days:[4,6]}];
const opener=c=>(day,train)=>{go(c,day);if(train)c.toggleHabit('training');c.toggleHabit('bthBlock');};
const cut=c=>Array.from(c.gymCutKeys()).join(',');
const march=(c,open,lastTrained)=>{for(let d=1;d<=31;d++){const k='2027-03-'+String(d).padStart(2,'0');open(k,[4,6].includes(new Date(k+'T12:00:00').getDay())&&d<=lastTrained);}};

test('V355 the gym restart card reaches a cut that happened before two weeks away, and I TRAINED brings the streak back',()=>{
  const c=app({bth_cockpit_migrated_v1:true,bth_schedule:GYM_MWF},'2027-01-04T19:00:00-05:00'),open=opener(c);
  for(const d of ['2027-01-04','2027-01-06','2027-01-08','2027-01-11','2027-01-13','2027-01-15','2027-01-18','2027-01-20','2027-01-22','2027-01-25'])open(d,true);
  for(const d of ['2027-01-28','2027-02-02','2027-02-04','2027-02-07'])open(d,false);
  assert.equal(c.gymStreak(),10,'still held while he is on the phone');assert.equal(cut(c),'');
  go(c,'2027-02-23');
  assert.equal(c.gymStreak(),0,'two weeks away: the missed gym days have ended it');
  assert.equal(c.gymCutBack(14),'2027-02-09','14 plain days back stops short of the missed gym days');
  assert.equal(c.gymCutMin(),'2027-01-21','the days still held for an answer do not use up the reach');
  assert.equal(cut(c),'2027-02-03,2027-02-05');
  const h=c.gymCutHtml();
  assert.match(text(h),/Gym restarted: 2 gym days with no session \(Wed, Feb 3 to Fri, Feb 5\)\. Trained on them, or were they days off\? Either answer brings the streak back\. I TRAINED BOTH BOTH DAYS OFF/);
  assert.ok(h.includes(`id="gym-cut-yes" onclick="gymBackfill('2027-02-03,2027-02-05')"`),'the yes button carries both days');
  assert.ok(h.includes(`id="gym-cut-off" onclick="bthCutOff('2027-02-03,2027-02-05')"`),'the days-off button carries both days');
  c.gymBackfill('2027-02-03,2027-02-05');
  assert.equal(c.lastToast,'2 gym sessions counted');
  assert.equal(c.gymStreak(),12,'ten sessions plus the two he says he trained');
  assert.equal(cut(c),'');assert.equal(text(c.gymCutHtml()),'');
});

test('V356 days marked off do not use up the restart card\'s reach, and either answer brings the streak back',()=>{
  const mk=()=>{const c=app({bth_cockpit_migrated_v1:true,bth_schedule:GYM_TS},'2027-03-01T19:00:00-05:00'),open=opener(c);
    march(c,open,31);for(let d=1;d<=9;d++){const k='2027-04-0'+d;open(k,k==='2027-04-08');}
    assert.equal(c.gymStreak(),1);assert.equal(cut(c),'2027-04-01,2027-04-03');
    c.el('off-from').value='2027-04-10';c.el('off-to').value='2027-04-17';assert.equal(c.setOffRange(),8);
    go(c,'2027-04-18');return c;};
  let c=mk();
  assert.equal(c.gymCutBack(14),'2027-04-04','14 plain days back stops after the missed gym days');
  assert.equal(c.gymCutMin(),'2027-03-27','the eight days off are added to the reach');
  assert.equal(c.gymStreak(),1);assert.equal(cut(c),'2027-04-01,2027-04-03');
  assert.match(text(c.gymCutHtml()),/Gym restarted: 2 gym days with no session \(Thu, Apr 1 to Sat, Apr 3\)\. Trained on them, or were they days off\? Either answer brings the streak back\. I TRAINED BOTH BOTH DAYS OFF/);
  c.gymBackfill('2027-04-01,2027-04-03');
  assert.equal(c.gymStreak(),11,'eight March sessions, the two he says he trained, and Apr 8');assert.equal(cut(c),'');
  c=mk();c.bthCutOff('2027-04-01,2027-04-03');
  assert.equal(c.gymStreak(),9,'marked off: the eight March sessions and Apr 8');assert.equal(cut(c),'');
});

test('V357 the restart card still reaches 14 days for a daily user, and six weeks at most after a long break',()=>{
  // Daily user, no day off or held: the reach is exactly 14 days.
  let c=app({bth_cockpit_migrated_v1:true,bth_schedule:GYM_TS},'2027-03-01T19:00:00-05:00'),open=opener(c);
  march(c,open,13);
  assert.equal(c.gymStreak(),0);
  assert.equal(c.gymCutMin(),'2027-03-17');assert.equal(c.gymCutMin(),c.gymCutBack(14));
  assert.equal(cut(c),'2027-03-18,2027-03-20,2027-03-25,2027-03-27','Mar 16 and earlier are past the 14 days');
  // Seven weeks marked off: the reach stops at six weeks, so a cut older than that stays closed.
  c=app({bth_cockpit_migrated_v1:true,bth_schedule:GYM_TS},'2027-03-01T19:00:00-05:00');open=opener(c);
  march(c,open,31);for(let d=1;d<=9;d++){const k='2027-04-0'+d;open(k,k==='2027-04-08');}
  c.el('off-from').value='2027-04-10';c.el('off-to').value='2027-05-31';assert.equal(c.setOffRange(),52);
  go(c,'2027-06-01');
  assert.equal(c.gymCutMin(),'2027-04-20');assert.equal(c.gymCutMin(),c.gymCutBack(42));
  assert.equal(cut(c),'');assert.equal(text(c.gymCutHtml()),'');
});

test('V358 a weekend-only routine is told to train by a gym day, and next weekend\'s session keeps the streak',()=>{
  const SS=k=>[0,6].includes(new Date(k+'T12:00:00').getDay());
  const mk=()=>{const c=app({bth_schedule:[{id:'wake',label:'Wake up',time:'07:00'},{id:'gym',label:'Lift',time:'15:00',days:[6,0]}]},'2027-09-08T21:00:00-04:00');
    for(let d=new c.Date('2027-02-01T12:00:00');c.dateKey(d)<'2027-09-17';d.setDate(d.getDate()+1)){const k=c.dateKey(d),day=c.ensureOperatorDay(k);day.submitted=true;
      c.setLog(day.id,k==='2027-09-11'||k==='2027-09-12'?{}:SS(k)&&k!=='2027-09-05'?plain({habitsV:2,habits:{bthBlock:true},gym:true,posted:true,reading:true}):plain({habitsV:2,habits:{bthBlock:true},posted:true,reading:true}));}
    return c;};
  // He never opened Sat Sep 11 or Sun Sep 12. The last session before them was Sat Sep 4, a full week before Sep 11.
  let c=mk();go(c,'2027-09-17');
  const before=c.gymStreak();assert.ok(before>50);
  assert.equal(c.gapGymWeek('2027-09-11'),false,'a session seven days before it does not cover it');
  assert.equal(c.gymDueText(),' · Gym holds if you train by Sat','Friday: the deadline is a gym day, not a rest day');
  go(c,'2027-09-18');
  assert.equal(c.gymDueText(),' · Gym holds if you train today');
  c.toggleHabit('training');
  assert.equal(c.gymStreak(),before+1,'the session one week on keeps the streak going');
  assert.equal(c.gymDueText(),'');
  assert.equal(c.gapGymWeek('2027-09-11'),true,'a session seven days after it covers it');
  assert.equal(c.gapGymBlank('2027-09-11'),false);assert.equal(c.gapGymBlank('2027-09-12'),false);assert.equal(c.gymCutKey(),null);
  // No session that Saturday: Sat Sep 11 has had its seven days; Sun Sep 12 still has today.
  c=mk();go(c,'2027-09-18');c.toggleHabit('bthBlock');go(c,'2027-09-19');
  assert.equal(c.gapGymBlank('2027-09-11'),true,'the seven days after Sep 11 have passed');
  assert.equal(c.gapGymBlank('2027-09-12'),false);
  assert.equal(c.gymDueText(),' · Gym holds if you train today');
});
