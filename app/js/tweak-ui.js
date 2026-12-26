$('qCancel').addEventListener('pointerdown', e => e.preventDefault()); // Safari: jangan hilangkan fokus sebelum klik
$('qCancel').onclick = () => { $('q').value = ''; $('q').dispatchEvent(new Event('input')); $('q').blur(); document.activeElement.blur(); };
$('userMenu').addEventListener('click', e => { if (e.target.closest('button')) userMenu(false); });
{
  const box = document.querySelector('.searchwrap'), bar = box.querySelector('.search'), ease = 'cubic-bezier(.22,1,.36,1)';
  const small = () => matchMedia('(max-width:760px)').matches && !calm();
  let from = null;
  // posisi ikon dicatat sebelum fokus, supaya kolom tumbuh dari tempat ikonnya
  bar.addEventListener('pointerdown', () => { if (!box.contains(document.activeElement)) from = bar.getBoundingClientRect(); });
  box.addEventListener('focusin', e => {
    if (e.target !== $('q') || !from || !small()) return;
    const to = bar.getBoundingClientRect(), left = Math.max(0, from.left - to.left), right = Math.max(0, to.width - left - from.width);
    const timing = { duration: 380, easing: ease };
    bar.animate([{ clipPath: `inset(0 ${right}px 0 ${left}px round 999px)` }, { clipPath: 'inset(0 0 0 0 round 999px)' }], timing);
    bar.querySelector('svg').animate([{ translate: `${left}px 0` }, { translate: '0 0' }], timing);
    $('q').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: 100, fill: 'backwards' });
    $('qCancel').animate([{ opacity: 0, translate: '16px 0' }, { opacity: 1, translate: '0 0' }], timing);
    from = null;
  });
  box.addEventListener('focusout', e => {
    if (box.contains(e.relatedTarget) || !small()) return;
    requestAnimationFrame(() => document.querySelectorAll('header#top .brand, .searchwrap, .genre, .notifwrap, #userBtn').forEach(el =>
      el.animate([{ opacity: 0, scale: .92 }, { opacity: 1, scale: 1 }], { duration: 300, easing: ease })));
  });
}
{
  $('view').insertAdjacentHTML('beforebegin', '<div class="gbar" id="gBar" hidden><h1 id="gTitle"></h1><div id="gChips"></div></div>');
  document.querySelector('#top nav').after(document.querySelector('.genre'));
  let shown = '';
  const syncBar = () => {
    const on = !state.query && (state.tab === 'movie' || state.tab === 'tv');
    $('gBar').hidden = !on;
    if (!on) { shown = ''; return; }
    $('gTitle').textContent = state.tab === 'tv' ? 'Series' : 'Film';
    if (shown !== state.tab) { shown = state.tab; paintGenres(); }
  };
  new MutationObserver(syncBar).observe($('view'), { childList: true });
  $('gChips').addEventListener('click', e => {
    const b = e.target.closest('[data-unpick]');
    if (b) { extra.picked.delete(b.dataset.unpick); filter(); }
  });
  paintGenres(); syncBar();
}
