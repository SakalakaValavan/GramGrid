/* Close-up models that show what happens inside each part. Same rule as stage.js: they only draw simulated values. */
(function () {
  'use strict';
  const B = { active: null, list: {}, target: null, at: {} }; let K, sc, s = null, open = 0, cur = null;
  B.build = function (k) {
    K = k; const { T, V, std, add, box, cyl, tex } = k; B.target = V(0, 0, 0);
    sc = new T.Scene(); sc.environment = k.env; sc.environmentIntensity = .75;
    // studio backdrop: deep green, lighter behind the object
    const bg = new T.Mesh(new T.SphereGeometry(60, 32, 20), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, vertexShader: 'varying vec4 p;void main(){p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p;}', fragmentShader: 'varying vec4 p;float h(vec2 q){return fract(sin(dot(q,vec2(12.9,78.2)))*43758.5);}void main(){vec2 u=p.xy/p.w;float r=length(u*vec2(.8,1.)-vec2(-.05,.05));vec3 c=mix(vec3(.13,.40,.36),vec3(.018,.10,.088),smoothstep(0.,1.35,r));c+=(h(gl_FragCoord.xy)-.5)/160.;gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}' })); sc.add(bg);
    sc.add(new T.HemisphereLight(0xdff3ee, 0x37524b, 1.2)); const key = new T.DirectionalLight(0xfff1da, 3.2); key.position.set(4, 7, 5); sc.add(key); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 20 }); key.shadow.bias = -.0006; key.shadow.normalBias = .02;
    const rim = new T.DirectionalLight(0x9fe8ff, 1.3); rim.position.set(-5, 3, -5); sc.add(rim);
    const mk = (name, shot) => { const g = new T.Group(); g.visible = false; sc.add(g); return B.list[name] = { name, g, shot, step() {} }; };
    const dots = (g, n, r, color) => { const m = new T.InstancedMesh(new T.SphereGeometry(r, 10, 8), new T.MeshBasicMaterial({ color, toneMapped: false }), n); m.frustumCulled = false; g.add(m); const m4 = new T.Matrix4(); m.userData.put = (i, x, y, z, q = 1) => { m4.makeScale(q, q, q); m4.setPosition(x, y, z); m.setMatrixAt(i, m4); }; return m; };
    const copper = std(0xcf7d42, .3, .9), steel = std(0xc4ccce, .3, .85), blk = std(0x17201f, .5, .2);

    { // ---------------- solar panel, taken apart
      const o = mk('panel', [32, 24, 10.6, .3]), g = o.g, W = 2.1, D = 3, L = {};
      const part = (n, y) => { const p = new T.Group(); p.userData.y = y; g.add(p); return L[n] = p; };
      const fr = part('frame', 0); for (const z of [-1, 1]) box(fr, W + .16, .14, .08, steel, 0, 0, z * (D / 2 + .04)); for (const x of [-1, 1]) box(fr, .08, .14, D, steel, x * (W / 2 + .04), 0, 0);
      const back = part('back', -.75); box(back, W, .03, D, std(0xf1f4f2, .7), 0, 0, 0); box(back, .5, .12, .34, blk, 0, -.08, -.9, .02);
      const cells = part('cells', 0), cm = [], cellT = tex(128, 128, g2 => { const a = g2.createLinearGradient(0, 0, 128, 128); a.addColorStop(0, '#1d4585'); a.addColorStop(1, '#0c2147'); g2.fillStyle = a; g2.fillRect(0, 0, 128, 128); g2.fillStyle = 'rgba(214,226,236,.8)'; for (const k2 of [.25, .5, .75]) g2.fillRect(k2 * 128 - 1.5, 0, 3, 128); g2.fillStyle = 'rgba(200,215,230,.16)'; for (let i = 0; i < 16; i++) g2.fillRect(0, i * 8, 128, 1); });
      const cmat = new T.MeshPhysicalMaterial({ map: cellT, roughness: .3, metalness: .2, clearcoat: .6, emissive: 0xffa733, emissiveIntensity: 0, emissiveMap: cellT }); o.cmat = cmat;
      for (let i = 0; i < 6; i++) for (let j = 0; j < 9; j++) box(cells, .325, .022, .31, cmat, (i - 2.5) * .345, 0, (j - 4) * .33);
      const gl = part('glass', .95); const gm = box(gl, W, .05, D, new T.MeshPhysicalMaterial({ color: 0xcfeef2, transparent: true, opacity: .24, roughness: .02, clearcoat: 1, side: T.DoubleSide }), 0, 0, 0); gm.castShadow = false;
      for (const z of [-1, 1]) box(gl, W, .052, .012, std(0xbfe8e4, .1), 0, 0, z * D / 2).castShadow = false; for (const x of [-1, 1]) box(gl, .012, .052, D, std(0xbfe8e4, .1), x * W / 2, 0, 0).castShadow = false;
      // photons fall as streaks, electrons run down the silver lines
      const N = 46, ph = new T.InstancedMesh(new T.CylinderGeometry(.011, .004, .34, 6), new T.MeshBasicMaterial({ color: 0xffd05a, toneMapped: false, transparent: true, opacity: .95 }), N); ph.frustumCulled = false; g.add(ph);
      const P = Array.from({ length: N }, () => ({ x: (k.rnd() - .5) * 1.9, z: (k.rnd() - .5) * 2.8, t: k.rnd() })), el = dots(cells, 70, .022, 0x7fd0ff), E = Array.from({ length: 70 }, (_, i) => ({ c: i % 18, t: k.rnd() })), m4 = new T.Matrix4();
      o.step = (dt, op) => {
        for (const n in L) L[n].position.y = L[n].userData.y * op; const G = s ? s.G / 1000 : 0, on = Math.round(N * k.clamp(G * 1.15, 0, 1));
        P.forEach((p, i) => { p.t += dt * .75; if (p.t > 1) { p.t = 0; p.x = (k.rnd() - .5) * 1.9; p.z = (k.rnd() - .5) * 2.8; } const y = k.lerp(3, .1, p.t); i < on ? m4.makeTranslation(p.x + (1 - p.t) * .55, y, p.z + (1 - p.t) * .35) : m4.makeScale(0, 0, 0); ph.setMatrixAt(i, m4); }); ph.instanceMatrix.needsUpdate = true;
        E.forEach((e, i) => { e.t = (e.t + dt * (.08 + .4 * G)) % 1; el.userData.put(i, (Math.floor(e.c / 3) - 2.5) * .345 + (e.c % 3 - 1) * .081, .028, -1.5 + e.t * 3, i < 70 * Math.min(1, G * 1.4) ? 1 : 0); }); el.instanceMatrix.needsUpdate = true; cmat.emissiveIntensity = .22 * G;
      };
      B.at.panel = { glass: () => V(-1.05, L.glass.position.y, 1.2), cells: () => V(-1.05, 0, .7), back: () => V(-1.05, L.back.position.y, .2) };
    }
    { // ---------------- buck converter board
      const o = mk('buck', [-18, 36, 8.6, .2]), g = o.g; box(g, 4.3, .08, 2.5, std(0x0d5a48, .55, .05), 0, -.04, 0, .03);
      for (const [x, z] of [[-2, -1.1], [2, -1.1], [-2, 1.1], [2, 1.1]]) { const r = add(g, new T.TorusGeometry(.07, .025, 10, 24), steel, x, .005, z); r.rotation.x = Math.PI / 2; }
      const tr = (pts, w) => { for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]]; box(g, Math.abs(b[0] - a[0]) + w, .012, Math.abs(b[1] - a[1]) + w, std(0x1b7a62, .35, .35), (a[0] + b[0]) / 2, .006, (a[1] + b[1]) / 2).castShadow = false; } };
      tr([[-1.95, -.55], [-.85, -.55]], .3); tr([[-.85, -.55], [-.1, -.55]], .3); tr([[-.1, -.55], [1.95, -.55]], .3); tr([[-1.95, .75], [1.95, .75]], .34); tr([[-.1, -.5], [-.1, .75]], .24);
      for (const [x, c] of [[-1.95, 0xffb01f], [1.95, 0x25c98a]]) for (const z of [-.55, .75]) { box(g, .32, .3, .36, std(c, .5), x, .15, z, .03); cyl(g, .07, .07, .02, steel, x, .305, z); }
      const cap = (x, z, r, h, c) => { cyl(g, r, r, h, std(c, .35, .1), x, h / 2 + .02, z, 36); cyl(g, r * .92, r * .92, .015, steel, x, h + .025, z, 36); box(g, r * 1.3, .004, .015, blk, x, h + .034, z); box(g, .015, .004, r * 1.3, blk, x, h + .034, z); };
      cap(-1.3, .15, .24, .75, 0x20476b); cap(1.42, .15, .22, .62, 0x20476b); cap(.95, .2, .13, .4, 0x20476b);
      // two switches on a finned heatsink
      for (let i = 0; i < 9; i++) box(g, .03, .55, .5, std(0x30413e, .4, .6), -.86 + i * .115, .3, -1.02); box(g, 1.05, .12, .5, std(0x30413e, .4, .6), -.4, .07, -1.02);
      const fet = (x, z) => { const m = std(0x10181a, .45, .1); m.emissive = new T.Color(0xffb01f); m.emissiveIntensity = 0; box(g, .34, .44, .11, m, x, .27, z, .015); box(g, .34, .16, .04, steel, x, .53, z - .035); for (const q of [-.1, 0, .1]) box(g, .035, .12, .02, steel, x + q, .03, z + .02); return m; };
      const q1 = fet(-.62, -.66), q2 = fet(-.1, .22);
      // toroid inductor with real windings
      const ind = new T.Group(); ind.position.set(.62, .5, -.5); ind.rotation.y = .12; g.add(ind); add(ind, new T.TorusGeometry(.34, .125, 16, 48), std(0x35524a, .7)); const wind = [], n = 22; for (let i = 0; i <= n * 14; i++) { const a = i / (n * 14) * 5.6 + .35, b = i / 14 * 6.2832, r = .34 + Math.cos(b) * .165; wind.push(V(Math.cos(a) * r, Math.sin(a) * r, Math.sin(b) * .165)); }
      const wm = std(0xd4824a, .25, .85); wm.emissive = new T.Color(0xff9a3c); wm.emissiveIntensity = 0; add(ind, new T.TubeGeometry(new T.CatmullRomCurve3(wind), 900, .026, 7), wm);
      box(g, .5, .06, .5, blk, .5, .04, .32, .01); for (let i = 0; i < 6; i++) for (const q of [-1, 1]) box(g, .03, .02, .07, steel, .3 + i * .08, .02, .32 + q * .28); for (let i = 0; i < 9; i++) box(g, .1, .035, .05, i % 2 ? std(0xb79a6b, .6) : blk, -1.75 + i * .15, .02, 1.08 );
      const A = V(-1.95, .33, -.55), X = V(-.1, .12, -.55), Lin = V(.32, .3, -.5), Lout = V(.92, .3, -.5), O = V(1.95, .33, -.55), G0 = V(1.95, .33, .75), G1 = V(-1.95, .33, .75), Gx = V(-.1, .12, .75);
      const mkf = (p) => { const c = new T.CatmullRomCurve3(p, false, 'catmullrom', .15); return c; }, onP = mkf([A, V(-1.3, .1, -.55), V(-.75, .12, -.5), X, Lin, V(.62, .95, -.35), Lout, V(1.4, .1, -.55), O]), offP = mkf([Gx, V(-.1, .3, .4), V(-.1, .3, -.1), X, Lin, V(.62, .95, -.35), Lout, V(1.4, .1, -.55), V(1.75, .12, -.3), V(1.75, .12, .75), V(.8, .1, .75), Gx]), ret = mkf([G0, V(0, .1, .78), G1]);
      const d1 = dots(g, 34, .035, 0xffc64a), d2 = dots(g, 40, .035, 0x6fe0ff), d3 = dots(g, 16, .026, 0xffc64a); let ph = 0, tp = 0; const q = V(0, 0, 0);
      o.step = dt => {
        const D = s && s.duty > 0 ? s.duty : 0; tp = (tp + dt / 3) % 1; ph += dt * .22; const on = D > 0 && tp < D; B.gate = { t: tp, on, D };
        q1.emissiveIntensity += ((on ? 1.5 : 0) - q1.emissiveIntensity) * .3; q2.emissiveIntensity += ((D && !on ? 1.5 : 0) - q2.emissiveIntensity) * .3; q2.emissive.setHex(0x3cc8ff); const il = D ? (on ? tp / D : 1 - (tp - D) / (1 - D)) : 0; wm.emissiveIntensity = D ? .1 + il * .5 : 0;
        for (let i = 0; i < 34; i++) { onP.getPoint((i / 34 + ph) % 1, q); d1.userData.put(i, q.x, q.y, q.z, on ? 1 : 0); } for (let i = 0; i < 40; i++) { offP.getPoint((i / 40 + ph) % 1, q); d2.userData.put(i, q.x, q.y, q.z, D && !on ? 1 : 0); } for (let i = 0; i < 16; i++) { ret.getPoint((i / 16 + ph) % 1, q); d3.userData.put(i, q.x, q.y, q.z, on ? 1 : 0); }
        for (const d of [d1, d2, d3]) d.instanceMatrix.needsUpdate = true;
      };
      B.at.buck = { q1: () => V(-.62, .66, -.7), q2: () => V(-.1, .6, .2), L: () => V(.62, 1.02, -.5), C: () => V(1.42, .7, .15), in: () => V(-1.95, .4, -.55), out: () => V(1.95, .4, -.55) };
    }
    { // ---------------- battery: 16 cells
      const o = mk('battery', [30, 20, 9.4, .1]), g = o.g; box(g, 4.1, .1, 1.9, std(0x1a2b28, .5, .3), 0, -.95, 0, .03);
      const shell = new T.MeshPhysicalMaterial({ color: 0x9fd8c8, transparent: true, opacity: .2, roughness: .08, clearcoat: 1, side: T.DoubleSide, depthWrite: false }), fill = new T.MeshStandardMaterial({ color: 0x1fb97e, emissive: 0x12a86c, emissiveIntensity: .55, roughness: .45 }), F = [];
      for (let j = 0; j < 2; j++) for (let i = 0; i < 8; i++) { const x = (i - 3.5) * .49, z = (j - .5) * .88; box(g, .42, 1.6, .74, shell, x, -.08, z, .03).castShadow = false; const f = box(g, .36, 1.5, .68, fill, x, -.1, z, .02); F.push(f); box(g, .42, .05, .74, std(0x20403a, .5), x, .74, z, .015); for (const p of [-.2, .2]) cyl(g, .06, .06, .08, p < 0 ? copper : steel, x, .8, z + p, 18); }
      for (let j = 0; j < 2; j++) for (let i = 0; i < 7; i++) box(g, .58, .025, .12, copper, (i - 3) * .49, .85, (j - .5) * .88 + (i % 2 ? .2 : -.2), .01);
      box(g, .12, .025, .95, copper, 3.5 * .49, .86, 0, .01); const bms = new T.Group(); bms.position.set(0, 1.25, 0); g.add(bms); box(bms, 2, .06, .7, std(0x0d5a48, .5), 0, 0, 0, .02); for (let i = 0; i < 8; i++) box(bms, .13, .05, .2, blk, -.8 + i * .23, .05, .1); box(bms, .34, .06, .34, blk, .6, .05, -.12);
      const io = dots(g, 96, .024, 0xbffff0), I = Array.from({ length: 96 }, (_, i) => ({ c: i % 16, x: (k.rnd() - .5) * .3, z: k.rnd(), y: k.rnd() }));
      o.step = (dt, op) => { bms.position.y = .98 + op * .5; const soc = s ? s.soc / 100 : .5, p = s ? s.batP : 0; for (const f of F) { f.scale.y = Math.max(.02, soc); f.position.y = -.85 + .75 * soc; } fill.color.setHex(soc < .26 ? 0xe09324 : 0x1fb97e); fill.emissive.copy(fill.color).multiplyScalar(.7);
        const v = Math.sign(p) * Math.min(.9, .15 + Math.abs(p) / 900) * (Math.abs(p) > 3 ? 1 : 0); I.forEach((e, i) => { e.z = (e.z + v * dt + 1) % 1; io.userData.put(i, (e.c % 8 - 3.5) * .49 + e.x, -.82 + e.y * 1.5, (Math.floor(e.c / 8) - .5) * .88 + (e.z - .5) * .7, v ? 1.1 : .0); }); io.instanceMatrix.needsUpdate = true; };
      B.at.battery = { cell: () => V(-1.715, .1, .85), bms: () => V(.6, bms.position.y + .06, -.1), bar: () => V(1.0, .87, .64) };
    }
    { // ---------------- inverter: switches chop DC, the filter smooths it into a sine wave
      const o = mk('inverter', [-14, 20, 11, 1.2]), g = o.g; g.position.y = -.35; box(g, 5, .08, 2.6, std(0x26343a, .5, .2), 0, -.04, 0, .03);
      const W = [], mats = []; for (let i = 0; i < 4; i++) { const m = std(0x10181a, .45, .1); m.emissive = new T.Color(i % 3 ? 0x4f8dff : 0xffb01f); m.emissiveIntensity = 0; mats.push(m); box(g, .4, .5, .13, m, -1.35 + (i % 2) * .62, .3, i < 2 ? -.72 : .28, .015); box(g, .4, .16, .05, steel, -1.35 + (i % 2) * .62, .6, (i < 2 ? -.72 : .28) - .04); }
      for (const z of [-1.08, .62]) box(g, 1.7, .03, .16, copper, -1.1, .02, z); for (let i = 0; i < 2; i++) box(g, .12, .03, 1.1, copper, -1.35 + i * .62, .02, -.24); 
      for (const z of [-1.08, .62]) { box(g, .3, .3, .3, std(0x25c98a, .5), -2.3, .15, z, .03); } cyl(g, .26, .26, .8, std(0x20476b, .35, .1), -2.2, .42, -.24, 36); cyl(g, .24, .24, .015, steel, -2.2, .83, -.24, 36);
      const core = std(0x4a5a58, .5, .4); box(g, .85, .75, .22, core, .35, .4, -.55, .02); const coil = []; for (let i = 0; i <= 420; i++) { const a = i / 420 * 6.2832 * 15; coil.push(V(.35 + Math.cos(a) * .24, .12 + i / 420 * .56, -.55 + Math.sin(a) * .22)); } add(g, new T.TubeGeometry(new T.CatmullRomCurve3(coil), 1000, .02, 6), copper);
      box(g, .42, .52, .3, std(0xe7b13a, .45), 1.05, .28, -.5, .03); for (const z of [-1.0, .55]) box(g, .3, .3, .3, std(0x4f8dff, .5), 2.3, .15, z, .03);
      // waveform wall behind: chopped bars turning into a smooth wave
      const nb = 46, bars = new T.InstancedMesh(new T.BoxGeometry(.075, 1, .05), new T.MeshBasicMaterial({ color: 0xffb648, toneMapped: false }), nb); bars.frustumCulled = false; g.add(bars); const m4 = new T.Matrix4(), rib = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: 0x7fb0ff, toneMapped: false, side: T.DoubleSide })); rib.frustumCulled = false; g.add(rib); const RN = 120, rp = new Float32Array((RN + 1) * 6), idx = []; for (let i = 0; i < RN; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); rib.geometry.setAttribute('position', new T.BufferAttribute(rp, 3)); rib.geometry.setIndex(idx);
      let ph = 0; o.step = (dt, op) => { const on = s && s.inv > .5; if (on) ph += dt * 2.1; const sn = Math.sin(ph); mats.forEach((m, i) => { const act = on && ((i === 0 || i === 3) === sn > 0); m.emissiveIntensity = act ? 1.5 * (Math.sin(ph * 14) > -Math.abs(sn) ? 1 : .15) : 0; });
        const A = .78 * op, y0 = 1.85; for (let i = 0; i < nb; i++) { const x = -2.4 + i * .052 * 1.02, a = Math.sin(ph - x * 2.6), w = Math.abs(a) * .95 + .04; m4.makeScale(on ? w : .02, Math.max(.02, on ? A : .02), 1); m4.setPosition(x, y0 + Math.sign(a) * (on ? A / 2 : 0), -1.15); bars.setMatrixAt(i, m4); } bars.instanceMatrix.needsUpdate = true;
        for (let i = 0; i <= RN; i++) { const x = .15 + i / RN * 2.35, y = y0 + (on ? A * Math.sin(ph - x * 2.6) : 0); rp.set([x, y - .025, -1.15, x, y + .025, -1.15], i * 6); } rib.geometry.attributes.position.needsUpdate = true; };
      B.at.inverter = { sw: () => V(-.73, .72 - .35, .25), fil: () => V(.35, .8 - .35, -.5), pwm: () => V(-1.4, 2.7 - .35, -1.15), sine: () => V(1.6, 2.7 - .35, -1.15) };
    }
    return sc;
  };
  B.show = v => { s = v; };
  B.open = name => { if (!K) return; if (cur) cur.g.visible = false; cur = B.active = B.list[name] || null; open = 0; if (cur) { cur.g.visible = true; B.fresh = true; } };
  B.close = () => { if (cur) cur.g.visible = false; cur = B.active = null; };
  B.step = dt => { if (!cur) return; open = Math.min(1, open + dt / 1.4); const e = 1 - Math.pow(1 - open, 3); cur.step(dt, e); };
  B.skip = () => { open = 1; };
  window.Bench = B;
})();
