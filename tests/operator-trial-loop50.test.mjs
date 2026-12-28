// Trial loop 39: fixes from the second Codex review (lane AC) of the offline remove. Real page script, fake clock.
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



const AK_LOG={habitsV:2,habits:{bthBlock:true},gym:true,posted:true,reading:true};
function akLog(c,k){const day=c.ensureOperatorDay(k);day.submitted=true;c.setLog(day.id,plain(AK_LOG));}
function akHold(keys){
 const c=app({},'2026-10-01T21:00:00-04:00');akLog(c,'2026-10-01');
 c.clock('2026-10-23T21:00:00-04:00');c.autoRollover();
 for(let d=2;d<=23;d++){const k='2026-10-'+String(d).padStart(2,'0');if(!keys.includes(k))akLog(c,k);}
 c.save('bth_gap_asked',Object.fromEntries(keys.map(k=>[k,'2026-10-23'])));return c;
}

test('V360 banner counts every pending day without the NOT LOGGED card (round 29 breaks C1)',()=>{
 for(const [keys] of [[['2026-10-16','2026-10-21'],2],[['2026-10-06','2026-10-15','2026-10-16','2026-10-21'],2],[['2026-10-06','2026-10-15'],0],[['2026-10-21'],1]]){
  const c=akHold(keys);assert.equal(c.welcomeBackHtml(),'');assert.equal(c.catchUpMin(),'2026-10-16');assert.equal(Object.keys(c.gapPending()).length,keys.length);
  assert.equal(c.unansweredCounts().total,keys.length);assert.equal(c.unansweredCounts().held,keys.length);
  const n=keys.length;assert.equal(text(c.gapBannerHtml()),n+' day'+(n===1?'':'s')+' not answered ↓');
  if(keys.every(k=>k<c.catchUpMin()))assert.match(text(c.todayHoldHtml()),/not answered/,'older days remain in the hold line');
 }
});

test('V361 days-off notice stands alone and the banner never records a seen lapse',()=>{
 for(const keys of [[],['2026-10-16','2026-10-21']]){
  const c=akHold(keys);c.setLog('2026-10-05',plain({off:true,offAuto:true}));c.save('bth_gap_lapsed',['2026-10-05']);
  const shown=c.lapseShown;c.lapseShown=()=>{throw Error('banner must not call lapseShown');};
  assert.equal(text(c.gapBannerHtml()),keys.length?'2 days not answered ↓':'');c.lapseShown=shown;
  assert.match(c.lapseHtml(),/COUNTED AS DAYS OFF/);const h=c.originalToday(),b=h.match(/<button[^>]*id="gap-jump"[^>]*>[\s\S]*?<\/button>/);
  assert.match(h,/id="gap-lapsed"/);assert.equal(b?text(b[0]):'',keys.length?'2 days not answered ↓':'');
  if(b){assert.match(b[0],/class="ck-inline"/);assert.match(b[0],/onclick="gapJump\(\)"/);assert.doesNotMatch(text(b[0]),/count as days off|still to answer|in total|day off\?/);}
 }
});

test('V362 a 15-day absence uses the card count and keeps the continuous sentence',()=>{
 const c=app({},'2026-10-07T21:00:00-04:00');akLog(c,'2026-10-07');c.clock('2026-10-23T21:00:00-04:00');c.autoRollover();
 assert.equal(c.awayGap().length,15);assert.match(text(c.welcomeBackHtml()),/15 days not logged since Thursday, Oct 8\./);
 assert.equal(text(c.gapBannerHtml()),'15 days not answered ↓');assert.match(c.welcomeBackHtml(),/Only the last 7 days can still be logged\./);
});

test('V363 scattered pending days use an inclusive calendar span and agree with the banner',()=>{
 const c=app({},'2026-10-05T21:00:00-04:00');akLog(c,'2026-10-05');c.clock('2026-10-23T21:00:00-04:00');c.autoRollover();akLog(c,'2026-10-14');
 const asked={};for(let d=6;d<=13;d++)asked['2026-10-'+String(d).padStart(2,'0')]='2026-10-23';c.save('bth_gap_asked',asked);
 assert.equal(Object.keys(c.gapPending()).length,16);const h=c.welcomeBackHtml();assert.match(text(h),/16 of the last 17 days not logged\. Were they days off\? Days off skip grades and streaks\. Only the last 7 days can still be logged\./);assert.doesNotMatch(text(h),/since/);
 assert.equal(text(c.gapBannerHtml()),'16 days not answered ↓');assert.match(h,/YES, ALL 16 DAYS OFF/);assert.match(h,/ONLY THE 8 DAYS AWAY/);
 // A run crossing the fall DST change still spans exactly five calendar days.
 const d=app({},'2026-10-29T21:00:00-04:00');akLog(d,'2026-10-29');d.clock('2026-11-04T21:00:00-05:00');d.autoRollover();assert.match(text(d.welcomeBackHtml()),/5 days not logged since Friday, Oct 30\./);
});
