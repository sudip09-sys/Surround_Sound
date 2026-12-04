import { useEffect, useRef, useState } from 'react';
import { AudioLines, ExternalLink, Info, Link2, ListPlus, ListStart, Play, Search, X, Youtube } from 'lucide-react';
import { formatTime } from '../lib/catalog.js';
import { featuredVideos, parseYouTubeLink, youtubeMusicSearch, youtubeWatch } from '../lib/youtube.js';

/**
 * Find YouTube music videos and add them to the Surround Sound queue.
 * Playback happens in the app's video dock, which uses YouTube's official player.
 */
export function YouTubePage({ isGuest, currentId, playing, onPlay, onPlayNext, onSave }) {
  const [query, setQuery] = useState('');
  const [link, setLink] = useState('');
  const [linkError, setLinkError] = useState('');
  const [search, setSearch] = useState(null);
  const [searching, setSearching] = useState(false);
  // null = still checking, true = server has a YouTube API key, false = curated list only
  const [searchEnabled, setSearchEnabled] = useState(null);
  const [hideHelp, setHideHelp] = useState(false);
  const currentRequest = useRef(null);
  const linkInput = useRef(null);

  useEffect(() => () => currentRequest.current?.abort(), []);

  // An empty query costs no API quota and tells us whether full search is available.
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/youtube/search?q=', { signal: controller.signal })
      .then(response => response.ok ? response.json() : { enabled: false })
      .then(payload => setSearchEnabled(Boolean(payload.enabled)))
      .catch(() => { if (!controller.signal.aborted) setSearchEnabled(false); });
    return () => controller.abort();
  }, []);

  function focusLink() {
    linkInput.current?.focus();
    linkInput.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  const tokens = (search?.query ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  const suggestions = featuredVideos.filter(video =>
    tokens.every(word => `${video.title} ${video.artist}`.toLowerCase().includes(word)));
  // With full search on, show nothing while results load instead of flashing the curated list.
  const loadingFullSearch = searching && searchEnabled === true;
  const videos = search?.online ? search.items : loadingFullSearch ? [] : suggestions;

  function openLink(event) {
    event.preventDefault();
    const id = parseYouTubeLink(link);
    if (!id) {
      setLinkError('Paste a link to an individual YouTube Music track or YouTube video.');
      return;
    }
    setLinkError('');
    onPlay([featuredVideos.find(video => video.id === id) ?? { id, title: 'YouTube video', artist: 'YouTube' }], 0);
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
      const payload = await response.json().catch(() => ({}));
      // 429 = the server's search limit; its message says what to do instead.
      if (!response.ok) throw new Error(response.status === 429 ? payload.error : '');
      setSearch({ query: term, online: payload.enabled, items: payload.items });
      setSearchEnabled(Boolean(payload.enabled));
    } catch (error) {
      if (!controller.signal.aborted) setSearch({
        query: term, error: error.message || 'YouTube search is temporarily unavailable. You can search on YouTube Music and paste a track link.',
      });
    } finally {
      if (!controller.signal.aborted) setSearching(false);
    }
  }

  return <section className="page-stack youtube-page" aria-label="YouTube Music">
    <div className="page-intro">
      <div><h1>YouTube Music</h1><p>Find a song, then play it, queue it or save it to a playlist. Videos play in YouTube’s official player.</p></div>
      <Youtube size={33} aria-hidden="true" />
    </div>

    {isGuest && <p className="muted" role="status">You’re a guest in a Shared Room. The host chooses what plays.</p>}

    {searchEnabled === false && !hideHelp && <section className="search-help" aria-labelledby="search-help-title">
      <div className="search-help-heading">
        <Info size={20} aria-hidden="true" />
        <h2 id="search-help-title">Search only covers the featured songs here</h2>
        <button type="button" className="icon-button" aria-label="Hide these steps" title="Hide" onClick={() => setHideHelp(true)}><X size={17} /></button>
      </div>
      <p>Full YouTube search isn’t set up on this server yet. You can still play almost any song in three steps:</p>
      <ol>
        <li><strong>Find the song</strong> on YouTube Music.</li>
        <li><strong>Copy its link</strong>: Share → Copy link, or copy the address bar.</li>
        <li><strong>Paste it</strong> in the link box below and press Play.</li>
      </ol>
      <div className="button-row">
        <a className="primary" href={query.trim() ? youtubeMusicSearch(query.trim()) : 'https://music.youtube.com/'} target="_blank" rel="noreferrer">
          Open YouTube Music <ExternalLink size={15} /></a>
        <button type="button" className="secondary" onClick={focusLink} disabled={isGuest}><Link2 size={15} /> Paste a link</button>
      </div>
    </section>}

    <div className="youtube-forms">
      <form className="surface" onSubmit={searchMusic}>
        <label htmlFor="youtube-search">Find a song or artist</label>
        <div className="youtube-form-row">
          <input id="youtube-search" type="search" maxLength={120} value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder={searchEnabled === false ? 'Search the featured songs' : 'e.g. Sushant KC'} />
          <button className="secondary" type="submit"><Search size={16} /> Search</button>
        </div>
        <a className="source-link" href={query.trim() ? youtubeMusicSearch(query.trim()) : 'https://music.youtube.com/'}
          target="_blank" rel="noreferrer">Search on YouTube Music <ExternalLink size={13} /></a>
      </form>

      <form className="surface" onSubmit={openLink}>
        <label htmlFor="youtube-link">YouTube or YouTube Music link</label>
        <div className="youtube-form-row">
          <input id="youtube-link" ref={linkInput} type="text" inputMode="url" maxLength={600} value={link}
            onChange={event => { setLink(event.target.value); setLinkError(''); }}
            placeholder="https://music.youtube.com/watch?v=…" required />
          <button className="secondary" type="submit" disabled={isGuest}><Link2 size={16} /> Play</button>
        </div>
        {linkError && <p className="form-error" role="alert">{linkError}</p>}
      </form>
    </div>

    <div className="section-heading">
      <h2>{search?.online || loadingFullSearch ? 'YouTube search results' : search ? 'Curated matches' : 'Featured on YouTube'}</h2>
      {search && !search.online && !searching && <span className="count">Curated list · not full YouTube search</span>}
    </div>
    {searching && <p className="muted" role="status">Searching YouTube…</p>}
    {!searching && search?.error && <p className="muted" role="status">{search.error}</p>}
    {!searching && search && !search.online && !search.error &&
      <p className="muted" role="status">In-app YouTube search is not enabled on this server, so these are matches from a curated list. Use <strong>Search on YouTube Music</strong> above for everything else, then paste the track link to play it here.</p>}
    {!searching && videos.length === 0 && <p className="muted">No matches in {search?.online ? 'YouTube search' : 'the curated list'}.{!search?.online && search && <> <a className="source-link" href={youtubeMusicSearch(search.query)} target="_blank" rel="noreferrer">Search “{search.query}” on YouTube Music <ExternalLink size={13} /></a></>}</p>}

    <div className="youtube-videos">
      {videos.map((video, at) => {
        const current = currentId === `yt-${video.id}`;
        return <article key={video.id} className={`youtube-video ${current ? 'current' : ''}`}>
          <button type="button" className="youtube-cover" onClick={() => onPlay(videos, at)} disabled={isGuest}
            aria-label={`Play ${video.title}`}>
            <img loading="lazy" src={`https://i.ytimg.com/vi/${video.id}/mqdefault.jpg`} alt="" />
            <span>{current && playing ? <AudioLines size={16} /> : <Play size={16} fill="currentColor" />}</span>
            {video.duration > 0 && <small className="youtube-length">{formatTime(video.duration)}</small>}
          </button>
          <strong>{video.title}</strong>
          <small>{current ? 'Now playing · ' : ''}{video.artist}</small>
          <div className="youtube-actions">
            <button type="button" className="icon-button" onClick={() => onPlayNext(video)} disabled={isGuest}
              aria-label={`Play ${video.title} next`} title="Play next"><ListStart size={17} /></button>
            <button type="button" className="icon-button" onClick={() => onSave(video)}
              aria-label={`Add ${video.title} to playlist`} title="Add to playlist"><ListPlus size={17} /></button>
            <a className="icon-button" href={youtubeWatch(video.id)} target="_blank" rel="noreferrer"
              aria-label={`Open ${video.title} on YouTube`} title="Open on YouTube"><ExternalLink size={16} /></a>
          </div>
        </article>;
      })}
    </div>
  </section>;
}
