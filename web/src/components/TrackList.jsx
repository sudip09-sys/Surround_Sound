import { AudioLines, Disc3, Heart, ListPlus, ListStart, X } from 'lucide-react';
import { formatTime } from '../lib/catalog.js';
import { usePlayback } from '../hooks/usePlayback.js';
import { Art, IconButton } from './common';

/** Numbered rows of tracks. Playing a row makes the whole list the queue. */
export function TrackList({ ids, onRemove }) {
  const { catalog, currentId, playing, liked, isGuest, select, like, queueNext, openPlaylist } = usePlayback();
  const known = ids.filter(id => Object.hasOwn(catalog, id));
  if (!known.length) return <div className="empty"><Disc3 size={28} /><p>No tracks here yet.</p></div>;

  return <div className="track-list">{known.map((id, at) => {
    const item = catalog[id];
    const active = currentId === id;
    return <div className={`track-row ${active ? 'selected' : ''}`} key={`${id}-${at}`}>
      <button className="track-main" onClick={() => select(known, at)} aria-label={`Play ${item.title}`}>
        <span className="row-number">{active && playing ? <AudioLines size={15} /> : String(at + 1).padStart(2, '0')}</span>
        <Art art={item.art} artwork={item.artwork} />
        <span className="track-copy"><strong>{item.title}</strong><span>{item.artist}</span></span>
      </button>
      <span className="track-genre">{item.provider ?? item.genre}</span>
      <span className="track-duration">{item.duration ? formatTime(item.duration) : '—'}</span>
      <IconButton icon={Heart} label={liked.includes(id) ? `Unlike ${item.title}` : `Like ${item.title}`}
        pressed={liked.includes(id)} className="like" onClick={() => like(id)} />
      <IconButton icon={ListStart} label={`Play ${item.title} next`} disabled={isGuest} onClick={() => queueNext(id)} />
      {onRemove
        ? <IconButton icon={X} label={`Remove ${item.title} from playlist`} onClick={() => onRemove(id)} />
        : <IconButton icon={ListPlus} label={`Add ${item.title} to playlist`} onClick={() => openPlaylist({ track: id })} />}
    </div>;
  })}</div>;
}
