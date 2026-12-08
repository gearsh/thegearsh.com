import { checkSandbox } from './_sandbox-check.js';
// Restrict invocation to the existing founder authentication mechanism.
export async function onRequest({request,env}) {
  const headers={'Cache-Control':'no-store','Content-Type':'application/json','X-Content-Type-Options':'nosniff'};
  const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers});
  if(request.method!=='POST') return reply(405,{error:'Method not allowed'});
  const host=new URL(request.url).hostname;
  if(host!=='pr-82.thegearsh-com.pages.dev'||env.TRADESAFE_MODE!=='sandbox') return reply(404,{error:'Not available'});
  const expected=env.FOUNDER_ACCESS_KEY;
  const supplied=request.headers.get('x-founder-key')||'';
  if(typeof expected!=='string'||expected.length<16||supplied.length!==expected.length) return reply(403,{error:'Forbidden'});
  let diff=0;for(let i=0;i<expected.length;i++)diff|=expected.charCodeAt(i)^supplied.charCodeAt(i);
  if(diff!==0)return reply(403,{error:'Forbidden'});
  const result=await checkSandbox(env);
  return reply(result.status,result.body);
}
