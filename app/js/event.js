/* ---------- Event ---------- */
document.addEventListener('click', ev => {
  const b = ev.target.closest('button');
  if (ev.target === $('info')) return $('info').close();
  if (!ev.target.closest('.menuwrap')) { menu(false); userMenu(false); }
  if (!b) return;
  const d = b.dataset;
  if (d.tab) go(d.tab);
  else if (d.key && b.closest('#player')) { const item = state.items.get(d.key), h = resume(item); open(item, h?.season || 1, h?.episode || 1, b); }
  else if (d.key) info(state.items.get(d.key), b);
  else if (d.play) { const item = state.items.get(d.play), h = resume(item); open(item, h?.season || 1, h?.episode || 1, b); }
  else if ('close' in d) $('info').close();
  else if (d.save) toggleSave(state.items.get(d.save));
  else if (d.dir) { const t = b.parentElement.querySelector('.track'); t.scrollBy({ left: d.dir * t.clientWidth * .8, behavior: calm() ? 'auto' : 'smooth' }); }
  else if ('trailer' in d) { const on = document.querySelector('.hero.video'); stopTrailer(); if (!on) startTrailer(); }
  else if (d.slide) showHero(Number(d.slide));
  else if ('pause' in d) {
    heroPaused = !heroPaused;
    b.closest('.hero').classList.toggle('paused', heroPaused);
    b.innerHTML = ic(heroPaused ? 'play-s' : 'pause');
    b.setAttribute('aria-label', `${heroPaused ? 'Lanjutkan' : 'Jeda'} geser otomatis`);
  }
  else if (d.server) { state.server = Number(d.server); menu(false); play(); $('srvBtn').focus(); }
  else if (d.pct) { remember(Number(d.pct)); toast(`Progres disimpan: ${d.pct}%`); if (state.item.media_type === 'tv') episodes(); }
  else if (d.ep && b.closest('#info')) open(view.item, view.s, Number(d.ep), b);
  else if (d.ep) {
    // Perbarui episode aktif seketika; jangan menunggu render/API episode selesai.
    state.e = Number(d.ep);
    const episodeBox = $('eps');
    episodeBox?.querySelectorAll('.ep').forEach(ep => {
      const active = Number(ep.dataset.ep) === state.e && Number(ep.dataset.season || state.s) === state.s;
      if (active) ep.setAttribute('aria-current', 'true');
      else ep.removeAttribute('aria-current');
    });
    title(); remember(); play(); episodes(); $('player').scrollTo({ top: 0 });
  }
  else if ('login' in d) openAuth();
  else if ('retry' in d) load();
  else if ('retryEps' in d) b.closest('#info') ? infoEpisodes() : episodes();
});
$('srvBtn').onclick = () => menu($('srvMenu').hidden);
$('userBtn').onclick = () => state.user ? userMenu($('userMenu').hidden) : openAuth();
$('authClose').onclick = () => $('auth').close();
$('auth').addEventListener('close', () => { if (!state.user) pending = null; });
$('next').onclick = () => { const a = available(); state.server = a[(a.indexOf(state.server) + 1) % a.length]; play(); toast(`Server: ${STREAM_SERVERS[state.server].name}`); };
$('season').onchange = () => { state.s = Number($('season').value); state.e = 1; title(); remember(); play(); episodes(); };
$('shield').onclick = () => {
  const id = STREAM_SERVERS[state.server].id, on = state.noShield.has(id);
  on ? state.noShield.delete(id) : state.noShield.add(id);
  write('reystream_noshield', [...state.noShield].join(',')); play();
  toast(on ? 'Popup diblokir di server ini. Kalau video ditolak, matikan lagi.' : 'Pemblokir popup dimatikan untuk server ini.');
};
$('back').onclick = () => $('player').close();
$('player').addEventListener('cancel', ev => {
  if (!$('srvMenu').hidden) { ev.preventDefault(); menu(false); }
});
$('player').addEventListener('close', () => {
  state.run++; menu(false); $('frame').src = 'about:blank';
  render();
  if ($('info').open && view.item) info(view.item);
});
$('info').addEventListener('close', () => { view.item = null; $('info').innerHTML = ''; });
$('openSettings').onclick = () => { userMenu(false); $('token').value = state.token; $('custom').value = state.custom; $('settings').returnValue = ''; $('settings').showModal(); };
$('settings').addEventListener('close', () => {
  if ($('settings').returnValue !== 'save') return;
  state.token = $('token').value.trim(); state.custom = $('custom').value.trim();
  write('reystream_tmdb_token', state.token); write('reystream_custom_server', state.custom);
  toast('Pengaturan disimpan'); load();
});
addEventListener('scroll', () => $('top').classList.toggle('scrolled', scrollY > 30), { passive: true });
addEventListener('resize', movePill);
// pindah slide saat garis indikator penuh, jadi jeda cukup dengan menghentikan animasinya
$('view').addEventListener('animationend', e => { if (e.animationName === 'slidefill') showHero(heroAt + 1); });
let swipeX = null;
$('view').addEventListener('pointerdown', e => { swipeX = e.pointerType === 'touch' && e.target.closest('.hero') && !e.target.closest('button') ? e.clientX : null; });
$('view').addEventListener('pointerup', e => {
  if (swipeX !== null && Math.abs(e.clientX - swipeX) > 50) showHero(heroAt + (e.clientX < swipeX ? 1 : -1));
  swipeX = null;
});

// cahaya di titik sentuh
{
  let lit = null;
  const off = () => { lit?.classList.remove('lit'); lit = null; };
  const move = e => {
    if (!lit) return;
    const r = lit.getBoundingClientRect();
    lit.style.setProperty('--mx', e.clientX - r.left + 'px');
    lit.style.setProperty('--my', e.clientY - r.top + 'px');
  };
  addEventListener('pointerdown', e => { off(); lit = e.target.closest('.btn,.icon.glass,.search,.seg'); lit?.classList.add('lit'); move(e); }, true);
  addEventListener('pointermove', move, { passive: true });
  addEventListener('pointerup', off, true);
  addEventListener('pointercancel', off, true);
}
// panah geser disembunyikan saat baris sudah di ujung
const arrows = t => {
  const [l, r] = t.parentElement.querySelectorAll('.arrow');
  if (!l) return;
  l.disabled = t.scrollLeft < 4;
  r.disabled = t.scrollLeft > t.scrollWidth - t.clientWidth - 4;
};
document.addEventListener('scroll', e => { if (e.target.classList?.contains('track')) arrows(e.target); }, true);
new MutationObserver(() => document.querySelectorAll('.row .track').forEach(arrows)).observe($('view'), { childList: true });

// riwayat pencarian, disimpan di perangkat ini per akun
{
  const input = $('q'), box = $('histMenu');
  const key = () => `reystream_search:${state.user || 'tamu'}`;
  const list = () => readList(key());
  const save = items => write(key(), JSON.stringify(items.slice(0, 8)));
  const add = q => { q = q.trim(); if (q) save([q, ...list().filter(x => x.toLowerCase() !== q.toLowerCase())]); };
  const show = () => {
    const items = input.value.trim() ? [] : list();
    box.hidden = !items.length;
    const clock = '<svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
    box.innerHTML = '<h2>Pencarian terakhir</h2>'
      + items.map((q, i) => `<div class="hist"><button data-q="${i}">${clock}<span>${esc(q)}</span></button><button data-del="${i}" aria-label="Hapus ${esc(q)}">${ic('x')}</button></div>`).join('')
      + '<button data-clear>Hapus semua riwayat</button>';
  };
  input.addEventListener('focus', show);
  input.addEventListener('click', show);
  input.addEventListener('input', show);
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { add(input.value); input.blur(); }
    if (e.key === 'Escape') box.hidden = true;
  });
  input.closest('.searchwrap').addEventListener('focusout', e => { if (!e.currentTarget.contains(e.relatedTarget)) box.hidden = true; });
  box.addEventListener('mousedown', e => e.preventDefault()); // fokus tetap di kotak cari
  box.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if ('q' in b.dataset) {
      const q = list()[b.dataset.q];
      add(q); input.value = q; input.dispatchEvent(new Event('input')); input.blur(); box.hidden = true;
    } else {
      save('del' in b.dataset ? list().filter((_, i) => i !== Number(b.dataset.del)) : []);
      show();
    }
  });
  // membuka hasil juga dihitung sebagai pencarian
  $('view').addEventListener('click', e => { if (state.query && e.target.closest('[data-key]')) add(state.query); });
}
// pemblokir mati: browser diminta bertanya dulu sebelum halaman dialihkan
addEventListener('beforeunload', e => {
  if ($('player').open && state.noShield.has(STREAM_SERVERS[state.server].id)) { e.preventDefault(); e.returnValue = ''; }
});

let lastY = 0;
addEventListener('scroll', () => {
  const y = Math.max(0, scrollY);
  if (Math.abs(y - lastY) < 8) return;
  document.querySelector('nav').classList.toggle('mini', y > lastY && y > 80);
  lastY = y;
}, { passive: true });

{
  const nav = document.querySelector('nav'), tabs = [...nav.querySelectorAll('[data-tab]')];
  let start = null, dragged = false;
  const mid = t => t.offsetLeft + t.offsetWidth / 2;
  const aim = clientX => {
    const first = tabs[0], last = tabs[tabs.length - 1];
    const r = nav.getBoundingClientRect();
    const x = Math.max(mid(first), Math.min((clientX - r.left) * nav.offsetWidth / r.width - nav.clientLeft, mid(last)));
    nav.style.setProperty('--gx', x + 'px');
    const i = Math.max(0, tabs.findLastIndex(t => mid(t) <= x)), a = tabs[i], b = tabs[i + 1] || a;
    const f = a === b ? 0 : (x - mid(a)) / (mid(b) - mid(a));
    const near = f < .5 ? a : b;
    glass.tx = x; glass.tw = a.offsetWidth + (b.offsetWidth - a.offsetWidth) * f;
    tabs.forEach(t => t.classList.toggle('hot', t === near));
    animatePill();
    return near;
  };
  const end = () => { start = null; glass.drag = false; glass.tp = 0; nav.classList.remove('press'); };
  nav.addEventListener('pointerdown', e => {
    if (e.button) return;
    start = e.clientX; dragged = false; glass.tp = 1; nav.classList.remove('mini'); nav.classList.add('press'); aim(e.clientX);
  });
  nav.addEventListener('pointermove', e => {
    if (start === null) return;
    if (!dragged && Math.abs(e.clientX - start) < 6) return;
    if (!dragged) { dragged = glass.drag = true; nav.setPointerCapture(e.pointerId); }
    aim(e.clientX);
  });
  addEventListener('pointerup', e => {
    if (start === null) return;
    const tab = dragged && aim(e.clientX).dataset.tab;
    end();
    if (tab && tab !== state.tab) go(tab);
    else setTimeout(movePill); // setelah klik bawaan diproses
  });
  addEventListener('pointercancel', () => { if (start !== null) { end(); movePill(); } });
  // klik bawaan setelah geser diabaikan
  nav.addEventListener('click', e => { if (dragged && e.detail) e.stopPropagation(); }, true);
}

document.querySelectorAll('#auth .brand img').forEach((img, i) => img.src = $(i ? 'word' : 'mark').src);
account(null);
// setTimeout: memanggil Supabase langsung di dalam callback ini bisa membuatnya macet
db?.auth.onAuthStateChange((event, session) => setTimeout(() => {
  if (session) enter(session.user);
  else if (event === 'SIGNED_OUT') guest();
}));
for (const d of [$('info'), $('player')]) {
  new MutationObserver(() => { if (d.open && history.state?.dlg !== d.id) history.pushState({ tab: state.tab, col: state.col, dlg: d.id }, ''); }).observe(d, { attributeFilter: ['open'] });
  d.addEventListener('close', () => { if (history.state?.dlg === d.id) history.back(); });
}
addEventListener('popstate', e => {
  const s = e.state || {}, hash = location.hash.slice(1);
  if (s.dlg !== 'player' && $('player').open) $('player').close();
  if (!s.dlg && $('info').open) $('info').close();
  const tab = s.tab || (TABS.includes(hash) ? hash : 'home');
  if ($('col').open) $('col').close();
  if (tab !== state.tab) go(tab, true);
  if (state.col !== (s.col || null)) { state.col = s.col || null; render(); }
});
document.querySelectorAll('dialog').forEach(d => new MutationObserver(() => d.open ? stopTrailer() : resumeTrailer()).observe(d, { attributeFilter: ['open'] }));
document.addEventListener('visibilitychange', () => document.hidden ? stopTrailer() : resumeTrailer());
for (const [type, on] of [['pointerover', true], ['pointerout', false]]) $('view').addEventListener(type, e => {
  const box = e.target.closest('.hero');
  if (!box || e.pointerType !== 'mouse' || box.contains(e.relatedTarget)) return;
  on ? resumeTrailer() : stopTrailer();
});
new MutationObserver(() => { const box = document.querySelector('.hero'); heroWatch.disconnect(); if (box) heroWatch.observe(box); else stopTrailer(); }).observe($('view'), { childList: true });
// hash lain (token konfirmasi Supabase) jangan disentuh
const first = location.hash.slice(1);
if (!first || TABS.includes(first)) { state.tab = first || 'home'; history.replaceState({ tab: state.tab }, ''); }
movePill();
load();
