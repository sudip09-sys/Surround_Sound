import { AudioLines, Play } from 'lucide-react';
import { usePlayback } from '../hooks/usePlayback.js';
import { Art } from './common';

/** A horizontal row of album-art cards with a play button that appears on hover. */
export function Shelf({ ids, label }) {
  const { catalog, currentId, playing, select } = usePlayback();
  const known = ids.filter(id => Object.hasOwn(catalog, id));

  return <div className="shelf" role="list" aria-label={label}>{known.map((id, at) => {
    const item = catalog[id];
    const active = currentId === id;
    return <div className={`card ${active ? 'current' : ''}`} role="listitem" key={id}>
      <button className="card-cover" onClick={() => select(known, at)} aria-label={`Play ${item.title}`}>
        <Art art={item.art} artwork={item.artwork} />
        <span className="card-play" aria-hidden="true">{active && playing ? <AudioLines size={18} /> : <Play size={18} fill="currentColor" />}</span>
      </button>
      <strong>{item.title}</strong><small>{item.artist}</small>
    </div>;
  })}</div>;
}
