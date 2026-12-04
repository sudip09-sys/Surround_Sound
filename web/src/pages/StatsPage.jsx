import { Activity } from 'lucide-react';
import { moods } from '../lib/catalog.js';

export const minutesLabel = seconds => seconds < 60 ? `${Math.round(seconds)} sec` : `${Math.floor(seconds / 60)} min`;
export const dayKey = date => [date.getFullYear(), date.getMonth() + 1, date.getDate()].join('-');

export function StatsPage({ daily, sessions, synced }) {
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - i));
    const key = dayKey(date);
    return { key, label: new Intl.DateTimeFormat('en', { weekday: 'short' }).format(date), ...daily[key] };
  });
  const weekTotal = days.reduce((sum, day) => sum + (day.total ?? 0), 0);
  const maxDay = Math.max(1, ...days.map(day => day.total ?? 0));
  const completed = sessions.filter(item => item.status === 'complete' && Date.now() - item.date < 7 * 86400_000);
  const weekMoods = Object.fromEntries(Object.keys(moods).map(name =>
    [name, days.reduce((sum, day) => sum + (day.moods?.[name] ?? 0), 0)]));
  const topMood = Object.keys(moods).sort((a, b) => weekMoods[b] - weekMoods[a])[0];

  return <section className="page-stack">
    <div className="page-intro"><div><h1>Listening Stats</h1><p>{synced ? 'Your last seven days, synced across your devices.' : 'Your last seven days in this browser. Sign in to keep them on every device.'}</p></div><Activity size={30} /></div>
    <div className="stats-grid">{[[minutesLabel(weekTotal), 'Time listening'], [completed.length, 'Study sessions finished'],
      [weekMoods[topMood] ? topMood : '—', 'Top mood']].map(([value, label]) => <div className="surface" key={label}><strong>{value}</strong><span>{label}</span></div>)}</div>
    <div className="surface stats-chart"><h2>Time by day</h2><div className="chart">
      {days.map(day => <div key={day.key}><span role="img" className="bar" style={{ '--bar': `${Math.max(3, ((day.total ?? 0) / maxDay) * 90)}%` }}
        aria-label={`${day.label}: ${minutesLabel(day.total ?? 0)}`} title={minutesLabel(day.total ?? 0)} /><span>{day.label}</span></div>)}
    </div></div>
    <div className="surface"><h2>Study history</h2>{sessions.length
      ? <ul className="history">{[...sessions].reverse().slice(0, 8).map((item, i) =>
        <li key={`${item.date}-${i}`}><span>{item.mood} · {minutesLabel(item.seconds)}</span><span>{item.status === 'complete' ? 'Completed' : 'Ended early'}</span></li>)}</ul>
      : <p>No study sessions yet.</p>}</div>
  </section>;
}
