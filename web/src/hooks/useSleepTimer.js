import { useEffect, useRef, useState } from 'react';
import { sleepFor } from '../lib/sound.js';

const FADE_SECONDS = 8;

/**
 * Sleep timer: stops playback after a set time or at the end of the current track.
 * `onSleep` pauses playback (and tells the room); `fade(seconds)` ramps volume down.
 */
export function useSleepTimer(onSleep, fade) {
  const [sleep, setSleepState] = useState(null);
  const [remaining, setRemaining] = useState(0);
  const handler = useRef(onSleep);
  const fader = useRef(fade);
  const fading = useRef(false);
  handler.current = onSleep;
  fader.current = fade;

  function setSleep(minutes) {
    fading.current = false;
    const next = sleepFor(minutes);
    setSleepState(next);
    setRemaining(next?.deadline ? (next.deadline - Date.now()) / 1000 : 0);
  }

  useEffect(() => {
    if (sleep?.mode !== 'clock') return;
    function tick() {
      const left = Math.max(0, (sleep.deadline - Date.now()) / 1000);
      setRemaining(left);
      if (left === 0) {
        fading.current = false;
        setSleepState(null);
        handler.current();
      } else if (left <= FADE_SECONDS && !fading.current) {
        fading.current = true;
        fader.current(left);
      }
    }
    tick();
    const timer = setInterval(tick, 500);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
  }, [sleep]);

  /** Call when a track ends. Returns true when the timer consumed the event and playback should stop. */
  function trackEnded() {
    if (sleep?.mode !== 'track') return false;
    setSleepState(null);
    handler.current();
    return true;
  }

  return { sleep, remaining, setSleep, trackEnded };
}
