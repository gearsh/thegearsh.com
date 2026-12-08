import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sourceUrl, playerUrl } from '../functions/api/music-oembed.js';
test('accepts artist, track and playlist links', () => {
 for (const path of ['hvdini-mxgic','hvdini-mxgic/chela','hvdini-mxgic/sets/music']) assert.equal(sourceUrl('https://soundcloud.com/'+path), 'https://soundcloud.com/'+path);
});
test('rejects foreign hosts and credentials', () => {
 for (const url of ['https://soundcloud.com.evil.test/a','http://soundcloud.com/a','https://user@soundcloud.com/a','javascript:alert(1)']) assert.throws(()=>sourceUrl(url));
});
test('accepts only official widget and disables autoplay', () => {
 const url = new URL(playerUrl('<iframe src="https://w.soundcloud.com/player/?url=x&amp;auto_play=true"></iframe>'));
 assert.equal(url.searchParams.get('auto_play'),'false');
 assert.throws(()=>playerUrl('<iframe src="https://evil.test/player/"></iframe>'));
});
