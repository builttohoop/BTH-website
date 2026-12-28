// Trial loop 76: Round 35 heavy C9, timed BTH adds on booked days off (fixed by 3a6a406; these lock it in). Real page script, fake clock.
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
const go=(c,day)=>{c.clock(day+'T21:00:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;};
function setup(){
  const c=app(hub([]),'2026-12-19T21:00:00-05:00');
  c.setOffRange('2026-12-24','2026-12-26');go(c,'2026-12-20');
  c.hubSyncKey=()=> 'test-key';c.hubPush=()=>Promise.resolve(true);c.calls=[];
  c.hubApi=async(method,path,body)=>{c.calls.push({method,path,body});return {status:200,data:{ok:false,reason:'no_block',date:body.date,at:body.date+'T16:00:00-05:00'}};};
  return c;
}
const add=(c,line)=>{c.el('qa-input').value=line;return c.quickAdd();};

// Round 36 (quick C1/C2): finished money stays visible until the owner answers.
const moneyTask=(id,title,doneAt)=>({id,title,doneAt,status:'done',importance:'money',addedAt:'2027-03-01T16:00:00-05:00'});
function moneyApp(tasks){return app(hub(tasks),'2027-04-30T16:00:00-04:00');}
const camp=()=>moneyTask('camp','pay camp gym rental $200 Mar 19','2027-03-19T16:00:00-04:00');
const editor=()=>moneyTask('editor','pay the editor invoice $80','2027-03-22T16:00:00-04:00');
const ids=rows=>Array.from(rows,r=>r.t.id);

test('V530 current week carries all unanswered done money oldest first',()=>{
  const c=moneyApp([editor(),moneyTask('now','Collect $150 for the clinic','2027-04-29T16:00:00-04:00'),camp(),moneyTask('future','Collect $20','2027-05-04T16:00:00-04:00')]);
  assert.deepEqual(ids(c.twListMoney(0)),['camp','editor','now']);
  assert.match(text(c.twListMoneyHtml()),/Done Fri, Mar 19/);
  assert.match(text(c.twListMoneyHtml()),/CAME IN counts in the week it was done/);
  assert.doesNotMatch(text(c.twListMoneyHtml()),/adds one to this week/);
});
test('V531 past week only shows its own unanswered rows',()=>{
  const c=moneyApp([editor(),camp()]);c.twOffset=-6;
  assert.equal(c.twWeekKey(-6),'2027-03-15');assert.deepEqual(ids(c.twListMoney(-6)),['camp']);
  c.twOffset=-5;assert.deepEqual(ids(c.twListMoney(-5)),['editor']);
  assert.equal(c.twMoneyWaitingHtml(),'');
});
test('V532 carried CAME IN lands in done week and done month once',()=>{
  const c=moneyApp([camp()]);c.twLogTask('camp');
  const w=c.TW.weeks['2027-03-15'];assert.equal(w.money.length,1);
  assert.deepEqual(plain(w.money[0]),{id:w.money[0].id,amt:200,note:camp().title,ts:camp().doneAt,opDate:'2027-03-19',taskId:'camp'});
  assert.equal(c.twMoneyTotal(w),200);assert.equal(c.twMoneyTotal(c.twWeek(0,false)),0);
  assert.equal(c.twMonthTotal('2027-03'),200);assert.equal(c.twMonthTotal('2027-04'),0);
  assert.equal(c.lastToast,'Logged $200.00 · week of Mar 15');
  c.twLogTask('camp');assert.equal(w.money.length,1);assert.deepEqual(ids(c.twListMoney(0)),[]);
});
test('V533 WENT OUT adds nothing and hides everywhere after a full state reload',()=>{
  const c=moneyApp([camp(),editor()]);c.twTaskWentOut('camp');c.twTaskWentOut('camp');c.twLogTask('camp');
  assert.equal(c.twMonthTotal('2027-03'),0);assert.equal(c.twMoneyTotal(c.twWeek(0,false)),0);
  assert.deepEqual(ids(c.twListMoney(0)),['editor']);assert.deepEqual(ids(c.twListMoney(-6)),[]);
  const saved=JSON.parse(c.localStorage.getItem(c.TYWEEK_KEY));assert.equal(saved.moneyOut.camp.opDate,'2027-03-19');
  const seed={};for(let i=0;i<c.localStorage.length;i++){const k=c.localStorage.key(i);seed[k]=JSON.parse(c.localStorage.getItem(k));}
  const re=app(seed,'2027-04-30T16:00:00-04:00');assert.deepEqual(ids(re.twListMoney(0)),['editor']);assert.deepEqual(ids(re.twListMoney(-6)),[]);
  assert.equal(re.twMonthTotal('2027-03'),0);assert.equal(re.twMoneyTotal(re.twWeek(-6,false)),0);
});
test('V534 money-out titles and optional day prefixes only match outgoing starts',()=>{
  const c=moneyApp([]);
  for(const title of ['pay camp gym rental $200','paying the editor $80','buy equipment $10','order jerseys $40','renew software $50','refund a client $25','Fri: pay the editor $80','today pay the editor $80','today: buy cones $20','Monday: renew hosting $10'])assert.equal(c.moneyTaskOut({title}),true,title);
  for(const title of ['Get paid $500 by the camp','Client pays invoice $300','Collect $150 for the clinic','Fri: Get paid $500 by the camp','today Collect $150','payment $80','buyer sends $40','Call to pay invoice $80'])assert.equal(c.moneyTaskOut({title}),false,title);
});
test('V535 every row offers both accessible answers with the expected primary first',()=>{
  const c=moneyApp([editor(),moneyTask('income','Collect $150 for the clinic','2027-04-29T16:00:00-04:00')]);
  const h=c.twListMoneyHtml(),rows=h.split('class="tw-row tw-money-task"').slice(1);
  assert.match(rows[0],/Reads as money out/);assert.match(rows[0],/class="btn-primary"[^>]*>WENT OUT<\/button>.*>CAME IN<\/button>/);
  assert.doesNotMatch(rows[1],/Reads as money out/);assert.match(rows[1],/class="btn-primary"[^>]*>CAME IN<\/button>.*>WENT OUT<\/button>/);
  for(const label of ['Went out $80.00 for pay the editor invoice $80','Came in $80.00 for pay the editor invoice $80','Came in $150.00 for Collect $150 for the clinic','Went out $150.00 for Collect $150 for the clinic'])assert.ok(h.includes('aria-label="'+label+'"'),label);
});
test('V536 MARK DONE gives money-out wording, or not-counted-yet wording for money coming in',()=>{
  const c=moneyApp([Object.assign(editor(),{status:'open'}),moneyTask('income','Get paid $500 by the camp','')]);
  c.hubDone('editor');assert.equal(c.lastToast,'BTH task done · $80.00 reads as money out · answer on This Week → MONEY');
  c.hubDone('income');assert.equal(c.lastToast,'BTH task done · $500.00 not counted yet · answer on This Week → MONEY');
  assert.equal(c.twMoneyTotal(c.twWeek(0,false)),0);
});
test('V537 total card shows waiting count and amount until old rows are answered',()=>{
  const c=moneyApp([camp(),editor()]);let h=c.twMoneyHtml();
  assert.match(h,/<div class="tw-big">\$0<\/div>/);assert.match(h,/2 finished money tasks not answered yet \(\$280\)/);
  assert.ok(h.indexOf('tw-money-waiting')<h.indexOf('tw-list-money'));
  c.twTaskWentOut('editor');assert.match(c.twMoneyHtml(),/1 finished money task not answered yet \(\$200\)/);
  c.twLogTask('camp');assert.doesNotMatch(c.twMoneyHtml(),/not answered yet|tw-list-money/);
});
test('V538 no waiting leaves the existing empty page and total text unchanged',()=>{
  const c=moneyApp([]);assert.equal(c.twMoneyWaitingHtml(),'');assert.equal(c.twListMoneyHtml(),'');
  assert.match(text(c.twMoneyHtml()),/Apr 2027 total: \$0/);assert.match(text(c.twMoneyHtml()),/Nothing logged yet\./);
  assert.doesNotMatch(c.twMoneyHtml(),/tw-money-waiting|not answered yet/);
  const sameWeek=moneyApp([moneyTask('new','Collect $40','2027-04-29T16:00:00-04:00')]);assert.equal(sameWeek.twMoneyWaitingHtml(),'');
});
test('V539 personal money, invalid amounts, reopened and already logged tasks stay out',()=>{
  const personal=moneyTask('personal','pay electric bill $60','2027-03-19T16:00:00-04:00');
  const c=moneyApp([personal,Object.assign(camp(),{status:'open'}),moneyTask('zero','Collect $0','2027-03-19T16:00:00-04:00'),moneyTask('invalid','Collect $80','bad'),editor()]);
  assert.equal(c.ckPersonal(personal),true);assert.deepEqual(ids(c.twListMoney(0)),['editor']);
  c.twLogTask('personal');c.twTaskWentOut('personal');assert.equal(c.TW.moneyOut,undefined);
  c.twLogTask('editor');assert.deepEqual(ids(c.twListMoney(0)),[]);
});
test('V540 WENT OUT shows in the week it was done, not counted, and UNDO puts the row back',()=>{
  const c=moneyApp([camp(),editor()]);c.twTaskWentOut('camp');
  assert.equal(c.lastToast,'Marked $200.00 as money out · not counted');
  c.twOffset=-6;let h=c.twMoneyHtml();
  assert.match(text(h),/pay camp gym rental \$200 Mar 19 Went out · not counted · .*Mar 19.* \$200\.00 UNDO/);
  assert.ok(h.includes('aria-label="Undo went out for pay camp gym rental $200 Mar 19"'));
  assert.doesNotMatch(text(h),/Nothing logged yet/);assert.match(h,/<div class="tw-big">\$0<\/div>/);
  c.twOffset=0;assert.doesNotMatch(text(c.twMoneyHtml()),/Went out · not counted/,'only on the week it was done');
  c.twUndoWentOut('camp');assert.equal(c.lastToast,'Back on the list · not answered');
  assert.deepEqual(ids(c.twListMoney(0)),['camp','editor']);
  assert.equal(JSON.parse(c.localStorage.getItem(c.TYWEEK_KEY)).moneyOut.camp,undefined);
  c.twUndoWentOut('camp');c.twUndoWentOut('nope');assert.deepEqual(ids(c.twListMoney(0)),['camp','editor']);
  c.twOffset=-6;assert.match(text(c.twMoneyHtml()),/Nothing logged yet/);
});
test('V541 a long backlog shows six old rows at a time and always this week\'s',()=>{
  const old=[1,2,3,4,5,6,7,8,9].map(n=>moneyTask('o'+n,'Collect $'+(n*10)+' for clinic '+n,'2027-03-0'+n+'T16:00:00-05:00'));
  const c=moneyApp([...old,moneyTask('now','Collect $150 for the camp','2027-04-29T16:00:00-04:00')]);
  let h=c.twListMoneyHtml(),t=text(h);
  assert.equal(h.split('class="tw-row tw-money-task"').length-1,7,'six old rows and this week\'s one');
  for(const n of [1,2,3,4,5,6])assert.match(t,new RegExp('for clinic '+n+' '));
  for(const n of [7,8,9])assert.doesNotMatch(t,new RegExp('for clinic '+n+' '));
  assert.match(t,/3 more from earlier weeks show here as you answer these\./);assert.match(t,/Collect \$150 for the camp/);
  assert.ok(h.indexOf('tw-money-more')<h.indexOf('for the camp'),'this week\'s row comes after the note');
  assert.match(c.twMoneyHtml(),/10 finished money tasks not answered yet \(\$600\)/,'the count is all of them');
  c.twLogTask('o1');t=text(c.twListMoneyHtml());assert.match(t,/for clinic 7 /);assert.match(t,/2 more from earlier weeks/);
  const few=moneyApp(old.slice(0,6));assert.doesNotMatch(few.twListMoneyHtml(),/tw-money-more/);
  const past=moneyApp(old);past.twOffset=-8;const ph=past.twListMoneyHtml();
  assert.equal(ph.split('class="tw-row tw-money-task"').length-1,7,'a past week page shows all seven of its own');
  assert.doesNotMatch(ph,/tw-money-more/,'a past week page is never capped');
});
