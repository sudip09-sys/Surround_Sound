import { Moon, SlidersHorizontal } from 'lucide-react';
import { formatTime } from '../lib/catalog.js';
import { EQ_LIMIT, eqBands, eqPresets, matchPreset, sleepOptions } from '../lib/sound.js';

export function SoundPanel({ eq, onEq, sleep, sleepLeft, onSleep, videoActive = false }) {
  const preset = matchPreset(eq);
  const sleepLabel = !sleep ? 'Off' : sleep.mode === 'track' ? 'Stops after this track' : `Stops in ${formatTime(Math.ceil(sleepLeft))}`;

  return <div className="sound-section">
    <h3><SlidersHorizontal size={15} /> Equalizer <span className="count">{preset}</span></h3>
    <div className="filters">{Object.keys(eqPresets).map(name =>
      <button key={name} type="button" className={preset === name ? 'pill pressed' : 'pill'}
        aria-pressed={preset === name} onClick={() => onEq(eqPresets[name])}>{name}</button>)}</div>
    <div className="eq-bands">{eqBands.map(band => {
      const value = eq[band.key] ?? 0;
      return <label key={band.key}>
        <span>{band.label}</span>
        <input type="range" min={-EQ_LIMIT} max={EQ_LIMIT} step={1} value={value}
          style={{ '--fill': `${(value + EQ_LIMIT) / (EQ_LIMIT * 2) * 100}%` }}
          aria-label={`${band.label} gain`} aria-valuetext={`${value > 0 ? '+' : ''}${value} dB`}
          onChange={event => onEq({ ...eq, [band.key]: Number(event.target.value) })} />
        <output>{value > 0 ? '+' : ''}{value} dB</output>
      </label>;
    })}</div>
    <p className="muted sound-note">{videoActive
      ? 'YouTube videos play in YouTube’s own player, so the equalizer can’t change their sound. It applies to built-in tracks and Audius streams.'
      : 'Applies to built-in tracks and Audius streams on this device.'}</p>

    <h3><Moon size={15} /> Sleep timer <span className="count" role="status">{sleepLabel}</span></h3>
    <div className="filters">{sleepOptions.map(option => {
      const chosen = option.minutes === 0 ? !sleep : option.minutes === -1 ? sleep?.mode === 'track' : false;
      return <button key={option.label} type="button" className={chosen ? 'pill pressed' : 'pill'}
        onClick={() => onSleep(option.minutes)}>{option.label}</button>;
    })}</div>
  </div>;
}
