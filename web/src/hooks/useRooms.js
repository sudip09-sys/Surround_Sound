import { useEffect, useRef, useState } from 'react';
import { clientId } from '../lib/clientId.js';

const invited = () => new URLSearchParams(location.search).get('room')?.toUpperCase() ?? '';
const endpoint = (code = '', action = '') => `/api/rooms${code ? `/${code}` : ''}${action}`;

async function api(path, method = 'GET', body, key, signal) {
  const response = await fetch(path, {
    method, signal, cache: 'no-store',
    headers: { ...(body && { 'Content-Type': 'application/json' }), ...(key && { Authorization: `Bearer ${key}` }) },
    ...((body !== undefined) && { body: JSON.stringify(body) }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.error ?? 'The room service is unavailable. Try again.');
    error.status = response.status;
    throw error;
  }
  return result;
}

export function useRooms(onState, onLeave) {
  const [room, setRoom] = useState(null);
  const [inviteCode] = useState(invited);
  const [guests, setGuests] = useState([]);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [guestAudio, setGuestAudio] = useState(false);
  const stateHandler = useRef(onState);
  const leaveHandler = useRef(onLeave);
  const latest = useRef(null);
  const sends = useRef(Promise.resolve());
  const liveRoom = useRef(null);
  stateHandler.current = onState;
  leaveHandler.current = onLeave;

  function setActive(next) {
    liveRoom.current = next;
    setRoom(next);
  }

  async function create(state) {
    setBusy(true);
    setStatus('');
    try {
      const data = await api(endpoint(), 'POST', { state });
      setActive({ code: data.code, key: data.key });
    } catch (error) { setStatus(error.message); }
    finally { setBusy(false); }
  }

  async function join(code, name) {
    setBusy(true);
    setStatus('');
    try {
      const cleaned = code.trim().toUpperCase();
      if (!/^[A-F0-9]{8}$/.test(cleaned) || !name.trim()) {
        throw new Error('Enter the eight-character room code and your display name.');
      }
      const member = clientId();
      await api(endpoint(cleaned, '/presence'), 'POST', { member, name });
      const sent = performance.now();
      const data = await api(endpoint(cleaned));
      const received = performance.now();
      latest.current = { data, received, halfTrip: (received - sent) / 2 };
      setGuestAudio(false);
      setActive({ code: cleaned, name, member });
    } catch (error) { setStatus(error.message); }
    finally { setBusy(false); }
  }

  function clearRoom() {
    setActive(null);
    setGuests([]);
    setGuestAudio(false);
    latest.current = null;
    const url = new URL(location.href);
    if (url.searchParams.has('room')) {
      url.searchParams.delete('room');
      history.replaceState({}, '', url);
    }
  }

  async function leave() {
    if (!room) return;
    setBusy(true);
    try {
      if (room.key) await api(endpoint(room.code), 'DELETE', undefined, room.key);
      else await api(endpoint(room.code, `/presence?member=${room.member}`), 'DELETE');
    } catch (error) { setStatus(error.message); }
    finally {
      clearRoom();
      leaveHandler.current();
      setBusy(false);
    }
  }

  function broadcast(state) {
    const target = liveRoom.current;
    if (!target?.key) return;
    sends.current = sends.current.then(async () => {
      if (liveRoom.current !== target) return;
      try { await api(endpoint(target.code), 'PUT', { state }, target.key); }
      catch (error) { setStatus(error.message); }
    });
  }

  useEffect(() => {
    if (!room) return;
    let pending = false;
    let lastPresence = 0;
    const controller = new AbortController();
    const signal = controller.signal;
    async function refresh() {
      if (pending || signal.aborted) return;
      pending = true;
      try {
        if (!room.key && Date.now() - lastPresence >= 5000) {
          await api(endpoint(room.code, '/presence'), 'POST', { member: room.member, name: room.name }, undefined, signal);
          lastPresence = Date.now();
        }
        const sent = performance.now();
        const data = await api(endpoint(room.code), 'GET', undefined, undefined, signal);
        if (signal.aborted) return;
        setGuests(data.guests);
        setStatus('');
        latest.current = { data, received: performance.now(), halfTrip: (performance.now() - sent) / 2 };
        if (!room.key) stateHandler.current(data, guestAudio, latest.current.halfTrip);
      } catch (error) {
        if (signal.aborted) return;
        if (error.status === 404) {
          clearRoom();
          leaveHandler.current();
        }
        setStatus(error.message);
      } finally { pending = false; }
    }
    void refresh();
    const timer = setInterval(refresh, room.key ? 2400 : 800);
    return () => { controller.abort(); clearInterval(timer); };
  }, [room, guestAudio]);

  function enableAudio() {
    setGuestAudio(true);
    if (latest.current) {
      const { data, received, halfTrip } = latest.current;
      stateHandler.current(data, true, halfTrip + performance.now() - received, true);
    }
  }

  return { room, inviteCode, guests, status, busy, guestAudio, create, join, leave, broadcast, enableAudio };
}
