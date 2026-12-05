// Trial loop 63: round 31 heavy C2, buying gifts is personal. Real page script, fake clock.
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


test('V446 round 31 heavy C2: buying gifts is personal',()=>{
  const c=app({},'2026-12-19T12:00:00-05:00');
  const personal=[
    'buy the last gifts','Tue: buy the last gifts',"get the kids' presents",
    'order Christmas presents','pick up the gifts','finish the holiday shopping',
    'wrap the gifts','oil change at 10am','christmas gifts'
  ];
  const business=[
    'buy gifts for the camp winners','order member gifts','giveaway gifts for subscribers',
    'pick up the team gifts','buy client gifts','order gift cards for the giveaway',
    'buy customer gifts','buy gifts for customers','order gifts for members',
    'buy gifts for clients','grab gifts for camps','finish gifts for giveaways',
    'shop for promo gifts','order merch gifts','buy gifts for merch','buy BTH gifts'
  ];
  for(const title of personal) assert.equal(c.ckPersonal({title,importance:'normal'}),true,title);
  for(const title of business) {
    for(const importance of ['normal','money']) assert.equal(c.ckPersonal({title,importance}),false,title+' / '+importance);
  }
  // Every getting verb, article, modifier and singular/plural noun shares the SPEND branch.
  for(const verb of ['buy','get','grab','order','pick up','shop for','finish']) {
    for(const article of ['','the ','a ','an ','all ','my ','our ']) {
      for(const modifier of ['','last ','final ','remaining ','other ','christmas ','birthday ','holiday ',"kids' ",'kids ']) {
        for(const noun of ['gift','gifts','present','presents']) {
          const title=verb+' '+article+modifier+noun;
          for(const importance of ['normal','money']) assert.equal(c.ckPersonal({title,importance}),true,title+' / '+importance);
        }
      }
    }
  }
  assert.equal(c.ckPersonal({title:'buy the last final remaining gifts',importance:'money'}),true);
  for(const title of ['back up the laptop','back up the phone']) assert.equal(c.ckPersonal({title,importance:'normal'}),false,title);
  const placed=[];c.placeTask=id=>placed.push(id);
  c.el('qa-input').value='Tue: buy the last gifts';
  const t=c.quickAdd();
  assert.ok(t);
  assert.equal(t.title,'Buy the last gifts','quickAdd strips the day prefix');
  assert.equal(t.date,'2026-12-22');
  const saved=c.hubLoad().tasks.find(x=>x.id===t.id);
  assert.ok(saved,'task persisted');
  assert.equal(c.ckPersonal(saved),true,'saved task is personal');
  assert.match(c.lastToast,/Personal/);
  assert.doesNotMatch(c.rankTagsHtml(saved),/NEEDS A BLOCK/);
  assert.ok(!c.rankView().ranked.some(x=>x.id===saved.id),'outside the BTH running list');
  assert.deepEqual(placed,[],'no BTH block placement');
});
