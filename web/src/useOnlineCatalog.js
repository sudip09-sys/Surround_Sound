import { useEffect, useRef, useState } from 'react';
import { byId, isAudiusId } from './catalog.js';
import { resolveAudius, searchAudius } from './audius.js';
import { useSaved } from './usePlayer.js';

export function useOnlineCatalog(query) {
  const [remembered, setRemembered] = useSaved('external-catalog', {});
  const [external, setExternal] = useState({});
  const [feed, setFeed] = useState({ query: null, matches: [], loading: true, error: '' });
  const [retry, setRetry] = useState(0);
  const requests = useRef(new Map());
  const catalog = { ...remembered, ...external, ...byId };

  function collect(tracks) {
    if (tracks.length) setExternal(current => ({ ...current, ...Object.fromEntries(tracks.map(track => [track.id, track])) }));
  }

  useEffect(() => {
    const controller = new AbortController();
    setFeed({ query, matches: [], loading: true, error: '' });
    const delay = setTimeout(async () => {
      try {
        const matches = await searchAudius(query, AbortSignal.any([controller.signal, AbortSignal.timeout(14000)]));
        if (controller.signal.aborted) return;
        collect(matches);
        setFeed({ query, matches, loading: false, error: '' });
      } catch {
        if (!controller.signal.aborted) setFeed({ query, matches: [], loading: false, error: 'Could not load tracks from Audius.' });
      }
    }, query ? 350 : 0);
    return () => {
      clearTimeout(delay);
      controller.abort();
    };
  }, [query, retry]);

  function remember(id) {
    if (!catalog[id]?.provider || remembered[id] === catalog[id]) return;
    setRemembered(data => ({ ...data, [id]: catalog[id] }));
  }

  function resolveQueue(ids) {
    const now = Date.now();
    const outstanding = [...new Set(ids)].filter(id =>
      isAudiusId(id) && !catalog[id] && (requests.current.get(id) ?? 0) <= now);
    if (!outstanding.length) return;
    for (const id of outstanding) requests.current.set(id, now + 25_000);
    void resolveAudius(outstanding, AbortSignal.timeout(14000)).then(collect).catch(() => {});
  }

  return {
    ...feed, loading: feed.loading || feed.query !== query, catalog, remember, resolveQueue,
    retry: () => setRetry(value => value + 1),
  };
}
