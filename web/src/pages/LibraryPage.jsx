import { Plus } from 'lucide-react';
import { syncLabel } from './AccountPage';
import { TrackList } from '../components/TrackList';

const fixedTabs = ['Liked songs', 'Recently played'];

export function LibraryPage({ tab, onTab, liked, recent, playlists, account, onSignIn, onNewPlaylist, onRename, onRemove }) {
  const playlist = playlists.find(item => item.id === tab);
  const ids = tab === 'Liked songs' ? liked : tab === 'Recently played' ? recent : playlist?.ids ?? [];

  return <section className="page-stack">
    <div className="page-intro"><div><h1>Your library</h1>
      <p>{account.user ? <>Synced to your account · {syncLabel(account.sync)}</>
        : <>Saved in this browser. <button className="text-button inline" onClick={onSignIn}>Sign in</button> to keep it on every device.</>}</p></div>
      <button className="primary" onClick={onNewPlaylist}><Plus size={18} /> New playlist</button></div>

    <div className="filters library-tabs">{[...fixedTabs, ...playlists.map(list => list.id)].map(id =>
      <button key={id} className={tab === id ? 'pill pressed' : 'pill'} onClick={() => onTab(id)}>
        {playlists.find(list => list.id === id)?.name ?? id}</button>)}</div>

    {playlist && <div className="section-heading"><h2>{playlist.name}</h2>
      <button className="secondary" onClick={() => onRename(playlist.id)}>Rename</button></div>}
    <TrackList ids={ids} onRemove={playlist ? id => onRemove(playlist.id, id) : undefined} />
  </section>;
}
