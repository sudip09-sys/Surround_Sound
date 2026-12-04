import { ListMusic, X } from 'lucide-react';
import { IconButton } from './common';

/** Create a playlist, rename one, or add a track to one. */
export function PlaylistDialog({ dialog, name, onName, playlists, onSubmit, onAddTo, onClose }) {
  const title = dialog.playlist ? 'Rename playlist' : dialog.track ? 'Add to playlist' : 'New playlist';
  return <div className="modal-overlay" onClick={event => event.target === event.currentTarget && onClose()}>
    <form role="dialog" aria-modal="true" aria-labelledby="playlist-dialog-title" className="surface dialog" onSubmit={onSubmit}>
      <div className="section-heading"><h2 id="playlist-dialog-title">{title}</h2>
        <IconButton icon={X} label="Close playlist dialog" onClick={onClose} /></div>
      {dialog.track && playlists.length > 0 && <div className="dialog-choices">
        {playlists.map(list => <button className="secondary" type="button" key={list.id} onClick={() => onAddTo(list.id, dialog.track)}>
          <ListMusic size={16} /> {list.name}</button>)}</div>}
      <label>{dialog.playlist ? 'Playlist name' : 'New playlist name'}
        <input autoFocus maxLength={48} value={name} onChange={event => onName(event.target.value)} required /></label>
      <button className="primary">{dialog.playlist ? 'Save name' : 'Create playlist'}</button>
    </form>
  </div>;
}
