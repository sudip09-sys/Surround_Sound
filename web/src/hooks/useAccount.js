import { useEffect, useRef, useState } from 'react';
import { emptyLibrary, hasContent, mergeLibraries } from '../lib/library.js';

const QUICK_SAVE_MS = 1500; // likes, playlists, history
const SLOW_SAVE_MS = 60_000; // listening-time counters change every second while music plays
const PULL_AFTER_MS = 30_000;

// Two fingerprints so second-by-second listening stats do not cause a save every second.
const coreKey = library => JSON.stringify({ ...library, daily: null });
const dailyKey = library => JSON.stringify(library.daily);

async function api(method, path, body, keepalive = false) {
  const response = await fetch(path, {
    method,
    credentials: 'same-origin',
    keepalive,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, ...payload };
}

/**
 * Accounts and cloud sync. `library` is the current local library; `applyLibrary(data)` replaces it.
 * Signed out, everything keeps working from this browser's storage.
 */
export function useAccount(library, applyLibrary) {
  const [user, setUser] = useState(undefined); // undefined = checking, null = signed out
  const [sync, setSync] = useState({ state: 'idle', at: 0 }); // idle | saving | saved | offline | error
  const base = useRef(0); // server version this browser last saw
  const synced = useRef({ core: '', daily: '' });
  const timer = useRef({ id: null, due: Infinity });
  const latest = useRef(library);
  const lastPull = useRef(0);
  const signedIn = Boolean(user);
  latest.current = library;

  function adopt(data, updatedAt) {
    const next = { ...emptyLibrary(), ...data };
    base.current = updatedAt;
    synced.current = { core: coreKey(next), daily: dailyKey(next) };
    applyLibrary(next);
  }

  function dirty() {
    return coreKey(latest.current) !== synced.current.core || dailyKey(latest.current) !== synced.current.daily;
  }

  async function push({ keepalive = false, retried = false } = {}) {
    clearTimeout(timer.current.id);
    timer.current = { id: null, due: Infinity };
    const data = latest.current;
    const sent = { core: coreKey(data), daily: dailyKey(data) };
    if (sent.core === synced.current.core && sent.daily === synced.current.daily) return;
    setSync(current => ({ ...current, state: 'saving' }));
    try {
      const result = await api('PUT', '/api/library', { data, baseUpdatedAt: base.current }, keepalive);
      if (result.status === 409 && !retried) {
        // Another device saved first: keep both sets of changes, then save the combination.
        const merged = mergeLibraries(latest.current, result.data);
        base.current = result.updatedAt;
        applyLibrary(merged);
        latest.current = merged;
        return push({ retried: true });
      }
      if (result.status === 401) { setUser(null); setSync({ state: 'idle', at: 0 }); return; }
      if (!result.ok) throw new Error(result.error);
      base.current = result.updatedAt;
      synced.current = sent;
      setSync({ state: 'saved', at: Date.now() });
    } catch {
      setSync(current => ({ ...current, state: navigator.onLine === false ? 'offline' : 'error' }));
      schedule(15_000);
    }
  }

  function schedule(ms) {
    const due = Date.now() + ms;
    if (timer.current.id && timer.current.due <= due) return;
    clearTimeout(timer.current.id);
    timer.current = { id: setTimeout(() => void push(), ms), due };
  }

  /** Load the account's library. On first sign-in, `local` (the guest library) is merged in. */
  async function pull(local) {
    const result = await api('GET', '/api/library');
    if (!result.ok) throw new Error(result.error || 'Could not load your library.');
    lastPull.current = Date.now();
    if (local && hasContent(local)) {
      const merged = result.data ? mergeLibraries(local, result.data) : local;
      base.current = result.updatedAt;
      synced.current = result.data ? { core: coreKey(result.data), daily: dailyKey(result.data) } : { core: '', daily: '' };
      applyLibrary(merged);
      latest.current = merged;
      await push();
    } else if (result.data) {
      adopt(result.data, result.updatedAt);
    } else {
      base.current = 0;
      synced.current = { core: '', daily: '' };
      latest.current = emptyLibrary();
      applyLibrary(emptyLibrary());
    }
    setSync({ state: 'saved', at: Date.now() });
  }

  // Who is signed in?
  useEffect(() => {
    let live = true;
    api('GET', '/api/auth/me').then(async result => {
      if (!live) return;
      // Load the library before showing the user as signed in, so it never looks empty.
      if (result.user) await pull(null).catch(() => setSync({ state: 'error', at: 0 }));
      if (live) setUser(result.user ?? null);
    }).catch(() => live && setUser(null));
    return () => { live = false; };
  }, []);

  // Save soon after a change (stats changes are batched).
  useEffect(() => {
    if (!signedIn) return;
    if (coreKey(library) !== synced.current.core) schedule(QUICK_SAVE_MS);
    else if (dailyKey(library) !== synced.current.daily) schedule(SLOW_SAVE_MS);
  });

  // Save before the tab closes; pick up changes from other devices when the tab comes back.
  useEffect(() => {
    if (!signedIn) return;
    const hide = () => { if (dirty()) void push({ keepalive: true }); };
    const show = () => {
      if (document.visibilityState !== 'visible') return hide();
      if (Date.now() - lastPull.current < PULL_AFTER_MS) return;
      if (dirty()) return void push();
      void api('GET', '/api/library').then(result => {
        lastPull.current = Date.now();
        if (result.ok && result.data && result.updatedAt > base.current && !dirty()) adopt(result.data, result.updatedAt);
      }).catch(() => {});
    };
    window.addEventListener('pagehide', hide);
    document.addEventListener('visibilitychange', show);
    return () => {
      window.removeEventListener('pagehide', hide);
      document.removeEventListener('visibilitychange', show);
    };
  }, [signedIn]);

  async function enter(kind, form) {
    const result = await api('POST', kind === 'signup' ? '/api/auth/signup' : '/api/auth/login', form);
    if (!result.ok) return result.error || 'Something went wrong. Try again.';
    try { await pull(latest.current); }
    catch { setSync({ state: 'error', at: 0 }); }
    // Shown as signed in only once the library has loaded (and the guest library is merged in).
    setUser(result.user);
    return '';
  }

  async function logOut() {
    if (dirty()) await push();
    await api('POST', '/api/auth/logout', {}).catch(() => {});
    clearTimeout(timer.current.id);
    setUser(null);
    setSync({ state: 'idle', at: 0 });
    // Signed-out browsers (e.g. a shared computer) should not keep someone's library.
    base.current = 0;
    synced.current = { core: '', daily: '' };
    applyLibrary(emptyLibrary());
  }

  async function deleteAccount(password) {
    const result = await api('DELETE', '/api/auth/account', { password });
    if (!result.ok) return result.error || 'Could not delete the account.';
    clearTimeout(timer.current.id);
    setUser(null);
    setSync({ state: 'idle', at: 0 });
    applyLibrary(emptyLibrary());
    return '';
  }

  return {
    user, sync, signedIn,
    signUp: form => enter('signup', form),
    logIn: form => enter('login', form),
    logOut, deleteAccount,
    syncNow: () => push(),
  };
}
