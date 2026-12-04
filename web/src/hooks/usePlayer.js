import { useEffect, useRef, useState } from 'react';
import { isAudiusId, isPlayableId, isYouTubeTrackId, tracks } from '../lib/catalog.js';
import { audiusStream } from '../lib/audius.js';
import { canSeekTo, cleanEq, eqBands, fullySeekable } from '../lib/sound.js';
import { YT_STATE, loadYouTubeApi, youtubeErrorMessage } from '../lib/youtubeEngine.js';

const localUrl = id => `/audio/${id}.mp3`;
const audioUrl = id => isAudiusId(id) ? audiusStream(id) : localUrl(id);

export function useSaved(key, fallback) {
  const [value, setValue] = useState(() => {
    try { return JSON.parse(localStorage.getItem(`surround-${key}`)) ?? fallback; }
    catch { return fallback; }
  });
  useEffect(() => {
    try { localStorage.setItem(`surround-${key}`, JSON.stringify(value)); }
    catch { /* Playback still works when browser storage is disabled. */ }
  }, [key, value]);
  return [value, setValue];
}

// Error kinds let the UI offer the right recovery action.
export const PlayerError = {
  blocked: 'blocked', // browser needs a tap before audio can start
  stream: 'stream', // an external (Audius) stream failed
  local: 'local', // a built-in file failed
  video: 'video', // a YouTube video cannot play here
};

/**
 * One player with two engines:
 *  - 'audio'   — the <audio> element (built-in tracks and Audius), with Web Audio EQ
 *  - 'youtube' — YouTube's official IFrame player, shown in the video dock
 * main.jsx talks to the engine-neutral API (paused, currentTime, pause, select, seek…).
 *
 * callbacks: { onPlaying(id), onEnded(), onVideoData({ id, title, artist, duration }), onVideoError() }
 */
export function usePlayer(catalog, callbacks = {}) {
  const events = useRef(callbacks);
  events.current = callbacks;
  const audio = useRef(null);
  const selected = useRef('');
  const graph = useRef(null);
  const pending = useRef(null);
  const blobs = useRef(new Map());
  const swapping = useRef('');
  const videoHost = useRef(null);
  const yt = useRef(null);
  const ytPlayer = useRef(null);
  const ytState = useRef(YT_STATE.unstarted);
  const ytFade = useRef(null);
  const waiters = useRef([]);
  const engineRef = useRef('audio');
  const [engine, setEngineState] = useState('audio');
  const [mediaDuration, setMediaDuration] = useState(0);
  const [queue, setQueue] = useState(tracks.map(track => track.id));
  const [index, setIndex] = useState(0);
  const [position, setPosition] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [level, setLevel] = useSaved('volume', 0.82);
  const [eq, setEqState] = useSaved('eq', { bass: 0, mid: 0, treble: 0 });
  const [muted, setMuted] = useState(false);
  const volume = useRef({ level, muted });
  volume.current = { level, muted };
  const [error, setErrorText] = useState('');
  const [errorKind, setErrorKind] = useState('');
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const track = catalog[queue[index]] ?? tracks[0];
  const duration = engine === 'youtube' ? (mediaDuration || track.duration || 0) : track.duration;

  function setError(message, kind = '') {
    setErrorText(message);
    setErrorKind(message ? kind : '');
  }

  // ---------- engine switching ----------

  function setEngine(next) {
    if (engineRef.current === next) return;
    if (next === 'audio') ytPlayer.current?.pauseVideo?.();
    else audio.current.pause();
    engineRef.current = next;
    setEngineState(next);
  }

  // ---------- YouTube engine ----------

  function getYouTube() {
    if (yt.current) return yt.current;
    yt.current = loadYouTubeApi().then(YT => new Promise((resolve, reject) => {
      const host = videoHost.current;
      if (!host) { reject(new Error('Video dock missing')); return; }
      // React never renders inside the host, so YouTube can own this node.
      const mount = document.createElement('div');
      host.replaceChildren(mount);
      const player = new YT.Player(mount, {
        width: '100%',
        height: '100%',
        playerVars: { playsinline: 1, rel: 0, origin: location.origin },
        events: {
          onReady: () => { ytPlayer.current = player; applyYouTubeVolume(); resolve(player); },
          onStateChange: event => handleYouTubeState(event.data),
          onError: event => handleYouTubeError(event.data),
        },
      });
    }));
    yt.current.catch(() => { yt.current = null; });
    return yt.current;
  }

  // Load the player shortly after start-up so a tap can start a video immediately.
  useEffect(() => {
    const timer = setTimeout(() => { getYouTube().catch(() => {}); }, 2000);
    return () => clearTimeout(timer);
  }, []);

  function settle(ok) {
    const list = waiters.current;
    waiters.current = [];
    list.forEach(done => done(ok));
  }

  function handleYouTubeState(state) {
    ytState.current = state;
    if (state === YT_STATE.playing) settle(true);
    if (engineRef.current !== 'youtube') return;
    const player = ytPlayer.current;
    if (state === YT_STATE.playing) {
      setPlaying(true);
      setError('');
      const length = player.getDuration?.() ?? 0;
      if (length > 0) setMediaDuration(length);
      const data = player.getVideoData?.() ?? {};
      events.current.onVideoData?.({ id: selected.current, title: data.title, artist: data.author, duration: length });
      events.current.onPlaying?.(selected.current);
    } else if (state === YT_STATE.ended) {
      setPlaying(false);
      events.current.onEnded?.();
    } else if (state !== YT_STATE.buffering) {
      setPlaying(false);
    }
  }

  function handleYouTubeError(code) {
    settle(false);
    if (engineRef.current !== 'youtube') return;
    setPlaying(false);
    setError(youtubeErrorMessage(code), PlayerError.video);
    events.current.onVideoError?.();
  }

  // Resolves true once YouTube reports PLAYING; flags a blocked autoplay otherwise.
  function confirmPlaying() {
    if (ytState.current === YT_STATE.playing) return Promise.resolve(true);
    return new Promise(resolve => {
      const timer = setTimeout(() => {
        waiters.current = waiters.current.filter(item => item !== done);
        const stuck = ![YT_STATE.buffering, YT_STATE.playing].includes(ytState.current);
        if (stuck && engineRef.current === 'youtube') {
          setError('Your browser blocked autoplay. Tap play on the video to start it.', PlayerError.blocked);
        }
        resolve(!stuck);
      }, 5000);
      function done(ok) { clearTimeout(timer); resolve(ok); }
      waiters.current.push(done);
    });
  }

  function applyYouTubeVolume() {
    const player = ytPlayer.current;
    if (!player?.setVolume) return;
    clearInterval(ytFade.current);
    player.setVolume(Math.round(volume.current.level * 100));
    if (volume.current.muted) player.mute(); else player.unMute();
  }

  function selectVideo(ids, trackIndex, seconds, play) {
    const id = ids[trackIndex];
    const start = Math.max(0, seconds);
    setError('');
    setEngine('youtube');
    setQueue(ids);
    setIndex(trackIndex);
    setPosition(start);
    const fresh = selected.current !== id;
    if (fresh) {
      selected.current = id;
      pending.current = null;
      setMediaDuration(catalog[id]?.duration || 0);
    }
    const options = { videoId: id.slice(3), startSeconds: start };
    return getYouTube().then(player => {
      if (selected.current !== id) return false;
      const cued = [YT_STATE.cued, YT_STATE.unstarted].includes(ytState.current);
      if (fresh || (!play && cued)) {
        ytState.current = YT_STATE.unstarted;
        if (play) player.loadVideoById(options); else player.cueVideoById(options);
      } else {
        player.seekTo(start, true);
        if (play) player.playVideo(); else player.pauseVideo();
      }
      applyYouTubeVolume();
      return play ? confirmPlaying() : true;
    }).catch(() => {
      setError('The YouTube player could not load. Check your connection or play a built-in track.', PlayerError.video);
      return false;
    });
  }

  // Keep the seek bar moving while a video plays.
  useEffect(() => {
    if (engine !== 'youtube') return;
    const timer = setInterval(() => {
      const player = ytPlayer.current;
      if (!player?.getCurrentTime || ytState.current === YT_STATE.unstarted) return;
      setPosition(player.getCurrentTime());
      const length = player.getDuration?.() ?? 0;
      if (length > 0) setMediaDuration(current => Math.abs(current - length) > 0.5 ? length : current);
    }, 250);
    return () => clearInterval(timer);
  }, [engine]);

  // ---------- audio engine ----------

  // source → bass → mid → treble → volume → speakers
  function getGraph() {
    if (graph.current) return graph.current;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    const context = new AudioContext();
    const source = context.createMediaElementSource(audio.current);
    const filters = eqBands.map(band => {
      const filter = context.createBiquadFilter();
      filter.type = band.type;
      filter.frequency.value = band.frequency;
      if (band.type === 'peaking') filter.Q.value = 0.9;
      return filter;
    });
    const gain = context.createGain();
    [source, ...filters, gain].reduce((from, to) => from.connect(to));
    gain.connect(context.destination);
    gain.gain.value = muted ? 0 : level;
    graph.current = { context, gain, filters };
    applyEq(eq);
    return graph.current;
  }

  function applyEq(values) {
    const nodes = graph.current;
    if (!nodes) return;
    const clean = cleanEq(values);
    eqBands.forEach((band, i) => nodes.filters[i].gain.setTargetAtTime(clean[band.key], nodes.context.currentTime, 0.03));
  }

  function setEq(values) {
    const clean = cleanEq(values);
    setEqState(clean);
    applyEq(clean);
  }

  function adjustVolume(fadeSeconds = 0) {
    clearInterval(ytFade.current);
    if (engineRef.current === 'youtube' && ytPlayer.current?.setVolume) {
      if (!fadeSeconds) { applyYouTubeVolume(); return; }
      const player = ytPlayer.current;
      const from = player.getVolume();
      const began = performance.now();
      ytFade.current = setInterval(() => {
        const progress = Math.min(1, (performance.now() - began) / (fadeSeconds * 1000));
        player.setVolume(Math.round(from * (1 - progress)));
        if (progress >= 1) clearInterval(ytFade.current);
      }, 100);
      return;
    }
    const nodes = graph.current;
    const target = muted ? 0 : level;
    if (!nodes) {
      audio.current.volume = target;
      return;
    }
    const current = nodes.context.currentTime;
    nodes.gain.gain.cancelScheduledValues(current);
    nodes.gain.gain.setValueAtTime(fadeSeconds ? nodes.gain.gain.value : target, current);
    if (fadeSeconds) nodes.gain.gain.linearRampToValueAtTime(0, current + fadeSeconds);
  }

  useEffect(() => {
    adjustVolume();
    applyYouTubeVolume();
  }, [level, muted]);

  // Some hosts ignore HTTP Range requests, which makes MP3s unseekable.
  // For built-in tracks, load the file into memory once; blob URLs always seek.
  async function makeSeekable(id) {
    if (isAudiusId(id) || isYouTubeTrackId(id) || swapping.current === id) return;
    const element = audio.current;
    if (element.src.startsWith('blob:')) return;
    swapping.current = id;
    try {
      let url = blobs.current.get(id);
      if (!url) {
        const response = await fetch(localUrl(id));
        if (!response.ok) throw new Error('missing');
        url = URL.createObjectURL(await response.blob());
        blobs.current.set(id, url);
      }
      if (selected.current !== id) return;
      const resume = !element.paused;
      if (pending.current === null) pending.current = element.currentTime;
      element.src = url;
      if (resume) element.play().catch(() => {});
    } catch {
      /* Keep the streamed file; seeking may be limited but playback continues. */
    } finally {
      if (swapping.current === id) swapping.current = '';
    }
  }

  function seek(seconds) {
    if (engineRef.current === 'youtube') {
      const limit = duration || Infinity;
      const desired = Math.min(limit, Math.max(0, seconds));
      const player = ytPlayer.current;
      if (player) {
        if ([YT_STATE.cued, YT_STATE.unstarted].includes(ytState.current)) {
          player.cueVideoById({ videoId: selected.current.slice(3), startSeconds: desired });
        } else {
          player.seekTo(desired, true);
        }
      }
      setPosition(desired);
      return;
    }
    const element = audio.current;
    const length = Number.isFinite(element.duration) ? element.duration : Infinity;
    const desired = Math.min(length, Math.max(0, seconds));
    if (element.readyState < 1 || swapping.current) {
      pending.current = desired;
    } else {
      pending.current = null;
      element.currentTime = desired;
      if (!canSeekTo(element.seekable, desired)) {
        pending.current = desired;
        void makeSeekable(selected.current);
      }
    }
    setPosition(desired);
  }

  function start(userGesture = false) {
    setError('');
    if (userGesture) {
      try { getGraph()?.context.resume().catch(() => {}); }
      catch { /* Use the media element if a graph cannot be created. */ }
    }
    return audio.current.play().then(() => true).catch(error => {
      if (error.name === 'NotAllowedError') setError('Tap play to enable audio on this device.', PlayerError.blocked);
      else if (error.name !== 'AbortError') reportLoadError();
      return false;
    });
  }

  function reportLoadError() {
    const id = selected.current;
    if (!id) return;
    if (isAudiusId(id)) setError('This Audius stream is unavailable right now. Try another track or a built-in one.', PlayerError.stream);
    else setError('This audio file could not load. Try another track.', PlayerError.local);
  }

  function select(ids, trackIndex, seconds = 0, play = true, userGesture = false) {
    const id = ids[trackIndex];
    if (!isPlayableId(id)) return Promise.resolve(false);
    if (isYouTubeTrackId(id)) return selectVideo(ids, trackIndex, seconds, play);
    const element = audio.current;
    setError('');
    setEngine('audio');
    if (selected.current !== id) {
      selected.current = id;
      pending.current = null;
      element.src = blobs.current.get(id) ?? audioUrl(id);
    }
    setQueue(ids);
    setIndex(trackIndex);
    seek(seconds);
    if (play) return start(userGesture);
    element.pause();
    return Promise.resolve(true);
  }

  function toggle() {
    if (!selected.current) return select(queue, index, position, true, true);
    if (engineRef.current === 'youtube') {
      const player = ytPlayer.current;
      if (!player) return select(queue, index, position, true, true);
      if (paused()) {
        setError('');
        player.playVideo();
        return confirmPlaying();
      }
      player.pauseVideo();
      return Promise.resolve(false);
    }
    if (audio.current.paused) return start(true);
    audio.current.pause();
    return Promise.resolve(false);
  }

  function useMetadata() {
    const element = audio.current;
    const id = selected.current;
    if (pending.current !== null) {
      const desired = Math.min(element.duration, pending.current);
      element.currentTime = desired;
      if (canSeekTo(element.seekable, desired) || element.src.startsWith('blob:')) pending.current = null;
    }
    if (id && !isAudiusId(id) && !element.src.startsWith('blob:') && !fullySeekable(element.seekable, element.duration)) {
      void makeSeekable(id);
    }
  }

  // ---------- engine-neutral API ----------

  function paused() {
    if (engineRef.current === 'youtube') return ![YT_STATE.playing, YT_STATE.buffering].includes(ytState.current);
    return audio.current?.paused ?? true;
  }

  function currentTime() {
    if (engineRef.current === 'youtube') return ytPlayer.current?.getCurrentTime?.() ?? position;
    return audio.current?.currentTime ?? position;
  }

  function pause() {
    if (engineRef.current === 'youtube') ytPlayer.current?.pauseVideo?.();
    else audio.current?.pause();
  }

  /** True while sound is actually coming out (used for listening stats). */
  function isAudible() {
    if (engineRef.current === 'youtube') return ytState.current === YT_STATE.playing;
    const element = audio.current;
    return Boolean(element && !element.paused && !element.seeking && element.readyState >= 3);
  }

  const isAudio = () => engineRef.current === 'audio';
  const audioEvents = {
    onLoadedMetadata: () => { if (isAudio()) useMetadata(); },
    onTimeUpdate: event => { if (isAudio()) setPosition(event.currentTarget.currentTime); },
    onPlaying: () => {
      if (!isAudio()) return;
      setPlaying(true);
      events.current.onPlaying?.(selected.current);
    },
    onPause: () => { if (isAudio()) setPlaying(false); },
    onWaiting: () => { if (isAudio()) setPlaying(false); },
    onEnded: () => { if (isAudio()) events.current.onEnded?.(); },
    onError: () => { if (isAudio()) reportLoadError(); },
  };

  useEffect(() => () => {
    clearInterval(ytFade.current);
    for (const url of blobs.current.values()) URL.revokeObjectURL(url);
  }, []);

  return { audio, audioEvents, videoHost, engine, selected, queue, setQueue, index, setIndex, position, setPosition,
    playing, track, duration, level, setLevel, muted, setMuted, repeat, setRepeat, shuffle, setShuffle,
    error, errorKind, setError, eq, setEq, select, toggle, seek, pause, paused, currentTime, isAudible,
    fade: adjustVolume };
}
