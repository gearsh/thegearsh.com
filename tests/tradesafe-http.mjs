import assert from 'node:assert/strict';
const base=process.env.GEARSH_PREVIEW_URL;
assert.ok(base,'Preview URL required');
async function check(){
 const get=path=>fetch(base+path,{redirect:'manual',signal:AbortSignal.timeout(15000)});
 for(const [path,expected] of [['/payment/success','Payment submitted'],['/payment/error','Payment not confirmed']]){
  const r=await get(path);assert.equal(r.status,200,path);
  assert.match(r.headers.get('cache-control')||'',/no-store/i,path);
  assert.ok((await r.text()).includes(expected),path);
 }
 const callback=await get('/tradesafe/callback');
 assert.equal(callback.status,405);
 assert.equal(await callback.text(),'Method not allowed');
 const verifyGet=await get('/tradesafe/verify');
 assert.equal(verifyGet.status,405);
 assert.deepEqual(await verifyGet.json(),{error:'Method not allowed'});
 const post=await fetch(base+'/tradesafe/verify',{method:'POST',redirect:'manual',signal:AbortSignal.timeout(15000)});
 assert.equal(post.status,403,'Sandbox verification must reject unauthorised POST requests');
 assert.deepEqual(await post.json(),{error:'Forbidden'});
}
for(let attempt=1;attempt<=6;attempt++){
 try{await check();console.log('TradeSafe deployed HTTP routes passed');break;}
 catch(e){if(attempt===6)throw e;console.log('Preview route checks not ready; retrying');await new Promise(r=>setTimeout(r,10000));}
}
