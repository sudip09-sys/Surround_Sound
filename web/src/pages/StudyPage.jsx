import { Pause, Play, Timer } from 'lucide-react';
import { byId, formatTime, moods } from '../lib/catalog.js';

/** Pick a mood and length, preview the mix, then run a timed session (shared when in a room). */
export function StudyPage({ session, remaining, guestSession, inRoom, isHost, isGuest, mood, onMood, minutes, onMinutes, mix, onStart, onToggle, onEnd }) {
  const live = session ?? guestSession;
  return <section className="page-stack">
    <div className="page-intro"><div><h1>Study Mode</h1><p>Build an instrumental mix that lasts as long as your session.</p></div><Timer size={30} /></div>

    {live ? <div className="surface focus-live">
      <span>{live.mood} · {live.minutes} min {inRoom && '· In a room'}</span>
      <strong>{formatTime(Math.ceil(session ? remaining : guestSession.remaining))}</strong>
      {!isGuest && <div className="button-row">
        <button className="primary" onClick={onToggle}>{session.deadline ? <Pause size={17} /> : <Play size={17} />}
          {session.deadline ? 'Pause session' : 'Resume session'}</button>
        <button className="secondary" onClick={onEnd}>End session</button></div>}
    </div> : <>
      <div className="surface settings-grid">
        <div><h2 className="label-heading">Mood</h2><div className="filters">{Object.keys(moods).map(name =>
          <button key={name} className={mood === name ? 'pill pressed' : 'pill'} onClick={() => onMood(name)}>{name}</button>)}</div></div>
        <div><h2 className="label-heading">Duration</h2><div className="filters">{[25, 50].map(value =>
          <button key={value} className={minutes === value ? 'pill pressed' : 'pill'} onClick={() => onMinutes(value)}>{value} min</button>)}</div></div>
      </div>
      <div className="section-heading"><h2>Mix preview</h2><button className="primary" onClick={onStart} disabled={isGuest}>
        <Play size={16} fill="currentColor" /> {isHost ? 'Start in room' : 'Start session'}</button></div>
      <p className="muted">{mix.queue.length} queued · {mix.repeats ? `${mix.repeats} repeated · ` : ''}{formatTime(mix.duration)} of audio. Playback fades at {minutes}:00.</p>
      <ol className="mix-list">{mix.queue.map((id, at) =>
        <li key={`${id}-${at}`}><span>{byId[id].title}</span><small>{byId[id].artist} · {formatTime(byId[id].duration)}</small></li>)}</ol>
    </>}
  </section>;
}
