import { useEffect, useRef, useState } from 'react';
import { Mic2 } from 'lucide-react';
import { formatTime, parseLyrics, tracks } from '../lib/catalog.js';
import { lyricIndex } from '../lib/sound.js';

const withLyrics = tracks.filter(item => item.vocals).map(item => item.title);

function useLyrics(track) {
  const [state, setState] = useState({ id: '', lines: [], loading: false });
  useEffect(() => {
    if (!track.vocals) { setState({ id: track.id, lines: [], loading: false }); return; }
    setState({ id: track.id, lines: [], loading: true });
    const controller = new AbortController();
    fetch(`/lyrics/${track.id}.lrc`, { signal: controller.signal })
      .then(response => response.ok ? response.text() : '')
      .then(text => setState({ id: track.id, lines: parseLyrics(text), loading: false }))
      .catch(() => { if (!controller.signal.aborted) setState({ id: track.id, lines: [], loading: false }); });
    return () => controller.abort();
  }, [track.id, track.vocals]);
  return state.id === track.id ? state : { lines: [], loading: Boolean(track.vocals) };
}

export function LyricsPanel({ track, position, isGuest, onSeek }) {
  const { lines, loading } = useLyrics(track);
  const current = lyricIndex(lines, position);
  const active = useRef(null);

  useEffect(() => {
    const line = active.current;
    if (!line) return;
    line.parentElement.scrollTo({ top: Math.max(0, line.offsetTop - 48), behavior: 'smooth' });
  }, [current]);

  if (loading) return <div className="lyrics-section"><p className="muted" role="status">Loading lyrics…</p></div>;
  if (!lines.length) return <div className="lyrics-section"><div className="empty"><Mic2 size={24} />
    <p>No timed lyrics for this track.</p>
    <small>Timed lyrics are available for {withLyrics.join(' and ')}.</small></div></div>;

  return <div className="lyrics-section">
    <h3>Synced lyrics</h3>
    {isGuest && <p className="muted lyric-hint">The host controls seeking. Lines follow the room.</p>}
    <div className="lyrics-list">{lines.map((line, i) =>
      <button ref={i === current ? active : null} className={i === current ? 'current' : ''} key={`${line.at}-${i}`}
        aria-current={i === current ? 'true' : undefined} onClick={() => onSeek(line.at)} disabled={isGuest}
        aria-label={`Jump to ${formatTime(line.at)}: ${line.text}`}>
        <small>{formatTime(line.at)}</small>{line.text}</button>)}</div>
  </div>;
}
