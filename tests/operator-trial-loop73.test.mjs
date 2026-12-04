// Trial loop 73: round 35 nights C1 -- MONEY tasks he marks done show on MONEY with a one-tap LOG; the money card carries the month total.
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
  c.downloadFile=(name,body)=>{c.download={name,body};};
  return Object.assign(c,{el,clock:s=>now=+new Date(s)});
}
const text=h=>String(h).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
const go=(c,day)=>{c.clock(day+'T21:00:00-04:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;};
const ROUTINE={bth_cockpit_migrated_v1:true,bth_schedule_mine:true,bth_schedule:[{id:'wake',label:'Wake up',time:'07:00'},{id:'gym',label:'Gym',time:'18:00',days:[2,4,6]}]};

// He adds money tasks in launch week (Mon Aug 2 - Sun Aug 8 2027) and marks them done.
function launch(){
  const c=app(ROUTINE,'2027-08-02T21:00:00-04:00');go(c,'2027-08-03');
  const add=s=>{c.el('qa-input').value=s;return c.quickAdd();};
  const ads=add('money: pay for the launch ads $500'),editor=add('money: pay the editor for launch cuts $400'),film=add('film the launch drill with the tripod');
  return {c,add,ads,editor,film};
}

// Round 36 (quick C1/C2): update the replaced LOG and week-only expectations.
test('V480 nights C1: a MONEY task with an amount that he marks done shows on MONEY for that week, with two money answers',()=>{
  const {c,ads,editor,film}=launch();
  assert.equal(ads.importance,'money');assert.equal(editor.importance,'money');assert.notEqual(film.importance,'money');
  assert.equal(c.moneyTaskAmt(ads),500);assert.equal(c.moneyTaskAmt({title:'pay $1,250.50 rent'}),1250.5);assert.equal(c.moneyTaskAmt({title:'call the bank'}),null);
  assert.equal(c.moneyTaskAmt({title:'pay the editor $400, $200 a cut'}),400,'the larger amount');assert.equal(c.moneyTaskAmt({title:'$50 deposit then $1,250.50'}),1250.5);
  c.hubDone(ads.id);
  assert.match(c.lastToast,/^BTH task done · \$500\.00 reads as money out · answer on This Week → MONEY/,c.lastToast);
  c.hubDone(film.id);assert.equal(c.lastToast,'BTH task done','a task that is not MONEY gets the plain toast');
  // a done task with a $ that he set to a normal task is not money
  const kit=c.quickAdd.call(null,(c.el('qa-input').value='money: buy the tripod $60',undefined));c.hubEdit(kit.id,(s,k)=>{s.tasks[k].importance='normal';});c.hubDone(kit.id);
  c.twOffset=0;const h=text(c.twMoneyHtml());
  assert.match(h,/MONEY TASKS YOU MARKED DONE/);assert.match(h,/pay for the launch ads \$500 Reads as money out Done Tue, Aug 3 \$500\.00 WENT OUT CAME IN/i,h);
  assert.doesNotMatch(h,/pay the editor/i,'not done yet');assert.doesNotMatch(h,/tripod/i,'not a MONEY task');
  assert.match(h,/\$0 /,'nothing counted until he taps LOG');
  // a task opened again (it still carries its old doneAt) leaves the card
  c.hubEdit(ads.id,(st,k)=>{st.tasks[k].status='open';});assert.ok(c.hubFind(ads.id).doneAt);assert.doesNotMatch(text(c.twMoneyHtml()),/launch ads/i);
});

test('V480b LOG counts it once, in the week he did it, and the row leaves the card',()=>{
  const {c,ads,editor}=launch();c.hubDone(ads.id);c.hubDone(editor.id);c.twOffset=0;
  c.twLogTask(ads.id);
  const w=c.twWeek(0,false);assert.equal(w.money.length,1);
  assert.equal(w.money[0].taskId,ads.id);assert.equal(w.money[0].amt,500);assert.equal(w.money[0].opDate,'2027-08-03');assert.equal(w.money[0].note,ads.title);
  assert.equal(c.lastToast,'Logged $500.00 · week of Aug 2');
  c.twLogTask(ads.id);assert.equal(c.twWeek(0,false).money.length,1,'a second LOG adds nothing');
  let h=text(c.twMoneyHtml());assert.doesNotMatch(h,/pay for the launch ads \$500 Done/i);assert.match(h,/pay the editor for launch cuts \$400 Reads as money out Done Tue, Aug 3/i);
  c.twLogTask(editor.id);h=text(c.twMoneyHtml());
  assert.equal(c.twMoneyTotal(c.twWeek(0,false)),900);assert.doesNotMatch(h,/MONEY TASKS YOU MARKED DONE/,'card gone once all are logged');
  // deleting the entry brings the task back to the card
  c.twDelMoney(c.twWeek(0,false).money[0].id);assert.match(text(c.twMoneyHtml()),/MONEY TASKS YOU MARKED DONE/);
});

test('V480c a task done last week shows on last week and carries to this one',()=>{
  const {c,ads}=launch();c.hubDone(ads.id);go(c,'2027-08-10');
  c.twOffset=0;assert.match(text(c.twMoneyHtml()),/launch ads/);
  c.twOffset=-1;assert.match(text(c.twMoneyHtml()),/pay for the launch ads \$500 Reads as money out Done Tue, Aug 3/i);
  c.twLogTask(ads.id);assert.equal(c.twWeek(-1,false).money[0].opDate,'2027-08-03');assert.equal(c.twWeek(0,false).money.length,0);
});

test('V481 nights C1: the money card carries the month total, counted by the day of each entry',()=>{
  const {c,ads,editor}=launch();c.hubDone(ads.id);c.hubDone(editor.id);c.twOffset=0;c.twLogTask(ads.id);c.twLogTask(editor.id);
  go(c,'2027-08-11');c.el('tw-amt').value='220';c.el('tw-note').value='launch sales';c.twOffset=0;c.twAddMoney();
  assert.match(text(c.twMoneyHtml()),/Aug 2027 total: \$1,120/);
  // an entry on Jul 31 (same app, earlier week) is July, not August
  c.twWeek(-2,true).money.push({id:'jul',amt:75,opDate:'2027-07-31',ts:'2027-08-01T05:00:00.000Z'});// logged after midnight, still his Jul 31
  assert.equal(c.twMonthTotal('2027-08'),1120);assert.equal(c.twMonthTotal('2027-07'),75);
  c.twOffset=-2;assert.match(text(c.twMoneyHtml()),/Jul 2027 total: \$75/);
});
