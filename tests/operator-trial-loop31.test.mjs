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

test('V222 R1 routine reminders say how late from exactly two minutes, in banners and notifications',()=>{
  for(const [label,minute,expected] of [['Work',13,'Work — started 13 min ago.'],['Work',1,'Work — starts now.'],['Work',2,'Work — started 2 min ago.'],['Gym',4,'Gym — started 4 min ago.'],['Gym',0,'Gym — time to move.'],['Read',4,'Read — started 4 min ago.'],['Wake up',4,'Wake up — started 4 min ago.'],['Bedtime',4,'Bedtime — started 4 min ago.']]){
    const c=app({bth_schedule:[{id:'routine',label,time:'08:00'}]},'2026-11-16T08:00:00-05:00');
    c.clock('2026-11-16T08:'+String(minute).padStart(2,'0')+':00-05:00');c.autoRollover();c.notify=()=>false;c.reminderTick();assert.equal(c.lastToast,expected);
    let body;c.notify=(_title,msg)=>{body=msg;return true;};c.reminderTick();assert.equal(body,expected);
  }
  const half=app({bth_schedule:[{id:'routine',label:'Work',time:'08:00'}]},'2026-11-16T08:00:00-05:00');half.clock('2026-11-16T08:04:30-05:00');half.autoRollover();half.notify=()=>false;half.reminderTick();assert.equal(half.lastToast,'Work — started 4 min ago.','minutes are rounded down');
  for(const minute of [1,2,13]){
    const c=app(hub([{id:'call',title:'Call editor',status:'open',when:{start:'2026-11-16T08:00:00-05:00',end:'2026-11-16T08:30:00-05:00'}}]),'2026-11-16T08:00:00-05:00');
    c.clock('2026-11-16T08:'+String(minute).padStart(2,'0')+':00-05:00');c.autoRollover();c.notify=()=>false;c.reminderTick();assert.equal(c.lastToast,minute>=2?'Call editor — started '+minute+' min ago.':'Call editor — starts now.');
  }
});

test('V223 R2 VIEW YESTERDAY opens yesterday at the top',()=>{
  const c=app(),today=c.OPERATOR_STATE.activeDayId,d=c.operatorDate(today);d.setDate(d.getDate()-1);
  const page=c.originalToday(),handler=page.match(/onclick="([^"]+)"[^>]*>View Yesterday<\/span>/)[1];
  c.el('tab-today').scrollTop=1685;vm.runInContext(handler,c);
  assert.equal(c.el('tab-today').scrollTop,0);assert.equal(c.activeLogKey,c.dateKey(d));assert.notEqual(c.activeLogKey,today);
});

test('V224 R3 CSV and Claude handoff export saved workouts and empty workout collections',()=>{
  const c=app();c.renderTrain=()=>{};
  for(const [id,value] of Object.entries({'creator-name':'Hotel legs','creator-type':'lower','ex-name':'Split squat','ex-sets':'3','ex-reps':'8','ex-rest':'90 sec'}))c.el(id).value=value;
  c.saveCreatorWorkout();const workout=plain(c.load('bth_custom_workouts'))[0];assert.equal(workout.name,'Hotel legs');assert.equal(workout.exercises[0].name,'Split squat');
  const files={};c.downloadFile=(name,body)=>{files[name]=body;};
  const headers=['operator_day_id,label_date,created_at,submitted_at,sleep,energy,water,protein,carbs,fat,calories,gym,reading,working,posted,filmed,edited,engaged,planned,recovery,off,bth_hours,bth_work_done','ty_week_of,day,type,item,time,done,target,unit','money_week_of,logged_at,amount,note,weekly_goal','task_id,title,status,importance,day,starts,ends,added_at,done_at,personal','workout,exercise,sets,reps'];
  const check=()=>{c.exportCSV();c.downloadClaudeHandoff();const csv=files['bth-operator-export.csv'];let last=-1;for(const header of headers){const at=csv.indexOf(header);assert.ok(at>last,header+' retains section order');if(last>=0)assert.equal(csv[at-1],'\n');last=at;}assert.match(csv,/\n\nworkout,exercise,sets,reps(?:\n|$)/);return {csv,packet:JSON.parse(files['bth-operator-claude-handoff.json'])};};
  let out=check();assert.match(out.csv,/\nHotel legs,Split squat,3,8(?:\n|$)/);assert.deepEqual(out.packet.custom_workouts,[workout]);
  c.save('bth_custom_workouts',[workout,{name:'Empty workout',exercises:[]},{name:'Rest, day',exercises:[]},{name:'Hotel, "travel"',exercises:[{name:'Squat, paused',sets:'3',reps:'8'}]}]);
  out=check();assert.match(out.csv,/\nEmpty workout,,,(?:\n|$)/);assert.match(out.csv,/\n"Rest, day",,,(?:\n|$)/);assert.match(out.csv,/\n"Hotel, ""travel""","Squat, paused",3,8(?:\n|$)/);
  c.save('bth_custom_workouts',[]);out=check();assert.ok(out.csv.endsWith('\n\nworkout,exercise,sets,reps'));assert.deepEqual(out.packet.custom_workouts,[]);
  for(const key of ['source','exportedAt','activeDayId','labelDate','log','tasks','runningList','notes','tyWeek'])assert.ok(key in out.packet,key+' retained');
});

test('V225 R4 a timed task becomes LATE after its start the same operator night',()=>{
  const c=app(hub([]),'2026-12-05T23:30:00-05:00'),today=c.OPERATOR_STATE.activeDayId;
  c.el('qa-input').value='call the printer at 11:40pm';const task=c.quickAdd();assert.ok(task.when.start);assert.equal(c.timeLabelIso(task.when.start),'11:40 PM');
  c.el('qa-input').value='write the printer notes';const untimed=c.quickAdd();assert.ok(!untimed.when.start);
  c.clock('2026-12-05T23:35:00-05:00');c.autoRollover();assert.equal(c.OPERATOR_STATE.activeDayId,today);assert.doesNotMatch(c.rankTagsHtml(task),/>LATE</);assert.equal(c.ckTimedLate(task,c.Date.now()),false);
  c.clock('2026-12-05T23:50:00-05:00');c.autoRollover();assert.equal(c.OPERATOR_STATE.activeDayId,today);assert.equal(c.ckTimedLate(task,c.Date.now()),true);assert.match(c.rankTagsHtml(task),/>LATE</);assert.doesNotMatch(c.rankTagsHtml(untimed),/>LATE</);assert.match(c.originalToday(),/>LATE</);
});
