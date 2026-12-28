// Trial loop 87: round 38 nights C1 — a long gap must not temporarily erase the BTH run.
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




// Compact reconstruction: the end-of-year dump has already discarded the old ask dates.
// 38 work days through Jun 7, then Jun 27 and Jul 4; 18 asks with the logged Jul 11 deadline.
function nights(){
const seed={bth_cockpit_migrated_v1:true,bth_opday_cutoff:'08:30',bth_gap_asked:{},bth_gap_opens:['2027-06-27','2027-07-04']};
const days={},order=[];
for(let d=new Date('2027-05-01T12:00:00');d<=new Date('2027-07-04T12:00:00');d.setDate(d.getDate()+1)){
 const k=d.toISOString().slice(0,10),work=k<='2027-06-07'||k==='2027-06-27'||k==='2027-07-04';
 if(work){const id='op-'+k;days[id]={id,labelDate:k,submitted:k!=='2027-07-04',log:{habitsV:2,habits:{bthBlock:true},bthHrs:'4'}};order.push(id);}
 else{seed['bth_d_'+k]={stub:true,gymDay:false,...(k<'2027-06-15'?{off:true,offAuto:true}:{})};if(k>='2027-06-15')seed.bth_gap_asked[k]=k<'2027-06-27'?'2027-06-27':'2027-07-04';}
}
seed.bth_operator_state_v3={version:3,days,order,activeDayId:'op-2027-07-04',reminders:{fired:{}}};

  const c=app(seed,'2027-07-05T03:30:00-04:00');c.activeLogKey=c.OPERATOR_STATE.activeDayId;return c;
}
const show=c=>{c.welcomeBackHtml();c.todayHoldHtml();return c.todayStreakText(c.updateBests());};
const jump=(c,at)=>{c.clock(at);c.autoRollover();c.activeLogKey=c.OPERATOR_STATE.activeDayId;return show(c);};
const plan=c=>c.save('bth_hub_tasks_v1',{version:1,schema:2,tasks:[{id:'plan',title:'Plan the carousel $85',status:'open',source:'app',addedAt:'2027-07-27T22:33:02.902Z',fieldsAt:{}}]});

test('V618 a list-only day in a long gap cannot break BTH temporarily then restore the old run',()=>{
  const c=nights(),reads=[];
  const check=(n,line)=>{reads.push(c.bthStreak());assert.equal(c.bthStreak(),n);assert.match(line,new RegExp('Streaks · BTH '+n+' ·'));};
  check(40,show(c));
  assert.match(show(c),/18 unanswered days still holding streaks .*after Sunday, Jul 11/);
  // Replay the dump's task addition without opening/logging an operator day.
  plan(c);
  check(40,jump(c,'2027-07-31T18:20:00-04:00'));
  assert.equal(c.gapPlanDay('2027-07-27'),false,'the earlier list-only ruling still applies');
  assert.equal(c.gapPending()['2027-07-27'],undefined,'list-only days are not newly asked about');
  assert.equal(Object.keys(c.gapPending()).length,6);
  assert.equal(c.streakFirm(()=>c.bthStreak()),0,'MISSED preview can still break the run');
  assert.equal(c.getLog('2027-06-15').offAuto,true,'the promised Jul 11 lapse happened on return');
  assert.equal(c.getLog('2027-06-28').offAuto,true,'the later Jul 18 deadline also passed');
  assert.equal(c.dayState('2027-07-27'),'bth-unanswered');
  c.clock('2027-08-01T01:20:00-04:00');c.bthAnswer('2027-07-31','yes');
  check(41,jump(c,'2027-08-01T18:20:00-04:00'));
  const review=text(c.renderWeekReview());
  assert.match(review,/STREAKS 41 BTH best 40/);
  assert.match(review,/Mon Not answered yet Tue Not answered · BTH streak kept Wed Not answered yet Thu Not answered yet Fri Not answered yet Sat/);
  assert.doesNotMatch(review,/Tue Missed/);
  c.clock('2027-08-02T03:30:00-04:00');c.bthAnswer('2027-08-01','yes');
  check(42,jump(c,'2027-08-17T18:20:00-04:00'));
  assert.deepEqual(reads,[40,40,41,42]);
  assert.equal(c.getLog('2027-07-26').offAuto,true,'unanswered gap days lapsed after Aug 14');
  c.reviewOffset=-3;
  const oldReview=text(c.renderWeekReview());
  assert.match(oldReview,/Mon Not answered · day off, streak kept Tue Not answered · BTH streak kept Wed Not answered · day off, streak kept/);

  // Explicit MISSED and explicit NO must remain breaks after the day ages out.
  for(const answer of ['missed','no','zero','off']){
    const x=nights();show(x);plan(x);jump(x,'2027-07-31T18:20:00-04:00');
    if(answer==='missed')x.dismissGap('2027-07-27');
    else if(answer==='zero')x.setLog('2027-07-27',{habitsV:2,bthHrs:'0'});
    else x.bthAnswer('2027-07-27',answer);
    assert.equal(x.bthStreak(),answer==='off'?40:0,answer+' on return');
    x.bthAnswer('2027-07-31','yes');jump(x,'2027-08-01T18:20:00-04:00');
    x.bthAnswer('2027-08-01','yes');jump(x,'2027-08-17T18:20:00-04:00');
    assert.equal(x.bthStreak(),answer==='off'?42:2,answer+' stays settled past catch-up');
    if(answer==='missed')assert.equal(x.dayState('2027-07-27'),'missed');
  }
});
