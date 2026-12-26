/* ---------- Animasi Salju Natal Interaktif (Otomatis Waktu WIB) ---------- */
(() => {
  'use strict';

  const WIB_OFFSET_MS = 7 * 3600 * 1000;
  const CHECK_INTERVAL_MS = 60 * 1000;
  const TARGET_SEL = '.card .art, .hero .actions .btn, .wide-btn, .state .btn, .panel .btn.red';
  const MAX_DPR = 2;

  const isChristmasWIB = () => {
    if (typeof window.reystreamChristmasWIB === 'function') return window.reystreamChristmasWIB();
    const wib = new Date(Date.now() + WIB_OFFSET_MS);
    return wib.getUTCMonth() === 11 && wib.getUTCDate() >= 1 && wib.getUTCDate() <= 31;
  };

  const isCalm = () =>
    matchMedia('(prefers-reduced-motion: reduce)').matches ||
    document.documentElement.classList.contains('calm');

  const isBlocked = () =>
    document.hidden ||
    isCalm() ||
    !!document.getElementById('player')?.open;

  let canvas = null;
  let ctx = null;
  let rafId = 0;
  let running = false;
  let activeSeason = false;
  let vw = 0;
  let vh = 0;
  let dpr = 1;
  let lastTime = 0;

  let flakes = [];
  let bursts = [];
  let targets = [];
  const capMap = new WeakMap();

  let lastPointer = null;
  let scanTimer = 0;

  const rand = (min, max) => min + Math.random() * (max - min);
  const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;

  function makeFlake(randomY = true) {
    const roll = Math.random();
    let tier, r, speedY, speedX, opacity, swayAmp, swayFreq;
    if (roll < 0.5) {
      // Far tiny soft flakes
      tier = 0;
      r = rand(1.0, 1.9);
      speedY = rand(22, 42);
      speedX = rand(-8, 12);
      opacity = rand(0.32, 0.58);
      swayAmp = rand(6, 16);
      swayFreq = rand(0.6, 1.2);
    } else if (roll < 0.85) {
      // Mid glowing snowflakes
      tier = 1;
      r = rand(2.1, 3.3);
      speedY = rand(40, 68);
      speedX = rand(-12, 16);
      opacity = rand(0.55, 0.82);
      swayAmp = rand(12, 26);
      swayFreq = rand(0.8, 1.5);
    } else {
      // Near crystal Hero flakes
      tier = 2;
      r = rand(3.8, 6.0);
      speedY = rand(52, 86);
      speedX = rand(-14, 18);
      opacity = rand(0.68, 0.92);
      swayAmp = rand(16, 32);
      swayFreq = rand(0.7, 1.3);
    }
    return {
      tier,
      x: rand(0, Math.max(vw, 320)),
      y: randomY ? rand(-20, Math.max(vh, 480)) : rand(-24, -4),
      r,
      speedY,
      speedX,
      opacity,
      swayAmp,
      swayFreq,
      phase: rand(0, Math.PI * 2),
      rot: rand(0, Math.PI * 2),
      rotSpeed: rand(-0.9, 0.9),
      twinkle: rand(0, Math.PI * 2),
    };
  }

  function desiredFlakeCount() {
    if (vw <= 480) return 44;
    if (vw <= 760) return 56;
    if (vw <= 1280) return 78;
    return 98;
  }

  function ensureCanvas() {
    if (canvas) return;
    canvas = document.createElement('canvas');
    canvas.id = 'snowCanvas';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
    ctx = canvas.getContext('2d', { alpha: true });
    resize();
  }

  function resize() {
    if (!canvas) return;
    vw = window.innerWidth;
    vh = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    canvas.style.width = vw + 'px';
    canvas.style.height = vh + 'px';
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const want = desiredFlakeCount();
    while (flakes.length < want) flakes.push(makeFlake(true));
    if (flakes.length > want) flakes.length = want;
  }

  function getOrCreateCap(el, width) {
    const isPoster = el.classList.contains('art');
    const segs = clamp(Math.round(width / (isPoster ? 11 : 9)), 8, 28);
    let cap = capMap.get(el);
    if (!cap || cap.segs !== segs) {
      const maxH = isPoster ? 10.5 : 6.6;
      const heights = new Float32Array(segs);
      const targetsH = new Float32Array(segs);
      const seed = rand(0, Math.PI * 2);
      for (let i = 0; i < segs; i++) {
        const u = segs === 1 ? 0.5 : i / (segs - 1);
        // Natural pillowed snow shape: taller softly in middle, tapered cleanly at corners
        const edge = Math.sin(u * Math.PI);
        const mound = 0.72 + 0.28 * Math.sin(u * Math.PI * 2.5 + seed) * 0.5;
        const t = maxH * Math.pow(edge, 0.55) * clamp(mound, 0.55, 1.0);
        targetsH[i] = t;
        heights[i] = t * rand(0.62, 0.92);
      }
      cap = {
        isPoster,
        segs,
        maxH,
        heights,
        targetsH,
        wobble: 0,
      };
      capMap.set(el, cap);
    }
    return cap;
  }

  function collectTargets() {
    if (!activeSeason || isBlocked()) { targets = []; return; }
    const nodes = document.querySelectorAll(TARGET_SEL);
    const list = [];
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      if (!el.isConnected || el.closest('[hidden]')) continue;
      // Don't put snow on tiny buttons or dialog overlays
      if (el.closest('dialog[open], .menu')) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 46 || r.height < 26) continue;
      if (r.bottom < -30 || r.top > vh + 30 || r.right < -20 || r.left > vw + 20) continue;
      list.push(el);
    }
    targets = list;
  }

  function scheduleScan() {
    if (scanTimer) return;
    scanTimer = setTimeout(() => {
      scanTimer = 0;
      collectTargets();
    }, 90);
  }

  function spawnBurst(x, y, vx, vy, count, isChunk = false) {
    const capTotal = vw <= 760 ? 110 : 190;
    for (let i = 0; i < count; i++) {
      if (bursts.length >= capTotal) bursts.shift();
      bursts.push({
        x: x + rand(-5, 5),
        y: y + rand(-3, 2),
        vx: vx * rand(0.18, 0.52) + rand(-65, 65),
        vy: vy * rand(0.08, 0.25) - rand(isChunk ? 10 : 32, isChunk ? 55 : 105),
        r: isChunk ? rand(2.2, 4.4) : rand(1.4, 3.0),
        life: 0,
        maxLife: isChunk ? rand(0.55, 1.05) : rand(0.38, 0.78),
        alpha: rand(0.7, 0.98),
      });
    }
  }

  function disturbAt(px, py, vx, vy, radius = 30) {
    if (!targets.length) return;
    for (let t = 0; t < targets.length; t++) {
      const el = targets[t];
      if (!el.isConnected) continue;
      const r = el.getBoundingClientRect();
      // Check pointer near the top edge of element
      if (px < r.left - radius || px > r.right + radius) continue;
      if (py < r.top - radius - 10 || py > r.top + radius * 0.75) continue;
      const cap = capMap.get(el);
      if (!cap) continue;
      const inset = cap.isPoster ? 8 : Math.min(12, r.width * 0.14);
      const span = Math.max(12, r.width - inset * 2);
      let disturbed = 0;
      for (let i = 0; i < cap.segs; i++) {
        const sx = r.left + inset + (cap.segs === 1 ? span / 2 : (i / (cap.segs - 1)) * span);
        const dx = Math.abs(px - sx);
        if (dx < radius && cap.heights[i] > 0.35) {
          const factor = 1 - dx / radius;
          const removed = Math.min(cap.heights[i], cap.heights[i] * (0.45 + 0.5 * factor));
          cap.heights[i] = Math.max(0, cap.heights[i] - removed);
          disturbed += removed;
          cap.dirty = true;
          if (removed > 1.2 && Math.random() < 0.7) {
            spawnBurst(sx, r.top - removed * 0.3, vx, vy, 1, false);
          }
        }
      }
      if (disturbed > 0.8) {
        cap.wobble = Math.min(1, cap.wobble + 0.35);
      }
    }
  }

  function shakeCaps(strength) {
    if (!targets.length) return;
    const norm = clamp(strength, 0.12, 1.0);
    for (let t = 0; t < targets.length; t++) {
      const el = targets[t];
      if (!el.isConnected) continue;
      const r = el.getBoundingClientRect();
      if (r.top < -20 || r.top > vh + 20) continue;
      const cap = capMap.get(el);
      if (!cap) continue;
      cap.wobble = Math.min(1.2, cap.wobble + norm * 0.6);
      const inset = cap.isPoster ? 8 : Math.min(12, r.width * 0.14);
      const span = Math.max(12, r.width - inset * 2);
      for (let i = 0; i < cap.segs; i++) {
        const h = cap.heights[i];
        if (h > 1.1 && Math.random() < norm * 0.42) {
          const shed = h * rand(0.28, 0.62) * norm;
          cap.heights[i] = Math.max(0, h - shed);
          if (shed > 0.9 && Math.random() < 0.55) {
            const sx = r.left + inset + (cap.segs === 1 ? span / 2 : (i / (cap.segs - 1)) * span);
            spawnBurst(sx, r.top, rand(-55, 55), rand(25, 110) * norm, 1, true);
          }
        }
      }
    }
  }

  function drawCrystal(x, y, r, rot, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.strokeStyle = `rgba(240, 248, 255, ${alpha.toFixed(3)})`;
    ctx.lineWidth = Math.max(0.85, r * 0.22);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI) / 3;
      const ca = Math.cos(a) * r;
      const sa = Math.sin(a) * r;
      ctx.moveTo(-ca, -sa);
      ctx.lineTo(ca, sa);
      // Tiny crystal barb ticks
      const b = r * 0.42;
      const ba = a + 0.55;
      const bb = a - 0.55;
      const ox = Math.cos(a) * r * 0.56;
      const oy = Math.sin(a) * r * 0.56;
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox + Math.cos(ba) * b * 0.6, oy + Math.sin(ba) * b * 0.6);
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox + Math.cos(bb) * b * 0.6, oy + Math.sin(bb) * b * 0.6);
      ctx.moveTo(-ox, -oy);
      ctx.lineTo(-ox - Math.cos(ba) * b * 0.6, -oy - Math.sin(ba) * b * 0.6);
      ctx.moveTo(-ox, -oy);
      ctx.lineTo(-ox - Math.cos(bb) * b * 0.6, -oy - Math.sin(bb) * b * 0.6);
    }
    ctx.stroke();
    ctx.restore();
  }

  const CAP_H = 18;

  function mountCap(el, cap, width) {
    if (!cap.canvas) {
      cap.canvas = document.createElement('canvas');
      cap.canvas.className = 'snow-cap';
      cap.canvas.setAttribute('aria-hidden', 'true');
      cap.canvas.style.cssText = `position:absolute;height:${CAP_H}px;pointer-events:none;z-index:1`;
    }
    // .art memotong isinya (overflow hidden), jadi salju poster dipasang di .card induknya
    const host = cap.isPoster ? el.parentElement : el;
    if (cap.canvas.parentNode !== host) {
      if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
      host.querySelector(':scope > .snow-cap')?.remove();
      host.appendChild(cap.canvas);
      cap.dirty = true;
    }
    // Dasar salju menempel di garis atas elemen, gundukannya menyembul ke luar
    const x = cap.isPoster ? el.offsetLeft : -el.clientLeft;
    const y = (cap.isPoster ? el.offsetTop : -el.clientTop) - (cap.maxH + 1);
    cap.canvas.style.left = `${x}px`;
    cap.canvas.style.top = `${y}px`;
    cap.canvas.style.width = `${width}px`;
    const w = Math.round(width * dpr);
    if (cap.canvas.width !== w) {
      cap.canvas.width = w;
      cap.canvas.height = Math.round(CAP_H * dpr);
      cap.dirty = true;
    }
  }

  function drawSnowCap(el, r, dt, time) {
    // Ukuran layout (bukan rect) agar tidak terpengaruh animasi scale saat hover
    const width = el.offsetWidth;
    const cap = getOrCreateCap(el, width);
    mountCap(el, cap, width);
    const { segs, heights, targetsH } = cap;

    // Gentle re-accumulation over time + decay wobble
    if (cap.wobble > 0) cap.dirty = true;
    cap.wobble = Math.max(0, cap.wobble - dt * 2.4);
    const regrowRate = cap.isPoster ? 0.24 : 0.16;
    let hasSnow = false;
    for (let i = 0; i < segs; i++) {
      if (heights[i] < targetsH[i]) {
        heights[i] = Math.min(targetsH[i], heights[i] + regrowRate * dt);
        cap.dirty = true;
      }
      if (heights[i] > 0.25) hasSnow = true;
    }
    if (!cap.dirty) return;
    cap.dirty = false;
    const c = cap.canvas.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, width, CAP_H);
    if (!hasSnow) return;

    const inset = cap.isPoster ? 6 : Math.min(14, r.width * 0.14);
    const startX = inset;
    const span = Math.max(10, width - inset * 2);
    const baseY = cap.maxH + 2;
    const shakeY = cap.wobble > 0.01 ? Math.sin(time * 42) * cap.wobble * 1.4 : 0;

    // Soft underside shadow for grounded 3D look
    c.beginPath();
    c.moveTo(startX, baseY + 1.5 + shakeY);
    for (let i = 0; i < segs; i++) {
      const px = startX + (segs === 1 ? span / 2 : (i / (segs - 1)) * span);
      const py = baseY + shakeY - heights[i];
      if (i === 0) {
        c.lineTo(px, py);
      } else {
        const prevX = startX + ((i - 1) / (segs - 1)) * span;
        const prevY = baseY + shakeY - heights[i - 1];
        const mx = (prevX + px) * 0.5;
        const my = (prevY + py) * 0.5;
        c.quadraticCurveTo(prevX, prevY, mx, my);
      }
    }
    const lastX = startX + span;
    c.lineTo(lastX, baseY + 1.5 + shakeY);
    // Smooth slightly drooping bottom lip
    c.quadraticCurveTo(startX + span * 0.5, baseY + (cap.isPoster ? 3.8 : 2.8) + shakeY, startX, baseY + 1.5 + shakeY);
    c.closePath();

    // Vertical icy-white gradient
    const g = c.createLinearGradient(0, baseY - cap.maxH, 0, baseY + 3.5);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
    g.addColorStop(0.58, 'rgba(242, 248, 255, 0.94)');
    g.addColorStop(1, 'rgba(198, 220, 246, 0.85)');

    c.save();
    c.shadowColor = 'rgba(0, 12, 32, 0.34)';
    c.shadowBlur = 4;
    c.shadowOffsetY = 2;
    c.fillStyle = g;
    c.fill();
    c.restore();

    // Crisp bright top rim shimmer
    c.beginPath();
    for (let i = 0; i < segs; i++) {
      const px = startX + (segs === 1 ? span / 2 : (i / (segs - 1)) * span);
      const py = baseY + shakeY - heights[i] + 0.5;
      if (i === 0) c.moveTo(px, py);
      else {
        const prevX = startX + ((i - 1) / (segs - 1)) * span;
        const prevY = baseY + shakeY - heights[i - 1] + 0.5;
        c.quadraticCurveTo(prevX, prevY, (prevX + px) * 0.5, (prevY + py) * 0.5);
      }
    }
    c.strokeStyle = 'rgba(255, 255, 255, 0.95)';
    c.lineWidth = 1;
    c.stroke();
  }

  function frame(now) {
    if (!running) return;
    if (isBlocked()) {
      ctx.clearRect(0, 0, vw, vh);
      rafId = requestAnimationFrame(frame);
      return;
    }

    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    const tSec = now * 0.001;

    ctx.clearRect(0, 0, vw, vh);

    // 2. Tumpukan salju di atas tombol & poster
    const activeRects = [];
    if (targets.length) {
      for (let i = 0; i < targets.length; i++) {
        const el = targets[i];
        if (!el.isConnected) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 46 || r.bottom < 0 || r.top > vh) continue;
        activeRects.push({ el, r });
        drawSnowCap(el, r, dt, tSec);
      }
    }

    // 3. Update & render falling snowflakes
    for (let i = 0; i < flakes.length; i++) {
      const f = flakes[i];
      f.y += f.speedY * dt;
      f.x += (f.speedX + Math.sin(tSec * f.swayFreq + f.phase) * f.swayAmp) * dt;
      f.rot += f.rotSpeed * dt;

      if (f.x < -20) f.x = vw + 16;
      else if (f.x > vw + 20) f.x = -16;

      // Let snowflakes gently land and accumulate on top of visible buttons/posters
      let landed = false;
      if (activeRects.length && Math.random() < 0.35) {
        for (let j = 0; j < activeRects.length; j++) {
          const { el, r } = activeRects[j];
          if (f.y >= r.top - 4 && f.y <= r.top + 3 && f.x >= r.left + 8 && f.x <= r.right - 8) {
            const cap = capMap.get(el);
            if (cap) {
              const u = clamp((f.x - r.left) / r.width, 0, 1);
              const idx = Math.min(cap.segs - 1, Math.floor(u * cap.segs));
              if (cap.heights[idx] < cap.maxH * 1.12) {
                cap.heights[idx] = Math.min(cap.maxH * 1.12, cap.heights[idx] + f.r * 0.22);
                cap.dirty = true;
              }
              landed = true;
              break;
            }
          }
        }
      }

      if (landed || f.y > vh + 24) {
        flakes[i] = makeFlake(false);
        continue;
      }

      const twinkle = 0.85 + 0.15 * Math.sin(tSec * 2.4 + f.twinkle);
      const a = f.opacity * twinkle;
      if (f.tier === 2) {
        drawCrystal(f.x, f.y, f.r, f.rot, a);
      } else {
        const rg = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 1.35);
        rg.addColorStop(0, `rgba(255, 255, 255, ${a.toFixed(3)})`);
        rg.addColorStop(0.55, `rgba(225, 240, 255, ${(a * 0.65).toFixed(3)})`);
        rg.addColorStop(1, 'rgba(220, 238, 255, 0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r * 1.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 4. Update & render interactive burst / shaken snow crumbs
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.life += dt;
      if (b.life >= b.maxLife || b.y > vh + 20) {
        bursts.splice(i, 1);
        continue;
      }
      b.vy += 320 * dt; // gravity
      b.vx *= Math.pow(0.28, dt); // air drag
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      const fade = 1 - b.life / b.maxLife;
      ctx.fillStyle = `rgba(248, 252, 255, ${(b.alpha * fade).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * (0.55 + 0.45 * fade), 0, Math.PI * 2);
      ctx.fill();
    }

    rafId = requestAnimationFrame(frame);
  }

  function start() {
    if (running) return;
    ensureCanvas();
    running = true;
    document.documentElement.classList.add('snow-on');
    collectTargets();
    lastTime = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    document.documentElement.classList.remove('snow-on');
    if (ctx) ctx.clearRect(0, 0, vw, vh);
    bursts = [];
    targets = [];
    document.querySelectorAll('.snow-cap').forEach(n => n.remove());
  }

  function syncSeason() {
    const shouldBeOn = isChristmasWIB() && !isCalm();
    if (shouldBeOn === activeSeason && shouldBeOn === running) return;
    activeSeason = shouldBeOn;
    if (activeSeason) start();
    else stop();
  }

  // Interactive cursor / touch brush sweeping snow off buttons & posters
  addEventListener('pointermove', e => {
    if (!running || isBlocked()) { lastPointer = null; return; }
    const x = e.clientX, y = e.clientY;
    if (lastPointer) {
      const vx = (x - lastPointer.x) * 35;
      const vy = (y - lastPointer.y) * 35;
      const speed = Math.hypot(x - lastPointer.x, y - lastPointer.y);
      if (speed > 1) disturbAt(x, y, vx, vy, e.pointerType === 'touch' ? 34 : 28);
    }
    lastPointer = { x, y };
  }, { passive: true });

  addEventListener('pointerup', () => { lastPointer = null; }, { passive: true });
  addEventListener('pointerleave', () => { lastPointer = null; }, { passive: true });

  // Playful snow puff when clicking a snow-covered button or poster
  addEventListener('pointerdown', e => {
    if (!running || isBlocked()) return;
    const hit = e.target.closest?.('.hero .actions .btn, .wide-btn, #top .genre .btn, .card .art');
    if (!hit) return;
    const r = hit.getBoundingClientRect();
    disturbAt(e.clientX, r.top, rand(-90, 90), -60, 42);
  }, { passive: true });

  // Saat digulir cukup cari elemen baru; salju tidak dirontokkan agar tetap mulus
  document.addEventListener('scroll', () => { if (running) scheduleScan(); }, { passive: true, capture: true });

  addEventListener('resize', () => {
    resize();
    scheduleScan();
  }, { passive: true });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && activeSeason) {
      lastTime = performance.now();
      collectTargets();
    }
  });

  // Rescan when catalog / view updates
  const view = document.getElementById('view');
  if (view) {
    new MutationObserver(scheduleScan).observe(view, { childList: true, subtree: true });
  }

  // Re-evaluate calm mode when Settings changes
  new MutationObserver(() => syncSeason()).observe(document.documentElement, { attributeFilter: ['class'] });

  // Expose minimal API for diagnostics / manual refresh
  window.reystreamSnow = {
    isActive: () => running,
    isChristmasWIB,
    refresh: () => { syncSeason(); collectTargets(); },
    shake: (s = 0.7) => shakeCaps(s),
  };

  syncSeason();
  setInterval(syncSeason, CHECK_INTERVAL_MS);
})();
