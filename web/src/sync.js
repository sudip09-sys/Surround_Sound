// Decide how a guest's player should follow the host's room state.
// Pure function: the React layer applies the returned plan to the audio element.

export const DRIFT_LIMIT = 1; // seconds a guest may drift before re-seeking

/**
 * @param {object} input
 * @param {object} input.state       room state from the server (queue, index, position, playing, updatedAt, focus)
 * @param {number} input.serverTime  server clock when the state was read (ms)
 * @param {number} input.trip        estimated one-way network delay (ms)
 * @param {boolean} input.enabled    guest has tapped "Enable room audio"
 * @param {boolean} [input.gesture]  this call comes from a user tap
 * @param {string} input.selectedId  track currently loaded in the guest player
 * @param {number} input.appliedAt   updatedAt of the last state the guest applied
 * @param {number} input.currentTime guest audio position (s)
 * @param {boolean} input.paused     guest audio paused
 * @param {number} [input.duration]  known duration of the host track (s)
 * @param {number} [input.driftLimit] allowed drift before re-seeking (YouTube uses a looser limit)
 */
export function planGuestSync({ state, serverTime, trip, enabled, gesture = false, selectedId, appliedAt, currentTime, paused, duration = Infinity, driftLimit = DRIFT_LIMIT }) {
  const latency = Math.max(0, serverTime - state.updatedAt + trip) / 1000;
  const focusLeft = state.focus ? Math.max(0, state.focus.remaining - (state.focus.running ? latency : 0)) : null;
  const trackId = state.queue[state.index];
  const target = Math.min(duration, state.position + (state.playing ? latency : 0));
  const active = state.playing && enabled && focusLeft !== 0;
  const atTrackEnd = target >= duration - 0.12;
  const drift = Math.abs(currentTime - target);
  const base = { trackId, target, focusLeft, needsTap: state.playing && !enabled };

  if (gesture || selectedId !== trackId || appliedAt !== state.updatedAt) {
    return { ...base, action: 'select', play: active && !atTrackEnd, applied: state.updatedAt };
  }
  if (active && !atTrackEnd) {
    if (paused) return { ...base, action: 'select', play: true };
    if (drift > driftLimit) return { ...base, action: 'seek' };
    return { ...base, action: 'none' };
  }
  if (!paused || drift > driftLimit) return { ...base, action: 'select', play: false };
  return { ...base, action: 'none' };
}
