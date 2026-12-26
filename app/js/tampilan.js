/* ---------- Tampilan ---------- */
function card(item, entry) {
  const key = `${item.media_type}-${item.id}`;
  state.items.set(key, item);
  const img = entry ? item.backdrop_path || item.poster_path : item.poster_path;
  const bar = entry && entry.progress >= 25 ? `<i><b style="width:${Math.min(100, Number(entry.progress))}%"></b></i>` : '';
  const sub = entry && item.media_type === 'tv' ? `S${Number(entry.season)} E${Number(entry.episode)}`
    : [item.media_type === 'tv' ? 'Series' : 'Film', item.year, item.vote_average && `★ ${item.vote_average}`].filter(Boolean).join(' · ');
  return `<button class="card${entry ? ' wide' : ''}" data-key="${esc(key)}"${entry ? ` data-s="${Number(entry.season)}" data-e="${Number(entry.episode)}"` : ''}>
    <div class="art"><em class="kind">${item.media_type === 'tv' ? 'Series' : 'Film'}</em>${img ? `<img src="${esc(img)}" alt="" width="${entry ? 16 : 2}" height="${entry ? 9 : 3}" loading="lazy">` : ''}${bar}</div>
    <strong>${esc(item.title)}</strong><small>${esc(sub)}</small></button>`;
}
const row = (title, cards) => cards.length ? `<section class="row"><h2>${title}</h2>
  <button class="arrow l" data-dir="-1" aria-label="Geser ${title} ke kiri"><svg aria-hidden="true"><use href="#i-left"/></svg></button>
  <div class="track">${cards.join('')}</div>
  <button class="arrow r" data-dir="1" aria-label="Geser ${title} ke kanan"><svg aria-hidden="true"><use href="#i-right"/></svg></button></section>` : '';
const grid = (title, items, empty) => `<section class="grid-wrap"><h2>${esc(title)}</h2>${items.length
  ? `<div class="grid">${items.map(i => card(i)).join('')}</div>` : `<p class="state">${empty}</p>`}</section>`;
const saved = item => state.list.some(x => same(x, item));

let heroAt = 0, heroPaused = false;
const heroList = () => state.catalog?.trending.slice(0, 10) || [];
const heroNav = () => `<div class="hero-nav" role="group" aria-label="10 teratas pekan ini">
  ${heroList().map((x, i) => `<button data-slide="${i}" aria-label="Peringkat ${i + 1}: ${esc(x.title)}"${i === heroAt ? ' aria-current="true"' : ''}><i></i></button>`).join('')}
  <button data-pause aria-label="${heroPaused ? 'Lanjutkan' : 'Jeda'} geser otomatis">${ic(heroPaused ? 'play-s' : 'pause')}</button></div>`;
const trailers = new Map();
let trailerRun = 0, heroSeen = false;
const touch = () => matchMedia('(hover:none)').matches;
function stopTrailer() {
  trailerRun++;
  document.querySelector('.hero iframe')?.remove();
  $('sndBtn')?.remove();
  document.querySelector('.hero')?.classList.remove('trailing', 'video');
}
async function startTrailer() {
  const box = document.querySelector('.hero'), item = heroList()[heroAt];
  if (!box || !item || box.classList.contains('trailing') || document.hidden || document.querySelector('dialog[open]')) return;
  box.classList.add('trailing');
  const run = ++trailerRun, id = `${item.media_type}-${item.id}`;
  try {
    if (!trailers.has(id)) {
      const all = (await tmdb(`/${item.media_type}/${item.id}/videos?include_video_language=id,en,null`)).results.filter(v => v.site === 'YouTube');
      trailers.set(id, (all.find(v => v.type === 'Trailer' && v.official) || all.find(v => v.type === 'Trailer' || v.type === 'Teaser'))?.key || '');
    }
  } catch { return; }
  const key = trailers.get(id);
  if (run !== trailerRun || !box.isConnected || !key) return;
  const f = document.createElement('iframe');
  f.title = `Trailer ${item.title}`; f.tabIndex = -1; f.allow = 'autoplay; encrypted-media';
  f.referrerPolicy = 'strict-origin-when-cross-origin';
  const originParam = /^https?:/.test(location.origin) ? `&origin=${encodeURIComponent(location.origin)}` : '';
  f.src = `https://www.youtube.com/embed/${encodeURIComponent(key)}?autoplay=1&mute=1&controls=0&playsinline=1&rel=0&enablejsapi=1${originParam}`;
  f.onload = () => f.contentWindow.postMessage('{"event":"listening"}', 'https://www.youtube.com');
  box.querySelector('.hero-text').before(f);
}
// poster baru diganti setelah YouTube benar-benar memutar; autoplay diblokir = poster tetap
addEventListener('message', e => {
  const f = document.querySelector('.hero iframe');
  if (!f || e.source !== f.contentWindow) return;
  let d; try { d = JSON.parse(e.data); } catch { return; }
  const st = d.event === 'onStateChange' ? d.info : d.info?.playerState;
  if (st === 1) { f.parentElement.classList.add('video'); if (!$('sndBtn')) addSound(f.parentElement); }
  else if (st === 2 && triedSound) { triedSound = false; wantSound = false; ytCmd('mute'); ytCmd('playVideo'); paintSound(); } // browser menolak suara
  else if (st === 0) showHero(heroAt + 1);
});
// browser hanya mengizinkan suara setelah pengguna pernah menyentuh halaman; sebelumnya tetap senyap
let wantSound = true, soundOn = false, triedSound = false;
const ytCmd = func => document.querySelector('.hero iframe')?.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args: [] }), 'https://www.youtube.com');
function paintSound() {
  const b = $('sndBtn');
  if (!b) return;
  b.innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="${soundOn ? 'M17 9a4 4 0 010 6M19.5 6.5a8 8 0 010 11' : 'M17 9l5 6M22 9l-5 6'}"/></svg>`;
  b.setAttribute('aria-label', soundOn ? 'Matikan suara trailer' : 'Nyalakan suara trailer');
}
function setSound(on) {
  soundOn = triedSound = on;
  ytCmd(on ? 'unMute' : 'mute');
  paintSound();
}
function addSound(box) {
  box.insertAdjacentHTML('beforeend', '<button type="button" id="sndBtn"></button>');
  $('sndBtn').onclick = () => { wantSound = !soundOn; setSound(wantSound); };
  soundOn = triedSound = false;
  if (wantSound && scrollY <= 60 && navigator.userActivation?.hasBeenActive) setSound(true); else paintSound();
}
addEventListener('scroll', () => {
  if (!$('sndBtn')) return;
  if (scrollY > 60) { if (soundOn) setSound(false); }
  else if (wantSound && !soundOn && navigator.userActivation?.hasBeenActive) setSound(true);
}, { passive: true });
const resumeTrailer = () => { if (calm() || document.documentElement.classList.contains('notrailer')) return; if (touch() ? heroSeen : document.querySelector('.hero:hover')) startTrailer(); };
const heroWatch = new IntersectionObserver(([x]) => { heroSeen = x.intersectionRatio >= .6; if (!heroSeen) stopTrailer(); else if (touch()) resumeTrailer(); }, { threshold: [0, .6] });

function showHero(i) {
  const list = heroList(), box = document.querySelector('.hero');
  if (!box || !list.length) return;
  heroAt = (i + list.length) % list.length;
  stopTrailer();
  setTimeout(resumeTrailer, 800);
  const t = document.createElement('template');
  t.innerHTML = hero(list[heroAt]);
  box.querySelector('.hero-text').replaceWith(t.content.querySelector('.hero-text'));
  const old = [...box.querySelectorAll(':scope > img')], img = t.content.querySelector('img');
  if (img) {
    img.onload = () => { img.classList.add('in'); setTimeout(() => old.forEach(o => o.remove()), 700); };
    old.length ? old.at(-1).after(img) : box.prepend(img);
  } else old.forEach(o => o.remove());
  box.querySelectorAll('[data-slide]').forEach((b, n) => n === heroAt ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'));
}
function hero(item) {
  state.items.set(`${item.media_type}-${item.id}`, item);
  return `<section class="hero${heroPaused ? ' paused' : ''}" aria-live="off">${item.backdrop_path ? `<img src="${esc(item.backdrop_path)}" alt="" width="1920" height="1080" fetchpriority="high" onload="this.classList.add('in')">` : ''}
    <div class="hero-text"><h1>${esc(item.title)}</h1>
    <p class="meta">${[item.media_type === 'tv' ? 'Series' : 'Film', item.year, item.vote_average && `★ ${esc(item.vote_average)}`].filter(Boolean).join(' · ')}</p>
    <p class="desc">${esc(item.overview)}</p>
    <div class="actions">
      <button class="btn white" data-play="${item.media_type}-${Number(item.id)}"><svg class="fill" aria-hidden="true"><use href="#play"/></svg>Putar</button>
      <button class="btn" data-key="${item.media_type}-${Number(item.id)}"><svg aria-hidden="true"><use href="#i-info"/></svg>Info selengkapnya</button>
      <button class="btn" data-trailer>Trailer</button>
    </div></div>${heroNav()}</section>`;
}

const ranked = items => row('10 Teratas Pekan Ini', items.slice(0, 10).map((item, i) => {
  state.items.set(`${item.media_type}-${item.id}`, item);
  return `<button class="card" data-key="${item.media_type}-${Number(item.id)}" aria-label="Peringkat ${i + 1}: ${esc(item.title)}"><span class="num" aria-hidden="true">${i + 1}</span><div class="art">${item.poster_path ? `<img src="${esc(item.poster_path)}" alt="" width="2" height="3" loading="lazy">` : ''}</div></button>`;
})).replace('class="row"', 'class="row ranked"');

function render() {
  const view = $('view'), c = state.catalog;
  if (state.query) return;
  const error = `<div class="state" role="alert">Katalog gagal dimuat. Cek koneksi atau token TMDB.<br><button class="btn" data-retry>Coba lagi</button></div>`;
  const skeleton = `<div class="grid-wrap" aria-busy="true"><p class="state">Memuat katalog TMDB…</p><div class="track">${'<div class="skel"></div>'.repeat(8)}</div></div>`;
  if (state.tab === 'list' && !state.user) view.innerHTML = '<div class="grid-wrap"><h2>Watchlist</h2><div class="state">Masuk untuk menyimpan film dan melanjutkan tontonan.<br><button class="btn red" data-login>Masuk</button></div></div>';
  else if (state.tab === 'list') view.innerHTML = listView();
  else if (state.loading) view.innerHTML = skeleton;
  else if (state.tab !== 'home') view.innerHTML = c
    ? grid(state.tab === 'tv' ? 'Series Populer' : 'Film Populer', c[state.tab], 'TMDB tidak mengembalikan judul.')
    : `<div class="grid-wrap">${error}</div>`;
  else {
    const cont = row('Lanjutkan Menonton', state.history.slice(0, 12).map(h => card(h.item, h)));
    view.innerHTML = c
      ? (heroList().length ? hero(heroList()[heroAt %= heroList().length]) : '') + cont + ranked(c.trending) + row('Trending Pekan Ini', c.trending.map(i => card(i)))
      : `<div class="grid-wrap">${error}${cont}</div>`;
  }
}


/* pil navigasi digerakkan pegas: x = titik tengah, w = lebar, p = seberapa "terangkat" */
const glass = { x: 0, w: 0, p: 0, vx: 0, vw: 0, vp: 0, tx: 0, tw: 0, tp: 0, raf: 0, last: 0, drag: false };
function paintPill() {
  const g = glass, speed = Math.abs(g.vx), pill = $('pill');
  pill.style.width = g.w + 'px';
  pill.style.transform = `translate3d(${g.x - g.w / 2}px,0,0) scale(${1 + g.p * .14 + Math.min(speed / 3500, .25)},${1 + g.p * .22 - Math.min(speed / 7000, .14)})`;
}
function tick(now) {
  const g = glass;
  let time = Math.min((now - g.last) / 1000, .05); g.last = now;
  for (; time > 0; time -= .004) {
    const dt = Math.min(time, .004);
    for (const [k, stiff, damp] of [['x', g.drag ? 700 : 320, g.drag ? 46 : 26], ['w', 320, 30], ['p', 420, 24]]) {
      g['v' + k] += (stiff * (g['t' + k] - g[k]) - damp * g['v' + k]) * dt;
      g[k] += g['v' + k] * dt;
    }
  }
  const moving = ['x', 'w', 'p'].some(k => Math.abs(g['t' + k] - g[k]) > .01 || Math.abs(g['v' + k]) > .05);
  if (!moving) { Object.assign(g, { x: g.tx, w: g.tw, p: g.tp, vx: 0, vw: 0, vp: 0 }); }
  paintPill();
  g.raf = moving ? requestAnimationFrame(tick) : 0;
}
function animatePill() {
  if (calm() || !glass.w) { Object.assign(glass, { x: glass.tx, w: glass.tw, p: 0, vx: 0 }); return paintPill(); }
  if (!glass.raf) { glass.last = performance.now(); glass.raf = requestAnimationFrame(tick); }
}
function movePill() {
  const b = document.querySelector(`nav [data-tab="${state.tab}"]`);
  $('pill').hidden = !b;
  document.querySelectorAll('nav [data-tab]').forEach(x => x === b ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current'));
  if (!b) return;
  glass.tx = b.offsetLeft + b.offsetWidth / 2; glass.tw = b.offsetWidth;
  animatePill();
}
const TABS = ['home', 'movie', 'tv', 'list'], scrolls = {};
const PLAIN = ['home', 'movie', 'tv'];
function go(tab, pop) {
  const plain = PLAIN.includes(tab) && PLAIN.includes(state.tab);
  scrolls[state.tab] = scrollY;
  if (!pop && tab !== state.tab) history.pushState({ tab }, '', `#${tab}`);
  state.tab = tab; state.col = null; state.query = ''; state.search++; $('q').value = '';
  clearTimeout(go.timer);
  movePill();
  render();
  scrollTo({ top: pop ? scrolls[tab] || 0 : 0, behavior: 'instant' });
  if (plain && !calm()) $('view').animate([{ opacity: 0, transform: 'translate3d(0,10px,0)' }, { opacity: 1, transform: 'none' }],
    { duration: 260, easing: 'cubic-bezier(.32,.72,0,1)' });
}

async function load() {
  state.loading = true; render();
  try {
    const [t, m, s] = await Promise.all([tmdb('/trending/all/week'), tmdb('/movie/popular'), tmdb('/tv/popular')]);
    state.catalog = { trending: playable(t.results), movie: m.results.map(r => normalize(r, 'movie')), tv: s.results.map(r => normalize(r, 'tv')) };
  } catch { state.catalog = null; }
  state.loading = false; render();
}

$('q').addEventListener('input', e => {
  const q = e.target.value.trim(), run = ++state.search;
  clearTimeout(go.timer);
  state.query = q;
  if (!q) return render();
  go.timer = setTimeout(async () => {
    $('view').innerHTML = `<div class="grid-wrap"><p class="state">Mencari "${esc(q)}"…</p></div>`;
    let html;
    try {
      const data = await tmdb(`/search/multi?query=${encodeURIComponent(q)}`);
      html = grid(`Hasil untuk "${q}"`, playable(data.results), 'Tidak ada judul yang cocok. Coba kata lain.');
    } catch { html = `<div class="grid-wrap"><p class="state" role="alert">Pencarian gagal. Cek koneksi lalu ketik lagi.</p></div>`; }
    if (run === state.search) $('view').innerHTML = html;
  }, 300);
});
