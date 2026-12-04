import { AudioLines, Search, UserRound, Users } from 'lucide-react';

export function TopBar({ page, query, onQuery, searchRef, scrolled, inRoom, user, onNavigate }) {
  const firstName = user?.name.split(' ')[0];
  return <header className={`topbar ${page === 'YouTube' ? 'youtube-topbar' : ''} ${scrolled ? 'scrolled' : ''}`}>
    <div className="top-title"><span className="mobile-brand"><AudioLines size={19} /></span>{page}</div>
    {page !== 'YouTube' && <label className="search"><Search size={18} />
      <input ref={searchRef} type="search" maxLength={140} placeholder="Search tracks or artists" aria-label="Search tracks or artists"
        value={query} onChange={event => { onQuery(event.target.value); onNavigate('Discover'); }} /><kbd>/</kbd></label>}
    <button className="top-room" aria-label={inRoom ? 'In a room' : 'Listen together'} onClick={() => onNavigate('Shared Rooms')}>
      <Users size={17} /><span>{inRoom ? 'In a room' : 'Listen together'}</span></button>
    <button className="top-account" aria-label={user ? `Account: ${user.name}` : 'Sign in'} onClick={() => onNavigate('Account')}>
      {user ? <span className="account-avatar small" aria-hidden="true">{user.name.slice(0, 1).toUpperCase()}</span> : <UserRound size={17} />}
      <span>{user ? firstName : 'Sign in'}</span></button>
  </header>;
}
