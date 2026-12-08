import { requireAuth, jsonResponse } from './auth-utils.js';
import { sourceUrl } from './music-oembed.js';
export function portfolioConfig(body) {
  if (body.enabled === false) return {enabled:false,provider:'soundcloud',content_type:null,source_url:null};
  if (body.enabled !== true || body.provider !== 'soundcloud') throw Error('Invalid provider');
  const source_url = sourceUrl(body.source_url);
  const parts = new URL(source_url).pathname.split('/').filter(Boolean);
  const content_type = parts.length === 1 ? 'profile' : parts.length === 2 ? 'track' : parts[1] === 'sets' ? 'playlist' : null;
  if (!content_type) throw Error('Invalid content type');
  return {enabled:true,provider:'soundcloud',content_type,source_url};
}
async function target(context) {
  const auth = await requireAuth(context);
  if (auth.error) return auth;
  const username = new URL(context.request.url).searchParams.get('artist');
  const row = await context.env.DB.prepare('SELECT ap.id, ap.user_id FROM artist_profiles ap JOIN users u ON u.id=ap.user_id WHERE LOWER(u.username)=LOWER(?) AND u.is_active=1').bind(username || auth.user.username).first();
  if (!row || (row.user_id !== auth.userId && auth.user.user_type !== 'admin')) return {error:jsonResponse({success:false,error:'Access denied'},403)};
  return {row};
}
export async function onRequestGet(context) {
  const t = await target(context); if (t.error) return t.error;
  return jsonResponse({success:true});
}
export async function onRequestPatch(context) {
  const t = await target(context); if (t.error) return t.error;
  let config;
  try {config=portfolioConfig(await context.request.json());} catch (_) {return jsonResponse({success:false,error:'Invalid music portfolio'},400);}
  await context.env.DB.prepare("UPDATE artist_profiles SET social_links=json_set(CASE WHEN json_valid(social_links) AND json_type(social_links)='object' THEN social_links ELSE '{}' END, '$.music_portfolio', json(?)), updated_at=datetime('now') WHERE id=?").bind(JSON.stringify(config),t.row.id).run();
  return jsonResponse({success:true,data:config});
}
