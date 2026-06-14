/* ============================================================
   AniTrack — API (Jikan / MyAnimeList)
   API pubblica e gratuita: https://jikan.moe  (nessuna chiave richiesta)
   Limiti: ~3 richieste/sec, ~60/min → usiamo una coda + cache.
   ============================================================ */

const API = (() => {
  const BASE = 'https://api.jikan.moe/v4';
  const cache = new Map();
  const CACHE_TTL = 1000 * 60 * 30; // 30 min in memoria

  // coda per non superare i limiti (1 richiesta ogni ~380ms)
  let queue = Promise.resolve();
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  async function req(path, { ttl = CACHE_TTL } = {}) {
    const key = path;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.t < ttl) return hit.v;

    const run = async () => {
      await wait(380);
      const res = await fetch(BASE + path);
      if (res.status === 429) { // rate-limited: aspetta e riprova una volta
        await wait(1200);
        const retry = await fetch(BASE + path);
        if (!retry.ok) throw new Error('rate limit');
        const j = await retry.json();
        cache.set(key, { t: Date.now(), v: j });
        return j;
      }
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const j = await res.json();
      cache.set(key, { t: Date.now(), v: j });
      return j;
    };

    queue = queue.then(run, run);
    return queue;
  }

  const GENRES = [
    { id: 1, name: 'Azione' },
    { id: 2, name: 'Avventura' },
    { id: 4, name: 'Commedia' },
    { id: 22, name: 'Romantico' },
    { id: 10, name: 'Fantasy' },
    { id: 24, name: 'Sci-Fi' },
    { id: 8, name: 'Drammatico' },
    { id: 37, name: 'Soprannaturale' },
    { id: 36, name: 'Slice of Life' },
    { id: 30, name: 'Sport' },
    { id: 14, name: 'Horror' },
    { id: 7, name: 'Mistero' }
  ];

  return {
    GENRES,
    seasonNow: () => req('/seasons/now?limit=20').then((r) => r.data || []),
    topAnime: () => req('/top/anime?limit=20').then((r) => r.data || []),
    topAiring: () => req('/top/anime?filter=airing&limit=20').then((r) => r.data || []),
    topByType: (type) => req(`/top/anime?type=${type}&limit=20`).then((r) => r.data || []),
    topFavorite: () => req('/top/anime?filter=favorite&limit=20').then((r) => r.data || []),
    upcoming: () => req('/seasons/upcoming?limit=20').then((r) => r.data || []),
    season: (year, s) => req(`/seasons/${year}/${s}?sfw&limit=24`).then((r) => r.data || []),
    watchEpisodes: () => req('/watch/episodes', { ttl: 1000 * 60 * 10 }).then((r) => r.data || []),
    watchPromos: () => req('/watch/promos', { ttl: 1000 * 60 * 10 }).then((r) => r.data || []),
    random: () => req('/random/anime', { ttl: 0 }).then((r) => r.data || null),
    byGenre: (genreId) =>
      req(`/anime?genres=${genreId}&order_by=score&sort=desc&min_score=7&limit=18&sfw`).then((r) => r.data || []),
    search: (q) =>
      req(`/anime?q=${encodeURIComponent(q)}&order_by=members&sort=desc&limit=20&sfw`, { ttl: 1000 * 60 * 5 }).then((r) => r.data || []),
    details: (id) => req(`/anime/${id}/full`).then((r) => r.data || null),
    episodes: (id, page = 1) => req(`/anime/${id}/episodes?page=${page}`),
  };
})();
