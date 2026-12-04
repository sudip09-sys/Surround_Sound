import { useEffect, useState } from 'react';

// Chrome/Edge/Android fire `beforeinstallprompt` once, possibly before React mounts, so catch it early.
let saved = null;
const listeners = new Set();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    saved = event;
    listeners.forEach(update => update());
  });
  window.addEventListener('appinstalled', () => {
    saved = null;
    listeners.forEach(update => update());
  });
}

/** { canInstall, installed, ios, install() } for an "Install app" button. */
export function useInstallPrompt() {
  const [, rerender] = useState(0);
  useEffect(() => {
    const update = () => rerender(value => value + 1);
    listeners.add(update);
    return () => listeners.delete(update);
  }, []);
  const installed = typeof matchMedia !== 'undefined' && (matchMedia('(display-mode: standalone)').matches || navigator.standalone === true);
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  return {
    canInstall: Boolean(saved) && !installed,
    installed,
    ios,
    async install() {
      if (!saved) return;
      saved.prompt();
      await saved.userChoice.catch(() => {});
      saved = null;
      listeners.forEach(update => update());
    },
  };
}
