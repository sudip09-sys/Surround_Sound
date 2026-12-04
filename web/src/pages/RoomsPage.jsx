import { ArrowRight, Check, Headphones, Link2, Play, Plus, Timer, Users } from 'lucide-react';
import { formatTime } from '../lib/catalog.js';

/** Host a listening room or join one with a code. */
export function RoomsPage({ room, isGuest, guestSession, copied, onCopy, onCreate, joinCode, onJoinCode, joinName, onJoinName, onStudy }) {
  return <section className="page-stack">
    <div className="page-intro"><div><h1>Shared Rooms</h1><p>Play the same queue with friends. The host controls playback.</p></div><Users size={30} /></div>
    {room.status && <p className="form-error" role="alert">{room.status}</p>}

    {room.room ? <div className="surface room-active">
      <div className="section-heading"><h2>Room {room.room.code}</h2><span className="count">{isGuest ? 'Guest' : 'Host'}</span></div>
      <div className="button-row">
        <button className="primary" onClick={onCopy}>{copied ? <Check size={16} /> : <Link2 size={16} />}{copied ? 'Copied' : 'Copy invite link'}</button>
        {isGuest && !room.guestAudio && <button className="secondary" onClick={room.enableAudio}><Play size={16} /> Enable room audio</button>}
        <button className="secondary" onClick={room.leave} disabled={room.busy}>{isGuest ? 'Leave room' : 'Close room'}</button>
      </div>
      <div className="room-guests"><h3>Guests ({room.guests.length})</h3>
        {room.guests.length ? <ul>{room.guests.map((name, i) => <li key={`${name}-${i}`}>{name}</li>)}</ul>
          : <p className="muted">Share the invite link or room code.</p>}</div>
      {guestSession && <div className="room-timer"><Timer size={19} /> {guestSession.mood} session <strong>{formatTime(Math.ceil(guestSession.remaining))}</strong></div>}
      {!isGuest && <button className="text-button" onClick={onStudy}>Start a shared study session <ArrowRight size={15} /></button>}
    </div> : <div className="room-grid">
      <div className="surface"><Headphones size={27} /><h2>Host a room</h2><p>Start with the current queue and share a link with a friend.</p>
        <button className="primary" disabled={room.busy} onClick={onCreate}><Plus size={17} /> Create room</button></div>
      <form className="surface" onSubmit={event => { event.preventDefault(); void room.join(joinCode, joinName); }}>
        <Users size={27} /><h2>Join a room</h2>
        <label>Room code<input value={joinCode} maxLength={8} autoCapitalize="characters" required onChange={event => onJoinCode(event.target.value.toUpperCase())} /></label>
        <label>Display name<input value={joinName} maxLength={28} required onChange={event => onJoinName(event.target.value)} /></label>
        <button className="primary" disabled={room.busy}>Join room <ArrowRight size={16} /></button>
      </form>
    </div>}
  </section>;
}
