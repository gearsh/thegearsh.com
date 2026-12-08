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

import {checkSandbox} from '../web/functions/tradesafe/_sandbox-check.js';
import {onRequest as verify} from '../web/functions/tradesafe/verify.js';
test('sandbox probe makes read-only requests and never returns secrets',async()=>{
 const env={TRADESAFE_MODE:'sandbox',TRADESAFE_CLIENT_ID:'test-id',TRADESAFE_CLIENT_SECRET:'test-secret'};
 const calls=[];
 const result=await checkSandbox(env,async(url,opts)=>{
  calls.push({url,opts});
  return Response.json(calls.length===1?{access_token:'test-token'}:{data:{apiProfile:{name:'Test company'}}});
 });
 assert.equal(result.status,200);
 assert.deepEqual(result.body,{environment:'sandbox',oauth:'passed',graphql:'passed'});
 assert.equal(calls.length,2);
 assert.equal(calls[0].opts.body.get('grant_type'),'client_credentials');
 assert.equal(calls[1].opts.headers.Authorization,'Bearer test-token');
 assert.equal(JSON.parse(calls[1].opts.body).query,'query GearshSandboxCheck { apiProfile { name } }');
});
test('sandbox probe fails closed and separates OAuth from API failures',async()=>{
 assert.equal((await checkSandbox({},()=>{throw Error('unexpected request')})).status,503);
 const env={TRADESAFE_MODE:'sandbox',TRADESAFE_CLIENT_ID:'id',TRADESAFE_CLIENT_SECRET:'secret'};
 assert.equal((await checkSandbox(env,async()=>new Response('',{status:401}))).body.oauth,'rejected');
 let calls=0;
 const failed=await checkSandbox(env,async()=>Response.json(++calls===1?{access_token:'test'}:{errors:[{message:'denied'}]}));
 assert.deepEqual(failed.body,{environment:'sandbox',oauth:'passed',graphql:'invalid_response'});
});
test('verification route denies public and production requests',async()=>{
 const env={TRADESAFE_MODE:'sandbox',FOUNDER_ACCESS_KEY:'test-key-at-least-16'};
 const request=(host,headers={})=>new Request('https://'+host+'/tradesafe/verify',{method:'POST',headers});
 assert.equal((await verify({request:request('pr-82.thegearsh-com.pages.dev'),env})).status,403);
 assert.equal((await verify({request:request('www.thegearsh.com',{'x-founder-key':env.FOUNDER_ACCESS_KEY}),env})).status,404);
});
