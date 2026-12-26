/* ---------- Pemutar ---------- */
const available = () => STREAM_SERVERS.map((s, i) => i).filter(i => STREAM_SERVERS[i].id !== 'custom' || state.custom);

function title() {
  const i = state.item;
  const two = n => String(n).padStart(2, '0'), name = epNames.get(`${i.id}-${state.s}-${state.e}`);
  $('pTitle').textContent = i.media_type === 'tv' ? `${i.title} · S${two(state.s)}E${two(state.e)}${name ? `: ${name}` : ''}` : `${i.title}${i.year ? ` (${i.year})` : ''}`;
}
function settle() { clearTimeout(settle.timer); $('frame').onload = null; $('msg').classList.remove('busy'); }
function message(text) { settle(); $('frame').src = 'about:blank'; $('msg').textContent = text; $('msg').hidden = false; }

async function play() {
  const item = state.item, srv = STREAM_SERVERS[state.server], run = ++state.run;
  $('srvBtn').innerHTML = `${esc(srv.name)}${ic('chev')}`;
  $('srvMenu').innerHTML = available().map(i => `<button data-server="${i}" aria-pressed="${i === state.server}">${STREAM_SERVERS[i].name}<small>${STREAM_SERVERS[i].tag}</small></button>`).join('');
  settle(); $('msg').hidden = true;
  // sandbox tanpa allow-popups / allow-top-navigation; harus dipasang sebelum src
  const shield = !state.noShield.has(srv.id);
  if (shield) $('frame').setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-presentation allow-orientation-lock');
  else $('frame').removeAttribute('sandbox');
  $('shield').innerHTML = `${ic('shield')}Blokir popup: ${shield ? 'Aktif' : 'Mati'}`;
  $('shield').setAttribute('aria-pressed', shield);
  if (srv.isTrailer) {
    message('Mencari trailer…');
    try {
      const data = await tmdb(`/${item.media_type}/${item.id}/videos?include_video_language=id,en,null`);
      if (run !== state.run) return;
      const yt = data.results.find(v => v.site === 'YouTube');
      if (!yt) return message('Trailer YouTube belum tersedia untuk judul ini.');
      $('msg').hidden = true;
      const originParam = /^https?:/.test(location.origin) ? `&origin=${encodeURIComponent(location.origin)}` : '';
      $('frame').src = `https://www.youtube.com/embed/${encodeURIComponent(yt.key)}?autoplay=1&rel=0${originParam}`;
    } catch { if (run === state.run) message('Trailer gagal dimuat. Cek koneksi lalu pilih lagi.'); }
    return;
  }
  const url = srv.build(item, state.s, state.e, prefs().sub || 'id', 'original');
  if (!url) return message('Template server sendiri belum diisi di Pengaturan.');
  const switching = $('frame').src && $('frame').src !== 'about:blank';
  $('msg').textContent = switching ? `Mengalihkan ke server ${srv.name}…` : `Memuat server ${srv.name}…`;
  $('msg').classList.add('busy'); $('msg').hidden = false;
  const done = () => { settle(); $('msg').hidden = true; };
  // load juga terpicu untuk halaman error: situs tidak bisa membaca isi iframe pihak ketiga
  settle.timer = setTimeout(() => { done(); toast(`${srv.name} lambat merespons. Coba Server berikutnya.`); }, 15000);
  $('frame').src = url;
  $('frame').onload = done;
}

function zoomFrom(dialog, el) {
  const r = el.getBoundingClientRect();
  dialog.style.transformOrigin = `${r.x + r.width / 2}px ${r.y + r.height / 2}px`;
}
const resume = item => state.history.find(h => same(h.item, item));

function open(item, s, e, from) {
  const fav = STREAM_SERVERS.findIndex(x => x.id === prefs().server);
  Object.assign(state, { item, s, e, server: available().includes(fav) ? fav : 0 });
  zoomFrom($('player'), from);
  $('progress').hidden = !state.user;
  title(); remember(); updateSaveUI();
  window.showPlayerInfo?.(item);
  const tv = item.media_type === 'tv';
  $('tv').hidden = !tv;
  $('player').showModal();
  $('player').scrollTop = 0;
  play();
  if (tv) seasons(item, s, $('season'), $('eps')).then(episodes);
}

// select asli tetap menyimpan nilai; yang tampil tombol dan daftar buatan sendiri
function paintSelect(select) {
  const wrap = select.parentElement;
  wrap.querySelectorAll(':scope > button, :scope > .menu').forEach(x => x.remove());
  wrap.insertAdjacentHTML('beforeend', `<button type="button" class="btn" aria-expanded="false" aria-label="Pilih season">${esc(select.selectedOptions[0]?.text)}${ic('chev')}</button>
    <div class="menu" hidden>${[...select.options].map(o => `<button type="button" data-opt="${esc(o.value)}" aria-pressed="${o.selected}">${esc(o.text)}${o.selected ? ic('check') : ''}</button>`).join('')}</div>`);
}
const openList = (wrap, on) => { wrap.querySelector('.menu').hidden = !on; wrap.querySelector(':scope > button').setAttribute('aria-expanded', on); };
document.addEventListener('click', e => {
  const toggle = e.target.closest('.dd > button'), option = e.target.closest('[data-opt]'), wrap = (toggle || option)?.closest('.dd');
  const wasClosed = toggle && wrap.querySelector('.menu').hidden;
  document.querySelectorAll('.dd > .menu:not([hidden])').forEach(m => openList(m.parentElement, false));
  if (toggle) openList(wrap, wasClosed);
  if (option) {
    const select = wrap.querySelector('select');
    select.value = option.dataset.opt;
    paintSelect(select);
    wrap.querySelector(':scope > button').focus();
    select.dispatchEvent(new Event('change'));
  }
});
document.addEventListener('keydown', e => {
  const wrap = e.target.closest?.('.dd');
  if (!wrap) return;
  const list = wrap.querySelector('.menu'), items = [...list.children];
  if (e.key === 'Escape' && !list.hidden) {
    e.preventDefault(); openList(wrap, false); wrap.querySelector(':scope > button').focus();
  } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault(); openList(wrap, true);
    const next = items.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1);
    items[(next + items.length) % items.length].focus();
  }
});

async function seasons(item, current, select, box, details) {
  select.innerHTML = `<option value="${current}">Season ${current}</option>`;
  box.innerHTML = '<p class="state">Memuat episode…</p>';
  paintSelect(select);
  try {
    const data = details || await tmdb(`/tv/${item.id}`);
    const list = data.seasons.filter(x => x.season_number > 0);
    if (list.length) select.innerHTML = list.map(x => `<option value="${x.season_number}">${esc(x.name)}</option>`).join('');
    select.value = current;
    paintSelect(select);
  } catch { }
}
const epNames = new Map();
async function fillEpisodes(box, item, s, current) {
  const run = box.run = (box.run || 0) + 1;
  try {
    const data = await tmdb(`/tv/${item.id}/season/${s}`);
    if (box.run !== run) return;
    data.episodes.forEach(x => epNames.set(`${item.id}-${s}-${x.episode_number}`, x.name));
    if (box === $('eps')) title();
    box.innerHTML = data.episodes.map(x => `<button class="ep${isWatched(item, s, x.episode_number) ? ' watched' : ''}" data-ep="${Number(x.episode_number)}" data-season="${Number(s)}" ${Number(x.episode_number) === Number(current) ? 'aria-current="true"' : ''}>
      <b>${x.episode_number}${isWatched(item, s, x.episode_number) ? '<i role="img" aria-label="Sudah ditonton">✓</i>' : ''}</b><div class="thumb">${x.still_path ? `<img src="${IMG_BASE + esc(x.still_path)}" alt="" width="500" height="281" loading="lazy">` : ''}</div>
      <div><strong>Eps ${Number(x.episode_number)}: ${esc(x.name)}<span>S${Number(s)} · ${[x.runtime && `${Number(x.runtime)} mnt`, esc(x.air_date)].filter(Boolean).join(' · ')}</span></strong><p>${esc(x.overview)}</p></div></button>`).join('')
      || '<p class="state">Season ini belum punya episode.</p>';
  } catch {
    if (box.run === run) box.innerHTML = '<p class="state" role="alert">Episode gagal dimuat.<br><button class="btn" data-retry-eps>Coba lagi</button></p>';
  }
}
const episodes = () => fillEpisodes($('eps'), state.item, state.s, state.e);
