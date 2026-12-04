import { useEffect, useRef, useState } from 'react';
import { Check, CircleHelp, Headphones, Play, X } from 'lucide-react';
import { createMix, isYouTubeTrackId, tracks } from './lib/catalog.js';
import { clientId } from './lib/clientId.js';
import { clearUpcoming, playNext } from './lib/sound.js';
import { planGuestSync } from './lib/sync.js';
import { youtubeTrack } from './lib/youtube.js';
import { useAccount } from './hooks/useAccount.js';
import { useInstallPrompt } from './hooks/useInstallPrompt.js';
import { useMediaSession } from './hooks/useMediaSession.js';
import { useOnlineCatalog } from './hooks/useOnlineCatalog.js';
import { PlaybackContext } from './hooks/usePlayback.js';
import { PlayerError, usePlayer, useSaved } from './hooks/usePlayer.js';
import { useRooms } from './hooks/useRooms.js';
import { useSleepTimer } from './hooks/useSleepTimer.js';
import { artUrl, IconButton } from './components/common';
import { NowPlaying } from './components/NowPlaying';
import { PlayerBar } from './components/PlayerBar';
import { PlaylistDialog } from './components/PlaylistDialog';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { VideoDock } from './components/VideoDock';
import { AccountPage } from './pages/AccountPage';
import { DiscoverPage } from './pages/DiscoverPage';
import { LibraryPage } from './pages/LibraryPage';
import { RoomsPage } from './pages/RoomsPage';
import { StatsPage, dayKey } from './pages/StatsPage';
import { StudyPage } from './pages/StudyPage';
import { YouTubePage } from './pages/YouTubePage';

const allIds = tracks.map(item => item.id);

/** Owns playback, rooms, study sessions and the library; the pages and panels only display them. */
export function App() {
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

  function removeFromPlaylist(listId, trackId) {
    setPlaylists(items => items.map(list => list.id === listId ? { ...list, ids: list.ids.filter(value => value !== trackId) } : list));
  }

  function openLibrary(tab) {
    setLibraryTab(tab);
    navigate('Library');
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

  useMediaSession(track, track.artwork || new URL(artUrl(track.art), location.href).href, playing, isGuest ? null : {
    play: () => { if (player.paused()) void togglePlayback(); },
    pause: () => { if (!player.paused()) void togglePlayback(); },
    previous: () => skip(-1),
    next: () => skip(1),
    seekTo: seconds => changePosition(seconds),
  });

  const playback = {
    catalog, currentId: player.selected.current ? track.id : '', playing, liked, isGuest,
    select, like, queueNext, openPlaylist,
  };
  const openNowPlaying = nextPanel => { setPanel(nextPanel); setMobilePanel(true); };

  return <PlaybackContext.Provider value={playback}>
    <div className={`app ${isVideo ? 'with-video' : ''}`} data-page={page}>
      <audio ref={audio} preload="metadata" crossOrigin="anonymous" {...player.audioEvents} />
      <VideoDock hostRef={player.videoHost} visible={isVideo} sourcePage={track.sourcePage} />

      <Sidebar page={page} onNavigate={navigate} playlists={playlists} onOpenPlaylist={openLibrary}
        onNewPlaylist={() => openPlaylist()} account={account} roomCode={room.room?.code} />
      <TopBar page={page} query={query} onQuery={setQuery} searchRef={searchInput} scrolled={scrolled}
        inRoom={Boolean(room.room)} user={account.user} onNavigate={navigate} />

      <main className="content">
        {page === 'Discover' && <DiscoverPage query={query} firstName={firstName} online={online} recent={recent}
          filter={filter} onFilter={setFilter} genre={genre} onGenre={setGenre}
          onPlayFeatured={() => select(allIds, 0)} onShowRecent={() => openLibrary('Recently played')} />}
        {page === 'YouTube' && <YouTubePage isGuest={isGuest} currentId={playback.currentId} playing={playing}
          onPlay={playVideos} onPlayNext={queueVideoNext} onSave={saveVideo} />}
        {page === 'Library' && <LibraryPage tab={libraryTab} onTab={setLibraryTab} liked={liked} recent={recent}
          playlists={playlists} account={account} onSignIn={() => navigate('Account')} onNewPlaylist={() => openPlaylist()}
          onRename={id => openPlaylist({ playlist: id })} onRemove={removeFromPlaylist} />}
        {page === 'Study Mode' && <StudyPage session={focus} remaining={remaining} guestSession={guestFocus}
          inRoom={Boolean(room.room)} isHost={Boolean(room.room?.key)} isGuest={isGuest} mood={mood} onMood={setMood}
          minutes={minutes} onMinutes={setMinutes} mix={mix} onStart={startFocus} onToggle={togglePlayback} onEnd={() => stopFocus()} />}
        {page === 'Shared Rooms' && <RoomsPage room={room} isGuest={isGuest} guestSession={guestFocus} copied={copied}
          onCopy={copyInvite} onCreate={() => room.create(snapshot())} joinCode={joinCode} onJoinCode={setJoinCode}
          joinName={joinName} onJoinName={setJoinName} onStudy={() => navigate('Study Mode')} />}
        {page === 'Listening Stats' && <StatsPage daily={daily} sessions={sessions} synced={Boolean(account.user)} />}
        {page === 'Account' && <AccountPage account={account} install={install}
          counts={{ liked: liked.length, playlists: playlists.length, sessions: sessions.length }} />}
      </main>

      <NowPlaying open={mobilePanel} onClose={() => setMobilePanel(false)} isVideo={isVideo} track={track}
        liked={liked.includes(track.id)} onLike={() => like(track.id)} panel={panel} onPanel={setPanel}
        position={position} isGuest={isGuest} onSeek={changePosition} player={player} sleepTimer={sleepTimer}
        queue={queue} index={index} catalog={catalog} locked={Boolean(focus)}
        onPlayAt={at => select(queue, at)} onClear={clearQueue} onMove={moveTrack} />
      <PlayerBar player={player} track={track} playing={playing} position={position} duration={duration}
        isGuest={isGuest} locked={Boolean(focus)} lyricsOpen={panel === 'Lyrics'}
        onOpen={() => openNowPlaying('Queue')} onToggleLyrics={() => openNowPlaying(panel === 'Lyrics' ? 'Queue' : 'Lyrics')}
        onToggle={togglePlayback} onSkip={step => skip(step)} onSeek={changePosition} />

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
      {playlistDialog && <PlaylistDialog dialog={playlistDialog} name={playlistName} onName={setPlaylistName}
        playlists={playlists} onSubmit={savePlaylist} onAddTo={addToPlaylist} onClose={() => setPlaylistDialog(null)} />}
    </div>
  </PlaybackContext.Provider>;
}
