// Temporary sandbox diagnostic. Never returns provider response bodies or credentials.
export async function checkSandbox(env, requestProvider = fetch) {
  const result = (status, oauth, graphql, diagnostic) => ({status, body:{environment:'sandbox',oauth,graphql,...(diagnostic ? {diagnostic} : {})}});
  if(env.TRADESAFE_MODE !== 'sandbox' || !env.TRADESAFE_CLIENT_ID || !env.TRADESAFE_CLIENT_SECRET) return result(503,'not_configured','not_run');
  let accessToken;
  try {
    const response = await requestProvider('https://auth.tradesafe.co.za/oauth/token', {
      method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded'},
      body:new URLSearchParams({grant_type:'client_credentials',client_id:env.TRADESAFE_CLIENT_ID,client_secret:env.TRADESAFE_CLIENT_SECRET}),
      redirect:'manual',signal:AbortSignal.timeout(15000)
    });
    if(!response.ok) return result(502,response.status===400||response.status===401?'rejected':'unavailable','not_run',{stage:'oauth_http',upstream_status:response.status});
    try { accessToken=(await response.json()).access_token; } catch { return result(502,'invalid_response','not_run',{stage:'oauth_json'}); }
    if(typeof accessToken!=='string'||!accessToken) return result(502,'invalid_response','not_run');
  } catch (error) { return result(502,'unavailable','not_run',{stage:'oauth_transport',category:['TimeoutError','AbortError'].includes(error?.name)?'timeout':error?.name==='TypeError'?'network_or_runtime':'unexpected'}); }
  try {
    const response=await requestProvider('https://api-developer.tradesafe.dev/graphql',{
      method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+accessToken},
      body:JSON.stringify({query:'query GearshSandboxCheck { apiProfile { name } }'}),
      redirect:'error',signal:AbortSignal.timeout(10000)
    });
    if(!response.ok) return result(502,'passed','rejected');
    const body=await response.json();
    if(body.errors?.length||typeof body.data?.apiProfile?.name!=='string'||!body.data.apiProfile.name.trim()) return result(502,'passed','invalid_response');
    return result(200,'passed','passed');
  } catch { return result(502,'passed','unavailable'); }
}
