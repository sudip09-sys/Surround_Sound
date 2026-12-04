import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseYouTubeLink, youtubeEmbed, youtubeMusicSearch } from '../src/youtube.js';
import { youtubeSearch } from '../server/youtube.js';

test('YouTube Music links resolve to the official video embed', () => {
  const id = 'xarC5jAiO7w';
  for (const link of [
    `https://music.youtube.com/watch?v=${id}&si=share-code`,
    `https://www.youtube.com/watch?v=${id}`,
    `youtu.be/${id}?t=5`,
    `https://www.youtube.com/embed/${id}`,
    id,
  ]) {
    assert.equal(parseYouTubeLink(link), id);
  }
  assert.equal(youtubeEmbed(id), `https://www.youtube.com/embed/${id}?playsinline=1`);
  assert.equal(new URL(youtubeMusicSearch('Pritam & Arijit')).searchParams.get('q'), 'Pritam & Arijit');
  for (const link of [
    `https://youtube.com.example/watch?v=${id}`,
    `https://youtube.com@other.example/watch?v=${id}`,
    `javascript:alert('${id}')`,
    'https://music.youtube.com/playlist?list=example',
  ]) {
    assert.equal(parseYouTubeLink(link), null);
  }
});

test('YouTube search uses the official API and filters for embeddable music', async () => {
  const request = new Request('https://surround.test/api/youtube/search?q=Sushant+KC');
  const fallback = await youtubeSearch(request, '', () => assert.fail('No API call when unconfigured'));
  assert.deepEqual(await fallback.json(), { enabled: false, items: [] });
  const response = await youtubeSearch(request, 'test-key', async value => {
    const target = new URL(value);
    assert.equal(target.origin, 'https://www.googleapis.com');
    assert.equal(target.pathname, '/youtube/v3/search');
    assert.equal(target.searchParams.get('q'), 'Sushant KC');
    assert.equal(target.searchParams.get('videoEmbeddable'), 'true');
    assert.equal(target.searchParams.get('videoSyndicated'), 'true');
    assert.equal(target.searchParams.get('videoCategoryId'), '10');
    return Response.json({ items: [
      { id: { videoId: 'Sh8ZYHnb86c' }, snippet: { title: 'Sarangi &amp; Strings', channelTitle: 'Sushant KC' } },
      { id: { videoId: 'bad/path' }, snippet: { title: 'Invalid' } },
    ] });
  });
  assert.deepEqual(await response.json(), { enabled: true, items: [
    { id: 'Sh8ZYHnb86c', title: 'Sarangi & Strings', artist: 'Sushant KC' },
  ] });
});
