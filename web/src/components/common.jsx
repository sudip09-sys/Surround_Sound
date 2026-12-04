export const artUrl = art => `/art/${art}.webp`;

export function Art({ art, artwork, className = '' }) {
  const fallback = artUrl(art);
  return <img className={`art ${className}`} src={artwork || fallback} alt="" draggable="false"
    onError={artwork ? event => {
      if (event.currentTarget.getAttribute('src') !== fallback) event.currentTarget.src = fallback;
    } : undefined} />;
}

export function IconButton({ label, icon: Icon, className = '', pressed, ...props }) {
  return <button type="button" className={`icon-button ${className}`} aria-label={label} title={label}
    aria-pressed={pressed} {...props}><Icon size={18} /></button>;
}
