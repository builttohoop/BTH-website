// Trial loop 64: round 31 heavy C5 (old never-answered days do not end the BTH streak) and round 32 quick C2
// (the add preview names a personal task as personal). Real page script, fake clock.
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.TZ='America/New_York';
const html=readFileSync(new URL('../bth-operator-v2.html',import.meta.url),'utf8');
const mainSource=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
const source=mainSource.split("document.addEventListener('keydown'")[0];
function app(seed={}, instant='2026-11-16T21:00:00-05:00'){
  let now=+new Date(instant), seq=0, storage=new Map(Object.entries(seed).map(([k,v])=>[k,JSON.stringify(v)]));
  class Clock extends Date { constructor(...a){super(...(a.length?a:[now]));} static now(){return now;} }
  const elements=new Map();
  const el=id=>{if(!elements.has(id))elements.set(id,{innerHTML:'',textContent:'',value:'',style:{},classList:{add(){},remove(){},toggle(){}},querySelectorAll(){return[];}});return elements.get(id);};
  const c=vm.createContext({Date:Clock,console,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k),key:i=>[...storage.keys()][i],get length(){return storage.size;}},document:{getElementById:el,querySelectorAll:()=>[],querySelector:()=>null},setTimeout:()=>++seq,clearTimeout:()=>{},confirm:()=>true,window:{matchMedia:()=>({matches:false,addEventListener(){}})},Notification:{permission:'default'}});
  vm.runInContext(source,c);
  c.document.addEventListener=()=>{};c.document.body={};c.window.addEventListener=()=>{};c.navigator={};c.location={protocol:'file:'};c.setInterval=()=>{};c.MutationObserver=class{observe(){}};
  c.toast=msg=>{c.lastToast=msg;};c.renderToday=()=>{};c.renderWeek=()=>{};
  return c;
}

// Round 31 heavy C5 (major): BTH fell 115 to 72 with no card. Mar 22-27, 2027 were six days he never logged and was
// never asked about; nothing lapsed them to Off, and the streak walk stopped there. A daily logger here: every day
// Jan 4 to Nov 29, 2027 except those six, opened Nov 30.
const LOG={habitsV:2,habits:{bthBlock:true},reading:true};
const HOLE=['2027-03-22','2027-03-23','2027-03-24','2027-03-25','2027-03-26','2027-03-27'];
function year(seedLs={}){
  const c=app(seedLs,'2027-11-30T20:00:00-05:00');
  const d=new c.Date('2027-01-04T12:00:00');
  while(c.dateKey(d)<'2027-11-30'){const k=c.dateKey(d),day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,HOLE.includes(k)?{}:LOG);d.setDate(d.getDate()+1);}
  c.activeLogKey=c.OPERATOR_STATE.activeDayId;return c;
}

test('V447 old days never logged and never answered do not end the BTH streak; MISSED, NO and a firm count still do (round 31 heavy C5)',()=>{
  const c=year();
  assert.equal(c.bthNeverAnswered({},'2027-03-24',{}),true,'an old day with no log and no answer is a day never answered');
  const r=c.bthRun();
  assert.equal(r.first,'2027-01-04','the streak runs back past the six never-answered days to his first day');
  assert.equal(r.n,330-6,'every logged day counts, the six never-answered days are skipped');
  // The days inside the catch-up week are not covered by this rule (the open-day hold owns them).
  assert.equal(c.bthNeverAnswered({},'2027-11-25',{}),false,'a day inside the catch-up week is not this rule');
  // A day that has log data is the lapsed-off rule, not this one.
  assert.equal(c.bthNeverAnswered({reading:true},'2027-03-24',{}),false,'a logged day is not never-answered');
  // NO, MISSED sets the floor over those days: they become missed and the streak stops after them.
  const m=year({bth_gap_floor:'2027-03-27'});
  // From Mar 28 to Nov 29: 247 logged days (324 less the 77 from Jan 4 to Mar 21).
  assert.equal(m.bthRun().n,247,'MISSED still ends the streak at the six days');
  // A firm count (the MISSED confirm's preview) counts them as missed too.
  assert.equal(c.streakFirm(()=>c.bthRun()).n,247,'the firm count matches what MISSED would do');
  // An answered NO on one of those days still breaks it.
  const n=year();const no=n.findOperatorDay('2027-03-24');n.setLog(no.id,{habitsV:2,habits:{bthBlock:false}});
  assert.equal(n.bthRun().n,247,'a NO still ends the streak');
});

// Round 32 quick C2 (major): "buy the last gifts" previewed "next free BTH block · 30 min", then ADD saved it as
// Personal. The preview uses the same personal rule as ADD.
test('V448 the add preview names an untimed personal task as personal, not a BTH block (round 32 quick C2)',()=>{
  const c=app({},'2026-12-04T10:00:00-05:00');
  assert.match(c.qaSummary(c.parseQuickAdd('buy the last gifts')),/→ .* · personal, not in a BTH block · 30 min$/);
  assert.match(c.qaSummary(c.parseQuickAdd('Tue: buy the last gifts')),/personal, not in a BTH block/);
  assert.match(c.qaSummary(c.parseQuickAdd('Tue: order christmas presents')),/personal, not in a BTH block/);
  // BTH work still previews the BTH block; a typed time still shows the time.
  assert.match(c.qaSummary(c.parseQuickAdd('film the drill')),/ · next free BTH block, if one is open · 30 min$/);
  assert.match(c.qaSummary(c.parseQuickAdd('Tue: film the drill')),/ · first free BTH block, if one is open · /);
  assert.match(c.qaSummary(c.parseQuickAdd('buy gifts for the camp winners')),/next free BTH block/);
  // A money tag takes an errand out of Personal at ADD (the spend is BTH business), so the preview follows it.
  assert.equal(c.ckPersonal({title:'Haircut $30'}),true,'the words alone read personal');
  assert.match(c.qaSummary(c.parseQuickAdd('haircut $30')),/next free BTH block/,'a money-tagged errand previews the BTH block, as ADD files it');
  const t=c.qaSummary(c.parseQuickAdd('Tue 3pm: buy the last gifts'));
  assert.match(t,/3:00 PM/);assert.doesNotMatch(t,/BTH block/);
});
