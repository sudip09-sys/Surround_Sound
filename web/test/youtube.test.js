import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseIsoDuration, parseYouTubeLink, youtubeEmbed, youtubeMusicSearch, youtubeTrack } from '../src/lib/youtube.js';
import { isPlayableId, isYouTubeTrackId } from '../src/lib/catalog.js';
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

test('YouTube search uses the official API, filters for embeddable music and adds song lengths', async () => {
  const request = new Request('https://surround.test/api/youtube/search?q=Sushant+KC');
  const fallback = await youtubeSearch(request, '', () => assert.fail('No API call when unconfigured'));
  assert.deepEqual(await fallback.json(), { enabled: false, items: [] });
  const calls = [];
  const response = await youtubeSearch(request, 'test-key', async value => {
    const target = new URL(value);
    calls.push(target.pathname);
    assert.equal(target.origin, 'https://www.googleapis.com');
    if (target.pathname === '/youtube/v3/search') {
      assert.equal(target.searchParams.get('q'), 'Sushant KC');
      assert.equal(target.searchParams.get('videoEmbeddable'), 'true');
      assert.equal(target.searchParams.get('videoSyndicated'), 'true');
      assert.equal(target.searchParams.get('videoCategoryId'), '10');
      return Response.json({ items: [
        { id: { videoId: 'Sh8ZYHnb86c' }, snippet: { title: 'Sarangi &amp; Strings', channelTitle: 'Sushant KC' } },
        { id: { videoId: 'liveLIVE123' }, snippet: { title: 'Live radio', channelTitle: 'Stream' } },
        { id: { videoId: 'bad/path' }, snippet: { title: 'Invalid' } },
      ] });
    }
    assert.equal(target.pathname, '/youtube/v3/videos');
    assert.equal(target.searchParams.get('id'), 'Sh8ZYHnb86c,liveLIVE123');
    return Response.json({ items: [
      { id: 'Sh8ZYHnb86c', contentDetails: { duration: 'PT4M5S' } },
      { id: 'liveLIVE123', contentDetails: { duration: 'P0D' } },
    ] });
  });
  assert.deepEqual(calls, ['/youtube/v3/search', '/youtube/v3/videos']);
  assert.deepEqual(await response.json(), { enabled: true, items: [
    { id: 'Sh8ZYHnb86c', title: 'Sarangi & Strings', artist: 'Sushant KC', duration: 245 },
  ] });

  // If the lengths request fails, results still come back without lengths.
  const partial = await youtubeSearch(request, 'test-key', async value => new URL(value).pathname.endsWith('/search')
    ? Response.json({ items: [{ id: { videoId: 'Sh8ZYHnb86c' }, snippet: { title: 'Sarangi', channelTitle: 'Sushant KC' } }] })
    : new Response('quota', { status: 403 }));
  assert.deepEqual((await partial.json()).items, [{ id: 'Sh8ZYHnb86c', title: 'Sarangi', artist: 'Sushant KC' }]);
});

test('YouTube videos become playable Surround Sound tracks', () => {
  const track = youtubeTrack({ id: 'QtXby3twMmI', title: 'Adventure of a Lifetime', artist: 'Coldplay', duration: 264 });
  assert.equal(track.id, 'yt-QtXby3twMmI');
  assert.equal(track.provider, 'YouTube');
  assert.equal(track.duration, 264);
  assert.equal(track.sourcePage, 'https://www.youtube.com/watch?v=QtXby3twMmI');
  assert.equal(track.artwork, 'https://i.ytimg.com/vi/QtXby3twMmI/hqdefault.jpg');
  assert.equal(youtubeTrack({ id: 'QtXby3twMmI' }).duration, 0, 'unknown length until the player loads');
  assert.equal(isYouTubeTrackId(track.id), true);
  assert.equal(isPlayableId(track.id), true);
  for (const bad of ['yt-short', 'yt-QtXby3twMmI/x', 'QtXby3twMmI', 'yt-QtXby3twMm!']) assert.equal(isPlayableId(bad), false, bad);
  assert.equal(parseIsoDuration('PT3M25S'), 205);
  assert.equal(parseIsoDuration('PT1H2M'), 3720);
  assert.equal(parseIsoDuration('P0D'), 0);
  assert.equal(parseIsoDuration('nonsense'), 0);
});
