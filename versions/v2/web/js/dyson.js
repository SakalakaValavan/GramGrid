/* GramGrid hero: a partial Dyson sphere wrapped around the rising sun in the bottom-right
   of the green hero. Decorative artwork only (not data). It shares the hero SVG's
   coordinate space (viewBox 1440x800, "slice"), so it stays locked onto the sun at every
   screen size, and it is clipped by the planet's horizon. Rotates slowly; pauses when
   off-screen or hidden; draws a single still frame for reduced motion. */
(function () {
  'use strict';
  const cv = document.getElementById('dyson');
  if (!cv || !cv.getContext) return;
  const ctx = cv.getContext('2d');
  const hero = cv.closest('.hero');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let W = 0, H = 0, DPR = 1, running = false, visible = true, raf = 0;
  const t0 = performance.now();

  // scene constants in hero-SVG units (must match index.html)
  const SUN = { x: 1010, y: 600, r: 64 };          // sun disc, rising over the horizon
  const SPH = 118;                                  // Dyson sphere radius
  const PLANET = { cx: 1010, cy: 1520, rx: 1250, ry: 880 };
  const TILT = -.42, SPIN = .07;                   // axis tilt (rad), spin speed (rad/s)

  // seeded random: same artwork every load
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // panel centres on a sphere (Fibonacci lattice); keep a partial shell:
  // an open wedge and an open polar cap so the structure reads as "under construction"
  const N = 260, PANELS = [];
  for (let i = 0; i < N; i++) {
    const y = 1 - (i + .5) / N * 2, r = Math.sqrt(1 - y * y), th = i * 2.399963;
    const x = Math.cos(th) * r, z = Math.sin(th) * r;
    const lon = Math.atan2(z, x);                  // -pi..pi
    const open = (lon > .2 && lon < 1.75) || y > .78 || (rnd() < .16);
    if (!open) PANELS.push({ x, y, z, blink: rnd() < .07 ? rnd() * 6.28 : -1, shade: rnd() });
  }
  // structural rings (latitudes) for the truss look
  const RINGS = [-.55, -.1, .35];

  function size() {
    const r = cv.getBoundingClientRect(); DPR = Math.min(devicePixelRatio || 1, 2);
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    if (!running) frame(performance.now());
  }
  function map() { const s = Math.max(W / 1440, H / 800); return { s, ox: (W - 1440 * s) / 2, oy: (H - 800 * s) / 2 }; }

  // rotate a unit vector: spin about Y, then tilt about Z (lean), then a little toward the viewer about X
  function rot(p, a) {
    const ca = Math.cos(a), sa = Math.sin(a);
    let x = p.x * ca - p.z * sa, z = p.x * sa + p.z * ca, y = p.y;
    const ct = Math.cos(TILT), st = Math.sin(TILT);
    const x2 = x * ct - y * st, y2 = x * st + y * ct;
    const cx = Math.cos(.32), sx = Math.sin(.32);
    return { x: x2, y: y2 * cx - z * sx, z: y2 * sx + z * cx };
  }

  function frame(now) {
    const t = Math.max(0, (now - t0) / 1000);
    const intro = still.matches ? 1 : Math.min(1, t / 2.4), ease = 1 - Math.pow(1 - intro, 3);
    const { s, ox, oy } = map();
    const X = v => ox + v * s, Y = v => oy + v * s;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // clip: everything above the planet horizon
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, H);
    ctx.ellipse(X(PLANET.cx), Y(PLANET.cy), PLANET.rx * s, PLANET.ry * s, 0, 0, Math.PI * 2);
    ctx.clip('evenodd');

    const cx = X(SUN.x), cy = Y(SUN.y), R = SPH * s * (.9 + .1 * ease), sr = SUN.r * s;
    const a = t * SPIN + 1.1;

    // project panels; each hex is built in its tangent plane so it foreshortens like a real shell
    const items = PANELS.map(p => {
      const q = rot(p, a);
      return { q, p };
    }).sort((u, v) => u.q.z - v.q.z);

    const hexPath = (q, size) => {
      // tangent basis at q
      let ux = -q.z, uy = 0, uz = q.x; let ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
      const vx = q.y * uz - q.z * uy, vy = q.z * ux - q.x * uz, vz = q.x * uy - q.y * ux;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const ang = Math.PI / 3 * k, c = Math.cos(ang) * size, d = Math.sin(ang) * size;
        const px = q.x + c * ux + d * vx, py = q.y + c * uy + d * vy;
        const sx = cx + px * R, sy = cy - py * R;
        k ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy);
      }
      ctx.closePath();
      return vz;
    };
    const HEX = .118;

    // back shell: inner faces lit by the sun
    for (const it of items) if (it.q.z < 0) {
      hexPath(it.q, HEX);
      const k = .35 + .65 * (1 + it.q.z);           // fainter at the far back
      ctx.fillStyle = `rgba(255,${190 + it.p.shade * 40 | 0},110,${.10 * k * ease})`; ctx.fill();
      ctx.strokeStyle = `rgba(255,214,140,${.38 * k * ease})`; ctx.lineWidth = 1; ctx.stroke();
    }
    // back halves of the truss rings
    rings(false);

    // the sun: corona, disc, soft limb
    let g = ctx.createRadialGradient(cx, cy, sr * .6, cx, cy, sr * 3.2);
    g.addColorStop(0, 'rgba(255,226,150,.55)'); g.addColorStop(.4, 'rgba(255,200,100,.18)'); g.addColorStop(1, 'rgba(255,200,100,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, sr * 3.2, 0, 6.283); ctx.fill();
    const pulse = 1 + .02 * Math.sin(t * 1.3);
    g = ctx.createRadialGradient(cx - sr * .25, cy - sr * .3, sr * .1, cx, cy, sr * pulse);
    g.addColorStop(0, '#fffaf0'); g.addColorStop(.45, '#ffe7a8'); g.addColorStop(.85, '#f6bf4f'); g.addColorStop(1, '#eaa13a');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, sr * pulse, 0, 6.283); ctx.fill();

    // front shell: outer faces in shadow, rim-lit where they cross the sun
    for (const it of items) if (it.q.z >= 0) {
      hexPath(it.q, HEX);
      const px = cx + it.q.x * R, py = cy - it.q.y * R;
      const near = Math.max(0, 1 - Math.hypot(px - cx, py - cy) / (sr * 1.6));
      const face = .55 + .45 * it.q.z;
      ctx.fillStyle = `rgba(${10 + near * 18 | 0},${34 + near * 16 | 0},${26 + near * 8 | 0},${(.78 + .12 * face) * ease})`; ctx.fill();
      ctx.strokeStyle = `rgba(255,${205 + near * 30 | 0},${120 + near * 40 | 0},${(.28 + .55 * near + .12 * face) * ease})`;
      ctx.lineWidth = .9 + near * .8; ctx.stroke();
      if (it.p.blink >= 0) {                         // collectors that light up now and then
        const b = Math.max(0, Math.sin(t * 1.4 + it.p.blink)); if (b > .6) {
          ctx.fillStyle = `rgba(158,240,200,${(b - .6) * 2 * ease})`; ctx.beginPath(); ctx.arc(px, py, 1.8 * s, 0, 6.283); ctx.fill();
        }
      }
    }
    rings(true);

    // thin outline of the sphere's silhouette
    ctx.strokeStyle = `rgba(255,224,160,${.14 * ease})`; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, R * 1.02, 0, 6.283); ctx.stroke();
    ctx.restore();

    function rings(front) {
      for (const lat of RINGS) {
        const rr = Math.sqrt(1 - lat * lat);
        ctx.beginPath(); let pen = false;
        for (let k = 0; k <= 72; k++) {
          const th = k / 72 * Math.PI * 2;
          const q = rot({ x: Math.cos(th) * rr * 1.04, y: lat * 1.04, z: Math.sin(th) * rr * 1.04 }, a);
          const ok = front ? q.z >= 0 : q.z < 0;
          const sx = cx + q.x * R, sy = cy - q.y * R;
          if (ok) { pen ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); pen = true; } else pen = false;
        }
        ctx.strokeStyle = front ? `rgba(255,222,150,${.55 * ease})` : `rgba(255,222,150,${.2 * ease})`;
        ctx.lineWidth = front ? 1.4 : 1; ctx.stroke();
      }
      // a node light travelling along the middle ring
      const th = t * .9, rr = Math.sqrt(1 - RINGS[1] * RINGS[1]);
      const q = rot({ x: Math.cos(th) * rr * 1.04, y: RINGS[1] * 1.04, z: Math.sin(th) * rr * 1.04 }, a);
      if ((q.z >= 0) === front) {
        const sx = cx + q.x * R, sy = cy - q.y * R, gg = ctx.createRadialGradient(sx, sy, 0, sx, sy, 7 * s);
        gg.addColorStop(0, `rgba(255,246,220,${ease})`); gg.addColorStop(1, 'rgba(255,210,120,0)');
        ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(sx, sy, 7 * s, 0, 6.283); ctx.fill();
      }
    }
  }

  function loop(now) { frame(now); raf = running ? requestAnimationFrame(loop) : 0; }
  function setRun() {
    const page = hero && hero.closest('.page');
    const want = visible && !document.hidden && !still.matches && !(page && page.hidden);
    if (want && !running) { running = true; raf = requestAnimationFrame(loop); }
    else if (!want && running) { running = false; cancelAnimationFrame(raf); }
  }
  new ResizeObserver(size).observe(cv);
  new IntersectionObserver(es => { visible = es[0].isIntersecting; setRun(); }).observe(cv);
  document.addEventListener('visibilitychange', setRun);
  document.addEventListener('gg:route', () => setTimeout(() => { size(); setRun(); }, 30));
  if (still.addEventListener) still.addEventListener('change', setRun);
  size(); setRun();
})();
