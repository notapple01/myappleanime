/* ============================================================
   MyAppleAnime — Storage
   Salva i tuoi preferiti e gli episodi visti.

   DI DEFAULT usa localStorage (sul dispositivo) — funziona subito,
   senza account, gratis.

   VUOI SINCRONIZZARE TRA PIÙ DISPOSITIVI CON FIREBASE (gratis)?
   1. Crea un progetto su https://console.firebase.google.com
   2. Attiva "Firestore Database" in modalità test
   3. Apri il file  js/firebase-config.js  e incolla la tua config
   4. Decommenta lo <script> di firebase in index.html (istruzioni nel README)
   Quando Firebase è configurato, MyAppleAnime lo usa in automatico e
   tiene comunque una copia locale come backup.
   ============================================================ */

const Store = (() => {
  const KEY = 'myappleanime_data_v1';
  let data = { favorites: {}, watched: {} };
  let useFirebase = false;
  let db = null, uid = null;

  function loadLocal() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) data = JSON.parse(raw);
    } catch (e) { /* dati corrotti: si riparte puliti */ }
    if (!data.favorites) data.favorites = {};
    if (!data.watched) data.watched = {};
  }

  function saveLocal() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {}
  }

  async function syncFirebase() {
    if (!useFirebase || !db || !uid) return;
    try {
      await db.collection('users').doc(uid).set(data);
    } catch (e) { console.warn('Firebase sync fallito, uso solo locale', e); }
  }

  // Chiamato all'avvio. Tenta Firebase se configurato, altrimenti locale.
  async function init() {
    loadLocal();
    if (window.__ANITRACK_FIREBASE__ && window.firebase) {
      try {
        const app = window.firebase.apps.length
          ? window.firebase.app()
          : window.firebase.initializeApp(window.__ANITRACK_FIREBASE__);
        db = window.firebase.firestore();
        const cred = await window.firebase.auth().signInAnonymously();
        uid = cred.user.uid;
        useFirebase = true;
        const snap = await db.collection('users').doc(uid).get();
        if (snap.exists) {
          data = snap.data();
          if (!data.favorites) data.favorites = {};
          if (!data.watched) data.watched = {};
          saveLocal();
        } else {
          await syncFirebase(); // primo accesso: carica i dati locali
        }
      } catch (e) {
        console.warn('Firebase non disponibile, uso localStorage', e);
        useFirebase = false;
      }
    }
    return { useFirebase };
  }

  function persist() { saveLocal(); syncFirebase(); }

  /* ---- Preferiti ---- */
  function isFav(id) { return !!data.favorites[id]; }
  function getFavorites() {
    return Object.values(data.favorites).sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
  }
  function toggleFav(anime) {
    const id = anime.mal_id;
    if (data.favorites[id]) {
      delete data.favorites[id];
    } else {
      data.favorites[id] = {
        mal_id: id,
        title: anime.title_english || anime.title,
        image: (anime.images && anime.images.jpg && (anime.images.jpg.large_image_url || anime.images.jpg.image_url)) || '',
        episodes: anime.episodes || null,
        type: anime.type || '',
        year: anime.year || (anime.aired && anime.aired.prop && anime.aired.prop.from && anime.aired.prop.from.year) || null,
        score: anime.score || null,
        genres: (anime.genres || []).map((g) => g.name).slice(0, 4),
        airing: anime.status === 'Currently Airing' || anime.airing === true,
        addedAt: Date.now()
      };
    }
    persist();
    return !!data.favorites[id];
  }

  /* ---- Episodi visti ---- */
  function getWatched(id) { return data.watched[id] || {}; }
  function watchedCount(id) { return Object.keys(getWatched(id)).length; }
  function isEpWatched(id, ep) { return !!(data.watched[id] && data.watched[id][ep]); }
  function toggleEp(id, ep) {
    if (!data.watched[id]) data.watched[id] = {};
    if (data.watched[id][ep]) delete data.watched[id][ep];
    else data.watched[id][ep] = true;
    if (Object.keys(data.watched[id]).length === 0) delete data.watched[id];
    persist();
    return isEpWatched(id, ep);
  }
  function setRange(id, from, to, value) {
    if (!data.watched[id]) data.watched[id] = {};
    for (let e = from; e <= to; e++) {
      if (value) data.watched[id][e] = true;
      else delete data.watched[id][e];
    }
    if (Object.keys(data.watched[id]).length === 0) delete data.watched[id];
    persist();
  }
  // aggiorna il totale episodi salvato nel preferito (quando lo scopriamo dall'API)
  function setTotalEpisodes(id, total) {
    if (data.favorites[id] && total) { data.favorites[id].episodes = total; persist(); }
  }
  // aggiorna lo stato "in onda" del preferito (per il badge Nuovo episodio)
  function setAiring(id, airing) {
    if (data.favorites[id] && data.favorites[id].airing !== airing) { data.favorites[id].airing = airing; persist(); }
  }

  /* ---- Statistiche ---- */
  function stats() {
    const favs = Object.keys(data.favorites).length;
    let eps = 0, completed = 0, watching = 0;
    for (const id in data.watched) eps += Object.keys(data.watched[id]).length;
    for (const id in data.favorites) {
      const f = data.favorites[id];
      const w = watchedCount(id);
      if (f.episodes && w >= f.episodes) completed++;
      else if (w > 0) watching++;
    }
    const hours = Math.round((eps * 23) / 60); // ~23 min a episodio
    return { favs, eps, completed, watching, hours };
  }

  // generi più presenti tra i preferiti (servono i dati salvati al momento del fav)
  function topGenres(n) {
    const count = {};
    for (const id in data.favorites) {
      const g = data.favorites[id].genres || [];
      g.forEach((name) => { count[name] = (count[name] || 0) + 1; });
    }
    return Object.entries(count).map(([name, c]) => ({ name, n: c }))
      .sort((a, b) => b.n - a.n).slice(0, n || 3);
  }

  return {
    init, isFav, getFavorites, toggleFav,
    getWatched, watchedCount, isEpWatched, toggleEp, setRange, setTotalEpisodes, setAiring, stats, topGenres,
    get usingFirebase() { return useFirebase; }
  };
})();
