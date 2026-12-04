import { ExternalLink, Youtube } from 'lucide-react';

/** YouTube's official player. Always mounted so the iframe is never reloaded; shown while a video is the current track. */
export function VideoDock({ hostRef, visible, sourcePage }) {
  return <section className={`video-dock ${visible ? 'show' : ''}`} aria-label="YouTube player" aria-hidden={!visible}>
    <div className="video-label"><span><Youtube size={14} /> YouTube player</span>
      {visible && sourcePage && <a className="source-link" href={sourcePage} target="_blank" rel="noreferrer">Open on YouTube <ExternalLink size={12} /></a>}</div>
    <div className="video-frame" ref={hostRef} />
  </section>;
}
