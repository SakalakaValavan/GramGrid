/* The village around the home: five more buildings, each with its own panels and battery, under one big sun,
   joined by one line at the pole. Drawn by stage.js the first time the Village page is opened. */
(function () {
  'use strict';
  // name, place on the ground, turn, size (width, height, depth), colours, kind
  const PLOTS = [
    { x: 0, z: 0, top: V3(0, 5.6, 0) },
    { x: -15.2, z: 5.6, r: .28, w: 4.6, h: 2.5, d: 3.8, wall: 0xf0e2c2, band: 0xb4532f, kind: 'home' },
    { x: -15, z: -12.5, r: .12, w: 7.4, h: 3.0, d: 5, wall: 0xf4efe6, band: 0x2f6f8f, kind: 'big' },
    { x: 15.8, z: 4.6, r: -.3, w: 4.6, h: 2.8, d: 3.8, wall: 0xf1e9d6, band: 0xd08a1e, kind: 'shop' },
    { x: 1, z: -17.5, r: 0, w: 10.5, h: 2.9, d: 4.4, wall: 0xf7f0dc, band: 0x8f2f28, kind: 'class' },
    { x: 15.6, z: -12.5, r: -.16, w: 3, h: 2.4, d: 2.8, wall: 0xe6ece4, band: 0x2c8077, kind: 'pump' }];
  function V3(x, y, z) { return { x, y, z }; }

  function build(k) {
    const { T, V, std, add, box, cyl, tex, tube, flow, cables, speckle, leafGeo, leafMat, M, COL, clamp, scene, still } = k;
    const g = new T.Group(); g.visible = false; scene.add(g); const B = [], hub = V(6.55, 5.45, -3.4);
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

    // ground: one large plot with lanes and small fields
    const X = 33, Z = 27, S = new T.Shape(), R = 3; S.moveTo(-X + R, -Z); S.lineTo(X - R, -Z); S.quadraticCurveTo(X, -Z, X, -Z + R); S.lineTo(X, Z - R); S.quadraticCurveTo(X, Z, X - R, Z); S.lineTo(-X + R, Z); S.quadraticCurveTo(-X, Z, -X, Z - R); S.lineTo(-X, -Z + R); S.quadraticCurveTo(-X, -Z, -X + R, -Z);
    const soil = new T.ExtrudeGeometry(S, { depth: 1.1, bevelEnabled: false, curveSegments: 10 }); soil.rotateX(-Math.PI / 2); add(g, soil, std(0x6a4231, 1), 0, -1.78, -3, false);
    const top = new T.ShapeGeometry(S, 10); top.rotateX(-Math.PI / 2); { const p = top.attributes.position, uv = top.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + X) / (2 * X), 1 - (p.getZ(i) + Z) / (2 * Z)); }
    const FIELD = [[-24, 17, 13, 7], [23.5, 16.5, 14, 7], [-26.5, -3.5, 8, 8]];
    const map = tex(2048, 1676, (c, W, H) => { const px = x => (x + X) / (2 * X) * W, pz = z => (z + 3 + Z) / (2 * Z) * H, u = W / (2 * X);
      c.fillStyle = '#96744f'; c.fillRect(0, 0, W, H); speckle(c, W, H, 9000, ['#a98660', '#7d5e40', '#8a9a52', '#6f8a45'], .4, 11);
      for (let i = 0; i < 230; i++) { const x = rnd() * W, y = rnd() * H, r = (1.4 + rnd() * 3.2) * u, q = c.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(104,136,62,.5)'); q.addColorStop(1, 'rgba(104,136,62,0)'); c.fillStyle = q; c.fillRect(x - r, y - r, 2 * r, 2 * r); }
      const lane = (pts, w) => { c.lineCap = c.lineJoin = 'round'; { c.strokeStyle = edge[0]; c.lineWidth = w * u * edge[1]; c.beginPath(); c.moveTo(px(pts[0][0]), pz(pts[0][1])); for (let i = 1; i < pts.length - 1; i++) { const m = i === pts.length - 2 ? pts[i + 1] : [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2]; c.quadraticCurveTo(px(pts[i][0]), pz(pts[i][1]), px(m[0]), pz(m[1])); } c.stroke(); } };
      let edge; for (edge of [['#84643f', 1.3], ['#c9a883', 1]]) { lane([[-33, 11.5], [-14, 11.6], [0, 10.4], [16, 11], [33, 10]], 3); lane([[-10.6, 11], [-10.2, 0], [-10.8, -9], [-10, -30]], 2.2); lane([[10.8, 11], [11, 0], [10.6, -10], [11.6, -30]], 2.2); lane([[-10.6, -9.6], [0, -10.6], [10.6, -9.6]], 1.8); lane([[0, 10.4], [0, 8], [0, 5]], 1.8); }
      for (const f of FIELD) { c.fillStyle = '#5d4a2c'; c.fillRect(px(f[0] - f[2] / 2), pz(f[1] - f[3] / 2), f[2] * u, f[3] * u); } });
    add(g, top, std(0xffffff, 1, 0, { map }), 0, -.66, -3, false);
    { // crops in rows
      const P = [], C = []; for (let i = 0; i < 6; i++) { const a = i * 1.05, d = V(Math.cos(a), 0, Math.sin(a)).multiplyScalar(.2), s = V(-d.z, 0, d.x).multiplyScalar(.2); for (const v of [s, s.clone().negate(), d.clone().add(V(0, .55, 0))]) P.push(v.x, v.y, v.z); C.push(.24, .4, .13, .24, .4, .13, .6, .78, .3); }
      const im = new T.InstancedMesh(leafGeo(P, C), leafMat, 1400), m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(); let n = 0; for (const f of FIELD) for (let x = -f[2] / 2 + .4; x < f[2] / 2; x += .52) for (let z = -f[3] / 2 + .4; z < f[3] / 2; z += .62) { if (n >= 1400) break; e.set(0, rnd() * 6, 0); q.setFromEuler(e); const s = .8 + rnd() * .5; m.compose(V(f[0] + x, -.64, f[1] + z), q, V(s, s, s)); im.setMatrixAt(n++, m); } im.count = n; im.receiveShadow = true; g.add(im); }
    // more palms, copied from the ones beside the home
    const palm = M.crowns[0].parent; for (const [x, z, s, r] of [[-22.5, 1.5, 1, 1], [-21, -9, 1.1, 3], [-9.6, -20, 1.15, 5], [11, -21.5, 1.05, 2], [25, -8, 1.1, 4], [24.5, 1, .95, 1.5], [-12.4, 14.5, .9, 2.6], [12.6, 15.8, 1, .3], [27.5, -19, 1, 3.4], [-28, -18, 1.15, .8]]) { const p = palm.clone(); p.position.set(x, -.64, z); p.scale.setScalar(s); p.rotation.y = r; g.add(p); }

    // buildings
    const glow = () => new T.MeshStandardMaterial({ color: 0x2b3a38, roughness: .3, emissive: 0xffc877, emissiveIntensity: 0 }), wood = std(0x74482b, .7), trim = std(0xf6f3ea, .8), dark = std(0x23312f, .6), ochre = std(0xe0a33a, .8), base = std(0xcabfa9, .95);
    const panels = (p, x, y, z, n = 3) => { const r = new T.Group(); r.position.set(x, y, z); p.add(r); const t = new T.Group(); t.rotation.x = 11 * Math.PI / 180; t.position.y = .38; r.add(t); for (let i = 0; i < n; i++) { const q = (i - (n - 1) / 2) * 1.04; box(t, 1, .05, 1.95, M.frame, q, 0, 0); const f = add(t, new T.PlaneGeometry(.95, 1.9), M.glass, q, .027, 0, false); f.rotation.x = -Math.PI / 2; } for (const s of [-1, 1]) for (const zz of [-.7, .7]) box(r, .06, .5, .06, M.steel, s * n * .45, .16 + (zz < 0 ? .1 : 0), zz); return r; };
    PLOTS.forEach((o, i) => {
      const b = new T.Group(); b.position.set(o.x, i ? -.64 : 0, o.z); b.rotation.y = o.r || 0; g.add(b); const lit = glow(), it = { g: b, lit, i, pop: 1 }; B.push(it);
      if (i) { const { w, h, d } = o, wall = std(o.wall, .92), band = std(o.band, .85), F = .22, roof = F + h;
        box(b, w + .7, F, d + .7, base, 0, F / 2, 0); box(b, w, h, d, wall, 0, F + h / 2, 0); box(b, w + .02, .55, d + .02, band, 0, F + .28, 0);
        box(b, w + .5, .16, d + .5, trim, 0, roof + .08, 0); for (const s of [-1, 1]) { box(b, w + .5, .32, .12, wall, 0, roof + .3, s * (d / 2 + .19)); box(b, .12, .32, d + .5, wall, s * (w / 2 + .19), roof + .3, 0); box(b, w + .56, .05, .18, ochre, 0, roof + .48, s * (d / 2 + .19)); }
        const win = (x, z, ww = .9, side) => { const f = box(b, side ? .06 : ww + .14, .98, side ? ww + .14 : .06, wood, x, F + 1.55, z), l = box(b, side ? .08 : ww, .84, side ? ww : .08, lit, x, F + 1.55, z); f.castShadow = l.castShadow = false; }, door = x => { box(b, .95, 1.95, .07, wood, x, F + .98, d / 2 + .02); };
        const px = o.kind === 'class' ? 1.6 : o.kind === 'big' ? -1 : 0; panels(b, px, roof + .17, 0);
        // battery box on the wall
        box(b, .8, .9, .34, M.white, -w / 2 - .19, F + .55, d / 2 - .8); it.bat = box(b, .06, .5, .22, new T.MeshStandardMaterial({ color: 0x1fb97e, emissive: 0x1fb97e, emissiveIntensity: .9 }), -w / 2 - .61, F + .6, d / 2 - .8); it.bat.castShadow = false;
        if (o.kind === 'home' || o.kind === 'big') { door(o.kind === 'big' ? 0 : .9); win(o.kind === 'big' ? -2.2 : -.9, d / 2 + .02, 1.1); if (o.kind === 'big') win(2.2, d / 2 + .02, 1.1); win(w / 2 + .02, 0, 1.1, 1); win(-w / 2 - .02, -.6, 1, 1);
          // veranda
          const vw = o.kind === 'big' ? w : 2.6, vx = o.kind === 'big' ? 0 : .9; box(b, vw, .1, 1.5, std(0xb9694c, .9), vx, F + 2.35, d / 2 + .8); box(b, vw, .1, 1.5, base, vx, .1, d / 2 + .8); for (const s of [-1, 1]) cyl(b, .07, .08, 2.25, trim, vx + s * (vw / 2 - .15), F + 1.15, d / 2 + 1.4, 10);
          if (o.kind === 'big') { cyl(b, .5, .53, .9, std(0x151b1b, .5), 2.7, roof + .75, -1.2, 24); box(b, .9, .1, .9, trim, 2.7, roof + .28, -1.2); } }
        else if (o.kind === 'shop') { box(b, 3.4, 1.75, .06, lit, 0, F + 1.0, d / 2 + .02).castShadow = false; box(b, 3.5, .5, .75, wood, 0, F + .25, d / 2 + .42); for (let q = 0; q < 6; q++) box(b, .4, .3, .4, std([0xd08a1e, 0xb8322b, 0x5d9a44, 0xe7c35a, 0x8f2f28, 0x3f7f3a][q], .8), -1.35 + q * .54, F + .62, d / 2 + .42);
          for (let q = 0; q < 7; q++) { const a = box(b, .56, .05, 1.5, std(q % 2 ? 0xf6f3ea : 0xc2452f, .9), -1.68 + q * .56, F + 2.05, d / 2 + .72); a.rotation.x = .28; } box(b, 3.9, .55, .1, band, 0, F + 2.45, d / 2 + .06); box(b, 3.0, .12, .12, ochre, 0, F + 2.45, d / 2 + .1); win(w / 2 + .02, 0, 1, 1); }
        else if (o.kind === 'class') { for (let q = 0; q < 4; q++) win(-3.9 + q * 1.75 + (q > 1 ? 1.4 : 0), d / 2 + .02, 1.15); door(-.55); box(b, w, .1, 1.7, std(0xb9694c, .9), 0, F + 2.4, d / 2 + .9); box(b, w, .12, 1.7, base, 0, .1, d / 2 + .9); for (let q = 0; q < 6; q++) cyl(b, .08, .09, 2.3, trim, -w / 2 + .2 + q * (w - .4) / 5, F + 1.18, d / 2 + 1.6, 10); cyl(b, .04, .05, 5.6, M.steel, w / 2 + 1.5, 2.8, d / 2 + 1.5, 8); }
        else { door(0); win(w / 2 + .02, 0, .8, 1); for (const s of [-1, 1]) for (const q of [-1, 1]) box(b, .16, 3.6, .16, trim, 3.6 + s * .75, 1.8, q * .75); box(b, 1.9, .16, 1.9, trim, 3.6, 3.65, 0); it.tank = cyl(b, .85, .85, 1.35, std(0x2b6f9e, .45), 3.6, 4.4, 0, 32); cyl(b, .15, .85, .3, std(0x245f88, .45), 3.6, 5.2, 0, 32); cyl(b, .05, .05, 3.6, M.steel, 2.55, 1.9, .3, 8); }
        it.top = V(o.x, roof + 1.1 - .64, o.z); it.line = V(o.x, roof + .6 - .64, o.z);
        // every building has its own pole-to-roof line
        const mid = it.line.clone().lerp(hub, .5).add(V(0, -.9, 0)); it.wire = new T.Group(); g.add(it.wire); it.c = tube(it.wire, 'v' + i, COL.ac, new T.QuadraticBezierCurve3(it.line, mid, hub), it.line.distanceTo(hub) * .42, .05);
      } else { it.top = V(.6, 5.4, .2); it.c = null; }
    });
    // the whole village sinks out of sight when the camera goes back to one home
    const LOW = 26; let pop = 0, on = false, sink = 1, want = 1;
    const api = { on: false, B, hub,
      get up() { return 1 - sink; },
      set(v, now) { api.on = on = v; want = v ? 0 : 1; if (now) { sink = want; g.position.y = -LOW * sink; if (!v) { g.visible = false; if (api.gone) api.gone(); } } if (!v) cables.gridAir.u.uCol.value.setHex(COL.grid); if (v) { g.visible = true; if (now) pop = 9; else if (sink > .98) pop = 0; place(); } else for (let i = 1; i < 6; i++) cables['v' + i].target = 0; },
      // s = the moment, flows[i] > 0 gives to the line, < 0 takes from it
      show(s, dark) { const f = api.flows; B.forEach((b, i) => { const w = f ? f.use[i] : 0; b.lit.emissiveIntensity = w > 1 ? (.15 + 1.5 * dark) * clamp(w / 130, .35, 1.2) : 0; if (f && b.c) { flow('v' + i, Math.abs(f.net[i]) > 3 ? f.net[i] : 0); b.c.u.uCol.value.setHex(f.grid[i] > 2 ? COL.grid : COL.solar); } if (b.bat) { b.bat.scale.y = clamp(f ? f.soc[i] / 100 : .5, .05, 1); } }); if (f) { flow('gridAir', Math.abs(f.net[0]) > 3 ? -f.net[0] : 0); cables.gridAir.u.uCol.value.setHex(f.grid[0] > 2 ? COL.grid : COL.solar); } },
      step(dt) { if (!g.visible) return false; let moved = false; if (sink !== want) { sink = clamp(sink + (want ? dt / 1.9 : -dt / 1.5), 0, 1); g.position.y = -LOW * (want ? sink * sink : Math.pow(sink, 3)); moved = true; if (sink === 1 && want) { g.visible = false; if (api.gone) api.gone(); return true; } } if (pop > 2.6 || !on) return moved; pop += dt; place(); return true; } };
    // buildings rise one after another as the camera pulls back
    function place() { B.forEach((b, i) => { if (!i) return; const e = clamp((pop - .5 - i * .22) / .8, 0, 1), q = 1 + 2.2 * Math.pow(e - 1, 3) + 1.2 * Math.pow(e - 1, 2); b.g.scale.set(Math.max(.001, .6 + .4 * q) * (e > 0 ? 1 : .001), Math.max(.001, q), Math.max(.001, .6 + .4 * q)); b.wire.visible = e >= 1; }); }
    return api;
  }
  window.Village3D = { build, PLOTS };
})();
