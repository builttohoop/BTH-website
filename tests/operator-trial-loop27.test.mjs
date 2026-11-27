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

function waiting(n=2){const c=app({},'2026-11-12T21:00:00-05:00');for(let d=1;d<=12;d++)c.setLog('2026-11-'+String(d).padStart(2,'0'),{...FULL});go(c,'2026-11-'+String(13+n).padStart(2,'0'));return c;}
test('V204 N1 MISSED confirms once, cancellation preserves days and streaks, saved toast matches screen',()=>{
 const c=waiting(),before=plain(c.gapPending()),streaks=plain(c.streaksNow()),firm=plain(c.streakFirm(c.streaksNow));let ask='';c.confirm=s=>{ask=s;return false;};
 assert.equal(c.holdMissed(),false);assert.deepEqual(plain(c.gapPending()),before);assert.deepEqual(plain(c.streaksNow()),streaks);assert.equal(c.toasts,undefined);
 const n=Object.keys(before).length;assert.equal(ask,`Count ${n} days as missed? Streaks become BTH ${firm.bth} · Gym ${firm.gym} · Read ${firm.read}.`);
 const card=c.welcomeBackHtml();assert.match(card,/onclick="gapMissed\(/);assert.doesNotMatch(card,/onclick="dismissGap\(/);
 c.confirm=()=>true;assert.equal(c.holdMissed(),true);assert.deepEqual(plain(c.gapPending()),{});const after=c.streaksNow();assert.equal(c.lastToast,`${n} days counted as missed. BTH ${after.bth} · Gym ${after.gym} · Read ${after.read}.`);assert.match(text(c.originalToday()),new RegExp('BTH '+after.bth));
 const one=waiting(1);one.confirm=s=>{ask=s;return true;};one.holdMissed();assert.match(ask,/^Count 1 day as missed\?/);assert.match(one.lastToast,/^1 day counted as missed\./);
 const cardAsk=waiting();cardAsk.confirm=()=>false;const handler=cardAsk.welcomeBackHtml().match(/onclick="(gapMissed\([^"]+)"/)[1];vm.runInContext(handler,cardAsk);assert.ok(Object.keys(cardAsk.gapPending()).length);assert.equal(cardAsk.toasts,undefined);
 // An answer for a middle day counts only the days up to it; the later day stays to answer.
 const mid=waiting(3),keys=Object.keys(mid.gapPending()).sort();assert.equal(keys.length,3);mid.confirm=s=>{ask=s;return true;};assert.equal(mid.gapMissed(keys[1]),true);assert.match(ask,/^Count 2 days as missed\?/);assert.match(mid.lastToast,/^2 days counted as missed\./);assert.deepEqual(Object.keys(mid.gapPending()),[keys[2]]);
});
test('V205 N2 gold link prioritizes unanswered days and hold controls remain three large targets',()=>{
 const c=waiting();c.setLog(c.OPERATOR_STATE.activeDayId,{...FULL});assert.equal(c.welcomeBackHtml(),'');c.setLog('2026-11-01',{off:true,offAuto:true});c.save('bth_gap_lapsed',['2026-11-01']);
 const n=c.unansweredCounts().total;assert.ok(n);assert.equal(text(c.gapBannerHtml()),`${n} days still to answer · 1 now counts as days off ↓`);
 let target='';const hold={scrollIntoView(){target='hold';}},lapsed={scrollIntoView(){target='lapsed';}};c.document.getElementById=id=>id==='today-hold'?hold:id==='gap-lapsed'?lapsed:null;c.gapJump();assert.equal(target,'hold');
 const h=c.todayHoldHtml(),buttons=[...h.matchAll(/<button[^>]*>/g)];assert.equal(buttons.length,3);for(const [i,handler] of ['catchUpDay(', 'holdOff()', 'holdMissed()'].entries()){assert.ok(buttons[i][0].includes(handler));assert.match(buttons[i][0],/min-height:40px/);}assert.match(h,/margin-top:6px/);assert.equal(c.todayHoldHtml(true),'');
 c.save('bth_gap_lapsed',[]);assert.equal(text(c.gapBannerHtml()),`${n} days not answered in total ↓`);
 c.save('bth_gap_lapsed',['2026-11-01']);c.dismissGap(Object.keys(c.gapPending()).sort().at(-1));assert.equal(text(c.gapBannerHtml()),'1 day now counts as days off ↓');c.document.getElementById=id=>id==='gap-lapsed'?lapsed:null;c.gapJump();assert.equal(target,'lapsed');
 // While the NOT LOGGED card is on screen it asks for the days itself, so the link points at the card.
 const w=waiting();w.setLog('2026-11-01',{off:true,offAuto:true});w.save('bth_gap_lapsed',['2026-11-01']);assert.ok(w.welcomeBackHtml());assert.equal(text(w.gapBannerHtml()),'2 days not logged · were they days off? ↓');
});
test('V206 N3 missed day and BACK TO TODAY start at top; refused date leaves scroll alone',()=>{
 const c=app(),tab=c.el('tab-today');tab.scrollTop=1677;assert.equal(c.catchUpDay('2026-11-15'),true);assert.equal(tab.scrollTop,0);tab.scrollTop=1677;c.returnToToday();assert.equal(tab.scrollTop,0);tab.scrollTop=1677;assert.equal(c.catchUpDay('2026-10-01'),false);assert.equal(tab.scrollTop,1677);
});
test('V207 N4 arrow moves retain handle focus through renders, stop on other interaction and preserve ordering',()=>{
 const tasks=['hub-a','hub-b','hub-c'].map(id=>({id,title:id,status:'todo',importance:'normal',date:'2026-11-16',createdAt:'2026-11-16T12:00:00Z'})),c=app(hub(tasks)),d=app(hub(tasks));
 const ids=c=>plain(c.rankView().shown.map(t=>t.id)),id=ids(c)[2];d.rankStep(id,-1);let focused=0;const handle={getAttribute:k=>k==='data-rank-handle'?id:null,focus(opts){assert.equal(opts.preventScroll,true);focused++;}};c.document.activeElement=c.document.body;c.document.querySelector=s=>s===`[data-rank-handle="${id}"]`?handle:null;
 const arrow={key:'ArrowUp',preventDefault(){}};assert.equal(c.rankKeyNav(arrow,id),true);assert.deepEqual(ids(c),ids(d));assert.equal(c.rankKeyFocus,id);focused=0;c.originalToday();assert.equal(focused,1);c.rankFocusClear({type:'keydown',key:'ArrowUp',target:handle});assert.equal(c.rankKeyFocus,id);assert.equal(c.rankKeyNav(arrow,id),true);d.rankStep(id,-1);assert.deepEqual(ids(c),ids(d));focused=0;c.originalToday();assert.equal(focused,1);focused=0;c.document.activeElement={tagName:'INPUT'};c.originalToday();assert.equal(focused,0);c.document.activeElement=c.document.body;
 for(const event of [{type:'pointerdown'},{type:'touchstart'},{type:'keydown',key:'Tab'},{type:'keydown',key:'Escape'},{type:'keydown',key:'ArrowUp',target:{}}]){c.rankKeyFocus=id;c.rankFocusClear(event);assert.equal(c.rankKeyFocus,'');c.originalToday();assert.equal(focused,0);}
 c.rankKeyFocus=id;assert.equal(c.rankKeyNav({key:'x'},id),false);assert.equal(c.rankKeyFocus,'');assert.equal(c.rankKeyNav(arrow,ids(c)[0]),false);assert.equal(c.rankKeyFocus,'');
 // Today binds the three clearing listeners once, in the capture phase.
 const bound=[];c.document.addEventListener=(type,fn,capture)=>bound.push([type,fn===c.rankFocusClear,capture]);c.rankFocusBind.done=false;c.originalToday();c.originalToday();
 assert.deepEqual(bound,[['pointerdown',true,true],['touchstart',true,true],['keydown',true,true]]);
});
