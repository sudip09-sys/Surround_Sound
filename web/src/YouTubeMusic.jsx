import { useEffect, useRef, useState } from 'react';
import { ExternalLink, Link2, Play, Search, X, Youtube } from 'lucide-react';
import { featuredVideos, parseYouTubeLink, youtubeEmbed, youtubeMusicSearch, youtubeWatch } from './youtube.js';

export function YouTubeMusic({ inRoom, onOpenRooms, onOpenVideo }) {
  const [query, setQuery] = useState('');
  const [link, setLink] = useState('');
  const [linkError, setLinkError] = useState('');
  const [selected, setSelected] = useState(null);
  const [search, setSearch] = useState(null);
  const [searching, setSearching] = useState(false);
  const currentRequest = useRef(null);
  const playerPanel = useRef(null);

  useEffect(() => () => currentRequest.current?.abort(), []);
  useEffect(() => {
    if (selected) playerPanel.current?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  const tokens = (search?.query ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  const suggestions = featuredVideos.filter(video =>
    tokens.every(word => `${video.title} ${video.artist}`.toLowerCase().includes(word)));
  const videos = search?.online ? search.items : suggestions;

  function selectVideo(video) {
    setLinkError('');
    if (!inRoom) onOpenVideo();
    setSelected(video);
  }

  function openLink(event) {
    event.preventDefault();
    const id = parseYouTubeLink(link);
    if (!id) {
      setLinkError('Paste a link to an individual YouTube Music track or YouTube video.');
      return;
    }
    selectVideo(featuredVideos.find(video => video.id === id) ?? { id, title: 'YouTube video', artist: '' });
  }

  async function searchMusic(event) {
    event.preventDefault();
    const term = query.trim();
    currentRequest.current?.abort();
    if (!term) {
      setSearch(null);
      setSearching(false);
      return;
    }
    const controller = new AbortController();
    currentRequest.current = controller;
    setSearch({ query: term });
    setSearching(true);
    try {
      const response = await fetch(`/api/youtube/search?${new URLSearchParams({ q: term })}`, { signal: controller.signal });
      if (!response.ok) throw new Error('Search unavailable');
      const payload = await response.json();
      setSearch({ query: term, online: payload.enabled, items: payload.items });
    } catch {
      if (!controller.signal.aborted) setSearch({
        query: term, error: 'YouTube search is temporarily unavailable. You can search on YouTube Music and paste a track link.',
      });
    } finally {
      if (!controller.signal.aborted) setSearching(false);
    }
  }

  return <section className="page-stack youtube-page" aria-label="YouTube Music">
    <div className="page-intro">
      <div><h1>YouTube Music</h1><p>Pick a music video or paste a track link to open the YouTube player.</p></div>
      <Youtube size={33} aria-hidden="true" />
    </div>

    {selected && <section className="surface youtube-player" ref={playerPanel} aria-label="YouTube player">
      <div className="section-heading">
        <div><h2>{selected.title}</h2>{selected.artist && <p>{selected.artist}</p>}</div>
        <button type="button" className="icon-button" aria-label="Close YouTube player" onClick={() => setSelected(null)}><X size={18} /></button>
      </div>
      {inRoom
        ? <div className="youtube-room-message">
          <p>You’re in a Shared Room. Leave it to use the YouTube player here.</p>
          <button className="secondary" type="button" onClick={onOpenRooms}>Back to Shared Rooms</button>
        </div>
        : <iframe key={selected.id} src={youtubeEmbed(selected.id)} title={`YouTube player: ${selected.title}`}
          allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin" />}
      <a className="source-link" href={youtubeWatch(selected.id)} target="_blank" rel="noreferrer">
        Open on YouTube <ExternalLink size={13} />
      </a>
    </section>}

    <div className="youtube-forms">
      <form className="surface" onSubmit={searchMusic}>
        <label htmlFor="youtube-search">Find a song or artist</label>
        <div className="youtube-form-row">
          <input id="youtube-search" type="search" maxLength={120} value={query}
            onChange={event => setQuery(event.target.value)} placeholder="e.g. Sushant KC" />
          <button className="secondary" type="submit"><Search size={16} /> Search</button>
        </div>
        <a className="source-link" href={query.trim() ? youtubeMusicSearch(query.trim()) : 'https://music.youtube.com/'}
          target="_blank" rel="noreferrer">Search on YouTube Music <ExternalLink size={13} /></a>
      </form>

      <form className="surface" onSubmit={openLink}>
        <label htmlFor="youtube-link">YouTube or YouTube Music link</label>
        <div className="youtube-form-row">
          <input id="youtube-link" type="text" inputMode="url" maxLength={600} value={link}
            onChange={event => { setLink(event.target.value); setLinkError(''); }}
            placeholder="https://music.youtube.com/watch?v=…" required />
          <button className="secondary" type="submit"><Link2 size={16} /> Open</button>
        </div>
        {linkError && <p className="form-error" role="alert">{linkError}</p>}
      </form>
    </div>

    <div className="section-heading">
      <h2>{search?.online ? 'YouTube search results' : search ? 'Curated matches' : 'Featured on YouTube'}</h2>
      {search && !search.online && !searching && <span className="count">Curated list · not full YouTube search</span>}
    </div>
    {searching && <p className="muted" role="status">Searching YouTube…</p>}
    {!searching && search?.error && <p className="muted" role="status">{search.error}</p>}
    {!searching && search && !search.online && !search.error &&
      <p className="muted" role="status">In-app YouTube search is not enabled on this server, so these are matches from a curated list. Use <strong>Search on YouTube Music</strong> above for everything else, then paste the track link to play it here.</p>}
    {!searching && videos.length === 0 && <p className="muted">No matches in {search?.online ? 'YouTube search' : 'the curated list'}.{!search?.online && search && <> <a className="source-link" href={youtubeMusicSearch(search.query)} target="_blank" rel="noreferrer">Search “{search.query}” on YouTube Music <ExternalLink size={13} /></a></>}</p>}
    <div className="youtube-videos">
      {videos.map(video => <button key={video.id} type="button" className="youtube-video"
        onClick={() => selectVideo(video)} aria-label={`Open ${video.title} in the YouTube player`}
        aria-pressed={selected?.id === video.id}>
        <div className="youtube-cover">
          <img loading="lazy" src={`https://i.ytimg.com/vi/${video.id}/mqdefault.jpg`} alt="" />
          <span><Play size={16} fill="currentColor" /></span>
        </div>
        <strong>{video.title}</strong>
        <small>{video.artist}</small>
      </button>)}
    </div>
  </section>;
}
