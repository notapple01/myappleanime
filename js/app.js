/* ============================================================
   AniTrack — App
   ============================================================ */
(() => {
  'use strict';

  /* ---------- helpers ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const FALLBACK = 'data:image/svg+xml;utf8,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="132" height="188"><rect width="100%" height="100%" fill="#271f35"/><text x="50%" y="50%" fill="#756986" font-family="sans-serif" font-size="11" text-anchor="middle">no image</text></svg>`);

  const img = (a) => (a && a.images && a.images.jpg && (a.images.jpg.large_image_url || a.images.jpg.image_url)) || a?.image || FALLBACK;

  let toastTimer;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 1900);
  }

  const HEART_PATH = 'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z';
  const heartSVG = (on) =>
    `<svg viewBox="0 0 24 24" class="${on ? 'heart-on' : 'heart-off'}"><path stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" d="${HEART_PATH}"/></svg>`;

  const checkSVG = (color = '#10201e') =>
    `<svg viewBox="0 0 24 24"><path fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" d="M5 12.5l4.5 4.5L19 7"/></svg>`;

  function ring(pct, size = 30) {
    const r = size / 2 - 3, c = 2 * Math.PI * r, off = c * (1 - pct / 100);
    return `<svg class="prog-ring" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
      <circle class="bg" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="rgba(20,16,25,.55)" stroke-width="3"/>
      <circle class="fg" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke-width="3"
        stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"
        transform="rotate(-90 ${size / 2} ${size / 2})"/>
      <text class="pct" x="50%" y="50%" text-anchor="middle" dominant-baseline="central">${Math.round(pct)}</text>
    </svg>`;
  }

  /* ---------- card templates ---------- */
  function cardHTML(a, opts = {}) {
    const fav = Store.isFav(a.mal_id);
    const sub = a.type ? `${a.type}${a.episodes ? ' · ' + a.episodes + ' ep' : ''}` : (a.year || '');
    const badge = opts.rank
      ? `<span class="card-rank">#${opts.rank}</span>`
      : (a.score ? `<span class="card-score">★ ${a.score}</span>` : '');
    return `<article class="card" data-id="${a.mal_id}">
      <div class="card-poster" data-act="open">
        <img loading="lazy" src="${esc(img(a))}" alt="${esc(a.title)}" onerror="this.src='${FALLBACK}'"/>
        ${badge}
        <button class="card-fav" data-act="fav" aria-label="Preferito">${heartSVG(fav)}</button>
      </div>
      <h4 class="card-title" data-act="open">${esc(a.title_english || a.title)}</h4>
      <div class="card-sub">${esc(sub)}</div>
    </article>`;
  }

  function rowHTML(title, sub, id) {
    return `<section class="row">
      <div class="row-head"><h3>${esc(title)}</h3>${sub ? `<span class="row-sub">${esc(sub)}</span>` : ''}</div>
      <div class="row-scroll" id="${id}"><div class="card" style="flex:0 0 132px"><div class="card-poster skeleton"></div></div><div class="card" style="flex:0 0 132px"><div class="card-poster skeleton"></div></div><div class="card" style="flex:0 0 132px"><div class="card-poster skeleton"></div></div></div>
    </section>`;
  }

  function fillRow(id, list, opts = {}) {
    const row = document.getElementById(id);
    if (!row) return;
    if (!list || !list.length) { row.closest('.row')?.remove(); return; }
    row.innerHTML = list.map((a, i) => cardHTML(a, opts.ranked ? { rank: i + 1 } : {})).join('');
  }

  /* keep raw anime objects to favorite them with full data */
  const animeCache = new Map();
  const knownTotals = new Map(); // totali episodi calcolati (anche per anime in corso)
  function remember(list) { (list || []).forEach((a) => animeCache.set(a.mal_id, a)); return list; }

  /* ---------- HOME ---------- */
  let spotTimer = null, spotItems = [], spotIdx = 0;

  async function renderHome() {
    const v = $('#view-home');
    if (v.dataset.loaded) { renderContinue(); return; }
    v.innerHTML = `
      <div class="spotlight" id="spotlight"><div class="spot-slide skeleton" style="height:100%"></div></div>
      <div id="continueWrap"></div>
      ${rowHTML('Stagione attuale', '', 'row-season')}
      <div class="chips" id="genreChips"></div>
      <div id="genreRow"></div>
      ${rowHTML('I più popolari', '', 'row-top')}
      ${rowHTML('In onda adesso', '', 'row-airing')}
      ${rowHTML('Film da non perdere', '', 'row-movies')}
      ${rowHTML('I preferiti di tutti', '', 'row-fav')}`;
    v.dataset.loaded = '1';
    renderContinue();

    const chips = $('#genreChips');
    chips.innerHTML = API.GENRES.map((g, i) =>
      `<button class="chip${i === 0 ? ' is-active' : ''}" data-genre="${g.id}">${esc(g.name)}</button>`).join('');

    // Spotlight: anime di punta in onda
    try {
      const airing = remember(await API.topAiring());
      buildSpotlight(airing.slice(0, 6));
      fillRow('row-airing', airing);
    } catch (e) { const s = $('#spotlight'); if (s) s.remove(); fillRow('row-airing', []); }

    try { fillRow('row-season', remember(await API.seasonNow())); }
    catch (e) { fillRow('row-season', []); }

    loadGenre(API.GENRES[0].id, API.GENRES[0].name);

    try { fillRow('row-top', remember(await API.topAnime()), { ranked: true }); }
    catch (e) { fillRow('row-top', []); }

    try { fillRow('row-movies', remember(await API.topByType('movie'))); }
    catch (e) { fillRow('row-movies', []); }

    try { fillRow('row-fav', remember(await API.topFavorite())); }
    catch (e) { fillRow('row-fav', []); }
  }

  function buildSpotlight(items) {
    const el = $('#spotlight');
    if (!el || !items.length) { if (el) el.remove(); return; }
    spotItems = items; spotIdx = 0;
    el.innerHTML = `
      <div class="spot-track" id="spotTrack"></div>
      <div class="spot-dots" id="spotDots">${items.map((_, i) => `<button class="spot-dot ${i === 0 ? 'is-active' : ''}" data-act="spot-go" data-i="${i}" aria-label="Slide ${i + 1}"></button>`).join('')}</div>`;
    renderSpot();
    if (spotTimer) clearInterval(spotTimer);
    spotTimer = setInterval(() => { if (!$('#spotlight')) { clearInterval(spotTimer); return; } spotIdx = (spotIdx + 1) % spotItems.length; renderSpot(); }, 5500);
  }

  function renderSpot() {
    const track = $('#spotTrack');
    if (!track) return;
    const a = spotItems[spotIdx];
    const genres = (a.genres || []).map((g) => g.name).slice(0, 3).join(' · ');
    track.innerHTML = `<div class="spot-slide" data-id="${a.mal_id}" data-act="open">
      <img src="${esc(img(a))}" alt="${esc(a.title)}" onerror="this.src='${FALLBACK}'"/>
      <div class="spot-grad"></div>
      <button class="spot-fav" data-id="${a.mal_id}" data-act="fav" aria-label="Preferito">${heartSVG(Store.isFav(a.mal_id))}</button>
      <div class="spot-body">
        <span class="spot-tag">★ ${a.score || '—'} · In onda</span>
        <h2 class="spot-title">${esc(a.title_english || a.title)}</h2>
        ${genres ? `<div class="spot-genres">${esc(genres)}</div>` : ''}
      </div>
    </div>`;
    $$('#spotDots .spot-dot').forEach((d, i) => d.classList.toggle('is-active', i === spotIdx));
  }

  function spotGo(i) {
    spotIdx = i; renderSpot();
    if (spotTimer) { clearInterval(spotTimer); spotTimer = setInterval(() => { if (!$('#spotlight')) { clearInterval(spotTimer); return; } spotIdx = (spotIdx + 1) % spotItems.length; renderSpot(); }, 5500); }
  }

  /* "Continua a guardare": anime iniziati e non finiti, con +1 rapido */
  function renderContinue() {
    const wrap = $('#continueWrap');
    if (!wrap) return;
    const items = Store.getFavorites()
      .map((f) => ({ f, done: Store.watchedCount(f.mal_id) }))
      .filter((x) => x.f.episodes && x.done > 0 && x.done < x.f.episodes)
      .slice(0, 10);
    if (!items.length) { wrap.innerHTML = ''; return; }
    wrap.innerHTML = `<section class="row" style="margin-top:10px">
      <div class="row-head"><h3>Continua a guardare</h3></div>
      <div class="row-scroll">${items.map(({ f, done }) => {
        const pct = Math.min(100, Math.round((done / f.episodes) * 100));
        return `<article class="cont-card" data-id="${f.mal_id}">
          <div class="cont-poster" data-act="open"><img loading="lazy" src="${esc(f.image)}" alt="" onerror="this.src='${FALLBACK}'"/></div>
          <div class="cont-info" data-act="open">
            <div class="cont-t">${esc(f.title)}</div>
            <div class="cont-m">Ep ${done}/${f.episodes}</div>
            <div class="cont-bar"><span style="width:${pct}%"></span></div>
          </div>
          <button class="cont-plus" data-act="cont-plus" data-total="${f.episodes}" aria-label="Segna prossimo episodio">+1</button>
        </article>`;
      }).join('')}</div></section>`;
  }

  let genreLoading = false;
  async function loadGenre(id, name) {
    if (genreLoading) return;
    genreLoading = true;
    const wrap = $('#genreRow');
    wrap.innerHTML = rowHTML(`Genere · ${name}`, '', 'row-genre');
    try { fillRow('row-genre', remember(await API.byGenre(id))); }
    catch (e) { fillRow('row-genre', []); }
    genreLoading = false;
  }

  /* ---------- LIBRARY (Preferiti) ---------- */
  let libFilter = 'all';
  function renderLibrary() {
    const v = $('#view-library');
    const all = Store.getFavorites();
    if (!all.length) {
      libFilter = 'all';
      v.innerHTML = `
        <div class="page-title"><h1>Preferiti</h1></div>
        <div class="empty">
          <div class="e-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" stroke-linejoin="round" stroke-linecap="round"/></svg></div>
          <h3>Ancora nessun preferito</h3>
          <p>Tocca il cuore su un anime per aggiungerlo qui e iniziare a tracciare gli episodi.</p>
          <button class="btn-cta" data-goto="home">Esplora gli anime</button>
        </div>`;
      return;
    }
    const isComplete = (a) => a.episodes && Store.watchedCount(a.mal_id) >= a.episodes;
    const isStarted = (a) => Store.watchedCount(a.mal_id) > 0 && !isComplete(a);
    const hasNew = (a) => hasNewEpisode(a);
    const filters = [
      ['all', 'Tutti', () => true],
      ['new', 'Nuovi episodi', hasNew],
      ['watching', 'In corso', isStarted],
      ['completed', 'Completati', isComplete],
      ['notstarted', 'Da iniziare', (a) => Store.watchedCount(a.mal_id) === 0]
    ];
    if (!filters.some((f) => f[0] === libFilter)) libFilter = 'all';
    const activeFn = filters.find((f) => f[0] === libFilter)[2];
    const favs = all.filter(activeFn);

    v.innerHTML = `
      <div class="page-title"><h1>Preferiti</h1><p>${all.length} anime · tocca per gli episodi</p></div>
      <div class="chips lib-filters">${filters.map(([k, label, fn]) => {
        const n = all.filter(fn).length;
        return `<button class="chip${k === libFilter ? ' is-active' : ''}" data-libfilter="${k}">${esc(label)}${k !== 'all' ? ` <span class="chip-n">${n}</span>` : ''}</button>`;
      }).join('')}</div>
      ${favs.length
        ? `<div class="lib-grid">${favs.map(libCardHTML).join('')}</div>`
        : `<div class="empty" style="padding:40px 30px"><h3>Niente qui</h3><p>Nessun anime in questa categoria.</p></div>`}`;
  }

  // "Nuovo episodio": l'anime è in onda e non hai ancora visto tutti gli episodi noti
  function hasNewEpisode(a) {
    if (!a.airing) return false;
    const done = Store.watchedCount(a.mal_id);
    if (!a.episodes) return done === 0 ? true : true; // in onda, totale ignoto → segnala
    return done < a.episodes;
  }

  function libCardHTML(a) {
    const total = a.episodes || 0;
    const done = Store.watchedCount(a.mal_id);
    const pct = total ? Math.min(100, Math.round((done / total) * 100)) : (done ? 5 : 0);
    const complete = total && done >= total;
    const isNew = hasNewEpisode(a);
    return `<article class="lib-card ${isNew ? 'is-new' : ''}" data-id="${a.mal_id}" data-act="open">
      <div class="lib-poster">
        <img loading="lazy" src="${esc(img(a))}" alt="${esc(a.title)}" onerror="this.src='${FALLBACK}'"/>
        ${isNew ? `<span class="new-ep-badge">Nuovo episodio</span>` : ''}
        ${complete ? `<div class="lib-done-badge">${checkSVG('#10201e')}</div>` : (done ? `<div class="prog-ring-wrap">${ring(pct, 32)}</div>` : '')}
      </div>
      <div class="lib-title">${esc(a.title)}</div>
      <div class="lib-prog-text">${total ? `${done}/${total} ep` : (done ? `${done} ep visti` : 'Non iniziato')}</div>
    </article>`;
  }

  /* ---------- NEWS (Novità) ---------- */
  async function renderNews() {
    const v = $('#view-news');
    if (v.dataset.loaded) return;
    v.innerHTML = `
      <div class="page-title"><h1>Novità</h1><p>dal mondo anime: uscite e aggiornamenti</p></div>
      <div class="chips news-filters" id="newsFilters">
        <button class="chip is-active" data-newsfilter="all">Tutto</button>
        <button class="chip" data-newsfilter="ep">📺 Episodi</button>
        <button class="chip" data-newsfilter="promo">🎬 Trailer</button>
        <button class="chip" data-newsfilter="up">🔜 In arrivo</button>
      </div>
      <div class="news-feed" id="newsFeed"><div class="spinner"></div></div>`;
    v.dataset.loaded = '1';

    const feed = $('#newsFeed');
    const sections = [];
    const seen = new Set();

    const recent = (a) => {
      const d = a && a.aired && a.aired.from ? Date.parse(a.aired.from) : 0;
      if (!d) return false;
      return (Date.now() - d) < 1000 * 60 * 60 * 24 * 120;
    };

    // 1) Episodi appena usciti — anime/stagioni in onda di recente
    try {
      const [watch, airing] = await Promise.all([
        API.watchEpisodes().catch(() => []),
        API.topAiring().catch(() => [])
      ]);
      const items = [];
      remember(airing).filter(recent).forEach((a) => {
        if (seen.has(a.mal_id)) return; seen.add(a.mal_id);
        items.push({ id: a.mal_id, badge: 'Nuova stagione', cls: 'badge-ep', title: a.title_english || a.title, sub: `Uscita ${fmtWhen(a.aired && a.aired.from)} · in onda`, image: img(a), score: a.score });
      });
      (watch || []).forEach((x) => {
        const e = x.entry || {};
        if (!e.mal_id || seen.has(e.mal_id)) return; seen.add(e.mal_id);
        animeCache.set(e.mal_id, e);
        const last = (x.episodes && x.episodes[0]) || null;
        items.push({ id: e.mal_id, badge: 'Nuovo episodio', cls: 'badge-ep', title: e.title, sub: last ? `${last.title} appena uscito` : 'Nuovo episodio disponibile', image: e.images && e.images.jpg && (e.images.jpg.large_image_url || e.images.jpg.image_url) });
      });
      if (items.length) {
        const feat = items[0];
        const rest = items.slice(1, 12);
        sections.push(`<section class="news-section" data-sec="ep">
          <h3 class="news-sec">📺 Episodi appena usciti</h3>
          ${newsFeatureHTML(feat)}
          ${rest.map(newsRowHTML).join('')}
        </section>`);
      }
    } catch (e) {}

    // 2) Nuovi trailer
    try {
      const promos = await API.watchPromos();
      const rows = [];
      (promos || []).forEach((x) => {
        const e = x.entry || {};
        if (!e.mal_id || seen.has(e.mal_id)) return; seen.add(e.mal_id);
        animeCache.set(e.mal_id, e);
        rows.push(newsRowHTML({ id: e.mal_id, badge: 'Trailer', cls: 'badge-promo', title: e.title, sub: x.title || 'Nuovo video promozionale', image: e.images && e.images.jpg && (e.images.jpg.large_image_url || e.images.jpg.image_url) }));
      });
      if (rows.length) sections.push(`<section class="news-section" data-sec="promo"><h3 class="news-sec">🎬 Nuovi trailer</h3>${rows.slice(0, 8).join('')}</section>`);
    } catch (e) {}

    // 3) Prossime uscite
    try {
      const up = remember(await API.upcoming());
      const rows = [];
      (up || []).forEach((a) => {
        if (!a.mal_id || seen.has(a.mal_id)) return; seen.add(a.mal_id);
        rows.push(newsRowHTML({ id: a.mal_id, badge: 'In arrivo', cls: 'badge-up', title: a.title_english || a.title, sub: [a.type, a.season ? stagIT(a.season) + ' ' + (a.year || '') : (a.year || '')].filter(Boolean).join(' · ') || 'Prossimamente', image: img(a) }));
      });
      if (rows.length) sections.push(`<section class="news-section" data-sec="up"><h3 class="news-sec">🔜 Prossime uscite</h3>${rows.slice(0, 8).join('')}</section>`);
    } catch (e) {}

    feed.innerHTML = sections.length
      ? sections.join('')
      : `<div class="empty"><h3>Nessuna novità ora</h3><p>Controlla la connessione e riapri questa sezione tra poco.</p></div>`;
  }

  function newsFeatureHTML(n) {
    return `<div class="news-feature" data-id="${n.id}" data-act="open">
      <div class="nf-bg">${n.image ? `<img loading="lazy" src="${esc(n.image)}" alt="" onerror="this.remove()"/>` : ''}</div>
      <div class="nf-grad"></div>
      <div class="nf-body">
        <span class="news-badge ${n.cls}">${n.badge}</span>
        <div class="nf-title">${esc(n.title)}</div>
        <div class="nf-sub">${esc(n.sub)}</div>
      </div>
      <span class="nf-play"><svg viewBox="0 0 24 24" width="20" height="20"><path fill="currentColor" d="M8 5.5v13l11-6.5z"/></svg></span>
    </div>`;
  }

  function fmtWhen(s) {
    if (!s) return 'di recente';
    const d = Date.parse(s); if (!d) return 'di recente';
    const days = Math.floor((Date.now() - d) / (1000 * 60 * 60 * 24));
    if (days <= 0) return 'oggi';
    if (days === 1) return 'ieri';
    if (days < 7) return `${days} giorni fa`;
    if (days < 30) return `${Math.floor(days / 7)} sett. fa`;
    return new Date(d).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
  }

  function stagIT(s) { return ({ winter: 'Inverno', spring: 'Primavera', summer: 'Estate', fall: 'Autunno' }[s]) || s; }

  function newsRowHTML(n) {
    return `<div class="news-row" data-id="${n.id}" data-act="open">
      <div class="news-thumb">${n.image ? `<img loading="lazy" src="${esc(n.image)}" alt="" onerror="this.remove()"/>` : ''}</div>
      <div class="news-info">
        <span class="news-badge ${n.cls}">${n.badge}</span>
        <div class="news-t">${esc(n.title)}</div>
        <div class="news-s">${esc(n.sub)}</div>
      </div>
      <svg class="news-chev" viewBox="0 0 24 24" width="18" height="18"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>
    </div>`;
  }

  /* ---------- DETAIL ---------- */
  async function openDetail(id) {
    const v = $('#view-detail');
    switchView('detail');
    v.innerHTML = `<div class="spinner"></div>`;
    window.scrollTo(0, 0);

    let a;
    try { a = await API.details(id); }
    catch (e) { v.innerHTML = `<div class="empty"><h3>Ops</h3><p>Non riesco a caricare i dettagli. Controlla la connessione e riprova.</p></div>`; return; }
    if (!a) { v.innerHTML = `<div class="empty"><h3>Non trovato</h3></div>`; return; }
    animeCache.set(a.mal_id, a);
    if (a.episodes) knownTotals.set(a.mal_id, a.episodes);
    if (Store.isFav(a.mal_id) && a.episodes) Store.setTotalEpisodes(a.mal_id, a.episodes);
    if (Store.isFav(a.mal_id)) Store.setAiring(a.mal_id, a.status === 'Currently Airing' || a.airing === true);

    const fav = Store.isFav(a.mal_id);
    const total = a.episodes || 0;
    const done = Store.watchedCount(a.mal_id);
    const pct = total ? Math.round((done / total) * 100) : 0;
    const genres = (a.genres || []).map((g) => g.name).slice(0, 3).join(' · ');
    const seasons = (a.relations || []).flatMap((rel) =>
      (rel.relation === 'Sequel' || rel.relation === 'Prequel' || rel.relation === 'Side story' || rel.relation === 'Parent story')
        ? rel.entry.filter((e) => e.type === 'anime').map((e) => ({ ...e, rel: rel.relation })) : []);

    v.innerHTML = `
      <div class="detail-hero">
        <div class="bg"><img src="${esc(img(a))}" alt="" onerror="this.style.display='none'"/></div>
        <button class="detail-back" data-act="back" aria-label="Indietro"><svg viewBox="0 0 24 24" width="22" height="22"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7"/></svg></button>
      </div>
      <div class="detail-body">
        <div class="detail-top">
          <div class="detail-poster"><img src="${esc(img(a))}" alt="${esc(a.title)}" onerror="this.src='${FALLBACK}'"/></div>
          <div class="detail-headinfo">
            <h1>${esc(a.title_english || a.title)}</h1>
            <div class="d-meta">
              ${a.score ? `<span>★ <b>${a.score}</b></span>` : ''}
              ${a.type ? `<span>${esc(a.type)}</span>` : ''}
              ${total ? `<span><b>${total}</b> ep</span>` : (a.status ? `<span>${esc(statusIT(a.status))}</span>` : '')}
              ${a.year ? `<span>${a.year}</span>` : ''}
            </div>
            ${genres ? `<div class="d-meta" style="margin-top:5px;color:var(--muted-2)">${esc(genres)}</div>` : ''}
          </div>
        </div>

        <div class="detail-actions">
          <button class="btn btn-primary ${fav ? 'is-fav' : ''}" data-act="fav-detail" data-id="${a.mal_id}">
            ${heartSVG(fav)} ${fav ? 'Nei preferiti' : 'Aggiungi ai preferiti'}
          </button>
        </div>

        <div class="detail-progress" id="progressBox">${progressHTML(a.mal_id, total, done, pct)}</div>

        ${trailerHTML(a)}

        ${a.synopsis ? `<div class="detail-section">
          <h3>Trama</h3>
          <p class="synopsis clamped" id="synopsis">${esc(a.synopsis)}</p>
          <div class="synopsis-toggle" data-act="toggle-syn">Leggi tutto</div>
        </div>` : ''}

        ${seasons.length ? `<div class="detail-section">
          <h3>Stagioni e collegati</h3>
          <div class="season-list">${seasons.map(seasonCardHTML).join('')}</div>
        </div>` : ''}

        <div class="detail-section" id="epSection">
          <h3>Episodi ${total ? `<span class="sec-act" style="color:var(--muted-2)">${total} totali</span>` : ''}</h3>
          <div id="epContainer"><div class="spinner"></div></div>
        </div>
      </div>`;

    loadEpisodes(a, total);
  }

  function statusIT(s) {
    return ({ 'Currently Airing': 'In onda', 'Finished Airing': 'Concluso', 'Not yet aired': 'In arrivo' }[s]) || s;
  }

  function trailerHTML(a) {
    const t = a.trailer || {};
    const yt = t.youtube_id;
    if (yt) {
      const thumb = (t.images && (t.images.maximum_image_url || t.images.large_image_url || t.images.image_url))
        || `https://img.youtube.com/vi/${yt}/hqdefault.jpg`;
      const url = t.url || `https://www.youtube.com/watch?v=${yt}`;
      return `<div class="detail-section">
        <h3>Trailer</h3>
        <a class="trailer-card" href="${esc(url)}" target="_blank" rel="noopener">
          <img loading="lazy" src="${esc(thumb)}" alt="Anteprima trailer" onerror="this.closest('.trailer-card').classList.add('no-thumb');this.remove()"/>
          <span class="play-badge"><svg viewBox="0 0 24 24" width="26" height="26"><path fill="currentColor" d="M8 5.5v13l11-6.5z"/></svg></span>
          <span class="trailer-label">Guarda il trailer su YouTube</span>
        </a>
      </div>`;
    }
    // fallback: nessun trailer su MAL → ricerca su YouTube
    const q = encodeURIComponent(`${a.title} trailer PV`);
    return `<div class="detail-section">
      <h3>Trailer</h3>
      <a class="trailer-card no-thumb" href="https://www.youtube.com/results?search_query=${q}" target="_blank" rel="noopener">
        <span class="play-badge"><svg viewBox="0 0 24 24" width="26" height="26"><path fill="currentColor" d="M8 5.5v13l11-6.5z"/></svg></span>
        <span class="trailer-label">Cerca il trailer su YouTube</span>
      </a>
    </div>`;
  }

  function progressHTML(id, total, done, pct) {
    const complete = total && done >= total;
    return `
      <div class="big-ring">${ring(total ? pct : (done ? 100 : 0), 64)}</div>
      <div class="p-info">
        <div class="p-count">${done}${total ? ` / ${total}` : ''} <span style="font-size:13px;color:var(--muted);font-weight:600">episodi visti</span></div>
        <div class="p-label">${complete ? '🎉 Completato!' : (done ? 'Continua da dove eri rimasto' : 'Inizia a tracciare gli episodi')}</div>
        <div class="p-bar"><span style="width:${total ? pct : (done ? 100 : 0)}%"></span></div>
      </div>
      ${!complete ? `<button class="btn-ghost" data-act="next-ep" data-id="${id}" data-total="${total}" aria-label="Segna prossimo episodio" style="flex:0 0 48px;height:48px;border-radius:14px;display:grid;place-items:center;background:var(--grad);color:#fff;border:none;font-size:22px;font-weight:700">+</button>` : ''}`;
  }

  function refreshProgress(id, total) {
    const box = $('#progressBox'); if (!box) return;
    const done = Store.watchedCount(id);
    const pct = total ? Math.round((done / total) * 100) : 0;
    box.innerHTML = progressHTML(id, total, done, pct);
  }

  function seasonCardHTML(e) {
    const relIT = { Sequel: 'Seguito', Prequel: 'Precedente', 'Side story': 'Spin-off', 'Parent story': 'Principale' }[e.rel] || e.rel;
    return `<article class="season-card" data-id="${e.mal_id}" data-act="open">
      <div class="s-poster">
        <span class="s-rel">${esc(relIT)}</span>
        <svg class="s-deco" viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M5 3l14 9-14 9V3z"/></svg>
      </div>
      <div class="s-title">${esc(e.name)}</div>
    </article>`;
  }

  async function loadEpisodes(a, total) {
    const cont = $('#epContainer');
    if (!cont) return;
    const id = a.mal_id;

    // Totale noto e alto: griglia/gruppi subito, senza scaricare i titoli
    if (total && total > 24) {
      renderEpGrid(cont, id, total);
      return;
    }

    try {
      const r = await API.episodes(id, 1);
      const eps = r.data || [];
      const pag = r.pagination || {};
      const lastPage = pag.last_visible_page || 1;

      // Anime in corso o molto lunghi (es. One Piece): l'API non dichiara il totale,
      // quindi lo calcoliamo dalla paginazione (pagine da ~100 episodi).
      if (lastPage > 1) {
        const per = eps.length || 100;
        let realTotal = lastPage * per;
        try {
          const lastR = await API.episodes(id, lastPage);
          realTotal = (lastPage - 1) * per + (((lastR && lastR.data) || []).length || per);
        } catch (e) {}
        if (Store.isFav(id)) Store.setTotalEpisodes(id, realTotal);
        knownTotals.set(id, realTotal);
        renderEpGrid(cont, id, realTotal);
        refreshProgress(id, realTotal);
        const head = $('#epSection h3');
        if (head) head.innerHTML = `Episodi <span class="sec-act" style="color:var(--muted-2)">${realTotal} totali</span>`;
        return;
      }

      if (eps.length) {
        renderEpList(cont, id, eps, total || eps.length);
        if (!total) refreshProgress(id, eps.length);
        return;
      }
    } catch (e) { /* fallback sotto */ }

    if (total) renderEpGrid(cont, id, total);
    else cont.innerHTML = `<p class="synopsis">Lista episodi non disponibile per questo titolo (probabilmente non ancora uscito).</p>`;
  }

  function epToolsHTML(id) {
    return `<div class="ep-tools">
      <button class="btn-mini" data-act="mark-all" data-id="${id}">Segna tutti</button>
      <button class="btn-mini" data-act="clear-all" data-id="${id}">Azzera</button>
    </div>`;
  }

  function renderEpList(cont, id, eps, total) {
    const rows = eps.map((e) => {
      const n = e.mal_id || e.episode_id;
      const w = Store.isEpWatched(id, n);
      const date = e.aired ? new Date(e.aired).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
      return `<div class="ep-row ${w ? 'is-watched' : ''}" data-act="ep" data-id="${id}" data-ep="${n}">
        <div class="ep-num">${n}</div>
        <div class="ep-info">
          <div class="ep-t">${esc(e.title || 'Episodio ' + n)}</div>
          ${date ? `<div class="ep-d">${date}</div>` : ''}
        </div>
        <div class="ep-check">${checkSVG('#10201e')}</div>
      </div>`;
    }).join('');
    cont.innerHTML = epToolsHTML(id) + `<div class="ep-list" data-total="${total || eps.length}">${rows}</div>`;
  }

  const GROUP_SIZE = 50;

  function epCellsHTML(id, from, to) {
    let cells = '';
    for (let n = from; n <= to; n++) {
      const w = Store.isEpWatched(id, n);
      cells += `<button class="ep-cell ${w ? 'is-watched' : ''}" data-act="ep" data-id="${id}" data-ep="${n}">${n}</button>`;
    }
    return cells;
  }

  function groupCount(id, from, to) {
    let d = 0;
    for (let n = from; n <= to; n++) if (Store.isEpWatched(id, n)) d++;
    return d;
  }

  function renderEpGrid(cont, id, total) {
    // pochi episodi: griglia unica
    if (total <= GROUP_SIZE) {
      cont.innerHTML = epToolsHTML(id) + `<div class="ep-grid" data-total="${total}">${epCellsHTML(id, 1, total)}</div>`;
      return;
    }
    // tanti episodi: raggruppamenti apribili (1–50, 51–100, …)
    let groups = '';
    for (let s = 1; s <= total; s += GROUP_SIZE) {
      const e = Math.min(total, s + GROUP_SIZE - 1);
      groups += `<div class="ep-group" data-from="${s}" data-to="${e}">
        <button class="ep-group-head" data-act="ep-group" data-id="${id}">
          <span>Episodi ${s}–${e}</span>
          <span class="eg-count">${groupCount(id, s, e)}/${e - s + 1}</span>
          <svg class="eg-chev" viewBox="0 0 24 24" width="18" height="18"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M6 9l6 6 6-6"/></svg>
        </button>
        <div class="ep-group-body" hidden></div>
      </div>`;
    }
    cont.innerHTML = epToolsHTML(id) + `<div class="ep-groups" data-total="${total}">${groups}</div>`;
  }

  function refreshGroupCount(grp, id) {
    const from = +grp.dataset.from, to = +grp.dataset.to;
    const c = grp.querySelector('.eg-count');
    if (c) c.textContent = `${groupCount(id, from, to)}/${to - from + 1}`;
  }

  /* ---------- DISCOVER (Scopri) ---------- */
  function renderDiscover() {
    const v = $('#view-discover');
    const s = Store.stats();
    const cloud = Store.usingFirebase;
    const topGenres = Store.topGenres ? Store.topGenres(3) : [];
    v.innerHTML = `
      <div class="page-title"><h1>Scopri</h1><p>le tue statistiche e nuove idee</p></div>
      <div class="disc-stats">
        <div class="stat-card"><div class="st-n">${s.favs}</div><div class="st-l">Preferiti</div></div>
        <div class="stat-card"><div class="st-n">${s.eps}</div><div class="st-l">Episodi visti</div></div>
        <div class="stat-card"><div class="st-n">${s.completed}</div><div class="st-l">Completati</div></div>
      </div>
      <div class="disc-extra">
        <div class="dx-card"><div class="dx-n">${s.watching || 0}</div><div class="dx-l">In corso</div></div>
        <div class="dx-card"><div class="dx-n">~${s.hours || 0}h</div><div class="dx-l">Tempo guardato</div></div>
      </div>
      ${topGenres.length ? `<div class="disc-genres"><span class="dg-label">I tuoi generi:</span> ${topGenres.map((g) => `<span class="dg-chip">${esc(g.name)} · ${g.n}</span>`).join('')}</div>` : ''}
      <div class="disc-sync">${cloud ? '☁️ Salvataggi sincronizzati su Firebase' : '📱 Salvataggi sul dispositivo · configura Firebase per il cloud (vedi README)'}</div>

      <div class="disc-random">
        <h3>🎲 Anime casuale</h3>
        <p class="disc-hint">Non sai cosa guardare? Lasciati sorprendere.</p>
        <div id="randBox"></div>
        <button class="btn btn-primary" data-act="rand" style="margin-top:14px">Sorprendimi</button>
      </div>

      <section style="margin-top:8px">
        <div class="row-head" style="padding:0 18px 12px"><h3>🏆 Classifiche</h3></div>
        <div class="chips" id="topChips">
          <button class="chip is-active" data-top="airing">In onda</button>
          <button class="chip" data-top="tv">Serie TV</button>
          <button class="chip" data-top="movie">Film</button>
          <button class="chip" data-top="favorite">Più amati</button>
        </div>
        <div class="row-scroll" id="topRow"><div class="card"><div class="card-poster skeleton"></div></div><div class="card"><div class="card-poster skeleton"></div></div><div class="card"><div class="card-poster skeleton"></div></div></div>
      </section>`;
    loadTop('airing');
  }

  let topLoading = false;
  async function loadTop(kind) {
    if (topLoading) return;
    topLoading = true;
    const row = $('#topRow');
    if (row) row.innerHTML = `<div class="card"><div class="card-poster skeleton"></div></div><div class="card"><div class="card-poster skeleton"></div></div><div class="card"><div class="card-poster skeleton"></div></div>`;
    try {
      let list;
      if (kind === 'airing') list = await API.topAiring();
      else if (kind === 'favorite') list = await API.topFavorite();
      else list = await API.topByType(kind);
      remember(list);
      if ($('#topRow')) $('#topRow').innerHTML = (list || []).map((a, i) => cardHTML(a, { rank: i + 1 })).join('');
    } catch (e) {
      if ($('#topRow')) $('#topRow').innerHTML = `<p class="disc-hint" style="padding:0 18px">Limite API o connessione assente: riprova tra poco.</p>`;
    }
    topLoading = false;
  }

  async function pickRandom() {
    const box = $('#randBox');
    if (!box) return;
    box.innerHTML = `<div class="spinner" style="margin:18px auto"></div>`;
    try {
      let a = null;
      for (let i = 0; i < 4; i++) {
        a = await API.random();
        const bad = !a || (a.rating && /Rx|R\+/.test(a.rating)) || !a.title;
        if (!bad) break; else a = null;
      }
      if (!a) { box.innerHTML = `<p class="disc-hint">Niente da mostrare, riprova.</p>`; return; }
      animeCache.set(a.mal_id, a);
      const meta = [a.type, a.episodes ? a.episodes + ' ep' : '', a.year || '', a.score ? '★ ' + a.score : ''].filter(Boolean).join(' · ');
      box.innerHTML = `<div class="sr-row" data-id="${a.mal_id}" style="border-bottom:none">
        <div class="sr-poster" data-act="open"><img src="${esc(img(a))}" onerror="this.src='${FALLBACK}'" alt=""/></div>
        <div class="sr-info" data-act="open"><div class="sr-t">${esc(a.title_english || a.title)}</div><div class="sr-m">${esc(meta)}</div></div>
        <button class="sr-fav" data-act="fav">${heartSVG(Store.isFav(a.mal_id))}</button>
      </div>`;
    } catch (e) {
      box.innerHTML = `<p class="disc-hint">Connessione assente o limite API: riprova tra qualche secondo.</p>`;
    }
  }

  /* ---------- favorite toggle (shared) ---------- */
  function doFav(id) {
    const a = animeCache.get(id);
    if (!a) return null;
    const nowFav = Store.toggleFav(a);
    if (nowFav && knownTotals.has(id)) Store.setTotalEpisodes(id, knownTotals.get(id));
    toast(nowFav ? '❤️ Aggiunto ai preferiti' : 'Rimosso dai preferiti');
    syncFavIcons(id, nowFav);
    return nowFav;
  }

  /* Allinea TUTTE le icone cuore dello stesso anime ovunque siano in pagina */
  function syncFavIcons(id, nowFav) {
    $$(`[data-id="${id}"]`).forEach((holder) => {
      holder.querySelectorAll('.card-fav, .sr-fav, .spot-fav').forEach((btn) => {
        if (btn.dataset.act === 'fav') btn.innerHTML = heartSVG(nowFav);
      });
    });
    // bottone grande nel dettaglio
    const detailBtn = $(`[data-act="fav-detail"][data-id="${id}"]`);
    if (detailBtn) {
      detailBtn.classList.toggle('is-fav', nowFav);
      detailBtn.innerHTML = `${heartSVG(nowFav)} ${nowFav ? 'Nei preferiti' : 'Aggiungi ai preferiti'}`;
    }
  }

  /* ---------- SEARCH ---------- */
  let searchTimer;
  function openSearch() {
    $('#searchOverlay').hidden = false;
    setTimeout(() => $('#searchInput').focus(), 60);
  }
  function closeSearch() {
    $('#searchOverlay').hidden = true;
    $('#searchInput').value = '';
    $('#searchResults').innerHTML = '';
  }
  function onSearchInput(e) {
    const q = e.target.value.trim();
    clearTimeout(searchTimer);
    const res = $('#searchResults');
    if (q.length < 2) { res.innerHTML = ''; return; }
    res.innerHTML = `<div class="spinner"></div>`;
    searchTimer = setTimeout(async () => {
      try {
        const list = remember(await API.search(q));
        if (!list.length) { res.innerHTML = `<div class="empty"><h3>Nessun risultato</h3><p>Prova con un altro titolo.</p></div>`; return; }
        res.innerHTML = list.map(searchRowHTML).join('');
      } catch (err) { res.innerHTML = `<div class="empty"><h3>Errore</h3><p>Riprova tra un istante.</p></div>`; }
    }, 450);
  }
  function searchRowHTML(a) {
    const fav = Store.isFav(a.mal_id);
    const meta = [a.type, a.episodes ? a.episodes + ' ep' : '', a.year || (a.aired?.prop?.from?.year) || '', a.score ? '★ ' + a.score : ''].filter(Boolean).join(' · ');
    return `<div class="sr-row" data-id="${a.mal_id}">
      <div class="sr-poster" data-act="open"><img loading="lazy" src="${esc(img(a))}" onerror="this.src='${FALLBACK}'" alt=""/></div>
      <div class="sr-info" data-act="open"><div class="sr-t">${esc(a.title_english || a.title)}</div><div class="sr-m">${esc(meta)}</div></div>
      <button class="sr-fav" data-act="fav">${heartSVG(fav)}</button>
    </div>`;
  }

  /* ---------- view switching ---------- */
  function switchView(name) {
    $$('.view').forEach((v) => { v.hidden = v.dataset.view !== name; });
    if (name !== 'detail') {
      $$('.tab').forEach((t) => t.classList.toggle('is-active', t.dataset.tab === name));
    }
    $('#appHeader').style.display = name === 'detail' ? 'none' : '';
  }

  function goTab(name) {
    switchView(name);
    window.scrollTo(0, 0);
    if (name === 'home') renderHome();
    if (name === 'library') renderLibrary();
    if (name === 'news') renderNews();
    if (name === 'discover') renderDiscover();
  }

  /* ---------- global click handling (event delegation) ---------- */
  document.addEventListener('click', (ev) => {
    const t = ev.target;

    // tab bar
    const tab = t.closest('.tab');
    if (tab) { goTab(tab.dataset.tab); return; }

    // search triggers
    if (t.closest('#searchTrigger')) { openSearch(); return; }
    if (t.closest('#searchClose')) { closeSearch(); return; }

    // empty-state goto
    const goto = t.closest('[data-goto]');
    if (goto) { goTab(goto.dataset.goto); return; }

    // genre chip
    const chip = t.closest('.chip');
    if (chip && chip.dataset.libfilter) {
      libFilter = chip.dataset.libfilter;
      renderLibrary();
      return;
    }
    if (chip && chip.dataset.top) {
      $$('#topChips .chip').forEach((c) => c.classList.remove('is-active'));
      chip.classList.add('is-active');
      loadTop(chip.dataset.top);
      return;
    }
    if (chip && chip.dataset.newsfilter) {
      $$('#newsFilters .chip').forEach((c) => c.classList.remove('is-active'));
      chip.classList.add('is-active');
      const f = chip.dataset.newsfilter;
      $$('.news-section').forEach((s) => { s.hidden = !(f === 'all' || s.dataset.sec === f); });
      return;
    }
    if (chip && chip.dataset.genre) {
      $$('.chip').forEach((c) => c.classList.remove('is-active'));
      chip.classList.add('is-active');
      const g = API.GENRES.find((x) => x.id == chip.dataset.genre);
      loadGenre(g.id, g.name);
      return;
    }

    const actEl = t.closest('[data-act]');
    if (!actEl) return;
    const act = actEl.dataset.act;
    const holder = t.closest('[data-id]');
    const id = holder ? +holder.dataset.id : (actEl.dataset.id ? +actEl.dataset.id : null);

    /* favorite buttons (cards, hero, search) */
    if (act === 'fav') {
      ev.stopPropagation();
      const nowFav = doFav(id);
      if (nowFav === null) return;
      const svg = (t.closest('button') || actEl).querySelector('svg');
      if (svg) svg.classList.add('pop');
      // se sono nella libreria e ho rimosso, aggiorno la griglia
      if (!nowFav && $('#view-library') && !$('#view-library').hidden) renderLibrary();
      return;
    }

    /* open detail */
    if (act === 'open') {
      if (!$('#searchOverlay').hidden) closeSearch(); // fix: la ricerca copriva il dettaglio
      if (id) openDetail(id);
      return;
    }

    /* detail: back */
    if (act === 'back') { history.length > 1 ? goTabFromDetail() : goTab('home'); return; }

    /* detail: favorite */
    if (act === 'fav-detail') {
      doFav(id);
      return;
    }

    /* brand → home */
    if (act === 'brand-home') { goTab('home'); return; }

    /* synopsis toggle */
    if (act === 'toggle-syn') {
      const syn = $('#synopsis');
      const open = syn.classList.toggle('clamped');
      actEl.textContent = open ? 'Leggi tutto' : 'Mostra meno';
      return;
    }

    /* random anime */
    if (act === 'rand') { pickRandom(); return; }

    /* spotlight dot */
    if (act === 'spot-go') { spotGo(+actEl.dataset.i); return; }

    /* +1 dalla striscia Continua a guardare */
    if (act === 'cont-plus') {
      const total = +actEl.dataset.total || 0;
      if (!total || !id) return;
      let next = 1;
      while (next <= total && Store.isEpWatched(id, next)) next++;
      if (next > total) return;
      Store.toggleEp(id, next);
      toast(next >= total ? '🎉 Completato!' : `Episodio ${next} segnato`);
      renderContinue();
      return;
    }

    /* episode group accordion */
    if (act === 'ep-group') {
      const grp = actEl.closest('.ep-group');
      const body = grp.querySelector('.ep-group-body');
      const willOpen = body.hidden;
      if (willOpen) {
        // accordion esclusivo: chiudo tutti gli altri gruppi aperti
        const wrap = grp.closest('.ep-groups');
        if (wrap) $$('.ep-group.is-open', wrap).forEach((other) => {
          if (other === grp) return;
          const ob = other.querySelector('.ep-group-body');
          if (ob) ob.hidden = true;
          other.classList.remove('is-open');
        });
        if (!body.innerHTML) {
          body.innerHTML = `<div class="ep-grid">${epCellsHTML(+actEl.dataset.id, +grp.dataset.from, +grp.dataset.to)}</div>`;
        }
      }
      body.hidden = !willOpen;
      grp.classList.toggle('is-open', willOpen);
      if (willOpen) grp.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }

    /* episode toggle */
    if (act === 'ep') {
      const epId = +actEl.dataset.id, ep = +actEl.dataset.ep;
      const w = Store.toggleEp(epId, ep);
      actEl.classList.toggle('is-watched', w);
      const grp = actEl.closest('.ep-group');
      if (grp) refreshGroupCount(grp, epId);
      const container = actEl.closest('[data-total]');
      const total = container ? +container.dataset.total : 0;
      refreshProgress(epId, total);
      return;
    }

    /* +1 next episode */
    if (act === 'next-ep') {
      const total = +actEl.dataset.total || 0;
      if (!total) { toast('Numero episodi sconosciuto'); return; }
      let next = 1;
      while (next <= total && Store.isEpWatched(id, next)) next++;
      if (next > total) return;
      Store.toggleEp(id, next);
      const cell = $(`[data-act="ep"][data-id="${id}"][data-ep="${next}"]`);
      if (cell) {
        cell.classList.add('is-watched');
        const grp = cell.closest('.ep-group');
        if (grp) refreshGroupCount(grp, id);
      } else {
        const grp = $$('.ep-group').find((g) => next >= +g.dataset.from && next <= +g.dataset.to);
        if (grp) refreshGroupCount(grp, id);
      }
      refreshProgress(id, total);
      toast(`Episodio ${next} segnato`);
      return;
    }

    /* mark all / clear all */
    if (act === 'mark-all' || act === 'clear-all') {
      const cont = $('#epContainer');
      const totalEl = cont.querySelector('[data-total]');
      const total = totalEl ? +totalEl.dataset.total : 0;
      if (!total) return;
      const value = act === 'mark-all';
      Store.setRange(id, 1, total, value);
      $$('[data-act="ep"][data-id="' + id + '"]', cont).forEach((c) => c.classList.toggle('is-watched', value));
      $$('.ep-group', cont).forEach((g) => refreshGroupCount(g, id));
      refreshProgress(id, total);
      toast(value ? 'Tutti segnati come visti' : 'Progressi azzerati');
      return;
    }
  });

  function goTabFromDetail() {
    const active = $$('.tab').find((t) => t.classList.contains('is-active'));
    goTab(active ? active.dataset.tab : 'home');
  }

  $('#searchInput').addEventListener('input', onSearchInput);

  /* ---------- drag-to-scroll col mouse (per chi usa l'app dal PC) ---------- */
  let dragEl = null, dragX = 0, dragStart = 0, dragMoved = false;
  document.addEventListener('mousedown', (e) => {
    const el = e.target.closest('.row-scroll, .chips, .season-list');
    if (!el) return;
    dragEl = el; dragX = e.pageX; dragStart = el.scrollLeft; dragMoved = false;
    e.preventDefault(); // evita il trascinamento "fantasma" delle immagini
  });
  document.addEventListener('mousemove', (e) => {
    if (!dragEl) return;
    const dx = e.pageX - dragX;
    if (Math.abs(dx) > 6) dragMoved = true;
    dragEl.scrollLeft = dragStart - dx;
  });
  document.addEventListener('mouseup', () => { dragEl = null; });
  // se l'utente ha trascinato, il click di rilascio non deve aprire nulla
  document.addEventListener('click', (e) => {
    if (dragMoved) { e.stopPropagation(); e.preventDefault(); dragMoved = false; }
  }, true);

  /* ---------- boot ---------- */
  async function boot() {
    const { useFirebase } = await Store.init();
    if (useFirebase) toast('☁️ Sincronizzazione cloud attiva');
    goTab('home');
  }
  boot();
})();
