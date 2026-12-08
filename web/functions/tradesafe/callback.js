// Sandbox only. Callback payloads are hints, never payment authority.
const allowedIPs = new Set(['13.244.48.16','13.244.147.116']);
const reply = (status, message) => new Response(message, {status, headers:{'Cache-Control':'no-store','Content-Type':'text/plain; charset=utf-8'}});
export async function onRequest({request,env}) {
  if(request.method !== 'POST') return reply(405,'Method not allowed');
  if (env.TRADESAFE_MODE !== 'sandbox' || !env.TRADESAFE_CLIENT_ID || !env.TRADESAFE_CLIENT_SECRET || !env.DB) return reply(503,'Integration disabled');
  if (!allowedIPs.has(request.headers.get('CF-Connecting-IP'))) return reply(403,'Forbidden');
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') || '')) return reply(415,'JSON required');
  try {
    const reader = request.body?.getReader();
    if (!reader) return reply(400,'Missing body');
    let size=0; const decoder=new TextDecoder(); let raw='';
    while(true){const {done,value}=await reader.read(); if(done)break; size+=value.byteLength; if(size>65536){await reader.cancel();return reply(413,'Payload too large');} raw+=decoder.decode(value,{stream:true});}
    raw+=decoder.decode();
    let payload; try{payload=JSON.parse(raw);}catch{return reply(400,'Invalid JSON');}
    const id=payload?.data?.id ?? payload?.id;
    if(typeof id!=='string'||! /^[A-Za-z0-9_-]{1,128}$/.test(id)) return reply(400,'Invalid transaction ID');
    const tokenResponse=await fetch('https://auth.tradesafe.co.za/oauth/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'client_credentials',client_id:env.TRADESAFE_CLIENT_ID,client_secret:env.TRADESAFE_CLIENT_SECRET}),redirect:'error',signal:AbortSignal.timeout(10000)});
    if(!tokenResponse.ok)return reply(502,'Verification unavailable');
    const token=await tokenResponse.json();
    if(typeof token.access_token!=='string'||!token.access_token)return reply(502,'Verification unavailable');
    const result=await fetch('https://api-developer.tradesafe.dev/graphql',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token.access_token},body:JSON.stringify({query:'query Verify($id: ID!) { transaction(id: $id) { id state } }',variables:{id}}),redirect:'error',signal:AbortSignal.timeout(10000)});
    if(!result.ok)return reply(502,'Verification unavailable');
    const body=await result.json();const tx=body?.data?.transaction;
    if(body.errors?.length||tx?.id!==id||typeof tx.state!=='string'||! /^[A-Z_]{1,64}$/.test(tx.state))return reply(502,'Verification unavailable');
    // Isolated audit observations: do not mutate bookings, payments or escrow.
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS tradesafe_sandbox_observations (transaction_id TEXT NOT NULL, state TEXT NOT NULL, PRIMARY KEY(transaction_id,state))').run();
    await env.DB.prepare('INSERT OR IGNORE INTO tradesafe_sandbox_observations (transaction_id,state) VALUES (?,?)').bind(id,tx.state).run();
    return reply(200,'OK');
  }catch{return reply(503,'Verification unavailable');}
}
