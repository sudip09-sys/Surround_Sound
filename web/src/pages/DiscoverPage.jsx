import { ArrowRight, ExternalLink, Play } from 'lucide-react';
import { moods, tracks } from '../lib/catalog.js';
import { Art } from '../components/common';
import { Shelf } from '../components/Shelf';
import { TrackList } from '../components/TrackList';

const greetingFor = hour => hour < 5 ? 'Late night' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
const originals = tracks.map(item => item.id);
const genres = ['All genres', ...new Set(tracks.map(item => item.genre))];

export function DiscoverPage({ query, firstName, online, recent, filter, onFilter, genre, onGenre, onPlayFeatured, onShowRecent }) {
  const search = query.trim().toLowerCase();
  const results = tracks.filter(item => (filter === 'All' || item.moods.includes(filter))
    && (genre === 'All genres' || item.genre === genre)
    && `${item.title} ${item.artist} ${item.genre}`.toLowerCase().includes(search)).map(item => item.id);
  const recentIds = recent.filter(id => online.catalog[id]).slice(0, 8);

  return <>
    {!query && <h1 className="greeting">{greetingFor(new Date().getHours())}{firstName ? `, ${firstName}` : ''}</h1>}

    {!query && <section className="hero" aria-label="Featured track">
      <Art art="after-hours" />
      <div className="hero-content">
        <p className="hero-label"><span /> Featured track</p>
        <h1>After hours<span>.</span></h1>
        <p className="hero-description">Last Train Home <span>·</span> Low Meridian</p>
        <button className="primary" onClick={onPlayFeatured}><Play size={17} fill="currentColor" /> Play track</button>
      </div>
    </section>}

    <section className="section live-catalog">
      <div className="section-heading">
        <h2>{query ? 'Audius search' : 'Trending on Audius'}</h2>
        <a href="https://audius.co" target="_blank" rel="noreferrer">Audius <ExternalLink size={13} /></a>
      </div>
      {online.loading ? <p className="muted catalog-status" role="status">Loading tracks…</p>
        : online.error ? <div className="catalog-status"><p className="muted">{online.error}</p><button className="secondary" onClick={online.retry}>Retry</button></div>
        : online.matches.length ? <TrackList ids={online.matches.slice(0, query ? 20 : 5).map(item => item.id)} />
        : <p className="muted catalog-status">No full tracks found. Try a different song or artist.</p>}
    </section>

    {!query && recentIds.length > 0 && <section className="section">
      <div className="section-heading"><h2>Jump back in</h2><button className="text-button" onClick={onShowRecent}>Show all</button></div>
      <Shelf ids={recentIds} label="Recently played" />
    </section>}

    {!query && <section className="section">
      <div className="section-heading"><h2>Quick picks</h2><span className="count">Surround Sound originals</span></div>
      <Shelf ids={originals} label="Quick picks" />
    </section>}

    {!query && <section className="section">
      <div className="section-heading"><h2>Find your mood</h2></div>
      <div className="mood-grid">{Object.entries(moods).map(([name, info]) =>
        <button key={name} className={`mood-card ${filter === name ? 'chosen' : ''}`} style={{ '--mood': info.color }}
          onClick={() => { onFilter(filter === name ? 'All' : name); onGenre('All genres'); }}>
          <Art art={info.art} /><span className="mood-content"><strong>{info.title}</strong><small>{info.label}</small></span>
          <ArrowRight size={17} />
        </button>)}</div>
    </section>}

    <section className="section">
      <div className="section-heading"><h2>{query ? 'Surround Sound results' : 'Surround Sound originals'}</h2><span className="count">{results.length} tracks</span></div>
      <div className="filters">
        {['All', ...Object.keys(moods)].map(name => <button key={name} className={filter === name ? 'pill pressed' : 'pill'}
          onClick={() => onFilter(name)}>{name}</button>)}
        <select aria-label="Filter by genre" value={genre} onChange={event => onGenre(event.target.value)}>
          {genres.map(name => <option key={name}>{name}</option>)}
        </select>
      </div>
      <TrackList ids={results} />
    </section>
  </>;
}
