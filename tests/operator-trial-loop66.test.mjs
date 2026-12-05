// Trial loop 66: expired urgent pins remain visible until the owner acts.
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

test('V454 expired urgent pins stay visible and ask Keep on top until acted on',()=>{
  const c=app({bth_cockpit_migrated_v1:true},'2026-12-01T21:00:00-05:00');
  c.placeTask=()=>Promise.resolve(false);
  const add=line=>{c.document.getElementById('qa-input').value=line;return c.quickAdd();};
  const a=add('urgent: resend the access emails'),b=add('urgent: reply to the press DM');
  const ordinary=add('Review the logo files'),personal=add('urgent: haircut');
  // Put enough older no-day work ahead of the urgent tasks' automatic keys to bury them on expiry.
  // Round 33: typed Nov 28, so they stay fresh (not idle 6 weeks) through Jan 1 and still rank over the urgent tasks.
  const s=c.hubLoad();for(let i=0;i<18;i++)s.tasks.push(c.hubClean({id:'other-'+i,title:'Other BTH work '+i,addedAt:'2026-11-28T12:00:00Z'}));
  s.tasks.forEach(t=>{t.date='';t.when={start:'',end:''};if(t.id.startsWith('other-'))t.addedAt='2026-11-28T12:00:00Z';});c.save(c.HUB_KEY,s);
  assert.equal(c.RANK_PIN_DAYS,14);assert.equal(c.hubFind(a.id).urgentPin,true);
  go(c,'2026-12-15');assert.equal(c.rankPinned(c.hubFind(a.id),c.Date.now()),false,'expires at 14 days');
  go(c,'2026-12-16');
  const rows=()=>c.rankListHtml().match(/<div id="ck-rank-list">([\s\S]*?)<\/div>(?=<div class="input-sub ck-hidden-new"|<button class="tw-link"|<button class="tw-link ck-old-toggle"|<div class="ck-row ck-list-tools")/)[1];
  const row=id=>{const h=rows(),start=h.indexOf('data-id="'+id+'"');return start<0?'':h.slice(start,h.indexOf('<div class="ck-rank-row',start+1)<0?undefined:h.indexOf('<div class="ck-rank-row',start+1));};
  for(const t of [a,b]){assert.ok(c.rankView().shown.some(x=>x.id===t.id));assert.match(row(t.id),/Urgent pin ran out/);assert.match(row(t.id),/Keep on top/);assert.match(row(t.id),new RegExp("qaPinTop\\('"+t.id+"'\\)"));}
  const tail=c.rankListHtml().split('Also on your list, no day yet:')[1]||'';
  assert.ok(!tail.includes(a.title)&&!tail.includes(b.title),'neither urgent item is only named in the tail');
  assert.doesNotMatch(row(ordinary.id),/Urgent pin ran out/);assert.equal(c.hubFind(personal.id).urgentPin===true,false);assert.equal(row(personal.id),'');
  // Persistence and cleaning retain the flag; rank-group reconciliation protects an offline pin.
  const saved=c.hubFind(a.id);assert.equal(c.hubClean(saved).urgentPin,true);
  let uploaded=null;c.hubFetch=(method,path,body)=>{uploaded=body;return Promise.resolve({});};c.hubPush([a.id]);
  assert.equal(uploaded.tasks[0].urgentPin,true,'whole-task uploads carry urgent provenance');
  c.hubAdopt({...saved,urgentPin:true});assert.equal(c.hubFind(a.id).urgentPin,true,'server answers retain it');
  c.hubMerge({tasks:[{...saved,urgentPin:false,fieldsAt:{rank:'2026-11-01T00:00:00Z'}}]});assert.equal(c.hubFind(a.id).urgentPin,true);
  const live=add('urgent: send the launch update');assert.equal(c.rankView().shown[0].id,live.id,'live pin stays above expired pins');
  let sent=null;c.rankSend=(id,body)=>{sent=body;return Promise.resolve(true);};
  assert.equal(c.qaPinTop(a.id),true);assert.equal(sent.urgentPin,false,'rank uploads clear provenance when re-pinned');assert.equal(c.rankView().shown[0].id,a.id);assert.doesNotMatch(row(a.id),/Urgent pin ran out/);assert.match(row(b.id),/Urgent pin ran out/);
  go(c,'2027-01-01');assert.doesNotMatch(row(a.id),/Urgent pin ran out/,'re-pin is ordinary even after its next expiry');assert.match(row(b.id),/Urgent pin ran out/,'untouched notice persists');
  c.hubDone(b.id);assert.equal(row(b.id),'');assert.equal(c.hubFind(b.id).urgentPin,false);
  // A dated urgent task must not drop into OLD, including the dead-work tail.
  c.hubEdit(live.id,(s,i)=>{s.tasks[i].date='2026-12-01';});assert.match(row(live.id),/Urgent pin ran out/);
  c.rankMove(live.id,0);go(c,'2027-01-17');assert.equal(c.hubFind(live.id).urgentPin,false);assert.doesNotMatch(row(live.id),/Urgent pin ran out/);
  c.hubRemove(live.id);assert.equal(row(live.id),'');assert.equal(c.hubFind(live.id),null);
});

test('V454b expired urgent pins: lead the unpinned list, survive a full window, sync without the field, clear, fallback re-pin',()=>{
  const c=app({bth_cockpit_migrated_v1:true},'2026-12-01T21:00:00-05:00');
  c.placeTask=()=>Promise.resolve(false);
  const add=line=>{c.document.getElementById('qa-input').value=line;return c.quickAdd();};
  const a=add('urgent: resend the access emails'),b=add('urgent: reply to the press DM');
  const s=c.hubLoad();for(let i=0;i<18;i++)s.tasks.push(c.hubClean({id:'other-'+i,title:'Other BTH work '+i,addedAt:'2026-11-01T12:00:00Z'}));
  s.tasks.forEach(t=>{t.date='';t.when={start:'',end:''};});c.save(c.HUB_KEY,s);
  // Nine days in, the pin is live: no notice yet.
  go(c,'2026-12-10');assert.equal(c.rankUrgentExpired(c.hubFind(a.id),c.Date.now()),false,'a live pin is not expired');
  go(c,'2026-12-16');
  const ids=()=>c.rankView().shown.map(x=>x.id);
  assert.deepEqual([...ids().slice(0,2)].sort(),[a.id,b.id].sort(),'expired urgent work leads the unpinned list, ahead of older work');
  // Eight live pins fill the top-seven window; the expired urgent work still shows, under them.
  {const at=new Date(c.Date.now()).toISOString();for(let i=0;i<8;i++)c.hubEdit('other-'+i,(s,k)=>{s.tasks[k].rankOverride=-100-i;s.tasks[k].fieldsAt={...(s.tasks[k].fieldsAt||{}),rank:at};});}
  assert.ok(ids().includes(a.id)&&ids().includes(b.id),'expired urgent work shows past the top-seven window');
  assert.ok(ids().indexOf(a.id)>=7&&ids().indexOf(b.id)>=7,'the shown live pins stay above');
  // A server copy or answer without the field (an older Worker) keeps the local flag.
  const bare={...c.hubFind(a.id)};delete bare.urgentPin;
  c.hubMerge({tasks:[bare]});assert.equal(c.hubFind(a.id).urgentPin,true,'merge without the field keeps it');
  c.hubAdopt({...bare});assert.equal(c.hubFind(a.id).urgentPin,true,'adopt without the field keeps it');
  // Back to auto rank drops the flag.
  c.rankClear(b.id);assert.equal(c.hubFind(b.id).urgentPin,false,'back to auto rank is ordinary');
  // qaPinTop's own path (work rankMove cannot place): urgent sets the flag, a plain re-pin clears it.
  const real=c.rankMove;c.rankMove=()=>false;
  assert.equal(c.qaPinTop('other-17',true),true);assert.equal(c.hubFind('other-17').urgentPin,true,'urgent re-pin of hidden work is flagged');
  assert.equal(c.qaPinTop('other-17'),true);assert.equal(c.hubFind('other-17').urgentPin,false,'a plain re-pin is ordinary');
  c.rankMove=real;
  // Urgent work dated more than a month out still shows once its pin runs out.
  const far=add('urgent: renew the domain');c.hubEdit(far.id,(s,i)=>{s.tasks[i].date='2027-02-10';});
  go(c,'2026-12-31');assert.equal(c.rankUrgentExpired(c.hubFind(far.id),c.Date.now()),true);assert.ok(ids().includes(far.id),'far-dated expired urgent work shows');assert.deepEqual([...ids().slice(0,2)].sort(),[a.id,far.id].sort(),'far-dated expired urgent work ranks with the other expired urgent work, not at the far end');
  // A personal item never counts, even with the flag set.
  const p=c.hubClean({id:'personal-1',title:'pay the rent',urgentPin:true,rankOverride:-50,fieldsAt:{rank:'2026-11-01T00:00:00Z'}});
  assert.equal(c.ckPersonal(p),true);assert.equal(c.rankUrgentExpired(p,c.Date.now()),false,'personal is never an expired urgent pin');
});
