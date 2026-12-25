/* ---------- Negara, jendela macOS, fitur khas Reystream ---------- */
{
  const COUNTRIES = [['', 'Semua negara'], ['ID', 'Indonesia'], ['US', 'Amerika Serikat'], ['KR', 'Korea Selatan'], ['JP', 'Jepang'], ['CN', 'Tiongkok'], ['HK', 'Hong Kong'], ['TW', 'Taiwan'], ['TH', 'Thailand'], ['PH', 'Filipina'], ['MY', 'Malaysia'], ['IN', 'India'], ['TR', 'Turki'], ['GB', 'Inggris'], ['FR', 'Prancis'], ['DE', 'Jerman'], ['ES', 'Spanyol'], ['IT', 'Italia'], ['BR', 'Brasil'], ['MX', 'Meksiko']];
  const countryName = () => COUNTRIES.find(c => c[0] === (extra.country || ''))[1];
  extra.country = '';
  $('gFind').insertAdjacentHTML('beforebegin', '<div class="gtabs" role="group" aria-label="Jenis filter"><button type="button" data-gtab="genre" aria-pressed="true">Genre</button><button type="button" data-gtab="country" aria-pressed="false">Negara</button></div>');
  $('gList').insertAdjacentHTML('afterend', `<div id="gCountry" role="radiogroup" aria-label="Negara" hidden>${COUNTRIES.map(([v, l]) => `<label><input type="radio" name="country" value="${v}">${v ? l : 'Semua'}</label>`).join('')}</div>`);
  const find = () => {
    const q = $('gFind').value.toLowerCase();
    $('gPanel').querySelectorAll('#gList label,#gCountry label').forEach(l => l.hidden = !l.textContent.toLowerCase().includes(q));
  };
  $('gFind').oninput = find;
  $('gPanel').querySelector('.gtabs').onclick = e => {
    const tab = e.target.dataset.gtab;
    if (!tab) return;
    const country = tab === 'country';
    $('gPanel').classList.toggle('country', country);
    $('gPanel').querySelectorAll('[data-gtab]').forEach(b => b.setAttribute('aria-pressed', b === e.target));
    $('gList').hidden = country; $('gCountry').hidden = !country;
    $('gFind').placeholder = country ? 'Cari negara' : 'Cari genre';
    $('gFind').setAttribute('aria-label', $('gFind').placeholder);
    $('gFind').value = ''; find();
  };
  const basePaint = paintGenres;
  paintGenres = () => {
    basePaint();
    $('gCountry').querySelector(`[value="${extra.country}"]`).checked = true;
    find();
    if (!extra.country) return;
    const badge = $('gBtn').querySelector('b'), n = extra.picked.size + 1;
    if (badge) badge.textContent = n;
    else $('gBtn').querySelector('svg:last-child').insertAdjacentHTML('beforebegin', `<b>${n}</b>`);
    $('gChips')?.insertAdjacentHTML('afterbegin', `<button data-uncountry aria-label="Hapus filter negara">${countryName()}${ic('x')}</button>`);
  };
  const setCountry = v => { extra.country = v; filter(); };
  $('gCountry').onchange = e => setCountry(e.target.value);
  $('gReset').addEventListener('click', () => setCountry(''));
  $('gChips')?.addEventListener('click', e => { if (e.target.closest('[data-uncountry]')) setCountry(''); });

  // Kejutkan Aku: satu judul acak, ikut negara yang dipilih
  let rolling = false;
  async function surprise() {
    if (rolling) return;
    rolling = true; toast('Mengocok pilihan…');
    try {
      const type = Math.random() < .6 ? 'movie' : 'tv', cc = extra.country ? `&with_origin_country=${extra.country}` : '';
      const url = `/discover/${type}?sort_by=popularity.desc&include_adult=false&vote_count.gte=20${cc}`;
      let d = await tmdb(url);
      const pages = Math.min(d.total_pages, 10);
      if (pages > 1) d = await tmdb(`${url}&page=${1 + Math.floor(Math.random() * pages)}`);
      const pick = d.results[Math.floor(Math.random() * d.results.length)];
      if (pick) info(normalize(pick, type)); else toast('Belum ada judul. Coba negara lain.');
    } catch { toast('Gagal memuat. Cek koneksi.'); }
    rolling = false;
  }

  // Nada khas: dua dentum (Rey-stream), akor yang membuka, lalu kilau lonceng
  function score(ac) {
    const out = ac.createDynamicsCompressor();
    out.connect(ac.destination);
    const note = (type, f, at, len, vol, { to, attack = .012, cut } = {}) => {
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + .05 + at;
      o.type = type; o.frequency.setValueAtTime(f, t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + len * .6);
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + len);
      let end = o.connect(g);
      if (cut) {
        const lp = ac.createBiquadFilter();
        lp.frequency.setValueAtTime(250, t); lp.frequency.exponentialRampToValueAtTime(cut, t + len * .45);
        end = end.connect(lp);
      }
      end.connect(out); o.start(t); o.stop(t + len + .05);
    };
    [0, .24].forEach((at, i) => {
      note('sine', 150, at, i ? 1.5 : .3, .8, { to: i ? 36.7 : 55 });
      note('triangle', i ? 146.83 : 110, at, i ? .9 : .22, .3);
    });
    [73.42, 146.83, 220, 293.66, 369.99].forEach(f => [-1, 1].forEach(side =>
      note('sawtooth', f * (1 + side * .004), .24, 2.3, .035, { attack: .35, cut: 3200 })));
    [587.33, 880, 1174.66, 1479.98].forEach((f, i) => note('sine', f, .62 + i * .09, 1.6, .11 - i * .015));
  }

  // intro langsung berjalan; bila browser menahan suara, ketukan selama intro menyalakannya
  function intro() {
    if (calm() || $('intro')) return;
    const box = document.createElement('button');
    box.id = 'intro'; box.type = 'button'; box.setAttribute('aria-label', 'Intro Reystream');
    box.innerHTML = `<img src="${$('mark').src}" alt="" width="112" height="111">`;
    document.body.append(box);
    let ac, played = false;
    const play = () => {
      if (played || !box.isConnected || ac.state !== 'running') return;
      played = true; score(ac); setTimeout(() => ac.close(), 3200);
    };
    const unlock = () => ac?.resume().then(play, () => { });
    try { ac = new AudioContext(); play(); unlock(); } catch { }
    box.onclick = unlock;
    box.firstChild.animate([{ opacity: 0, scale: .6 }, { opacity: 1, scale: 1, offset: .4 }, { opacity: 1, scale: 1.08, offset: .75 }, { opacity: 0, scale: 3 }],
      { duration: 1700, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
    box.animate([{ opacity: 1 }, { opacity: 1, offset: .8 }, { opacity: 0 }], { duration: 1800, fill: 'forwards' }).onfinish = () => {
      box.remove();
      if (ac && !played) ac.close();
    };
  }

  // Pengatur waktu tidur (hanya untuk sesi ini)
  let sleepMin = 0, sleepTimer = 0;
  function setSleep(min) {
    clearTimeout(sleepTimer); sleepMin = min;
    if (min) sleepTimer = setTimeout(() => {
      sleepMin = 0;
      if ($('player').open) $('back').click();
      toast('Waktu tidur. Pemutar ditutup.');
      if (state.tab === 'settings') render();
    }, min * 60000);
  }

  // memilih tema ikut memasang aksennya; aksen tetap bisa diganti sesudahnya
  const ACCENT = { polos: '#e50914', aurora: '#7c3aed', senja: '#c2410c', laut: '#2563eb' };
  document.addEventListener('click', e => {
    const wall = e.target.closest('[data-set=wall]')?.dataset.v;
    if (!wall) return;
    const settings = { ...prefs(), accent: ACCENT[wall] };
    write('reystream_settings', JSON.stringify(settings));
    if (state.profile) state.profile.settings = settings;
  }, true);

  const basePrefs = applyPrefs;
  applyPrefs = () => {
    basePrefs();
    const p = prefs(), root = document.documentElement;
    root.dataset.wall = p.wall || 'polos';
    root.classList.toggle('themed', !!ACCENT[p.wall] && p.wall !== 'polos');
    root.classList.toggle('cinema', p.cinema === 'on');
    root.classList.toggle('spoiler', p.spoiler === 'on');
  };

  const baseSettings = PAGES.settings;
  PAGES.settings = () => {
    baseSettings();
    const first = $('view').querySelector('.sgroup');
    if (!first) return;
    const p = prefs();
    const line = (title, note, control) => `<div class="srow"><div><h3>${title}</h3><p class="note">${note}</p></div>${control}</div>`;
    const flip = (key, label, on) => `<button class="switch" role="switch" aria-label="${label}" aria-checked="${on}" data-set="${key}" data-v="${on ? 'off' : 'on'}"></button>`;
    first.insertAdjacentHTML('beforebegin', `<section class="sgroup rey"><h2>${ic('play-s')}Khas Reystream</h2>`
      + line('Kejutkan Aku', `Bingung mau nonton apa? Pilih acak (${countryName()}).`, '<button class="btn red" data-surprise>Kocok judul</button>')
      + line('Intro Reystream', 'Logo pembuka saat aplikasi dibuka.', flip('intro', 'Intro Reystream', p.intro !== 'off'))
      + line('Nada khas', 'Lihat intro beserta suaranya.', '<button class="btn" data-intro>Putar intro</button>')
      + line('Mode Bioskop', 'Tombol di sekitar video diredupkan.', flip('cinema', 'Mode Bioskop', p.cinema === 'on'))
      + line('Anti spoiler', 'Gambar episode yang belum ditonton diburamkan.', flip('spoiler', 'Anti spoiler', p.spoiler === 'on'))
      + line('Tema wallpaper', 'Mengganti latar, warna, sudut, dan huruf judul.', `<div class="opts">${[['polos', 'Polos'], ['aurora', 'Aurora'], ['senja', 'Senja'], ['laut', 'Laut']].map(([v, l]) => choice('wall', v, l, p.wall || 'polos')).join('')}</div>`)
      + line('Pengatur waktu tidur', 'Pemutar menutup otomatis.', `<div class="opts">${[[0, 'Mati'], [30, '30 mnt'], [60, '60 mnt'], [90, '90 mnt']].map(([v, l]) => `<button data-sleep="${v}" aria-pressed="${v === sleepMin}">${l}</button>`).join('')}</div>`)
      + line('Pintasan keyboard', 'Untuk laptop dan PC.', '<div><kbd>/</kbd> Cari &nbsp;<kbd>,</kbd> Pengaturan &nbsp;<kbd>R</kbd> Kejutkan</div>')
      + '</section>');
  };

  // Jejak halaman menu, supaya tombol kuning bisa mundur satu per satu
  let trail = [], base = 'home', closing = false;
  const track = () => {
    if (state.query) return;
    if (!PAGES[state.tab]) { base = state.tab; trail = []; return; }
    const at = trail.indexOf(state.tab);
    if (at < 0) trail.push(state.tab); else trail.length = at + 1;
  };
  const drawPage = render;
  render = (...a) => { track(); drawPage(...a); };

  // jendela mengecil ke arah avatar (kuning) atau ke tengah (merah), lalu pindah halaman
  function leave(target, toAvatar) {
    if (closing) return;
    if (calm()) return go(target);
    closing = true;
    const view = $('view'), r = view.getBoundingClientRect(), to = $('userBtn').getBoundingClientRect();
    view.style.transformOrigin = `${innerWidth / 2 - r.left}px ${innerHeight / 2 - r.top}px`;
    const a = view.animate([{ opacity: 1, translate: '0 0', scale: '1 1' },
    { opacity: 0, translate: toAvatar ? `${to.x + to.width / 2 - innerWidth / 2}px ${to.y + to.height / 2 - innerHeight / 2}px` : '0 40px', scale: toAvatar ? '.06 .03' : '.8 .8' }],
      { duration: toAvatar ? 420 : 260, easing: 'cubic-bezier(.5,0,.75,.2)', fill: 'forwards' });
    a.onfinish = () => { a.cancel(); closing = false; go(target); };
  }

  const MENU = [['profile', 'Profil', 'user'], ['favorites', 'Favorit', 'heart'], ['stats', 'Statistik', 'chart'], ['settings', 'Pengaturan', 'gear'], ['contact', 'Kontak', 'mail']];
  document.body.insertAdjacentHTML('beforeend', `<dialog id="mission" aria-labelledby="mTitle"><h2 id="mTitle">Semua halaman</h2><div>${MENU.map(([t, l, i]) => `<button data-mission="${t}">${ic(i)}${l}</button>`).join('')}</div></dialog>`);
  const mission = $('mission');
  mission.onclick = e => { if (e.target === mission) mission.close(); };
  addEventListener('popstate', () => mission.close());
  function showAll() {
    mission.querySelectorAll('button').forEach(b => b.dataset.mission === state.tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    mission.showModal();
    if (!calm()) mission.querySelectorAll('button').forEach((b, i) => b.animate([{ opacity: 0, scale: .6 }, { opacity: 1, scale: 1 }],
      { duration: 420, delay: i * 45, easing: 'cubic-bezier(.34,1.5,.5,1)', fill: 'backwards' }));
  }

  document.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.win === 'close') leave(base);
    else if (d.win === 'min') leave(trail.at(-2) || base, true);
    else if (d.win === 'all') showAll();
    else if (d.mission) { mission.close(); if (d.mission !== state.tab) go(d.mission); }
    else if ('surprise' in d) surprise();
    else if ('intro' in d) intro();
    else if (d.sleep !== undefined) { setSleep(Number(d.sleep)); render(); toast(sleepMin ? `Pemutar ditutup dalam ${sleepMin} menit` : 'Pengatur tidur dimatikan'); }
  });
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input,textarea,select') || document.querySelector('dialog[open]')) return;
    if (e.key === '/') { e.preventDefault(); $('q').focus(); }
    else if (e.key === ',') go('settings');
    else if (e.key.toLowerCase() === 'r') surprise();
  });

  applyPrefs(); paintGenres(); track();
  if (state.tab === 'settings') render();
  if (prefs().intro !== 'off') intro();
}
