import { useEffect, useRef, useState } from 'react';
import { isAudiusId, isPlayableId, tracks } from './catalog';
import { audiusStream } from './audius.js';
import { canSeekTo, cleanEq, eqBands, fullySeekable } from './sound.js';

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
};

export function usePlayer(catalog) {
  const audio = useRef(null);
  const selected = useRef('');
  const graph = useRef(null);
  const pending = useRef(null);
  const blobs = useRef(new Map());
  const swapping = useRef('');
  const [queue, setQueue] = useState(tracks.map(track => track.id));
  const [index, setIndex] = useState(0);
  const [position, setPosition] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [level, setLevel] = useSaved('volume', 0.82);
  const [eq, setEqState] = useSaved('eq', { bass: 0, mid: 0, treble: 0 });
  const [muted, setMuted] = useState(false);
  const [error, setErrorText] = useState('');
  const [errorKind, setErrorKind] = useState('');
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const track = catalog[queue[index]] ?? tracks[0];

  function setError(message, kind = '') {
    setErrorText(message);
    setErrorKind(message ? kind : '');
  }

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
    const nodes = graph.current;
    const volume = muted ? 0 : level;
    if (!nodes) {
      audio.current.volume = volume;
      return;
    }
    const current = nodes.context.currentTime;
    nodes.gain.gain.cancelScheduledValues(current);
    nodes.gain.gain.setValueAtTime(fadeSeconds ? nodes.gain.gain.value : volume, current);
    if (fadeSeconds) nodes.gain.gain.linearRampToValueAtTime(0, current + fadeSeconds);
  }

  useEffect(() => { adjustVolume(); }, [level, muted]);

  // Some hosts ignore HTTP Range requests, which makes MP3s unseekable.
  // For built-in tracks, load the file into memory once; blob URLs always seek.
  async function makeSeekable(id) {
    if (isAudiusId(id) || swapping.current === id) return;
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
    const element = audio.current;
    const duration = Number.isFinite(element.duration) ? element.duration : Infinity;
    const desired = Math.min(duration, Math.max(0, seconds));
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
    const element = audio.current;
    if (!isPlayableId(id)) return Promise.resolve(false);
    setError('');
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

  useEffect(() => () => { for (const url of blobs.current.values()) URL.revokeObjectURL(url); }, []);

  return { audio, selected, queue, setQueue, index, setIndex, position, setPosition, playing, setPlaying, track,
    level, setLevel, muted, setMuted, repeat, setRepeat, shuffle, setShuffle, error, errorKind, setError,
    eq, setEq, select, toggle, seek, useMetadata, reportLoadError, fade: adjustVolume };
}
