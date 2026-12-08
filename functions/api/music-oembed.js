export function sourceUrl(raw) {
  const u = new URL(raw);
  if (u.origin !== 'https://soundcloud.com' || u.username || u.password || !/^\/[a-z0-9_-]+(?:\/[a-z0-9_-]+){0,2}\/?$/i.test(u.pathname)) throw new Error('Invalid source');
  u.search = ''; u.hash = ''; return u.href;
}
export function playerUrl(html) {
  const match = String(html || '').match(/<iframe\b[^>]*\bsrc=["']([^"']+)["']/i);
  if (!match) throw new Error('Missing player');
  const u = new URL(match[1].replace(/&amp;/g, '&'));
  if (u.origin !== 'https://w.soundcloud.com' || u.pathname !== '/player/' || u.username || u.password) throw new Error('Invalid player');
  u.searchParams.set('auto_play','false'); return u.href;
}
export async function onRequestGet({request}) {
  const json = (body,status) => new Response(JSON.stringify(body), {status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
  let source;
  try { source = sourceUrl(new URL(request.url).searchParams.get('url')); } catch (_) { return json({error:'Invalid SoundCloud URL'},400); }
  try {
    const endpoint = new URL('https://soundcloud.com/oembed');
    endpoint.searchParams.set('format','json'); endpoint.searchParams.set('url',source); endpoint.searchParams.set('auto_play','false');
    const response = await fetch(endpoint,{redirect:'error',signal:AbortSignal.timeout(8000),cf:{cacheEverything:true,cacheTtlByStatus:{'200-299':300,'400-599':0}}});
    if (!response.ok) throw Error('Unavailable');
    const data = await response.json();
    return json({player:playerUrl(data.html)},200);
  } catch (_) { return json({error:'SoundCloud player unavailable'},502); }
}
