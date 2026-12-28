// Trial loop 67: off days pause Gym make-up deadlines and resets name their cause.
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
  return Object.assign(c,{clock:s=>now=+new Date(s)});
}
const text=h=>String(h).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
const go=(c,day)=>{c.clock(day+'T21:00:00-05:00');c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;};


const NIGHT={bth_cockpit_migrated_v1:true,bth_schedule_mine:true,bth_opday_cutoff:'09:00',bth_schedule:[{id:'wake',label:'Wake up',time:'15:00'},{id:'gym',label:'Gym',time:'20:00',days:[6,0]},{id:'sleep',label:'Lights out',time:'07:00'}]};
function weekend(){
  const c=app(NIGHT,'2027-05-22T21:00:00-04:00');
  for(let d=new c.Date('2027-05-22T12:00:00');c.dateKey(d)<='2027-06-25';d.setDate(d.getDate()+1)){
    const k=c.dateKey(d),day=c.ensureOperatorDay(k);day.submitted=true;
    c.setLog(day.id,{habitsV:2,habits:{bthBlock:true},reading:true,gym:[6,0].includes(d.getDay())&&k<'2027-06-20'});
  }
  go(c,'2027-06-30');assert.equal(c.gymStreak(),9);assert.equal(c.gymDueText(),' · Gym holds if you train by Sat');
  for(const k of ['2027-06-30','2027-07-01','2027-07-02']){go(c,k);c.toggleHabit('bthBlock');}return c;
}

const OFF=['2027-07-03','2027-07-04','2027-07-05'];
const originalToday=c=>{vm.runInContext('('+source.match(/function renderToday\(\)\{[\s\S]*?\n\}/)[0]+')()',c);return c.document.getElementById('tab-today').innerHTML;};
test('V455 off Sat-Mon pauses a night routine Gym deadline; training Tue keeps the nine-session streak',()=>{
  const c=weekend();assert.equal(c.setOffDays(OFF,true),3);
  go(c,'2027-07-04');
  assert.equal(c.getLog(c.activeLogKey).off,true);assert.equal(c.gymStreak(),9);
  assert.equal(c.gapGymWeekDue('2027-06-26'),'2027-07-06');
  assert.equal(c.gymDueText(),' · Gym holds if you train by Tue');
  assert.equal(c.gapGymDueLabel('2027-06-26'),'by Tue, Jul 6');
  assert.equal(c.gymCutHtml(),'');
  let h=text(originalToday(c));assert.match(h,/DAY OFF No grade today and no streak lost/);assert.match(h,/Gym 9.*Gym holds if you train by Tue/);
  // 02:00 Monday still belongs to the off Sunday in this night routine.
  c.clock('2027-07-05T02:00:00-04:00');c.autoRollover();assert.equal(c.todayKey(),'2027-07-04');assert.equal(c.gymStreak(),9);
  go(c,'2027-07-06');assert.equal(c.gymStreak(),9);assert.equal(c.gymDueText(),' · Gym holds if you train today');
  c.toggleHabit('training');assert.equal(c.gymStreak(),10,'nine earlier sessions plus Tuesday');
  assert.equal(c.gapGymWeek('2027-06-26'),true);assert.equal(c.gapGymWeek('2027-06-27'),true);
  assert.equal(c.gymDueText(),'');assert.equal(c.gymCutHtml(),'');
  go(c,'2027-07-07');assert.equal(c.gymStreak(),10);assert.equal(c.gymCutHtml(),'');
});

test('V455b an expired moved deadline names Jun 26 on the next visit, including an off day and partial refresh',()=>{
  const c=weekend();c.setOffDays([...OFF,'2027-07-07'],true);
  go(c,'2027-07-06');c.toggleHabit('bthBlock');assert.equal(c.gymStreak(),9);
  assert.equal(c.gymCutHtml(),'');originalToday(c);
  const get=c.document.getElementById;let cut=null;
  c.document.getElementById=id=>id==='gym-cut'?cut:get(id);
  get('today-streaks').insertAdjacentHTML=(where,html)=>{assert.equal(where,'afterend');cut={outerHTML:html};};
  // No visit until the Wednesday that was marked off beforehand. June 26 expired Tuesday;
  // Wednesday is outside its window, so it cannot extend that already elapsed deadline.
  go(c,'2027-07-07');assert.equal(c.getLog(c.activeLogKey).off,true);assert.equal(c.gymStreak(),0);
  assert.match(text(c.gymCutHtml()),/Gym restarted after Sat, Jun 26:/);
  assert.deepEqual([...c.gymCutKeys()],['2027-06-26']);
  c.refreshTodayStreaks();assert.match(c.document.getElementById('today-streaks').textContent,/Gym 0/);
  assert.match(text(cut.outerHTML),/Gym restarted after Sat, Jun 26:/,'partial streak refresh also shows the explanation');
  const h=text(originalToday(c));assert.match(h,/DAY OFF No grade today and no streak lost/);assert.match(h,/Gym 0/);assert.match(h,/Gym restarted after Sat, Jun 26:/);
  go(c,'2027-07-09');assert.equal(c.gymStreak(),0);assert.match(text(c.gymCutHtml()),/Sat, Jun 26/);
  c.gymBackfill(c.gymCutKeys().join(','));c.refreshTodayStreaks();assert.equal(cut.outerHTML,'','answering removes the refreshed explanation');
});

test('V455c no marked off days retains Saturday deadline and reset after Saturday',()=>{
  const c=weekend();assert.equal(c.gapGymWeekDue('2027-06-26'),'2027-07-03');
  go(c,'2027-07-03');assert.equal(c.gymStreak(),9);assert.equal(c.gymDueText(),' · Gym holds if you train today');
  c.toggleHabit('bthBlock');go(c,'2027-07-04');assert.equal(c.gymStreak(),0);
  assert.match(text(c.gymCutHtml()),/Gym restarted after Sat, Jun 26:/);
});

test('V455d off days inside the window and on its extended edge all pause it, beyond the old seven-day search',()=>{
  const c=weekend();c.setOffDays(OFF,true);c.setOffDays(['2027-07-06'],true);
  assert.equal(c.gapGymWeekDue('2027-06-26'),'2027-07-07');
  go(c,'2027-07-06');assert.equal(c.gymStreak(),9);assert.equal(c.gymDueText(),' · Gym holds if you train by Wed');
  // A longer marked vacation must still have a visible deadline, even more than seven days after the blank.
  const long=weekend();const days=[];for(let d=new long.Date('2027-07-03T12:00:00');long.dateKey(d)<='2027-07-20';d.setDate(d.getDate()+1))days.push(long.dateKey(d));
  long.setOffDays(days,true);go(long,'2027-07-19');
  assert.equal(long.gymStreak(),9);assert.equal(long.gymDueText(),' · Gym holds if you train by Wed');
  assert.equal(long.gapGymWeekDue('2027-06-26'),'2027-07-21');
  go(long,'2027-07-21');long.toggleHabit('training');assert.equal(long.gymStreak(),10);assert.equal(long.gymCutHtml(),'');
});

test('V455e the Gym deadline line never names a day already gone',()=>{
  // Sun Jun 27 opened with no session: its two-day hold ran out Tue Jun 29. Sat Jun 26, left blank, still holds to Sat.
  const c=weekend();const day=c.ensureOperatorDay('2027-06-27');day.submitted=true;c.setLog(day.id,{habitsV:2,habits:{bthBlock:true},reading:true});
  go(c,'2027-07-01');assert.equal(c.gymDueText(),' · Gym holds if you train by Sat','a lapsed two-day hold is not offered as the deadline');
});
