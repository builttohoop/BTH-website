// Trial loop 13: lane D named operator days and family tasks. Real page script, fake clock.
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

const plan=(c,line)=>{const p=c.parseQuickAdd(line),date=c.qaDate(p);return [date,c.qaWhen(date,p.time,30).start];};
const thursday='2026-12-03T19:30:00-05:00';
for(const [n,line,day,start] of [
 [100,'Fri: call the editor at 3am','2026-12-04','2026-12-05T03:00:00-05:00'],
 [101,'Tue 2am: render the edit','2026-12-08','2026-12-09T02:00:00-05:00'],
 // Round 17 (quick C1): typed Thu 7:30 PM, Thursday's 3 AM is still ahead tonight, so it is today, not next week.
 [102,'Thu 3am: upload the podcast','2026-12-03','2026-12-04T03:00:00-05:00']
])test(`V${n} ${line} stays in the named operator day`,()=>{
 const c=app({},thursday);assert.deepEqual(plan(c,line),[day,start]);
 c.el('qa-input').value=line;c.placeTask=()=>{};const t=c.quickAdd();
 assert.equal(t.date,day);assert.equal(t.when.start,start);
 assert.equal(c.dayAgenda(day,[],[t]).loose[0].id,t.id);
 c.clock(day+'T19:30:00-05:00');assert.doesNotMatch(c.rankTagsHtml(t),/LATE/);
});
test('V103 explicit dates shift early times; relative and plain times keep their rules',()=>{
 const c=app({},thursday);
 for(const line of ['Dec 4: call the editor at 3am','12/4/2026: call the editor at 3am'])assert.deepEqual(plan(c,line),['2026-12-04','2026-12-05T03:00:00-05:00']);
 assert.deepEqual(plan(c,'Fri 9pm: film the drill'),['2026-12-04','2026-12-04T21:00:00-05:00']);
 assert.deepEqual(plan(c,'Fri 7am: film the drill'),['2026-12-04','2026-12-04T07:00:00-05:00']);
 c.clock('2026-12-04T00:30:00-05:00');
 assert.deepEqual(plan(c,'tomorrow at 3am: film the drill'),['2026-12-04','2026-12-05T03:00:00-05:00']);
 for(const line of ['tonight at 3am: film the drill','film the drill at 3am'])assert.deepEqual(plan(c,line),['2026-12-03','2026-12-04T03:00:00-05:00']);
});
test('V104 custom day end shifts only strictly earlier clock times',()=>{
 const c=app({bth_opday_cutoff:'04:00'},thursday);
 assert.deepEqual(plan(c,'Fri 3am: render the edit'),['2026-12-04','2026-12-05T03:00:00-05:00']);
 assert.deepEqual(plan(c,'Fri 5am: render the edit'),['2026-12-04','2026-12-04T05:00:00-05:00']);
 assert.deepEqual(plan(c,'Fri 4am: render the edit'),['2026-12-04','2026-12-04T04:00:00-05:00']);
});
test('V105 early-morning row, detail, preview and move box name the same operator day (round 20: with its own calendar morning)',()=>{
 const c=app({},thursday),t={id:'editor',title:'Call the editor',status:'open',importance:'normal',date:'2026-12-04',when:{start:'2026-12-05T03:00:00-05:00',end:'2026-12-05T03:30:00-05:00'},fieldsAt:{}};
 assert.equal(c.whenDay(t),'2026-12-04');assert.match(c.rankTagsHtml(t),/Sat, Dec 5 3:00 AM · Fri night/);
 const h=c.taskDetailHtml(t,'l');assert.match(h,/Sat, Dec 5 · 3:00 AM.* · Fri night/);assert.match(h,/type="date"[^>]*value="2026-12-04"/);
 assert.ok(c.qaSummary(c.parseQuickAdd('Fri: call the editor at 3am')).includes('Sat, Dec 5 · 3:00 AM (Fri night)'));
 c.clock('2026-12-06T19:30:00-05:00');assert.match(c.taskDetailHtml(t,'l'),/type="date"[^>]*value="2026-12-04"/,'past placed tasks still show their operator day');
});
function personalCases(lines){
 const c=app({},thursday),placed=[];c.placeTask=id=>placed.push(id);
 for(const line of lines){c.el('qa-input').value=line;const t=c.quickAdd();assert.ok(c.ckPersonal(t),line);assert.match(c.lastToast,/Personal/,line);assert.doesNotMatch(c.rankTagsHtml(t),/NEEDS A BLOCK/,line);assert.ok(!c.rankView().ranked.some(x=>x.id===t.id),line);c.hubDone(t.id);assert.equal(c.lastToast,'Done',line);}
 assert.deepEqual(placed,[]);assert.equal(Object.keys(c.hubDoneDayMap()).length,0);
 return c;
}
test('V106 every heavy C1 example stays personal through add, rank, placement and done',()=>{
 personalCases(['Thu: call mom','Thu: Christmas Eve dinner prep','today: wrap the gift for mom','Sun: valentine dinner reservation','buy flowers','Thu: Thanksgiving dinner prep']);
});
test('V107 family, meals, singular wrapping and personal holiday verbs are recognized',()=>{
 personalCases(['call mother','call dad','visit father','visit grandma','call grandpa','family dinner','prep dinner','reserve dinner','wrap the gift','wrap a present','wrap present','buy a birthday gift','celebrate our anniversary','celebrate Christmas','celebrate Thanksgiving','celebrate Valentine','celebrate my birthday']);
});
test('V108 holiday and meal checks preserve BTH content work and money detection',()=>{
 const c=personalCases(['book anniversary dinner']);
 for(const title of ['film the drill','email the leads','post the dinner-time hoop clip','record the Christmas promo','plan the Thanksgiving camp',"Valentine's day sale email",'Christmas promo','Thanksgiving camp','birthday promo','anniversary sale email','film Christmas dinner prep','post birthday flowers clip','post Christmas gifts clip','record the holiday gifts promo'])assert.equal(c.ckPersonal(c.parseQuickAdd(title)),false,title);
 assert.equal(c.ckPersonal({title:'buy flowers',importance:'money'}),false);
 assert.equal(c.ckPersonal({title:'BTH family dinner',importance:'normal'}),false);
});
