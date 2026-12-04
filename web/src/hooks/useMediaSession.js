import { useEffect, useRef } from 'react';

/**
 * Shows the current track on the lock screen / notification area and wires
 * hardware media keys and headphone buttons to the player.
 * Handlers: { play, pause, previous, next, seekTo(seconds) }; pass null to disable (e.g. room guests).
 */
export function useMediaSession(track, artwork, playing, handlers) {
  const latest = useRef(handlers);
  latest.current = handlers;

  useEffect(() => {
    const session = navigator.mediaSession;
    if (!session || typeof MediaMetadata === 'undefined') return;
    session.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artist,
      album: track.provider ? `${track.provider} · Surround Sound` : 'Surround Sound',
      artwork: [{ src: artwork, sizes: '512x512' }],
    });
  }, [track.id, track.title, track.artist, artwork]);

  useEffect(() => {
    if (navigator.mediaSession) navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
  }, [playing]);

  const enabled = Boolean(handlers);
  useEffect(() => {
    const session = navigator.mediaSession;
    if (!session) return;
    const actions = {
      play: () => latest.current?.play(),
      pause: () => latest.current?.pause(),
      previoustrack: () => latest.current?.previous(),
      nexttrack: () => latest.current?.next(),
      seekto: details => latest.current?.seekTo(details.seekTime),
    };
    for (const [action, fn] of Object.entries(actions)) {
      try { session.setActionHandler(action, enabled ? fn : null); }
      catch { /* Unsupported action on this browser. */ }
    }
    return () => {
      for (const action of Object.keys(actions)) {
        try { session.setActionHandler(action, null); } catch { /* ignore */ }
      }
    };
  }, [enabled]);
}
