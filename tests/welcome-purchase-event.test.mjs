// F-091 (trials round 7): welcome.html must never fire a browser purchase for a $0 or broken value.
// Runs the page's real purchaseEvent script with a fake fetch, fake pixels and fake storage.
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

const html=readFileSync(new URL('../welcome.html',import.meta.url),'utf8');
const source=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]).find(s=>s.includes('function purchaseEvent'));
assert.ok(source,'welcome.html still carries the purchaseEvent script');

async function run(value){
  const calls={gtag:[],fbq:[],ttq:[],dataLayer:[]};
  const storage=new Map();
  const answer={ok:true,found:true,transaction_id:'sub_TESTONLY123',value,currency:'USD',item_id:'stay-ready',item_name:'BTH Stay Ready'};
  const window={
    location:{search:'?session_id=cs_test_a1b2c3d4e5f6g7h8'},
    localStorage:{getItem:k=>storage.has(k)?storage.get(k):null,setItem:(k,v)=>storage.set(k,String(v))},
    gtag:(...a)=>calls.gtag.push(a),
    fbq:(...a)=>calls.fbq.push(a),
    ttq:{track:(...a)=>calls.ttq.push(a)},
    dataLayer:{push:(...a)=>calls.dataLayer.push(a)},
    setTimeout:()=>0
  };
  const ctx=vm.createContext({
    window,URLSearchParams,encodeURIComponent,isFinite,Number,String,
    document:{readyState:'complete',addEventListener(){}},
    fetch:async()=>({ok:true,json:async()=>answer})
  });
  vm.runInContext(source,ctx);
  for(let i=0;i<10;i++) await new Promise(r=>setImmediate(r));
  return {calls,storage};
}

for(const [label,value] of [['zero',0],['negative',-27],['NaN',NaN],['missing',undefined],['non-numeric string','abc']]){
  test(`a ${label} value fires no GA4, Meta, TikTok or dataLayer purchase`,async()=>{
    const {calls,storage}=await run(value);
    assert.equal(calls.gtag.length,0,'gtag must not be called');
    assert.equal(calls.fbq.length,0,'fbq must not be called');
    assert.equal(calls.ttq.length,0,'ttq must not be called');
    assert.equal(calls.dataLayer.length,0,'dataLayer must not get bth_purchase');
    assert.equal(storage.size,0,'a refused sale is not marked as fired');
  });
}

test('a real $27 sale fires GA4 + Meta once, with the server transaction id',async()=>{
  const {calls,storage}=await run(27);
  assert.equal(calls.gtag.length,1);
  assert.equal(calls.gtag[0][1],'purchase');
  assert.equal(calls.gtag[0][2].value,27);
  assert.equal(calls.gtag[0][2].transaction_id,'sub_TESTONLY123');
  assert.equal(calls.fbq.length,1);
  assert.equal(calls.fbq[0][1],'Purchase');
  assert.equal(calls.fbq[0][2].value,27);
  assert.equal(calls.fbq[0][3].eventID,'sub_TESTONLY123');
  assert.equal(storage.get('bth_purchase_fired:sub_TESTONLY123'),'1');
});
