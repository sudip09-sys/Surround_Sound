import { useEffect, useRef, useState } from 'react';
import { isAudiusId, isPlayableId, tracks } from './catalog';
import { audiusStream } from './audius.js';

const audioUrl = id => isAudiusId(id) ? audiusStream(id) : `/audio/${id}.mp3`;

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

export function usePlayer(catalog) {
  const audio = useRef(null);
  const selected = useRef('');
  const graph = useRef(null);
  const pending = useRef(null);
  const [queue, setQueue] = useState(tracks.map(track => track.id));
  const [index, setIndex] = useState(0);
  const [position, setPosition] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [level, setLevel] = useSaved('volume', 0.82);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState('');
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const track = catalog[queue[index]] ?? tracks[0];

  function getGraph() {
    if (graph.current) return graph.current;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    const context = new AudioContext();
    const source = context.createMediaElementSource(audio.current);
    const gain = context.createGain();
    source.connect(gain).connect(context.destination);
    gain.gain.value = muted ? 0 : level;
    graph.current = { context, gain };
    return graph.current;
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

  function seek(seconds) {
    const element = audio.current;
    const duration = Number.isFinite(element.duration) ? element.duration : Infinity;
    const desired = Math.min(duration, Math.max(0, seconds));
    pending.current = element.readyState < 1 ? desired : null;
    if (pending.current === null) element.currentTime = desired;
    setPosition(desired);
  }

  function start(userGesture = false) {
    setError('');
    if (userGesture) {
      try { getGraph()?.context.resume().catch(() => {}); }
      catch { /* Use the media element if a graph cannot be created. */ }
    }
    return audio.current.play().then(() => true).catch(error => {
      if (error.name !== 'AbortError') {
        setError(error.name === 'NotAllowedError' ? 'Tap play to enable audio on this device.' : 'This track could not play. Try another track.');
      }
      return false;
    });
  }

  function select(ids, trackIndex, seconds = 0, play = true, userGesture = false) {
    const id = ids[trackIndex];
    const element = audio.current;
    if (!isPlayableId(id)) return Promise.resolve(false);
    setError('');
    if (selected.current !== id) {
      selected.current = id;
      pending.current = null;
      element.src = audioUrl(id);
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
    if (pending.current !== null) {
      element.currentTime = Math.min(element.duration, pending.current);
      pending.current = null;
    }
  }

  return { audio, selected, queue, setQueue, index, setIndex, position, setPosition, playing, setPlaying, track,
    level, setLevel, muted, setMuted, repeat, setRepeat, shuffle, setShuffle, error, setError,
    select, toggle, seek, useMetadata, fade: adjustVolume };
}
