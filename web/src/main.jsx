import { createRoot } from 'react-dom/client';
import { useEffect, useRef, useState } from 'react';
import {
  Activity, ArrowDown, ArrowRight, ArrowUp, AudioLines, Check, ChevronRight, CircleHelp, ExternalLink,
  Compass, Disc3, Headphones, Heart, Library, ListMusic, ListPlus, ListStart, Link2, Mic2, Pause, Play, Plus,
  Repeat2, Search, Shuffle, SkipBack, SkipForward, SlidersHorizontal, Timer, UserRound, Users, Volume2, VolumeX, X, Youtube,
} from 'lucide-react';
import { byId, createMix, formatTime, isYouTubeTrackId, moods, tracks } from './catalog';
import { youtubeTrack } from './youtube.js';
import { PlayerError, usePlayer, useSaved } from './usePlayer';
import { useRooms } from './useRooms';
import { clientId } from './clientId';
import { useOnlineCatalog } from './useOnlineCatalog';
import { useSleepTimer } from './useSleepTimer';
import { useMediaSession } from './useMediaSession';
import { clearUpcoming, playNext } from './sound.js';
import { planGuestSync } from './sync.js';
import { YouTubeMusic } from './YouTubeMusic';
import { Art, IconButton, artUrl } from './components/common';
import { LyricsPanel } from './components/LyricsPanel';
import { SoundPanel } from './components/SoundPanel';
import { StatsPage, dayKey } from './components/StatsPage';
import { AccountPage, syncLabel } from './components/AccountPage';
import { useAccount } from './useAccount';
import { useInstallPrompt } from './useInstallPrompt';
import './styles.css';

const nav = [
  ['Discover', Compass], ['YouTube', Youtube], ['Library', Library], ['Study Mode', Timer], ['Shared Rooms', Users], ['Listening Stats', Activity],
];
const allIds = tracks.map(item => item.id);

function App() {
  const [query, setQuery] = useState('');
  const online = useOnlineCatalog(query.trim());
  const { catalog } = online;
  const player = usePlayer(catalog, {
    onPlaying: handlePlaying,
    onEnded: () => { if (!sleepTimer.trackEnded()) skip(1, true); },
    onVideoData: updateVideo,
    onVideoError: videoFailed,
  });
  const { audio, track, queue, index, position, playing } = player;
  const duration = player.duration;
  const isVideo = player.engine === 'youtube';
  const [page, setPage] = useState(new URLSearchParams(location.search).has('room') ? 'Shared Rooms' : 'Discover');
  const [panel, setPanel] = useState('Queue');
  const [mobilePanel, setMobilePanel] = useState(false);
  const [filter, setFilter] = useState('All');
  const [genre, setGenre] = useState('All genres');
  const [liked, setLiked] = useSaved('likes', []);
  const [playlists, setPlaylists] = useSaved('playlists', []);
  const [recent, setRecent] = useSaved('recent', []);
  const [daily, setDaily] = useSaved('daily', {});
  const [sessions, setSessions] = useSaved('sessions', []);
  const [libraryTab, setLibraryTab] = useState('Liked songs');
  const [playlistDialog, setPlaylistDialog] = useState(null);
  const [playlistName, setPlaylistName] = useState('');
  const [notice, setNotice] = useState('');
  const [mood, setMood] = useState('Focus');
  const [minutes, setMinutes] = useState(25);
  const [focus, setFocus] = useState(null);
  const focusRef = useRef(null);
  const [remaining, setRemaining] = useState(0);
  const [guestFocus, setGuestFocus] = useState(null);
  const [joinName, setJoinName] = useState('');
  const [joinCode, setJoinCode] = useState(new URLSearchParams(location.search).get('room')?.toUpperCase() ?? '');
  const [copied, setCopied] = useState(false);
  const [hostPlaying, setHostPlaying] = useState(false);
  const lastGuestState = useRef(null);
  const lastAppliedAt = useRef(-1);
  const recentTouch = useRef(null);
  const focusFade = useRef(false);
  const skipLatest = useRef(null);
  const mix = createMix(mood, minutes * 60, recent.slice(0, 4));
  const room = useRooms(receiveRoom, onRoomLeft);
  const sleepTimer = useSleepTimer(sleepNow, seconds => player.fade(seconds));
  const isGuest = Boolean(room.room && !room.room.key);
  const searchInput = useRef(null);
  const playlistDetails = playlists.find(item => item.id === libraryTab);
  // Everything that is saved to an account (same key order as library.js).
  const library = { liked, playlists, recent, daily, sessions, tracks: online.remembered };
  const account = useAccount(library, data => {
    setLiked(data.liked);
    setPlaylists(data.playlists);
    setRecent(data.recent);
    setDaily(data.daily);
    setSessions(data.sessions);
    online.replaceRemembered(data.tracks);
  });
  const firstName = account.user?.name.split(' ')[0];
  const install = useInstallPrompt();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 3300);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!playing) return;
    let previous = performance.now();
    const beat = setInterval(() => {
      const now = performance.now();
      const elapsed = Math.min(5, (now - previous) / 1000);
      previous = now;
      if (!player.isAudible()) return;
      const key = dayKey(new Date());
      setDaily(data => {
        const row = data[key] ?? { total: 0, moods: {} };
        const primary = focusRef.current?.mood ?? track.moods[0];
        return { ...data, [key]: { total: row.total + elapsed,
          moods: primary ? { ...row.moods, [primary]: (row.moods[primary] ?? 0) + elapsed } : row.moods } };
      });
    }, 1000);
    return () => clearInterval(beat);
  }, [playing, track.id]);

  useEffect(() => {
    function keyboard(event) {
      if (event.key === 'Escape') { setPlaylistDialog(null); setMobilePanel(false); }
      if (event.key === '/' && !event.ctrlKey && !event.metaKey
          && !event.target.closest('input, textarea, select, button')) {
        event.preventDefault();
        if (page === 'YouTube') {
          document.getElementById('youtube-search')?.focus();
        } else {
          navigate('Discover');
          searchInput.current?.focus();
        }
      }
    }
    document.addEventListener('keydown', keyboard);
    return () => document.removeEventListener('keydown', keyboard);
  });

  function navigate(next) {
    setPage(next);
    setMobilePanel(false);
    if (next !== page) window.scrollTo({ top: 0 });
  }

  function like(id) {
    online.remember(id);
    setLiked(items => items.includes(id) ? items.filter(item => item !== id) : [...items, id]);
  }

  function snapshot(overrides = {}) {
    const session = focusRef.current;
    return {
      queue, index,
      position: player.currentTime(),
      playing: !player.paused(),
      focus: session && { mood: session.mood, minutes: session.minutes,
        remaining: secondsLeft(session), running: Boolean(session.deadline) },
      ...overrides,
    };
  }

  function onRoomLeft() {
    if (lastGuestState.current) player.pause();
    lastGuestState.current = null;
    lastAppliedAt.current = -1;
    setGuestFocus(null);
    setHostPlaying(false);
  }

  function receiveRoom(data, enabled, trip, gesture = false) {
    const state = data.state;
    lastGuestState.current = state;
    const trackId = state.queue[state.index];
    online.resolveQueue(state.queue);
    const plan = planGuestSync({
      state, serverTime: data.serverTime, trip, enabled, gesture,
      selectedId: player.selected.current, appliedAt: lastAppliedAt.current,
      currentTime: player.currentTime(), paused: player.paused(),
      // YouTube durations may be unknown (0) until the video loads.
      duration: catalog[trackId]?.duration || Infinity,
      driftLimit: isYouTubeTrackId(trackId) ? 2 : undefined,
    });
    setGuestFocus(state.focus && { ...state.focus, remaining: plan.focusLeft });
    setHostPlaying(state.playing);
    if (plan.applied !== undefined) lastAppliedAt.current = plan.applied;
    if (plan.action === 'select') void player.select(state.queue, state.index, plan.target, plan.play, gesture);
    else if (plan.action === 'seek') player.seek(plan.target);
  }

  function changeFocus(session) {
    focusRef.current = session;
    setFocus(session);
    setRemaining(session ? secondsLeft(session) : 0);
  }

  function secondsLeft(session) {
    return session.deadline ? Math.max(0, (session.deadline - Date.now()) / 1000) : session.remaining;
  }

  function stopFocus(completed = false, publish = true) {
    const session = focusRef.current;
    if (!session) return;
    const heard = Math.max(0, session.minutes * 60 - secondsLeft(session));
    setSessions(items => [...items.slice(-79), { mood: session.mood, status: completed ? 'complete' : 'ended', seconds: heard, date: Date.now() }]);
    player.fade();
    player.pause();
    focusFade.current = false;
    changeFocus(null);
    if (publish) room.broadcast(snapshot({ playing: false, focus: null }));
    if (completed) setNotice(`${session.minutes}-minute session completed.`);
  }

  useEffect(() => {
    if (!focus?.deadline) return;
    function tick() {
      const time = secondsLeft(focus);
      setRemaining(time);
      if (time === 0) stopFocus(true);
      else if (time <= 5 && !focusFade.current) {
        focusFade.current = true;
        player.fade(time);
      }
    }
    const timer = setInterval(tick, 200);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [focus, room.room]);

  async function startFocus() {
    if (!mix.queue.length || isGuest) return;
    if (focusRef.current) stopFocus(false, false);
    else player.fade();
    const started = await player.select(mix.queue, 0, 0, true, true);
    if (!started) return;
    const session = { mood, minutes, deadline: Date.now() + minutes * 60_000, remaining: minutes * 60 };
    changeFocus(session);
    room.broadcast(snapshot({ queue: mix.queue, index: 0, position: 0, playing: true,
      focus: { mood, minutes, running: true, remaining: session.remaining } }));
    setNotice(`${mood} session started`);
  }

  function pauseFocus(session) {
    player.pause();
    changeFocus({ ...session, deadline: null, remaining: secondsLeft(session) });
    focusFade.current = false;
    player.fade();
  }

  async function togglePlayback() {
    if (isGuest) { room.enableAudio(); return; }
    const session = focusRef.current;
    if (session) {
      const time = secondsLeft(session);
      if (session.deadline) {
        pauseFocus(session);
      } else {
        const started = await player.toggle();
        if (!started) return;
        changeFocus({ ...session, deadline: Date.now() + time * 1000 });
      }
    } else {
      await player.toggle();
    }
    room.broadcast(snapshot());
  }

  async function select(ids, at, userGesture = true, preserveFocus = false) {
    if (isGuest) { setNotice('The host controls this room’s queue.'); return; }
    if (!preserveFocus && focusRef.current) stopFocus(false, false);
    const started = await player.select(ids, at, 0, true, userGesture);
    room.broadcast(snapshot({ queue: ids, index: at, position: 0, playing: started }));
  }

  function skip(step, ended = false) {
    if (isGuest) return;
    if (step < 0 && player.currentTime() > 3) { changePosition(0); return; }
    let next = index + step;
    if (ended && player.repeat && !focus) next = index;
    else if (player.shuffle && !focus && queue.length > 1 && step > 0) {
      next = (index + 1 + Math.floor(Math.random() * (queue.length - 1))) % queue.length;
    }
    if (ended && next >= queue.length && !focus) {
      room.broadcast(snapshot({ playing: false, position: duration || player.currentTime() }));
      return;
    }
    void select(queue, (next + queue.length) % queue.length, !ended, true);
  }
  skipLatest.current = skip;

  function sleepNow() {
    const session = focusRef.current;
    if (session?.deadline) pauseFocus(session);
    else player.pause();
    player.fade();
    if (!isGuest) room.broadcast(snapshot({ playing: false }));
    setNotice('Sleep timer ended. Playback stopped.');
  }

  function queueNext(id, title = catalog[id]?.title) {
    if (isGuest) { setNotice('The host controls this room’s queue.'); return; }
    if (focus) { setNotice('End the study session to change the queue.'); return; }
    online.remember(id);
    const next = playNext(queue, index, id);
    player.setQueue(next);
    room.broadcast(snapshot({ queue: next }));
    setNotice(`${title ?? 'Track'} plays next`);
  }

  function clearQueue() {
    if (isGuest || focus) return;
    const next = clearUpcoming(queue, index);
    player.setQueue(next);
    room.broadcast(snapshot({ queue: next }));
  }

  function changePosition(seconds) {
    if (isGuest) return;
    player.seek(seconds);
    room.broadcast(snapshot({ position: seconds }));
  }

  function moveTrack(from, delta) {
    if (isGuest || focus || from + delta <= index || from + delta >= queue.length) return;
    const next = [...queue];
    [next[from], next[from + delta]] = [next[from + delta], next[from]];
    player.setQueue(next);
    room.broadcast(snapshot({ queue: next }));
  }

  // ---------- YouTube tracks ----------

  // The official player reports the real title and length once a video loads.
  function updateVideo({ id, title, artist, duration: length }) {
    if (!isYouTubeTrackId(id)) return;
    const known = catalog[id];
    const next = youtubeTrack({
      id: id.slice(3),
      title: title || known?.title,
      artist: artist || known?.artist,
      duration: length || known?.duration,
    });
    if (!known || known.title !== next.title || known.artist !== next.artist || known.duration !== next.duration) {
      online.update(next);
    }
  }

  // Unplayable videos (embedding disabled, removed…): the host moves on to the next track.
  function videoFailed() {
    if (isGuest || index + 1 >= queue.length) return;
    setTimeout(() => skipLatest.current(1), 1800);
  }

  function videoTracks(videos) {
    const list = videos.map(youtubeTrack);
    online.add(list);
    return list;
  }

  function playVideos(videos, at) {
    const list = videoTracks(videos);
    void select(list.map(item => item.id), at);
  }

  function queueVideoNext(video) {
    const [item] = videoTracks([video]);
    queueNext(item.id, item.title);
  }

  function saveVideo(video) {
    const [item] = videoTracks([video]);
    openPlaylist({ track: item.id });
  }

  function handlePlaying() {
    const id = player.selected.current;
    if (!id || recentTouch.current === id || !catalog[id]) return;
    online.remember(id);
    recentTouch.current = id;
    setRecent(items => [id, ...items.filter(item => item !== id)].slice(0, 18));
  }

  function savePlaylist(event) {
    event.preventDefault();
    const name = playlistName.trim();
    if (!name) return;
    const editing = playlistDialog.playlist;
    const chosenId = playlistDialog.track;
    if (chosenId) online.remember(chosenId);
    if (editing) setPlaylists(items => items.map(item => item.id === editing ? { ...item, name } : item));
    else setPlaylists(items => [...items, { id: clientId(), name, ids: chosenId ? [chosenId] : [] }]);
    setPlaylistDialog(null);
    setNotice(editing ? 'Playlist renamed' : 'Playlist created');
  }

  function addToPlaylist(id, trackId) {
    online.remember(trackId);
    setPlaylists(items => items.map(item => item.id === id
      ? { ...item, ids: [...new Set([...item.ids, trackId])] } : item));
    setPlaylistDialog(null);
    setNotice('Added to playlist');
  }

  function openPlaylist(options = {}) {
    setPlaylistDialog(options);
    setPlaylistName(options.playlist ? playlists.find(item => item.id === options.playlist)?.name ?? '' : '');
  }

  async function copyInvite() {
    const link = new URL(location.href);
    link.searchParams.set('room', room.room.code);
    try {
      await navigator.clipboard.writeText(link.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setNotice(`Room code ${room.room.code}`);
    }
  }

  function rows(ids, removable = false) {
    ids = ids.filter(id => Object.hasOwn(catalog, id));
    if (!ids.length) return <div className="empty"><Disc3 size={28} /><p>No tracks here yet.</p></div>;
    return <div className="track-list">{ids.map((id, at) => {
      const item = catalog[id];
      const active = track.id === id && player.selected.current;
      return <div className={`track-row ${active ? 'selected' : ''}`} key={`${id}-${at}`}>
        <button className="track-main" onClick={() => select(ids, at)} aria-label={`Play ${item.title}`}>
          <span className="row-number">{active && playing ? <AudioLines size={15} /> : String(at + 1).padStart(2, '0')}</span>
          <Art art={item.art} artwork={item.artwork} />
          <span className="track-copy"><strong>{item.title}</strong><span>{item.artist}</span></span>
        </button>
        <span className="track-genre">{item.provider ?? item.genre}</span>
        <span className="track-duration">{item.duration ? formatTime(item.duration) : '—'}</span>
        <IconButton icon={Heart} label={liked.includes(id) ? `Unlike ${item.title}` : `Like ${item.title}`}
          pressed={liked.includes(id)} className="like" onClick={() => like(id)} />
        <IconButton icon={ListStart} label={`Play ${item.title} next`} disabled={isGuest} onClick={() => queueNext(id)} />
        <IconButton icon={removable ? X : ListPlus} label={removable ? `Remove ${item.title} from playlist` : `Add ${item.title} to playlist`}
          onClick={() => removable
            ? setPlaylists(items => items.map(list => list.id === libraryTab ? { ...list, ids: list.ids.filter(value => value !== id) } : list))
            : openPlaylist({ track: id })} />
      </div>;
    })}</div>;
  }

  useMediaSession(track, track.artwork || new URL(artUrl(track.art), location.href).href, playing, isGuest ? null : {
    play: () => { if (player.paused()) void togglePlayback(); },
    pause: () => { if (!player.paused()) void togglePlayback(); },
    previous: () => skip(-1),
    next: () => skip(1),
    seekTo: seconds => changePosition(seconds),
  });

  const results = tracks.filter(item => (filter === 'All' || item.moods.includes(filter))
    && (genre === 'All genres' || item.genre === genre)
    && `${item.title} ${item.artist} ${item.genre}`.toLowerCase().includes(query.trim().toLowerCase()));
  const hour = new Date().getHours();
  const greeting = hour < 5 ? 'Late night' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const recentCards = recent.filter(id => catalog[id]).slice(0, 8);
  // Album-art cards with a hover play button, used for shelves on Discover.
  const shelf = (ids, label) => <div className="shelf" role="list" aria-label={label}>{ids.map((id, at) => {
    const item = catalog[id];
    const active = track.id === id && player.selected.current;
    return <div className={`card ${active ? 'current' : ''}`} role="listitem" key={id}>
      <button className="card-cover" onClick={() => select(ids, at)} aria-label={`Play ${item.title}`}>
        <Art art={item.art} artwork={item.artwork} />
        <span className="card-play" aria-hidden="true">{active && playing ? <AudioLines size={18} /> : <Play size={18} fill="currentColor" />}</span>
      </button>
      <strong>{item.title}</strong><small>{item.artist}</small>
    </div>;
  })}</div>;
  return <div className={`app ${isVideo ? 'with-video' : ''}`} data-page={page}>
    <audio ref={audio} preload="metadata" crossOrigin="anonymous" {...player.audioEvents} />

    {/* YouTube's official player. Always mounted so the iframe is never reloaded; visible while a video is the current track. */}
    <section className={`video-dock ${isVideo ? 'show' : ''}`} aria-label="YouTube player" aria-hidden={!isVideo}>
      <div className="video-label"><span><Youtube size={14} /> YouTube player</span>
        {isVideo && track.sourcePage && <a className="source-link" href={track.sourcePage} target="_blank" rel="noreferrer">Open on YouTube <ExternalLink size={12} /></a>}</div>
      <div className="video-frame" ref={player.videoHost} />
    </section>

    <aside className="sidebar">
      <button className="brand" onClick={() => navigate('Discover')} aria-label="Surround Sound home">
        <span className="brand-icon"><AudioLines size={24} /></span><span>Surround<br />Sound</span>
      </button>
      <nav aria-label="Main navigation">{nav.map(([name, Icon]) =>
        <button key={name} className={page === name ? 'nav-item active' : 'nav-item'}
          aria-current={page === name ? 'page' : undefined} onClick={() => navigate(name)}>
          <Icon size={18} /><span>{name}</span>{page === name && <ChevronRight className="nav-chevron" size={15} />}
        </button>)}</nav>
      <div className="sidebar-library">
        <div><span>Your playlists</span><IconButton icon={Plus} label="Create playlist" onClick={() => openPlaylist()} /></div>
        {playlists.slice(0, 6).map(list => <button key={list.id} onClick={() => { setLibraryTab(list.id); navigate('Library'); }}><ListMusic size={15} />{list.name}</button>)}
      </div>
      <button className={`sidebar-account ${page === 'Account' ? 'active' : ''}`} onClick={() => navigate('Account')}>
        <span className="account-avatar small" aria-hidden="true">{account.user ? account.user.name.slice(0, 1).toUpperCase() : <UserRound size={15} />}</span>
        <span><strong>{account.user ? account.user.name : 'Sign in'}</strong>
          <small>{account.user ? syncLabel(account.sync) : 'Save your library to the cloud'}</small></span>
      </button>
      <button className="sidebar-footer" onClick={() => navigate('Shared Rooms')}><Headphones size={16} /> <span>{room.room ? `Room ${room.room.code}` : 'Listen with a friend'}</span></button>
    </aside>

    <header className={`topbar ${page === 'YouTube' ? 'youtube-topbar' : ''} ${scrolled ? 'scrolled' : ''}`}>
      <div className="top-title"><span className="mobile-brand"><AudioLines size={19} /></span>{page}</div>
      {page !== 'YouTube' && <label className="search"><Search size={18} /><input ref={searchInput} type="search" maxLength={140} placeholder="Search tracks or artists"
        aria-label="Search tracks or artists" value={query} onChange={event => { setQuery(event.target.value); navigate('Discover'); }} /><kbd>/</kbd></label>}
      <button className="top-room" aria-label={room.room ? 'In a room' : 'Listen together'} onClick={() => navigate('Shared Rooms')}><Users size={17} /><span>{room.room ? 'In a room' : 'Listen together'}</span></button>
      <button className="top-account" aria-label={account.user ? `Account: ${account.user.name}` : 'Sign in'} onClick={() => navigate('Account')}>
        {account.user ? <span className="account-avatar small" aria-hidden="true">{account.user.name.slice(0, 1).toUpperCase()}</span> : <UserRound size={17} />}
        <span>{account.user ? firstName : 'Sign in'}</span></button>
    </header>

    <main className="content">
      {page === 'Discover' && <>
        {!query && <h1 className="greeting">{greeting}{firstName ? `, ${firstName}` : ''}</h1>}
        {!query && <section className="hero" aria-label="Featured track">
          <Art art="after-hours" />
          <div className="hero-content">
            <p className="hero-label"><span /> Featured track</p>
            <h1>After hours<span>.</span></h1>
            <p className="hero-description">Last Train Home <span>·</span> Low Meridian</p>
            <button className="primary" onClick={() => select(allIds, 0)}><Play size={17} fill="currentColor" /> Play track</button>
          </div>
        </section>}
        <section className="section live-catalog">
          <div className="section-heading">
            <h2>{query ? 'Audius search' : 'Trending on Audius'}</h2>
            <a href="https://audius.co" target="_blank" rel="noreferrer">Audius <ExternalLink size={13} /></a>
          </div>
          {online.loading ? <p className="muted catalog-status" role="status">Loading tracks…</p>
            : online.error ? <div className="catalog-status"><p className="muted">{online.error}</p><button className="secondary" onClick={online.retry}>Retry</button></div>
            : online.matches.length ? rows(online.matches.slice(0, query ? 20 : 5).map(item => item.id))
            : <p className="muted catalog-status">No full tracks found. Try a different song or artist.</p>}
        </section>
        {!query && recentCards.length > 0 && <section className="section">
          <div className="section-heading"><h2>Jump back in</h2><button className="text-button" onClick={() => { setLibraryTab('Recently played'); navigate('Library'); }}>Show all</button></div>
          {shelf(recentCards, 'Recently played')}
        </section>}
        {!query && <section className="section">
          <div className="section-heading"><h2>Quick picks</h2><span className="count">Surround Sound originals</span></div>
          {shelf(allIds, 'Quick picks')}
        </section>}
        {!query && <section className="section">
          <div className="section-heading"><h2>Find your mood</h2></div>
          <div className="mood-grid">{Object.entries(moods).map(([name, info]) =>
            <button key={name} className={`mood-card ${filter === name ? 'chosen' : ''}`} style={{ '--mood': info.color }}
              onClick={() => { setFilter(filter === name ? 'All' : name); setGenre('All genres'); }}>
              <Art art={info.art} /><span className="mood-content"><strong>{info.title}</strong><small>{info.label}</small></span>
              <ArrowRight size={17} />
            </button>)}</div>
        </section>}
        <section className="section">
          <div className="section-heading"><h2>{query ? 'Surround Sound results' : 'Surround Sound originals'}</h2><span className="count">{results.length} tracks</span></div>
          <div className="filters">
            {['All', ...Object.keys(moods)].map(name => <button key={name} className={filter === name ? 'pill pressed' : 'pill'}
              onClick={() => setFilter(name)}>{name}</button>)}
            <select aria-label="Filter by genre" value={genre} onChange={event => setGenre(event.target.value)}>
              {['All genres', ...new Set(tracks.map(item => item.genre))].map(name => <option key={name}>{name}</option>)}
            </select>
          </div>
          {rows(results.map(item => item.id))}
        </section>
      </>}

      {page === 'YouTube' && <YouTubeMusic isGuest={isGuest} currentId={player.selected.current ? track.id : ''}
        playing={playing} onPlay={playVideos} onPlayNext={queueVideoNext} onSave={saveVideo} />}

      {page === 'Library' && <section className="page-stack">
        <div className="page-intro"><div><h1>Your library</h1><p>{account.user ? <>Synced to your account · {syncLabel(account.sync)}</>
          : <>Saved in this browser. <button className="text-button inline" onClick={() => navigate('Account')}>Sign in</button> to keep it on every device.</>}</p></div>
          <button className="primary" onClick={() => openPlaylist()}><Plus size={18} /> New playlist</button></div>
        <div className="filters library-tabs">{['Liked songs', 'Recently played', ...playlists.map(list => list.id)].map(tab =>
          <button key={tab} className={libraryTab === tab ? 'pill pressed' : 'pill'} onClick={() => setLibraryTab(tab)}>
            {playlists.find(list => list.id === tab)?.name ?? tab}</button>)}</div>
        {playlistDetails && <div className="section-heading"><h2>{playlistDetails.name}</h2>
          <button className="secondary" onClick={() => openPlaylist({ playlist: playlistDetails.id })}>Rename</button></div>}
        {rows(libraryTab === 'Liked songs' ? liked : libraryTab === 'Recently played' ? recent : playlistDetails?.ids ?? [], Boolean(playlistDetails))}
      </section>}

      {page === 'Study Mode' && <section className="page-stack">
        <div className="page-intro"><div><h1>Study Mode</h1><p>Build an instrumental mix that lasts as long as your session.</p></div><Timer size={30} /></div>
        {(focus || guestFocus) ? <div className="surface focus-live">
          <span>{(focus ?? guestFocus).mood} · {(focus ?? guestFocus).minutes} min {room.room && '· In a room'}</span>
          <strong>{formatTime(Math.ceil(focus ? remaining : guestFocus.remaining))}</strong>
          {!isGuest && <div className="button-row">
            <button className="primary" onClick={togglePlayback}>{focus.deadline ? <Pause size={17} /> : <Play size={17} />}
              {focus.deadline ? 'Pause session' : 'Resume session'}</button>
            <button className="secondary" onClick={() => stopFocus()}>End session</button></div>}
        </div> : <>
          <div className="surface settings-grid">
            <div><h2 className="label-heading">Mood</h2><div className="filters">{Object.keys(moods).map(name =>
              <button key={name} className={mood === name ? 'pill pressed' : 'pill'} onClick={() => setMood(name)}>{name}</button>)}</div></div>
            <div><h2 className="label-heading">Duration</h2><div className="filters">{[25, 50].map(value =>
              <button key={value} className={minutes === value ? 'pill pressed' : 'pill'} onClick={() => setMinutes(value)}>{value} min</button>)}</div></div>
          </div>
          <div className="section-heading"><h2>Mix preview</h2><button className="primary" onClick={startFocus} disabled={isGuest}>
            <Play size={16} fill="currentColor" /> {room.room?.key ? 'Start in room' : 'Start session'}</button></div>
          <p className="muted">{mix.queue.length} queued · {mix.repeats ? `${mix.repeats} repeated · ` : ''}{formatTime(mix.duration)} of audio. Playback fades at {minutes}:00.</p>
          <ol className="mix-list">{mix.queue.map((id, at) => <li key={`${id}-${at}`}><span>{byId[id].title}</span><small>{byId[id].artist} · {formatTime(byId[id].duration)}</small></li>)}</ol>
        </>}
      </section>}

      {page === 'Shared Rooms' && <section className="page-stack">
        <div className="page-intro"><div><h1>Shared Rooms</h1><p>Play the same queue with friends. The host controls playback.</p></div><Users size={30} /></div>
        {room.status && <p className="form-error" role="alert">{room.status}</p>}
        {room.room ? <div className="surface room-active">
          <div className="section-heading"><h2>Room {room.room.code}</h2><span className="count">{isGuest ? 'Guest' : 'Host'}</span></div>
          <div className="button-row">
            <button className="primary" onClick={copyInvite}>{copied ? <Check size={16} /> : <Link2 size={16} />}{copied ? 'Copied' : 'Copy invite link'}</button>
            {isGuest && !room.guestAudio && <button className="secondary" onClick={room.enableAudio}><Play size={16} /> Enable room audio</button>}
            <button className="secondary" onClick={room.leave} disabled={room.busy}>{isGuest ? 'Leave room' : 'Close room'}</button>
          </div>
          <div className="room-guests"><h3>Guests ({room.guests.length})</h3>
            {room.guests.length ? <ul>{room.guests.map((name, i) => <li key={`${name}-${i}`}>{name}</li>)}</ul> : <p className="muted">Share the invite link or room code.</p>}</div>
          {guestFocus && <div className="room-timer"><Timer size={19} /> {guestFocus.mood} session <strong>{formatTime(Math.ceil(guestFocus.remaining))}</strong></div>}
          {!isGuest && <button className="text-button" onClick={() => navigate('Study Mode')}>Start a shared study session <ArrowRight size={15} /></button>}
        </div> : <div className="room-grid">
          <div className="surface"><Headphones size={27} /><h2>Host a room</h2><p>Start with the current queue and share a link with a friend.</p>
            <button className="primary" disabled={room.busy} onClick={() => room.create(snapshot())}><Plus size={17} /> Create room</button></div>
          <form className="surface" onSubmit={event => { event.preventDefault(); void room.join(joinCode, joinName); }}>
            <Users size={27} /><h2>Join a room</h2>
            <label>Room code<input value={joinCode} maxLength={8} autoCapitalize="characters" required onChange={event => setJoinCode(event.target.value.toUpperCase())} /></label>
            <label>Display name<input value={joinName} maxLength={28} required onChange={event => setJoinName(event.target.value)} /></label>
            <button className="primary" disabled={room.busy}>Join room <ArrowRight size={16} /></button>
          </form>
        </div>}
      </section>}

      {page === 'Listening Stats' && <StatsPage daily={daily} sessions={sessions} />}

      {page === 'Account' && <AccountPage account={account} install={install}
        counts={{ liked: liked.length, playlists: playlists.length, sessions: sessions.length }} />}
    </main>

    <aside className={`right-panel ${mobilePanel ? 'open' : ''} ${isVideo ? 'with-video' : ''}`} aria-label="Now playing">
      <div className="panel-heading"><span><span className="live-dot" /> Now playing</span><div>
        <IconButton icon={Heart} label={liked.includes(track.id) ? 'Unlike current track' : 'Like current track'} className="like"
          pressed={liked.includes(track.id)} onClick={() => like(track.id)} />
        <IconButton icon={X} label="Close now playing" className="mobile-close" onClick={() => setMobilePanel(false)} /></div></div>
      <Art art={track.art} artwork={track.artwork} className="now-art" />
      <div className="now-track"><h2>{track.title}</h2><p>{track.artist} <span>·</span> {track.genre}</p>
        {track.sourcePage && <a className="source-link" href={track.sourcePage} target="_blank" rel="noreferrer">Open on {track.provider ?? 'source'} <ExternalLink size={13} /></a>}
      </div>
      <div className="panel-tabs" aria-label="Playback views">
        <button onClick={() => setPanel('Queue')} className={panel === 'Queue' ? 'chosen' : ''}><ListMusic size={16} /> Queue</button>
        <button onClick={() => setPanel('Lyrics')} className={panel === 'Lyrics' ? 'chosen' : ''}><Mic2 size={16} /> Lyrics{track.vocals && <span />}</button>
        <button onClick={() => setPanel('Sound')} className={panel === 'Sound' ? 'chosen' : ''}><SlidersHorizontal size={16} /> Sound{sleepTimer.sleep && <span />}</button>
      </div>
      {panel === 'Lyrics' ? <LyricsPanel track={track} position={position} isGuest={isGuest} onSeek={changePosition} />
        : panel === 'Sound' ? <SoundPanel eq={player.eq} onEq={player.setEq} sleep={sleepTimer.sleep}
          sleepLeft={sleepTimer.remaining} onSleep={sleepTimer.setSleep} videoActive={isVideo} />
        : <div className="queue-section"><div className="queue-heading"><h3>Up next</h3>
          {!isGuest && !focus && queue.length > index + 1 && <button className="text-button" onClick={clearQueue}>Clear</button>}</div>
        {queue.length <= index + 1 ? <p className="muted">End of the queue.</p> :
        <div className="queue-list">{queue.slice(index + 1).map((id, i) => {
          const at = index + 1 + i;
          const item = catalog[id];
          if (!item) return null;
          return <div className="queue-row" key={`${id}-${at}`}>
            <button onClick={() => select(queue, at)} disabled={isGuest} aria-label={`Play ${item.title}`}>
              <Art art={item.art} artwork={item.artwork} /><span><strong>{item.title}</strong><small>{item.artist}</small></span></button>
            <span className="queue-duration">{item.duration ? formatTime(item.duration) : '—'}</span>
            {!isGuest && !focus && <div className="queue-actions">
              <IconButton icon={ArrowUp} label={`Move ${item.title} up`} disabled={!i} onClick={() => moveTrack(at, -1)} />
              <IconButton icon={ArrowDown} label={`Move ${item.title} down`} disabled={at === queue.length - 1} onClick={() => moveTrack(at, 1)} />
            </div>}
          </div>;
        })}</div>}</div>}
    </aside>

    <footer className="player-bar" aria-label="Playback controls">
      <button className="player-track" onClick={() => { setMobilePanel(true); setPanel('Queue'); }} aria-label="Open now playing">
        <Art art={track.art} artwork={track.artwork} /><span><strong>{track.title}</strong><small>{track.artist}</small></span></button>
      <div className="transport">
        <div className="transport-buttons">
          <IconButton icon={Shuffle} label="Shuffle" pressed={player.shuffle} disabled={isGuest || Boolean(focus)} onClick={() => player.setShuffle(!player.shuffle)} />
          <IconButton icon={SkipBack} label="Previous track" disabled={isGuest} onClick={() => skip(-1)} />
          <IconButton icon={playing ? Pause : Play} label={isGuest ? (playing ? 'Room audio on' : 'Enable room audio') : playing ? 'Pause' : 'Play'}
            disabled={isGuest && playing} className="play-toggle" onClick={togglePlayback} />
          <IconButton icon={SkipForward} label="Next track" disabled={isGuest} onClick={() => skip(1)} />
          <IconButton icon={Repeat2} label="Repeat current track" pressed={player.repeat} disabled={isGuest || Boolean(focus)} onClick={() => player.setRepeat(!player.repeat)} />
        </div>
        <div className="progress"><span>{formatTime(position)}</span>
          <input type="range" aria-label="Seek track" min={0} max={duration || 1} step={0.1} value={Math.min(position, duration || 0)}
            disabled={isGuest || !duration} style={{ '--fill': `${duration ? Math.min(100, position / duration * 100) : 0}%` }}
            onChange={event => changePosition(Number(event.target.value))} />
          <span>{duration ? formatTime(duration) : '—'}</span></div>
      </div>
      <div className="volume">
        <IconButton icon={Mic2} label="Show lyrics" pressed={panel === 'Lyrics'} onClick={() => { setPanel(panel === 'Lyrics' ? 'Queue' : 'Lyrics'); setMobilePanel(true); }} />
        <IconButton icon={player.muted ? VolumeX : Volume2} label={player.muted ? 'Unmute' : 'Mute'} onClick={() => player.setMuted(!player.muted)} />
        <input type="range" aria-label="Volume" min={0} max={1} step={0.01} value={player.muted ? 0 : player.level}
          style={{ '--fill': `${(player.muted ? 0 : player.level) * 100}%` }}
          onChange={event => { player.setMuted(false); player.setLevel(Number(event.target.value)); }} />
      </div>
    </footer>
    {isGuest && (!room.guestAudio || (hostPlaying && !playing && player.errorKind === PlayerError.blocked)) &&
      <div className="guest-banner" role="status"><Headphones size={18} />
        <span>{room.guestAudio ? 'Your browser paused room audio.' : 'You joined the room. Your browser needs one tap to play audio.'}</span>
        <button className="primary" onClick={room.enableAudio}><Play size={15} fill="currentColor" /> Enable room audio</button></div>}
    {(notice || player.error) && <div className="toast" role="status">{player.error ? <CircleHelp size={18} /> : <Check size={18} />}
      <span>{player.error || notice}</span>
      {player.errorKind === PlayerError.stream && !isGuest &&
        <button className="secondary toast-action" onClick={() => select(allIds, 0)}>Play a built-in track</button>}
      {player.errorKind === PlayerError.blocked && !isGuest &&
        <button className="secondary toast-action" onClick={togglePlayback}>Play</button>}
      <IconButton icon={X} label="Dismiss message" onClick={() => { setNotice(''); player.setError(''); }} /></div>}

    {playlistDialog && <div className="modal-overlay" onClick={event => event.target === event.currentTarget && setPlaylistDialog(null)}>
      <form role="dialog" aria-modal="true" aria-labelledby="playlist-dialog-title" className="surface dialog" onSubmit={savePlaylist}>
        <div className="section-heading"><h2 id="playlist-dialog-title">{playlistDialog.playlist ? 'Rename playlist' : playlistDialog.track ? 'Add to playlist' : 'New playlist'}</h2>
          <IconButton icon={X} label="Close playlist dialog" onClick={() => setPlaylistDialog(null)} /></div>
        {playlistDialog.track && playlists.length > 0 && <div className="dialog-choices">
          {playlists.map(list => <button className="secondary" type="button" key={list.id} onClick={() => addToPlaylist(list.id, playlistDialog.track)}>
            <ListMusic size={16} /> {list.name}</button>)}</div>}
        <label>{playlistDialog.playlist ? 'Playlist name' : 'New playlist name'}<input autoFocus maxLength={48} value={playlistName}
          onChange={event => setPlaylistName(event.target.value)} required /></label>
        <button className="primary">{playlistDialog.playlist ? 'Save name' : 'Create playlist'}</button>
      </form>
    </div>}
  </div>;
}

// Installable app: cache the app shell for offline launch (production builds only).
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

createRoot(document.getElementById('root')).render(<App />);
