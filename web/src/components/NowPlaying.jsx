import { ArrowDown, ArrowUp, ExternalLink, Heart, ListMusic, Mic2, SlidersHorizontal, X } from 'lucide-react';
import { formatTime } from '../lib/catalog.js';
import { Art, IconButton } from './common';
import { LyricsPanel } from './LyricsPanel';
import { SoundPanel } from './SoundPanel';

/** The right-hand panel: current track, then the queue, lyrics or sound settings. */
export function NowPlaying({
  open, onClose, isVideo, track, liked, onLike, panel, onPanel, position, isGuest, onSeek,
  player, sleepTimer, queue, index, catalog, locked, onPlayAt, onClear, onMove,
}) {
  const upcoming = queue.slice(index + 1);
  return <aside className={`right-panel ${open ? 'open' : ''} ${isVideo ? 'with-video' : ''}`} aria-label="Now playing">
    <div className="panel-heading"><span><span className="live-dot" /> Now playing</span><div>
      <IconButton icon={Heart} label={liked ? 'Unlike current track' : 'Like current track'} className="like"
        pressed={liked} onClick={onLike} />
      <IconButton icon={X} label="Close now playing" className="mobile-close" onClick={onClose} /></div></div>

    <Art art={track.art} artwork={track.artwork} className="now-art" />
    <div className="now-track"><h2>{track.title}</h2><p>{track.artist} <span>·</span> {track.genre}</p>
      {track.sourcePage && <a className="source-link" href={track.sourcePage} target="_blank" rel="noreferrer">
        Open on {track.provider ?? 'source'} <ExternalLink size={13} /></a>}
    </div>

    <div className="panel-tabs" aria-label="Playback views">
      <button onClick={() => onPanel('Queue')} className={panel === 'Queue' ? 'chosen' : ''}><ListMusic size={16} /> Queue</button>
      <button onClick={() => onPanel('Lyrics')} className={panel === 'Lyrics' ? 'chosen' : ''}><Mic2 size={16} /> Lyrics{track.vocals && <span />}</button>
      <button onClick={() => onPanel('Sound')} className={panel === 'Sound' ? 'chosen' : ''}><SlidersHorizontal size={16} /> Sound{sleepTimer.sleep && <span />}</button>
    </div>

    {panel === 'Lyrics' ? <LyricsPanel track={track} position={position} isGuest={isGuest} onSeek={onSeek} />
      : panel === 'Sound' ? <SoundPanel eq={player.eq} onEq={player.setEq} sleep={sleepTimer.sleep}
        sleepLeft={sleepTimer.remaining} onSleep={sleepTimer.setSleep} videoActive={isVideo} />
      : <div className="queue-section">
        <div className="queue-heading"><h3>Up next</h3>
          {!isGuest && !locked && upcoming.length > 0 && <button className="text-button" onClick={onClear}>Clear</button>}</div>
        {!upcoming.length ? <p className="muted">End of the queue.</p> : <div className="queue-list">{upcoming.map((id, i) => {
          const at = index + 1 + i;
          const item = catalog[id];
          if (!item) return null;
          return <div className="queue-row" key={`${id}-${at}`}>
            <button onClick={() => onPlayAt(at)} disabled={isGuest} aria-label={`Play ${item.title}`}>
              <Art art={item.art} artwork={item.artwork} /><span><strong>{item.title}</strong><small>{item.artist}</small></span></button>
            <span className="queue-duration">{item.duration ? formatTime(item.duration) : '—'}</span>
            {!isGuest && !locked && <div className="queue-actions">
              <IconButton icon={ArrowUp} label={`Move ${item.title} up`} disabled={!i} onClick={() => onMove(at, -1)} />
              <IconButton icon={ArrowDown} label={`Move ${item.title} down`} disabled={at === queue.length - 1} onClick={() => onMove(at, 1)} />
            </div>}
          </div>;
        })}</div>}
      </div>}
  </aside>;
}
