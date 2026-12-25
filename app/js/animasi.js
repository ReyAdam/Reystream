/* isi muncul bertahap saat pertama kali terlihat; tanpa JS atau reduced motion tetap tampil biasa */
(() => {
  let opening = 0, point = null;
  const SEL = '.ph,.who,.sec,.sgroup,.menu-list,.hero-num,.hist-sec,.card,.col,.cols-head,.row>h2,.shelf>h2,.citem,.ep,.person,.pick,.state,.hero-text>*';
  let screen = '', seen = new Set(), batch = 0, waiting = 0;
  // transisi ala macOS: jendela mekar dari titik yang diklik, dan mengecil masuk saat kembali
  let page = `${state.tab}:${state.col || ''}`;
  addEventListener('pointerdown', e => point = { x: e.clientX, y: e.clientY }, true);
  addEventListener('keydown', () => point = null, true);
  const open = wasBack => {
    const next = `${state.tab}:${state.col || ''}`, from = page.split(':')[0];
    if (next === page) return;
    page = next;
    if (calm()) return;
    if (PLAIN.includes(from) && PLAIN.includes(state.tab) && !next.split(':')[1]) return;
    const view = $('view'), r = view.getBoundingClientRect(), wide = innerWidth > 760;
    if (PAGES[state.tab]) {
      // jendela "keluar" dari tombol yang ditekan, lalu memantul halus seperti macOS
      const px = point && !wasBack ? point.x : innerWidth - 40, py = point && !wasBack ? point.y : 40;
      view.style.transformOrigin = `${innerWidth / 2 - r.left}px ${innerHeight / 2 - r.top}px`;
      opening = performance.now() + 500;
      view.getAnimations().forEach(a => a.cancel());
      view.animate([
        { opacity: 0, translate: `${px - innerWidth / 2}px ${py - innerHeight / 2}px`, scale: '.08 .05', ...(wide && { filter: 'blur(8px)' }) },
        { opacity: 1, offset: .35 },
        { opacity: 1, translate: '0 0', scale: '1 1', ...(wide && { filter: 'blur(0px)' }) }],
        { duration: 540, easing: 'cubic-bezier(.2,.9,.24,1.06)' });
      return;
    }
    const x = point && !wasBack ? point.x - r.left : r.width / 2, y = point && !wasBack ? point.y - r.top : innerHeight * .4 - r.top;
    const start = { opacity: 0, scale: wasBack ? 1.07 : .84, translate: wasBack ? '0 0' : '0 28px' };
    // blur hanya di layar lebar; di ponsel terlalu berat untuk halaman panjang
    if (wide) start.filter = 'blur(12px)';
    view.style.transformOrigin = `${x}px ${y}px`;
    opening = performance.now() + 450;
    view.getAnimations().forEach(a => a.cancel());
    view.animate([start, { opacity: 1, offset: .55 }, { opacity: 1, scale: 1, translate: '0 0', ...(wide && { filter: 'blur(0px)' }) }],
      { duration: 560, easing: 'cubic-bezier(.16,1,.3,1)' });
  };
  const enter = el => {
    if (calm()) return;
    if (!batch) requestAnimationFrame(() => batch = 0);
    el.animate([{ opacity: 0, translate: '0 24px', scale: .96 }, { opacity: 1, translate: '0 0', scale: 1 }],
      { duration: 620, delay: Math.min(batch++, 10) * 45, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' });
  };
  const later = new IntersectionObserver(list => list.forEach(x => { if (x.isIntersecting) { later.unobserve(x.target); enter(x.target); } }));
  const scan = () => {
    waiting = 0;
    const now = `${state.tab}:${state.col || ''}`;
    if (now !== screen) { screen = now; seen = new Set(); later.disconnect(); }
    document.querySelectorAll(SEL).forEach(el => {
      if (el.dataset.in) return;
      el.dataset.in = 1;
      // render ulang tidak boleh memutar animasi yang sama lagi
      const key = `${el.closest('section,dialog,.panel')?.querySelector('h1,h2,h3')?.textContent}|${el.dataset.key || el.className + el.textContent.slice(0, 60)}`;
      if (seen.has(key) && !el.closest('.hero,dialog')) return;
      seen.add(key);
      const r = el.getBoundingClientRect();
      if (r.width && r.top < innerHeight && r.left < innerWidth) { if (performance.now() > opening) enter(el); } else later.observe(el);
    });
  };
  const draw = render;
  render = (...a) => {
    const wasBack = window.event?.type === 'popstate';
    draw(...a); queueMicrotask(() => open(wasBack));
  };
  new MutationObserver(() => { waiting ||= (queueMicrotask(scan), 1); }).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('load', e => { if (e.target.matches?.('.art img,.col img,.face img')) e.target.animate([{ opacity: 0 }, { opacity: 1 }], 500); }, true);
  scan();
})();
