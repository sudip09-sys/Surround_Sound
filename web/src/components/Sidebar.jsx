import { Activity, AudioLines, Compass, Headphones, Library, ListMusic, Plus, Timer, UserRound, Users, Youtube } from 'lucide-react';
import { syncLabel } from '../pages/AccountPage';
import { IconButton } from './common';

export const pages = [
  ['Discover', Compass], ['YouTube', Youtube], ['Library', Library],
  ['Study Mode', Timer], ['Shared Rooms', Users], ['Listening Stats', Activity],
];

export function Sidebar({ page, onNavigate, playlists, onOpenPlaylist, onNewPlaylist, account, roomCode }) {
  const user = account.user;
  return <aside className="sidebar">
    <button className="brand" onClick={() => onNavigate('Discover')} aria-label="Surround Sound home">
      <span className="brand-icon"><AudioLines size={24} /></span><span>Surround<br />Sound</span>
    </button>

    <nav aria-label="Main navigation">{pages.map(([name, Icon]) =>
      <button key={name} className={page === name ? 'nav-item active' : 'nav-item'}
        aria-current={page === name ? 'page' : undefined} onClick={() => onNavigate(name)}>
        <Icon size={18} /><span>{name}</span>
      </button>)}</nav>

    <div className="sidebar-library">
      <div><span>Your playlists</span><IconButton icon={Plus} label="Create playlist" onClick={onNewPlaylist} /></div>
      {playlists.slice(0, 6).map(list =>
        <button key={list.id} onClick={() => onOpenPlaylist(list.id)}><ListMusic size={15} />{list.name}</button>)}
    </div>

    <button className={`sidebar-account ${page === 'Account' ? 'active' : ''}`} onClick={() => onNavigate('Account')}>
      <span className="account-avatar small" aria-hidden="true">{user ? user.name.slice(0, 1).toUpperCase() : <UserRound size={15} />}</span>
      <span><strong>{user ? user.name : 'Sign in'}</strong>
        <small>{user ? syncLabel(account.sync) : 'Save your library to the cloud'}</small></span>
    </button>
    <button className="sidebar-footer" onClick={() => onNavigate('Shared Rooms')}>
      <Headphones size={16} /> <span>{roomCode ? `Room ${roomCode}` : 'Listen with a friend'}</span>
    </button>
  </aside>;
}
