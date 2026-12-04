import { Mic2, Pause, Play, Repeat2, Shuffle, SkipBack, SkipForward, Volume2, VolumeX } from 'lucide-react';
import { formatTime } from '../lib/catalog.js';
import { Art, IconButton } from './common';

export function PlayerBar({ player, track, playing, position, duration, isGuest, locked, lyricsOpen, onOpen, onToggleLyrics, onToggle, onSkip, onSeek }) {
  const level = player.muted ? 0 : player.level;
  return <footer className="player-bar" aria-label="Playback controls">
    <button className="player-track" onClick={onOpen} aria-label="Open now playing">
      <Art art={track.art} artwork={track.artwork} /><span><strong>{track.title}</strong><small>{track.artist}</small></span></button>

    <div className="transport">
      <div className="transport-buttons">
        <IconButton icon={Shuffle} label="Shuffle" pressed={player.shuffle} disabled={isGuest || locked} onClick={() => player.setShuffle(!player.shuffle)} />
        <IconButton icon={SkipBack} label="Previous track" disabled={isGuest} onClick={() => onSkip(-1)} />
        <IconButton icon={playing ? Pause : Play} label={isGuest ? (playing ? 'Room audio on' : 'Enable room audio') : playing ? 'Pause' : 'Play'}
          disabled={isGuest && playing} className="play-toggle" onClick={onToggle} />
        <IconButton icon={SkipForward} label="Next track" disabled={isGuest} onClick={() => onSkip(1)} />
        <IconButton icon={Repeat2} label="Repeat current track" pressed={player.repeat} disabled={isGuest || locked} onClick={() => player.setRepeat(!player.repeat)} />
      </div>
      <div className="progress"><span>{formatTime(position)}</span>
        <input type="range" aria-label="Seek track" min={0} max={duration || 1} step={0.1} value={Math.min(position, duration || 0)}
          disabled={isGuest || !duration} style={{ '--fill': `${duration ? Math.min(100, position / duration * 100) : 0}%` }}
          onChange={event => onSeek(Number(event.target.value))} />
        <span>{duration ? formatTime(duration) : '—'}</span></div>
    </div>

    <div className="volume">
      <IconButton icon={Mic2} label="Show lyrics" pressed={lyricsOpen} onClick={onToggleLyrics} />
      <IconButton icon={player.muted ? VolumeX : Volume2} label={player.muted ? 'Unmute' : 'Mute'} onClick={() => player.setMuted(!player.muted)} />
      <input type="range" aria-label="Volume" min={0} max={1} step={0.01} value={level} style={{ '--fill': `${level * 100}%` }}
        onChange={event => { player.setMuted(false); player.setLevel(Number(event.target.value)); }} />
    </div>
  </footer>;
}
