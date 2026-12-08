import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequestGet as success} from '../web/functions/payment/success.js';
import {onRequestGet as error} from '../web/functions/payment/error.js';
import {onRequest as callback} from '../web/functions/tradesafe/callback.js';
test('return pages do not assert payment confirmation',async()=>{
  for(const route of [success,error]){
    const r=route();assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');
    assert.match(await r.text(),/not confirmed/i);
  }
});
test('callback rejects non-POST and disabled configurations',async()=>{
  assert.equal((await callback({request:new Request('https://example.test/tradesafe/callback'),env:{}})).status,405);
  assert.equal((await callback({request:new Request('https://example.test/tradesafe/callback',{method:'POST'}),env:{}})).status,503);
});
test('sandbox rejects non-provider IP and invalid JSON',async()=>{
  const env={TRADESAFE_MODE:'sandbox',TRADESAFE_CLIENT_ID:'test',TRADESAFE_CLIENT_SECRET:'test',DB:{}};
  const request=(headers,body)=>new Request('https://example.test/tradesafe/callback',{method:'POST',headers,body});
  assert.equal((await callback({request:request({'content-type':'application/json'},'{}'),env})).status,403);
  assert.equal((await callback({request:request({'content-type':'application/json','CF-Connecting-IP':'13.244.48.16'},'{'),env})).status,400);
});
