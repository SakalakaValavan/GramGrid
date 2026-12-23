/* The 3D model: a cutaway house in Sulur with the real chain of parts (panels, converter, battery, inverter, home, grid).
   It draws whatever it is told by app.js through Stage.show(); it computes no electrical values itself. */
(function () {
  'use strict';
  const T = window.THREE;
  const COL = { solar: 0xffb01f, bat: 0x25c98a, ac: 0x4f8dff, grid: 0xff5147 };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const Stage = { ok: false, labels: [], bench: null, onframe: null, still: false, COL };
  let renderer, scene, benchScene, camera, host, dome, sunLight, hemi, fill, ballast = {}, clock = 0, last = 0, dirty = true;
  const V = (x, y, z) => new T.Vector3(x, y, z), rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  // ---------------------------------------------------------------- helpers
  const std = (color, roughness = .85, metalness = 0, extra) => new T.MeshStandardMaterial(Object.assign({ color, roughness, metalness }, extra));
  function add(parent, geo, mat, x = 0, y = 0, z = 0, cast = true) {
    const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m;
  }
  const box = (p, w, h, d, mat, x, y, z, r) => add(p, r && Math.max(w, h, d) / r < 60 ? new T.RoundedBoxGeometry(w, h, d, 3, r) : new T.BoxGeometry(w, h, d), mat, x, y, z);
  const cyl = (p, r1, r2, h, mat, x, y, z, n = 24) => add(p, new T.CylinderGeometry(r1, r2, h, n), mat, x, y, z);
  function tex(w, h, draw, rep) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
    if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
    t.userData = { c, g: c.getContext('2d') }; return t;
  }
  function speckle(g, w, h, n, cols, a, s) { for (let i = 0; i < n; i++) { g.globalAlpha = a * rnd(); g.fillStyle = cols[i % cols.length]; const r = s * (.3 + rnd()); g.fillRect(rnd() * w, rnd() * h, r, r); } g.globalAlpha = 1; }

  // cable with light pulses that travel along it; speed and brightness follow the simulated power
  const cables = {};
  function cable(parent, name, color, pts, r = .032, tension = .06) {
    // rounded corners: short curves at each bend
    const path = new T.CurvePath();
    let a = pts[0];
    for (let i = 1; i < pts.length; i++) {
      const b = pts[i], c = pts[i + 1];
      if (!c) { path.add(new T.LineCurve3(a, b)); break; }
      const k = Math.min(tension + .04, a.distanceTo(b) / 2, b.distanceTo(c) / 2);
      const p1 = b.clone().add(a.clone().sub(b).setLength(k)), p2 = b.clone().add(c.clone().sub(b).setLength(k));
      path.add(new T.LineCurve3(a, p1)); path.add(new T.QuadraticBezierCurve3(p1, b, p2)); a = p2;
    }
    return tube(parent, name, color, path, path.getLength(), r);
  }
  function tube(parent, name, color, path, len, r) {
    const u = { uPhase: { value: 0 }, uOn: { value: 0 }, uLen: { value: len }, uCol: { value: new T.Color(color) } };
    const mat = std(0x23302d, .5, .1); mat.defines = { USE_UV: '' };
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, u);
      s.fragmentShader = 'uniform float uPhase,uOn,uLen;uniform vec3 uCol;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         float q=fract(vUv.x*uLen*1.5-uPhase); float pl=smoothstep(0.,.55,q)*smoothstep(1.,.8,q);
         diffuseColor.rgb=mix(diffuseColor.rgb,uCol*.55,uOn); totalEmissiveRadiance+=uCol*uOn*(.25+2.2*pl);`);
    };
    const halo = new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: 'varying vec2 vU;varying float vF;void main(){vU=uv;vec4 m=modelViewMatrix*vec4(position,1.);vF=abs(dot(normalize(normalMatrix*normal),normalize(-m.xyz)));gl_Position=projectionMatrix*m;}',
      fragmentShader: 'varying vec2 vU;varying float vF;uniform float uPhase,uOn,uLen;uniform vec3 uCol;void main(){float q=fract(vU.x*uLen*1.5-uPhase);float pl=smoothstep(0.,.55,q)*smoothstep(1.,.8,q);gl_FragColor=vec4(uCol*uOn*pl*pow(vF,2.)*.55,1.);}' });
    const seg = Math.max(24, Math.round(len * 14));
    const m = add(parent, new T.TubeGeometry(path, seg, r, 10), mat); m.receiveShadow = false;
    const h = new T.Mesh(new T.TubeGeometry(path, seg, r * 2.6, 10), halo); parent.add(h);
    cables[name] = { u, speed: 0, target: 0 }; return cables[name];
  }
  // watts -> look. dir -1 reverses
  function flow(name, w, dir = 1) { const c = cables[name]; if (!c) return; const a = Math.abs(w) > 2 ? 1 : 0; c.target = a; c.speed = a * dir * Math.sign(w || 1) * (.5 + Math.min(1.9, Math.abs(w) / 420)); }

  // small screen on a device, redrawn only when its text changes
  function screen(parent, w, h, x, y, z, ink) {
    const t = tex(256, 128, () => {}), m = add(parent, new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: t, toneMapped: false }), x, y, z, false);
    let was = null;
    m.userData.set = (big, small) => {
      if (was === big + small) return; was = big + small; const g = t.userData.g;
      g.fillStyle = '#071f1b'; g.fillRect(0, 0, 256, 128); g.fillStyle = ink; g.textAlign = 'center';
      g.font = '700 62px "Anek Latin",sans-serif'; g.fillText(big, 128, 70); g.globalAlpha = .75; g.font = '500 27px "Anek Latin",sans-serif'; g.fillText(small, 128, 108); g.globalAlpha = 1; t.needsUpdate = true;
    };
    m.userData.set('–', ''); return m.userData;
  }

  // ---------------------------------------------------------------- sky
  const SKY = [ // sun elevation, top, horizon, floor, light colour, light, ambient
    [-14, 0x03130f, 0x0c302b, 0x0a2a25, 0x6f9bb8, .22, .34],
    [-5, 0x062b28, 0x3a7464, 0x123c35, 0x8fb0b8, .25, .5],
    [0, 0x0f4a48, 0xe3a866, 0x24493f, 0xff9a4a, .9, .75],
    [9, 0x3c938f, 0xf7dca6, 0x9fb79b, 0xffc88a, 2.5, .95],
    [28, 0x4fa9b8, 0xdceee6, 0xbcd6cb, 0xffeccd, 3.5, 1.1],
    [60, 0x4aa6bd, 0xd9efea, 0xc4ddd4, 0xfff6e6, 3.9, 1.15]];
  const SK = SKY.map(r => r.map((v, i) => i >= 1 && i <= 4 ? new T.Color(v) : v));
  function skyAt(el) {
    let i = 1; while (i < SK.length - 1 && el > SK[i][0]) i++;
    const a = SK[i - 1], b = SK[i], t = clamp((el - a[0]) / (b[0] - a[0]), 0, 1), s = t * t * (3 - 2 * t);
    return a.map((v, k) => k >= 1 && k <= 4 ? v.clone().lerp(b[k], s) : lerp(v, b[k], s));
  }
  function buildDome(sc) {
    const u = { top: { value: new T.Color() }, hor: { value: new T.Color() }, flo: { value: new T.Color() }, sd: { value: V(0, 1, 0) }, glow: { value: 0 }, cloud: { value: 0 }, night: { value: 0 }, time: { value: 0 }, gc: { value: new T.Color(0xffb45e) } };
    const m = new T.Mesh(new T.SphereGeometry(90, 48, 32), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: u,
      vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 d;uniform vec3 top,hor,flo,sd,gc;uniform float glow,cloud,night,time;
        float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+7.;a*=.5;}return s;}
        void main(){vec3 v=normalize(d);float y=v.y;
          vec3 c=y>0.?mix(hor,top,pow(clamp((y-.015)/mix(.24,.075,glow),0.,1.),mix(.8,1.,glow))):mix(hor,flo,smoothstep(.015,-.17,y));
          float s=max(dot(v,sd),0.);c=mix(c,gc,glow*(pow(s,5.)*.45+pow(s,40.)*.4)*smoothstep(-.12,.05,y));
          if(y>0.){vec2 p=v.xz/(y+.22);float k=fb(p*1.25+vec2(time*.006,0.));float e=smoothstep(.72-.42*cloud,.95-.3*cloud,k)*smoothstep(0.,.16,y);
            c=mix(c,mix(hor,vec3(1.),.45*(1.-night)),e*(.62-.4*night)*step(.02,cloud));
            vec2 gp=v.xy*230.+v.z*91.,g=floor(gp);float st=step(.985,h(g))*smoothstep(.42,.12,length(fract(gp)-.5))*night*smoothstep(.05,.3,y)*(1.-cloud);c+=st*.8*h(g+3.);}
          c+=(h(gl_FragCoord.xy)-.5)/200.;gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
        }` }));
    m.renderOrder = -10; sc.add(m); u.mesh = m; return u;
  }

  // ---------------------------------------------------------------- plants
  function leafGeo(tris, cols) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(tris, 3)); g.setAttribute('color', new T.Float32BufferAttribute(cols, 3)); g.computeVertexNormals(); return g; }
  const leafMat = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: .62 });
  function palm(p, x, z, H, lean, seed) {
    const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = seed; p.add(g);
    const parts = []; let px = 0; const n = 22;
    for (let i = 0; i < n; i++) { const t = i / n, r = lerp(.17, .095, Math.pow(t, .6)) + (i === 0 ? .05 : 0), h = H / n; const c = new T.CylinderGeometry(r * .93, r * 1.05, h * 1.02, 12); px = lean * t * t; c.rotateZ(-Math.atan(2 * lean * t / H)); c.translate(px, h * (i + .5), 0); parts.push(c); }
    add(g, T.mergeGeometries(parts), std(0x8d7d68, .95));
    const crown = new T.Group(); crown.position.set(lean, H, 0); g.add(crown);
    const P = [], Cc = [], c1 = new T.Color(0x35603a), c2 = new T.Color(0x82974e), c3 = new T.Color(0x9a8a44);
    const F = 21;
    for (let f = 0; f < F; f++) {
      const az = f * 2.399, tier = f / F, up = lerp(1.15, -.35, tier), len = lerp(1.7, 2.25, rnd());
      const dir = V(Math.cos(az), 0, Math.sin(az)), side = V(-dir.z, 0, dir.x);
      const at = s => dir.clone().multiplyScalar(len * s * (1 - .12 * s)).add(V(0, up * s * 1.1 - 1.35 * s * s * lerp(.8, 1.15, tier), 0));
      const base = c1.clone().lerp(c2, rnd() * .6).lerp(c3, tier > .85 ? .6 : 0);
      const tri = (a, b, c, k = 1) => { P.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); for (let q = 0; q < 3; q++) Cc.push(base.r * k, base.g * k, base.b * k); };
      const M = 26;
      for (let i = 0; i < M; i++) { const a = at(i / M), b = at((i + 1) / M), w = side.clone().multiplyScalar(.022 * (1 - i / M) + .006); tri(a.clone().add(w), b.clone().add(w), a.clone().sub(w), .8); tri(b.clone().add(w), b.clone().sub(w), a.clone().sub(w), .8); }
      for (let i = 3; i < M; i++) for (const sg of [-1, 1]) {
        const s = i / M, a = at(s), tan = at(Math.min(1, s + .03)).sub(at(s - .03)).normalize(), L = .62 * Math.sin(Math.PI * (.16 + .8 * s)) + .06;
        const d = side.clone().multiplyScalar(sg * .85).add(tan.clone().multiplyScalar(.6)).add(V(0, -.28 - .25 * rnd(), 0)).normalize(), w = tan.clone().multiplyScalar(.024);
        const mid = a.clone().add(d.clone().multiplyScalar(L * .55)), tip = a.clone().add(d.clone().multiplyScalar(L)).add(V(0, -.11 * L - .04, 0)), k = .8 + .4 * rnd();
        tri(a.clone().sub(w), a.clone().add(w), mid.clone().add(w), k); tri(a.clone().sub(w), mid.clone().add(w), mid.clone().sub(w), k); tri(mid.clone().sub(w), mid.clone().add(w), tip, k * 1.08);
      }
    }
    const lm = add(crown, leafGeo(P, Cc), leafMat);
    const nut = std(0x7c8a32, .6); for (let i = 0; i < 7; i++) { const a = i * .9; const s = add(crown, new T.SphereGeometry(.1, 12, 10), nut, Math.cos(a) * .17, -.14 - (i % 2) * .1, Math.sin(a) * .17); s.scale.y = 1.2; }
    return crown;
  }
  function banana(p, x, z, s, seed) {
    const g = new T.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); g.rotation.y = seed; p.add(g);
    cyl(g, .06, .1, 1.1, std(0x8fa35a, .7), 0, .55, 0, 12);
    const P = [], Cc = [], a1 = new T.Color(0x4f9a3a), a2 = new T.Color(0x9cc24f);
    for (let f = 0; f < 8; f++) {
      const az = f * 2.2, L = 1.25 + rnd() * .35, up = 1.1 + rnd() * .5 - f * .06, dir = V(Math.cos(az), 0, Math.sin(az)), sd = V(-dir.z, 0, dir.x), c = a1.clone().lerp(a2, rnd());
      const at = s => dir.clone().multiplyScalar(L * s * .85).add(V(0, 1.05 + up * s - 1.35 * s * s, 0)), N = 9;
      for (let i = 0; i < N; i++) for (const sg of [-1, 1]) {
        const w = t => .2 * Math.pow(Math.sin(Math.PI * Math.pow(clamp(t, 0, 1), .75)), .7) + .012, s0 = i / N, s1 = (i + 1) / N, A = at(s0), B = at(s1);
        const Ao = A.clone().add(sd.clone().multiplyScalar(sg * w(s0))).add(V(0, .06, 0)), Bo = B.clone().add(sd.clone().multiplyScalar(sg * w(s1))).add(V(0, .06, 0)), k = .85 + (i % 2) * .1;
        for (const v of [A, B, Bo, A, Bo, Ao]) { P.push(v.x, v.y, v.z); const e = v === A || v === B ? 1.15 : k; Cc.push(c.r * e, c.g * e, c.b * e); }
      }
    }
    add(g, leafGeo(P, Cc), leafMat);
  }
  function shrub(p, x, z, r, cols, flower) {
    const P = [], Cc = [];
    for (let i = 0; i < 230; i++) {
      const a = rnd() * 6.283, b = Math.acos(rnd()), q = r * (.55 + .45 * rnd()), c0 = V(Math.sin(b) * Math.cos(a) * q, Math.cos(b) * q * .95 + .03, Math.sin(b) * Math.sin(a) * q);
      const n = c0.clone().normalize(), t = V(rnd() - .5, rnd() - .2, rnd() - .5).cross(n).normalize(), u = n.clone().cross(t), L = r * .3, W = r * .1, isF = flower && rnd() < .13, c = new T.Color(isF ? flower : cols[i % cols.length]), k = .75 + .5 * rnd();
      const tip = c0.clone().add(u.multiplyScalar(isF ? L * .5 : L)).add(n.clone().multiplyScalar(L * .4)), l = c0.clone().add(t.clone().multiplyScalar(isF ? W * 1.8 : W)), o = c0.clone().sub(t.clone().multiplyScalar(isF ? W * 1.8 : W));
      for (const v of [l, o, tip]) { P.push(v.x, v.y, v.z); Cc.push(c.r * k, c.g * k, c.b * k); }
    }
    add(p, leafGeo(P, Cc), leafMat, x, 0, z);
  }

  // ---------------------------------------------------------------- the house and its equipment
  const M = {}, live = {}, anchors = {};
  function buildWorld() {
    const w = new T.Group(); scene.add(w);
    // plinth: layered soil, like a cut-out of the real plot
    const shape = (x, z, r) => { const s = new T.Shape(); s.moveTo(-x + r, -z); s.lineTo(x - r, -z); s.quadraticCurveTo(x, -z, x, -z + r); s.lineTo(x, z - r); s.quadraticCurveTo(x, z, x - r, z); s.lineTo(-x + r, z); s.quadraticCurveTo(-x, z, -x, z - r); s.lineTo(-x, -z + r); s.quadraticCurveTo(-x, -z, -x + r, -z); return s; };
    const slab = (h, y, mat, x = 8, z = 5.7) => { const g = new T.ExtrudeGeometry(shape(x, z, .5), { depth: h, bevelEnabled: false, curveSegments: 10 }); g.rotateX(-Math.PI / 2); return add(w, g, mat, 0, y, 0); };
    const soil = (a, cols, n) => std(0xffffff, 1, 0, { map: tex(512, 128, (g, W, H) => { g.fillStyle = a; g.fillRect(0, 0, W, H); speckle(g, W, H, n, cols, .55, 7); }, [.3, 1.6]) });
    slab(.5, -.62, soil('#5f3b2d', ['#46291e', '#7a503d', '#9a7a66'], 1500)); slab(.12, -.12, soil('#8d5a44', ['#ab7860', '#6d4334'], 900));
    const top = new T.ShapeGeometry(shape(8, 5.7, .5), 10); top.rotateX(-Math.PI / 2);
    { const p = top.attributes.position, uv = top.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + 8) / 16, 1 - (p.getZ(i) + 5.7) / 11.4); }
    const yard = tex(2048, 1459, (g, W, H) => {
      const X = x => (x + 8) / 16 * W, Z = z => (z + 5.7) / 11.4 * H, S = W / 16;
      g.fillStyle = '#a87a60'; g.fillRect(0, 0, W, H); speckle(g, W, H, 26000, ['#c0967c', '#8c5f49', '#b88a6e', '#7f5441'], .5, 5);
      const grass = (x, z, a, b) => { for (let i = 0; i < 2600; i++) { const t = rnd() * 6.283, r = Math.sqrt(rnd()); g.globalAlpha = .5 * (1.15 - r); g.fillStyle = ['#6f8f3d', '#5b7c33', '#8ba64c'][i % 3]; g.fillRect(X(x + Math.cos(t) * r * a), Z(z + Math.sin(t) * r * b), 9, 9); } g.globalAlpha = 1; };
      grass(-6.4, 3.6, 1.9, 2.3); grass(6.5, 3.4, 1.8, 2.4); grass(-6.6, -3.6, 1.7, 2.2); grass(6.4, -3.8, 1.9, 2.0); grass(0, -4.7, 5, 1);
      // stone path to the front step
      for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { g.fillStyle = ['#cfc5b2', '#c5baa5', '#d8cfbe'][(i * 2 + j) % 3]; g.fillRect(X(-1.17 + j * .8), Z(3.32 + i * .47), .76 * S, .43 * S); }
      // kolam, drawn in rice flour at the front step
      const cx = X(0), cz = Z(4.2); g.strokeStyle = 'rgba(255,255,255,.96)'; g.lineWidth = 3; g.lineJoin = 'round';
      for (const [a, b, k, r] of [[.5, .17, 8, 0], [.5, .17, 8, Math.PI / 8], [.27, .1, 8, 0], [.86, .06, 16, 0]]) { g.beginPath(); for (let i = 0; i <= 400; i++) { const t = i / 400 * 6.2832, q = (a + b * Math.cos(k * (t + r))) * S; g.lineTo(cx + Math.cos(t) * q, cz + Math.sin(t) * q * .98); } g.stroke(); }
      g.fillStyle = '#fff'; for (let k = 0; k < 16; k++) for (const q of [.38, .73]) { const t = k * Math.PI / 8 + (q > .5 ? Math.PI / 16 : 0); g.beginPath(); g.arc(cx + Math.cos(t) * q * S, cz + Math.sin(t) * q * S, 5, 0, 7); g.fill(); }
    });
    add(w, top, std(0xffffff, .98, 0, { map: yard }), 0, .003, 0).castShadow = false;
    // soft shadow of the whole plot on the studio floor
    const sh = new T.Mesh(new T.PlaneGeometry(40, 32), new T.MeshBasicMaterial({ transparent: true, depthWrite: false, map: tex(256, 256, (g) => { const r = g.createRadialGradient(128, 128, 30, 128, 128, 128); r.addColorStop(0, 'rgba(2,22,18,.62)'); r.addColorStop(.5, 'rgba(2,22,18,.33)'); r.addColorStop(1, 'rgba(2,22,18,0)'); g.fillStyle = r; g.fillRect(0, 0, 256, 256); }) }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = -.64; sh.scale.set(.62, .56, 1); w.add(sh);

    // materials
    const plaster = std(0xf3efe4, .92), band = std(0x2c8077, .85), cut = std(0x9c4a38, .9), wood = std(0x7a4a2b, .6), steel = std(0xb9c2c2, .35, .8), dark = std(0x1c2a28, .45, .3), white = std(0xf4f6f3, .4), ochre = std(0xe0a33a, .8);
    const oxide = std(0xa03a2c, .28, 0), tile = std(0xffffff, .9, 0, { map: tex(512, 512, (g, W, H) => { g.fillStyle = '#b9694c'; g.fillRect(0, 0, W, H); speckle(g, W, H, 5000, ['#cf8262', '#9c4f37'], .4, 5); g.strokeStyle = 'rgba(236,214,196,.65)'; g.lineWidth = 3; for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, H); g.moveTo(0, i * 64); g.lineTo(W, i * 64); g.stroke(); } }, [4, 2.5]) });
    const zi = -.55, X = 4.2, Z = 2.6, F = .32, H = 2.9, t = .2, R = F + H;            // half sizes, floor height, wall height, thickness, roof underside
    box(w, X * 2 + .5, F, Z * 2 + .3, std(0xcabfa9, .95), 0, F / 2, .05);
    const fl = box(w, X * 2 - .02, .02, Z * 2 - .02, oxide, 0, F + .01, 0); fl.castShadow = false;
    box(w, 2.3, .16, .4, std(0xd6ccb7, .95), 0, .08, 3.0); 
    // back wall and side walls (right one has a window), partition
    const inA = std(0xe8ede4, .95), inB = std(0x7fc0b0, .95);
    box(w, X * 2, H, t, plaster, 0, F + H / 2, -Z + t / 2);
    box(w, X - .1, H, .1, inA, -X / 2, F + H / 2, zi - .05); box(w, X - .1, H, .1, inB, X / 2 + .02, F + H / 2, zi - .05);
    box(w, t, H, Z * 2, plaster, -X + t / 2, F + H / 2, 0);
    const wx = X - t / 2; box(w, t, .95, Z * 2, plaster, wx, F + .475, 0); box(w, t, .65, Z * 2, plaster, wx, F + H - .325, 0); box(w, t, 1.3, 2.9, plaster, wx, F + 1.6, -1.15); box(w, t, 1.3, .7, plaster, wx, F + 1.6, 2.25);
    for (let i = 0; i < 8; i++) cyl(w, .014, .014, 1.3, dark, wx + .02, F + 1.6, .37 + i * .21, 6);
    for (const y of [.95, 2.25]) box(w, .26, .07, 1.72, wood, wx, F + y, 1.1); for (const z of [.3, 1.9]) box(w, .26, 1.3, .07, wood, wx, F + 1.6, z);
    box(w, .55, .06, 2.1, plaster, X + .22, F + 2.42, 1.1);
    for (const s of [-1, 1]) { box(w, .015, .85, Z * 2, band, s * (X + .005), F + .425, 0); box(w, .018, .05, Z * 2, ochre, s * (X + .006), F + .88, 0); }
    box(w, .12, H, 1.25, plaster, 0, F + H / 2, zi + .625);
    // roof slab, parapet, terrace tiles
    box(w, X * 2 + .5, .16, Z * 2 + .5, plaster, 0, R + .08, 0);
    const ter = box(w, X * 2 - .1, .03, Z * 2 - .1, tile, 0, R + .175, 0); ter.castShadow = false;
    const pt = .13, ph = .42, py = R + .16 + ph / 2;
    box(w, X * 2 + .1, ph, pt, plaster, 0, py, -Z); box(w, X * 2 + .1, ph * .62, pt, plaster, 0, py - ph * .19, Z); for (const s of [-1, 1]) box(w, pt, ph, Z * 2, plaster, s * X, py, 0);
    box(w, X * 2 + .16, .04, pt + .06, ochre, 0, R + .16 + ph * .62, Z); box(w, X * 2 + .16, .04, pt + .06, ochre, 0, R + .18 + ph, -Z); for (const s of [-1, 1]) box(w, pt + .06, .04, Z * 2 + .1, ochre, s * X, R + .18 + ph, 0);
    // section faces: where the front wall was cut away
    for (const [x, ww] of [[-X + t / 2, t], [X - t / 2, t], [0, .12]]) box(w, ww + .004, H, .02, cut, x, F + H / 2, (x ? Z : .7) + .005).castShadow = false;
    box(w, X * 2 + .504, .164, .02, cut, 0, R + .08, Z + .25).castShadow = false;

    // ---- roof: panels on a rack, water tank
    M.rack = new T.Group(); M.rack.position.set(-.75, R + .2, .05); w.add(M.rack);
    M.cellTex = tex(512, 1024, (g, W, H2) => {
      g.fillStyle = '#c9d2d6'; g.fillRect(0, 0, W, H2); const m = 12, cw = (W - m * 2) / 6, ch = (H2 - m * 2) / 12;
      for (let i = 0; i < 6; i++) for (let j = 0; j < 12; j++) { const x = m + i * cw + 2, y = m + j * ch + 2; const gr = g.createLinearGradient(x, y, x + cw, y + ch); gr.addColorStop(0, '#14305e'); gr.addColorStop(1, '#0a1c3d'); g.fillStyle = gr; g.fillRect(x, y, cw - 4, ch - 4); g.fillStyle = 'rgba(205,218,228,.55)'; for (const k of [.25, .5, .75]) g.fillRect(x + (cw - 4) * k - .8, y, 1.6, ch - 4); g.fillStyle = 'rgba(190,205,220,.10)'; for (let k = 1; k < 14; k++) g.fillRect(x, y + k * (ch - 4) / 14, cw - 4, 1); }
    });
    M.glass = new T.MeshPhysicalMaterial({ map: M.cellTex, roughness: .16, metalness: .15, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.3 });
    M.frame = std(0xc7cfd1, .3, .85); M.steel = steel; M.white = white; M.dark = dark;
    const tank = cyl(w, .52, .55, .95, std(0x151b1b, .5), 3.1, R + .95, -1.5, 40); for (let i = 0; i < 5; i++) add(w, new T.TorusGeometry(.545, .022, 8, 40), std(0x151b1b, .5), 3.1, R + .6 + i * .17, -1.5).rotation.x = Math.PI / 2;
    cyl(w, .2, .5, .16, std(0x151b1b, .5), 3.1, R + 1.5, -1.5, 40); for (const [a, b] of [[-.35, -.35], [.35, -.35], [-.35, .35], [.35, .35]]) box(w, .09, .34, .09, plaster, 3.1 + a, R + .33, -1.5 + b); box(w, 1.05, .05, 1.05, plaster, 3.1, R + .49, -1.5); tank.castShadow = true;

    // ---- equipment room, left to right: converter, battery, inverter, switchboard
    const bz = zi + .005;
    const eq = new T.Group(); w.add(eq);
    box(eq, .74, .95, .2, dark, -3.45, 1.98, bz + .1, .035); for (let i = 0; i < 11; i++) box(eq, .016, .82, .09, std(0x31423f, .4, .5), -3.72 + i * .054, 1.98, bz + .235); 
    box(eq, .56, .44, .13, std(0x0f5a4c, .45, .1), -3.45, 2.12, bz + .27, .03); live.conv = screen(eq, .46, .23, -3.45, 2.17, bz + .338, '#ffd27a');
    for (let i = 0; i < 3; i++) add(eq, new T.SphereGeometry(.014, 10, 8), new T.MeshBasicMaterial({ color: [0xffb01f, 0x25c98a, 0x4f8dff][i], toneMapped: false }), -3.52 + i * .07, 1.97, bz + .34, false);
    // DC bus: two copper bars behind a clear cover
    const copper = std(0xc9773f, .28, .9); for (const y of [1.36, 1.29]) box(eq, 2.62, .035, .035, copper, -2.32, y, bz + .09); box(eq, 2.75, .2, .015, new T.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: .16, roughness: .05 }), -2.32, 1.325, bz + .16).castShadow = false;
    for (let i = 0; i < 4; i++) box(eq, .08, .2, .07, white, -3.55 + i * .82, 1.325, bz + .045, .01);
    // battery cabinet with a glass door; 16 cells whose fill follows the charge level
    M.batt = new T.Group(); M.batt.position.set(-2.32, F, bz + .33); eq.add(M.batt);
    box(M.batt, 1.2, .07, .56, dark, 0, .06, 0); box(M.batt, 1.2, .05, .56, white, 0, .86, 0, .02); for (const s of [-1, 1]) box(M.batt, .05, .78, .56, white, s * .575, .47, 0); box(M.batt, 1.12, .78, .03, white, 0, .47, -.26);
    M.cellFill = new T.MeshStandardMaterial({ color: 0x1fb97e, emissive: 0x17a56e, emissiveIntensity: .75, roughness: .4 }); M.fills = [];
    for (let j = 0; j < 2; j++) for (let i = 0; i < 8; i++) { const x = -.476 + i * .136, y = .1 + j * .365; box(M.batt, .122, .33, .34, std(0x24403b, .6), x, y + .17, -.03); const f = box(M.batt, .096, .28, .02, M.cellFill, x, y + .165, .146); f.castShadow = false; f.userData.y = y + .025; M.fills.push(f); box(M.batt, .04, .015, .04, copper, x, y + .342, .04); }
    box(M.batt, 1.12, .76, .012, new T.MeshPhysicalMaterial({ color: 0xdff5ee, transparent: true, opacity: .13, roughness: .03, clearcoat: 1 }), 0, .47, .27).castShadow = false;
    live.bat = screen(eq, .4, .2, -2.32, 1.045 + F - .27, bz + .625, '#8ff0c6'); box(eq, .46, .24, .05, dark, -2.32, 1.045 + F - .27, bz + .595, .015);
    // inverter
    box(eq, .78, .78, .26, white, -1.12, 2.02, bz + .13, .05); box(eq, .78, .1, .262, std(0x3a6fd8, .5), -1.12, 1.72, bz + .131); live.inv = screen(eq, .48, .24, -1.12, 2.16, bz + .266, '#a9c8ff');
    { const pts = []; for (let i = 0; i <= 40; i++) pts.push(V(-1.34 + i * .011, 1.9 + Math.sin(i / 40 * 12.566) * .05, bz + .268)); add(eq, new T.TubeGeometry(new T.CatmullRomCurve3(pts), 80, .008, 6), std(0x3a6fd8, .5), 0, 0, 0, false); }
    // switchboard with the transfer switch
    box(eq, .4, .58, .13, std(0xdde2de, .5), -.4, 2.02, bz + .065, .02); for (let i = 0; i < 4; i++) box(eq, .055, .12, .04, dark, -.52 + i * .08, 2.1, bz + .145); M.ats = box(eq, .05, .13, .05, std(0xd6453d, .5), -.4, 1.88, bz + .15);

    // ---- living room
    const lz = bz; 
    M.fan = new T.Group(); M.fan.position.set(2.1, R - .34, .9); w.add(M.fan); cyl(w, .018, .018, .3, steel, 2.1, R - .15, .9, 8); cyl(M.fan, .1, .12, .1, white, 0, 0, 0); for (let i = 0; i < 3; i++) { const b = box(M.fan, .72, .012, .13, std(0xe9e4d6, .5), Math.cos(i * 2.094) * .47, -.01, Math.sin(i * 2.094) * .47); b.rotation.y = -i * 2.094; b.castShadow = false; }
    M.tube = box(w, 1.15, .05, .05, new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0d2, emissiveIntensity: 0 }), 1.45, 2.78, lz + .06); box(w, 1.25, .035, .035, white, 1.45, 2.82, lz + .03);
    M.tube2 = box(w, .9, .05, .05, M.tube.material, -1.9, 2.86, lz + .06);
    M.tv = add(w, new T.PlaneGeometry(1.12, .64), new T.MeshStandardMaterial({ color: 0x0b1413, roughness: .25, emissive: 0x9fd6ff, emissiveIntensity: 0, emissiveMap: tex(256, 144, (g) => { const k = g.createLinearGradient(0, 0, 0, 144); k.addColorStop(0, '#6fb7d6'); k.addColorStop(.55, '#f1cf8a'); k.addColorStop(.56, '#4d7a45'); k.addColorStop(1, '#234a2a'); g.fillStyle = k; g.fillRect(0, 0, 256, 144); g.fillStyle = '#fff4d0'; g.beginPath(); g.arc(178, 62, 15, 0, 7); g.fill(); }) }), 1.45, 1.92, lz + .055, false); box(w, 1.2, .72, .05, dark, 1.45, 1.92, lz + .025, .015);
    box(w, 1.5, .42, .38, wood, 1.45, F + .23, lz + .2, .02); for (const s of [-1, 0, 1]) box(w, .46, .34, .01, std(0x8c5836, .55), 1.45 + s * .49, F + .24, lz + .395);
    box(w, .66, 1.55, .6, std(0xb8322b, .3, .1), 3.5, F + .8, lz + .32, .05); box(w, .665, .015, .605, dark, 3.5, F + 1.12, lz + .32); box(w, .03, .32, .03, steel, 3.23, F + .85, lz + .64); box(w, .03, .2, .03, steel, 3.23, F + 1.28, lz + .64);
    const cloth = std(0x2f6f8f, .95), cloth2 = std(0xe7a83c, .95); box(w, 1.75, .24, .72, wood, 2.0, F + .2, 1.6, .03); box(w, 1.7, .16, .68, cloth, 2.0, F + .38, 1.6, .05); box(w, .42, .15, .34, cloth2, 1.42, F + .5, 1.55, .06); 
    const rug = box(w, 2.3, .012, 1.2, std(0xffffff, 1, 0, { map: tex(256, 128, (g) => { g.fillStyle = '#e9dcc0'; g.fillRect(0, 0, 256, 128); ['#b8322b', '#2c8077', '#e0a33a', '#2c8077', '#b8322b'].forEach((c, i) => { g.fillStyle = c; g.fillRect(0, 12 + i * 23, 256, 9); }); }) }), 2, F + .03, .75); rug.castShadow = false;
    box(w, .5, .62, .02, std(0xd9b25a, .5), .62, 2.2, lz + .02); box(w, .4, .52, .025, std(0x8f2f28, .8), .62, 2.2, lz + .022);

    // ---- grid: pole, transformer, wires, meter
    const conc = std(0xa9aca3, .95), px = 6.55, pz = -3.4; cyl(w, .09, .15, 6.2, conc, px, 3.1, pz, 14); box(w, 1.5, .09, .1, steel, px, 5.75, pz); box(w, 1.1, .08, .09, steel, px, 5.2, pz);
    for (const x of [-.62, 0, .62]) { cyl(w, .03, .055, .17, std(0x6b2f22, .3), px + x, 5.9, pz, 12); }
    cyl(w, .25, .25, .62, std(0x6d7f7b, .5, .3), px + .36, 4.55, pz + .05, 28); for (let i = 0; i < 9; i++) box(w, .012, .5, .06, std(0x5c6d69, .5, .3), px + .36 + Math.cos(i * .7) * .27, 4.55, pz + .05 + Math.sin(i * .7) * .27).rotation.y = -i * .7;
    cyl(w, .02, .02, .5, steel, px - .3, 5.35, pz + .2, 6).rotation.x = 1.1; M.lamp = add(w, new T.SphereGeometry(.1, 14, 10), new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffd9a0, emissiveIntensity: 0 }), px - .3, 5.22, pz + .46);
    const wire = std(0x1b2624, .7); for (const x of [-.62, 0, .62]) { const a = V(px + x, 5.98, pz), b = V(px + x * .4 + 1.35, 5.75, pz + 2.2 + 6.8); add(w, new T.TubeGeometry(new T.QuadraticBezierCurve3(a, V(px + x + .1, 5.6, pz + 1), V(px + x + .2, 5.62, pz + 2.1)), 20, .01, 5), wire); }
    // service line to the house, then along the back wall to the switchboard
    cyl(w, .03, .03, 1.1, steel, 3.75, R + .65, -2.45, 8);
    tube(w, 'gridAir', COL.grid, new T.QuadraticBezierCurve3(V(px - .5, 5.2, pz), V(5.1, 4.2, -2.95), V(3.75, R + 1.15, -2.45)), 3.6, .022);
    cable(w, 'gridIn', COL.grid, [V(3.75, R + 1.15, -2.45), V(3.75, R + .22, -2.45), V(3.75, R + .22, lz + .06), V(3.75, 3.06, lz + .06), V(.02, 3.06, lz + .06), V(-.4, 3.06, lz + .06), V(-.4, 2.3, lz + .08)], .026);
    // solar and battery wiring
    cable(w, 'pv', COL.solar, [V(-2.2, R + .5, -.5), V(-3.45, R + .5, -.5), V(-3.45, R + .3, lz + .12), V(-3.45, 2.45, lz + .12)], .034);
    cable(w, 'conv', COL.solar, [V(-3.45, 1.52, lz + .12), V(-3.45, 1.36, lz + .13), V(-2.36, 1.36, lz + .13)], .028);
    cable(w, 'bat', COL.bat, [V(-2.32, 1.33, lz + .14), V(-2.32, 1.18, lz + .14), V(-1.62, 1.18, lz + .14), V(-1.62, .8, lz + .14), V(-1.76, .8, lz + .2)], .028);
    cable(w, 'dc', COL.ac, [V(-2.3, 1.29, lz + .13), V(-1.12, 1.29, lz + .13), V(-1.12, 1.64, lz + .13)], .028);
    cable(w, 'inv', COL.ac, [V(-.74, 2.02, lz + .13), V(-.58, 2.02, lz + .09)], .028);
    cable(w, 'home', COL.ac, [V(-.2, 2.02, lz + .08), V(.1, 2.02, lz + .08), V(.3, 2.02, lz + .08), V(.3, 2.95, lz + .08), V(2.1, 2.95, lz + .08), V(2.1, 3.13, lz + .1), V(2.1, 3.13, .9)], .024);
    cable(w, 'home2', COL.ac, [V(2.1, 2.95, lz + .08), V(3.5, 2.95, lz + .08), V(3.5, 1.9, lz + .1)], .024);

    // plants
    M.crowns = [palm(w, -6.7, -2.6, 5.3, .7, .4), palm(w, -5.8, -4.6, 4.3, -.5, 2), palm(w, 7.0, .9, 4.6, .5, 4.6)];
    banana(w, -5.5, -1.9, 1.05, .2); banana(w, -6.2, -1.2, .8, 2); banana(w, -5.1, -2.7, .8, 4);
    const gr = [0x3f7f3a, 0x5d9a44, 0x2f6a35], cr = [0x9d3b2c, 0xc98b2f, 0x4f7f3a];
    [[-4.9, 3.0, .42, gr, 0xffa21f], [-3.9, 3.35, .33, gr, 0xffa21f], [-3.1, 3.3, .28, gr, 0xff7a1f], [4.8, 3.0, .45, cr], [4.0, 3.35, .32, gr, 0xf25c84], [3.2, 3.3, .27, gr, 0xf25c84], [5.3, -1.2, .4, gr], [5.2, .6, .36, cr], [-6.9, 3.6, .5, gr], [6.9, 3.7, .5, gr, 0xf25c84], [7.1, 2.7, .36, cr], [-7.1, 2.4, .36, gr, 0xffa21f], [-5.6, 4.7, .34, cr], [5.8, 4.7, .34, gr, 0xffa21f]].forEach(a => shrub(w, ...a));
    { // grass tufts
      const P = [], Cc = [], c = new T.Color(); for (let i = 0; i < 5; i++) { const a = i * 1.3, d = V(Math.cos(a), 0, Math.sin(a)).multiplyScalar(.045), s = V(-d.z, 0, d.x).multiplyScalar(.16), h = .11 + .05 * (i % 3); for (const v of [s, s.clone().negate(), d.clone().add(V(0, h, 0))]) P.push(v.x, v.y, v.z); Cc.push(.35, .45, .2, .35, .45, .2, .75, .85, .4); }
      const im = new T.InstancedMesh(leafGeo(P, Cc), leafMat, 1500), m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(); let k = 0;
      for (const [x, z, a, b, n] of [[-6.4, 3.6, 1.5, 1.9, 420], [6.4, 3.4, 1.4, 2, 420], [-6.5, -3.4, 1.4, 2, 240], [6.3, -3.6, 1.6, 1.8, 240], [0, -4.7, 5, .8, 180]]) for (let i = 0; i < n; i++) { const t2 = rnd() * 6.283, r = Math.sqrt(rnd()); e.set(0, rnd() * 6, 0); q.setFromEuler(e); const s = .7 + rnd() * .9; m4.compose(V(x + Math.cos(t2) * r * a, 0, z + Math.sin(t2) * r * b), q, V(s, s, s)); im.setMatrixAt(k, m4); c.setHSL(.24 + rnd() * .05, .5, .5 + rnd() * .3); im.setColorAt(k++, c); }
      im.count = k; im.receiveShadow = true; w.add(im);
    }
    Object.assign(anchors, { panels: V(-.75, R + .75, .2), converter: V(-3.45, 2.5, bz + .3), battery: V(-2.32, 1.1, bz + .6), inverter: V(-1.12, 2.45, bz + .26), home: V(2.1, 2.55, .8), grid: V(px - .2, 5.0, pz), bus: V(-2.9, 1.42, bz + .15) });

    // the sun travels on a brass arc: its true path for the day, brought close enough to see
    M.dyson = Dyson.build({ T, V, std, tex }); M.sun = M.dyson.group; M.heaven = new T.Group(); scene.add(M.heaven); M.heaven.add(M.sun);
    const brass = std(0xd0a04c, .3, .9);
    M.arc = new T.Mesh(new T.BufferGeometry(), brass); M.heaven.add(M.arc); M.beads = new T.InstancedMesh(new T.SphereGeometry(.045, 12, 10), brass, 16); M.heaven.add(M.beads);
    setModules(3);
  }

  function setModules(n) {
    if (M.count === n) return; const was = M.count; M.count = n; M.drops = []; const g = M.rack; g.clear();
    const tilt = 11 * Math.PI / 180, W = 1.0, D = 1.95, step = 1.04, tot = n * step; const inner = new T.Group(); inner.rotation.x = tilt; inner.position.y = .33; g.add(inner);
    for (let i = 0; i < n; i++) {
      const x = -tot / 2 + step * (i + .5), one = new T.Group(); inner.add(one); if (was && i >= was && !still) { one.position.y = 1.7; one.scale.setScalar(.01); M.drops.push({ g: one, t: -(i - was) * .12 }); } box(one, W, .035, D, M.frame, x, 0, 0); const f = add(one, new T.PlaneGeometry(W - .05, D - .05), M.glass, x, .0185, 0, false); f.rotation.x = -Math.PI / 2;
    }
    for (const z of [-.6, .6]) box(inner, tot, .05, .05, M.steel, 0, -.045, z);
    const legs = Math.max(2, Math.ceil(n / 1.5) + 1); for (let i = 0; i < legs; i++) { const x = -tot / 2 + .15 + i * (tot - .3) / (legs - 1); box(g, .045, .36 + .1, .045, M.steel, x, .21, -.6); box(g, .045, .2, .045, M.steel, x, .09, .6); }
    if (renderer) renderer.shadowMap.needsUpdate = true; dirty = true;
  }

  const RS = 8.1;
  const place = s => V(s.east * RS, s.up * 8.4 - .1, -s.north * 2.6 - .4);
  // over the village the same sun and its path grow and move back, so one big sun shines on all six roofs. On the opening page it circles the main home
  const SKYAT = { cover: [1.45, -.2, 0, -.6], village: [1.95, -5, .5, -14] }, skyNow = [1, 0, 0, 0];
  function heaven(dt) { const k = vill ? vill.up : 0, e = k * k * (3 - 2 * k), to = Stage.shot === 'cover' || Stage.shot === 'arrive' ? SKYAT.cover : SKYAT.village, f = still || Stage.still ? 1 : Math.min(1, dt * 2.6); let far = 0;
    [1, 0, 0, 0].forEach((h, i) => { const d = lerp(h, to[i], e) - skyNow[i]; far = Math.max(far, Math.abs(d)); skyNow[i] += d * f; }); if (far < .002) return; M.heaven.scale.setScalar(skyNow[0]); M.heaven.position.set(skyNow[1], skyNow[2], skyNow[3]); dirty = true; }
  let arcDay = null;
  function drawArc(ts) {
    const day = Math.floor((ts + 19800) / 86400), id = day + SunPos.key; if (id === arcDay) return; arcDay = id;
    const t0 = day * 86400 - 19800, pts = [], m = new T.Matrix4(); let k = 0;
    for (let i = 0; i <= 288; i++) { const s = SunPos(t0 + i * 300); if (s.elevation > -3) pts.push(place(s)); }
    M.arc.geometry.dispose(); M.arc.geometry = new T.TubeGeometry(new T.CatmullRomCurve3(pts), 140, .014, 6);
    for (let h = 0; h < 24 && k < 16; h++) { const s = SunPos(t0 + h * 3600); if (s.elevation > -1) { const p = place(s); m.makeTranslation(p.x, p.y, p.z); M.beads.setMatrixAt(k++, m); } } M.beads.count = k; M.beads.instanceMatrix.needsUpdate = true; M.beads.computeBoundingSphere();
  }

  // ---------------------------------------------------------------- state from the simulation
  let shown = null, lastShadow = -1e9;
  Stage.show = function (s) { // s: { ts, pv, load, inv, grid, batP, soc, cloud, temp, wind, G, duty, vpv, vbus }
    if (!Stage.ok) return; shown = s; dirty = true;
    const p = SunPos(s.ts), el = p.elevation, k = skyAt(el), cl = clamp((s.cloud || 0) / 100, 0, 1), day = clamp((el + 2) / 12, 0, 1);
    drawArc(s.ts); M.sun.position.copy(place(p)); M.sun.visible = el > -4; M.sun.scale.setScalar(clamp((el + 4) / 4, .01, 1));
    const grey = k[2].clone().lerp(new T.Color(0xdfe6e3), .4), dull = cl * .45 * day;
    dome.top.value.copy(k[1]).lerp(grey, dull); dome.hor.value.copy(k[2]).lerp(grey, dull * .5); dome.flo.value.copy(k[3]); dome.sd.value.set(p.east, p.up, -p.north).normalize(); dome.glow.value = clamp(1 - Math.abs(el - 2) / 13, 0, 1) * (1 - cl * .5); dome.cloud.value = cl; dome.night.value = 1 - clamp((el + 9) / 11, 0, 1);
    const up = el > -1; const L = up ? V(p.east, Math.max(p.up, .06), -p.north) : V(-.5, .8, .5); sunLight.position.copy(L.normalize().multiplyScalar(sunFar)); sunLight.color.copy(k[4]);
    sunLight.intensity = k[5] * (up ? 1 - .72 * cl : 1); hemi.color.copy(k[1]).lerp(k[2], .55).lerp(new T.Color(0xffffff), .25); hemi.groundColor.copy(k[3]).lerp(new T.Color(0x8a5a3c), .35); hemi.intensity = k[6] * 1.15; scene.environmentIntensity = lerp(.1, .5, day);
    const dark = 1 - clamp((el - 1) / 9, 0, 1), on = s.load > 1 && (s.inv > .5 || s.grid > .5) ? 1 : 0;
    const lit = on * (.35 + .65 * dark) * clamp(.35 + s.load / 380, .3, 1), asleep = hour(s.ts) < 5 ? .25 : 1;
    M.tube.material.emissiveIntensity = 3.2 * lit * asleep; ballast.a.intensity = 11 * lit * dark * asleep + .5 * on; ballast.b.intensity = 9 * lit * dark * asleep + .7; M.tv.material.emissiveIntensity = on && s.load > 190 ? .9 : 0;
    M.lamp.material.emissiveIntensity = dark > .6 && !s.gridDown ? 4 : 0; ballast.c.intensity = dark > .6 && !s.gridDown ? 9 : 0;
    M.fanSpeed = on ? 4 + s.load / 45 : 0;
    flow('pv', s.pv); flow('conv', s.pv); flow('bat', s.batP); flow('dc', s.inv); flow('inv', s.inv); flow('home', s.inv + s.grid > 2 ? s.load : 0); flow('home2', s.inv + s.grid > 2 ? s.load : 0); flow('gridAir', s.grid); flow('gridIn', s.grid);
    for (const n of ['home', 'home2']) cables[n].u.uCol.value.setHex(s.grid > s.inv ? COL.grid : COL.ac); M.ats.rotation.z = s.grid > s.inv ? .5 : -.5;
    const f = clamp(s.soc / 100, .02, 1); for (const m of M.fills) { m.scale.y = f; m.position.y = m.userData.y + .14 * f; } M.cellFill.color.setHex(s.soc < 26 ? 0xd98a1f : 0x1fb97e); M.cellFill.emissive.copy(M.cellFill.color).multiplyScalar(.8);
    const W = v => Math.round(v) + ' W'; live.conv.set(W(s.pv), s.pv > 2 ? 'solar in' : 'no sun'); live.bat.set(Math.round(s.soc) + ' %', s.batP > 5 ? 'charging' : s.batP < -5 ? 'supplying' : 'resting'); live.inv.set(W(s.inv), s.inv > .5 ? '230 V AC' : 'standby');
    if (Math.abs(s.ts - lastShadow) > 240) { renderer.shadowMap.needsUpdate = true; lastShadow = s.ts; }
    if (vill && vill.on) vill.show(s, dark); if (still || Stage.still) heaven(1);
    Stage.dark = lerpLum(el) < .5; if (window.Bench) Bench.show(s);
  };
  const hour = ts => ((ts + 19800) % 86400) / 3600;
  const lerpLum = el => clamp((el + 1) / 14, 0, 1);
  Stage.setModules = n => Stage.ok && setModules(n);
  Stage.setBattery = ah => { if (!Stage.ok) return; const k = clamp(Math.sqrt(ah / 50), .72, 1.35); M.batt.scale.set(Math.min(k, 1.12), Math.min(1, k), Math.min(k, 1.1)); renderer.shadowMap.needsUpdate = true; dirty = true; };

  // ---------------------------------------------------------------- camera
  const SHOTS = { // azimuth, elevation (deg), distance, target
    home: [17, 9, 28.5, .3, 3.0, 0], wide: [-14, 9, 32, 0, 3.4, 0], sun: [20, 6, 33, .4, 3.9, 0], panels: [-24, 27, 8.6, -.75, 3.75, 0], converter: [14, 6, 7, -3.0, 1.85, -.4], battery: [14, 9, 7, -2.3, 1.25, -.2], inverter: [9, 5, 7, -1.3, 1.85, -.4],
    room: [6, 6, 10.5, 2.05, 1.6, .2], grid: [16, 7, 21, 3.2, 3.0, -.8], chain: [4, 6, 8.6, -2.1, 1.9, -.2], team: [-17, 7, 36, 0, 3, 0], sim: [15, 10, 45, .7, 3.1, 0], village: [15, 20, 84, 0, .8, -3.2], cover: [16, 11, 55, .3, 3.4, 0], arrive: [-34, 24, 96, 0, 3, -3], intro: [-62, 30, 62, 0, 2, 0] };
  const cam = { az: 20, el: 13, d: 24, t: V(.1, 2.65, 0), sx: 0, sy: 0 }; let from = null, to = null, k01 = 1, dur = 1.4, drift = 0, user = { az: 0, el: 0, z: 1 }, uTarget = { az: 0, el: 0, z: 1 };
  // the village is only built the first time someone opens it
  let vill = null;
  Stage.village = function (on, now) {
    if (!Stage.ok || !on && !vill) return; if (!vill) { vill = Village3D.build({ T, V, std, add, box, cyl, tex, tube, flow, cables, speckle, leafGeo, leafMat, M, COL, lerp, clamp, rnd, scene, still }); Stage.vill = vill; }
    const wide = w => { const c = sunLight.shadow.camera, r = w ? 33 : 11; c.left = c.bottom = -r; c.right = c.top = r; c.far = w ? 90 : 46; c.updateProjectionMatrix(); sunLight.shadow.radius = w ? 1.5 : 3; sunLight.shadow.normalBias = w ? .07 : .025; sunFar = w ? 45 : 22;
      dome.mesh.scale.setScalar(w ? 2.2 : 1); camera.far = w ? 420 : 220; camera.near = w ? 2 : .3; camera.updateProjectionMatrix(); if (shown) Stage.show(shown); renderer.shadowMap.needsUpdate = true; dirty = true; };
    vill.gone = () => wide(false); if (on) wide(true); if (on !== vill.on) vill.set(on, now || still); };
  let sunFar = 22;
  Stage.fly = function (name, opt = {}) { const s = SHOTS[name] || SHOTS.home; Stage.shot = name; const sh = opt.shift || [cam.sx, cam.sy]; const zoom = opt.zoom || 1;
    from = { az: cam.az, el: cam.el, d: cam.d, t: cam.t.clone(), sx: cam.sx, sy: cam.sy }; to = { az: s[0], el: s[1], d: s[2] * zoom, t: V(s[3], s[4], s[5]), sx: sh[0], sy: sh[1] }; dur = opt.dur || 1.5; k01 = opt.now || still ? 1 : 0; if (k01 === 1) settle(); uTarget = { az: 0, el: 0, z: 1 }; dirty = true; };
  function settle() { Object.assign(cam, { az: to.az, el: to.el, d: to.d, sx: to.sx, sy: to.sy }); cam.t.copy(to.t); from = null; }
  function stepCam(dt) {
    if (from) { k01 = Math.min(1, k01 + dt / dur); const e = ease(k01); for (const p of ['az', 'el', 'd', 'sx', 'sy']) cam[p] = lerp(from[p], to[p], e); cam.t.lerpVectors(from.t, to.t, e); if (k01 >= 1) settle(); }
    for (const p of ['az', 'el', 'z']) user[p] += (uTarget[p] - user[p]) * Math.min(1, dt * 9);
    drift += dt; const sway = still || from ? 0 : Math.sin(drift * .16) * (Bench.active ? 9 : Stage.shot === 'cover' ? 3.5 : 2.2);
    const portrait = camera.aspect < 1 && !Bench.active ? 1 + (1 - camera.aspect) * .95 : camera.aspect < 1.25 && !Bench.active ? 1.12 : 1;
    const B = Bench.active ? Bench.active.shot : null, az = ((B ? B[0] : cam.az) + user.az + sway) * Math.PI / 180, el = clamp((B ? B[1] : cam.el) + user.el, 1, 80) * Math.PI / 180, d = Math.min(B || !vill || !vill.on ? 1e3 : 150, B ? B[2] * (camera.aspect < .9 ? 1.5 : size.w > 820 ? clamp(1.28 / ((size.w - Math.min(470, size.w * .42)) / size.h), 1.05, 1.6) * clamp(780 / size.h, 1, 1.12) : 1.1) : cam.d * portrait * user.z) * (B ? user.z : 1), t = B ? Bench.target.set(0, B[3] || 0, 0) : cam.t;
    camera.position.set(t.x + d * Math.sin(az) * Math.cos(el), t.y + d * Math.sin(el), t.z + d * Math.cos(az) * Math.cos(el)); camera.lookAt(t);
    const W = size.w, H = size.h; camera.setViewOffset(W, H, -cam.sx * W, -(cam.sy - (Bench.active && W > 820 ? .045 : 0)) * H, W, H);
  }
  const size = { w: 1, h: 1 };
  Stage.attach = function (el) { host = el; el.prepend(Stage.view); resize(); };
  function resize() {
    if (!host) return; const r = host.getBoundingClientRect(); if (!r.width || !r.height) return; size.w = r.width; size.h = r.height;
    if (!Stage.ok) return; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, quality)); renderer.setSize(r.width, r.height, false); camera.aspect = r.width / r.height; camera.updateProjectionMatrix(); dirty = true;
  }
  let quality = 1.75;

  function bindPointer(el) {
    const pts = new Map(); let pinch = 0, moved = 0;
    el.addEventListener('pointerdown', e => { if (!Stage.interactive) return; pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; el.setPointerCapture(e.pointerId); });
    el.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy);
      if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) uTarget.z = clamp(uTarget.z * pinch / d, .4, 1.4); pinch = d; return; }
      const lim = Bench.active ? 180 : 75; uTarget.az = clamp(uTarget.az - dx * .28, -lim, lim); uTarget.el = clamp(uTarget.el + dy * .2, -20, 55); if (moved > 6 && Stage.ondrag) Stage.ondrag(); });
    const end = e => { pts.delete(e.pointerId); pinch = 0; }; el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('wheel', e => { if (!Stage.interactive) return; e.preventDefault(); uTarget.z = clamp(uTarget.z * Math.exp(e.deltaY * .0011), .4, 1.4); }, { passive: false });
    el.addEventListener('dblclick', () => { uTarget = { az: 0, el: 0, z: 1 }; });
  }

  // ---------------------------------------------------------------- labels pinned to points in the model
  const tmp = new T.Vector3();
  function placeLabels() {
    const b = Bench.active;
    for (const l of Stage.labels) {
      const on = l.when() && (l.bench ? b && b.name === l.bench : !b); if (on !== l.on) { l.on = on; l.el.classList.toggle('on', !!on); } if (!on) continue;
      tmp.copy(typeof l.at === 'function' ? l.at() : l.at).project(camera);
      { const x = (tmp.x + 1) / 2 * size.w, half = l.half || (l.half = l.el.firstChild.offsetWidth / 2), push = Math.max(0, half + 10 - x); if (push !== l.push) { l.push = push; l.el.style.setProperty('--dx', push.toFixed(0) + 'px'); } }
      l.el.style.transform = `translate(${((tmp.x + 1) / 2 * size.w).toFixed(1)}px,${((1 - tmp.y) / 2 * size.h).toFixed(1)}px)`;
    }
  }
  Stage.anchors = anchors; Stage.sunAt = () => M.sun.position; Stage.look = s => { SHOTS.look = s; Stage.fly('look', { shift: [0, 0], now: true }); };

  // ---------------------------------------------------------------- loop
  let slow = 0, seen = 0;
  function frame(now) {
    requestAnimationFrame(frame); if (Stage.still || Stage.paused || document.hidden || !host || !host.isConnected || !host.offsetParent && getComputedStyle(host).position !== 'fixed') { last = now; return; }
    const dt = Math.min(.1, (now - last) / 1000 || 0); last = now;
    if (++seen > 40 && seen < 400) { slow = slow * .95 + dt * 1000 * .05; if (slow > 34 && seen % 60 === 0 && quality > .8) { quality = Math.max(.8, quality * .78); resize(); slow = 20; } }
    Stage.render(dt);
  }
  // a small flock that crosses the sky now and then in daylight
  let flock = null, next = 4;
  function fly(dt) {
    if (!flock) { flock = new T.Group(); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([0, 0, .1, 0, 0, -.1, .42, .05, -.06], 3)); const m = new T.MeshBasicMaterial({ color: 0x24413c, side: T.DoubleSide }); for (let i = 0; i < 7; i++) { const b = new T.Group(), l = new T.Mesh(g, m), r = new T.Mesh(g, m); r.scale.x = -1; b.add(l, r); const k = Math.ceil(i / 2) * (i % 2 ? 1 : -1); b.position.set(k * .75, Math.sin(i * 2.4) * .18, Math.abs(k) * .7); b.userData = { l, r, p: i * 1.3 }; flock.add(b); } flock.scale.setScalar(1.05); flock.visible = false; scene.add(flock); }
    if (!flock.visible) { if ((next -= dt) < 0 && !Stage.dark) { flock.visible = true; flock.position.set(-24, 5.4 + rnd() * 1.6, -13); flock.rotation.y = -1.45; } return; }
    flock.position.x += dt * 2.1; flock.position.y += Math.sin(clock * .7) * dt * .12; for (const b of flock.children) { const a = Math.sin(clock * 7 + b.userData.p) * .55 * (.55 + .45 * Math.sin(clock * .6 + b.userData.p)); b.userData.l.rotation.z = a; b.userData.r.rotation.z = -a; } if (flock.position.x > 24 || Stage.dark) { flock.visible = false; next = 14 + rnd() * 10; }
  }
  let wasBench = false;
  Stage.render = function (dt) {
    clock += dt; if (Stage.onframe) Stage.onframe(dt);
    for (const n in cables) { const c = cables[n]; c.u.uOn.value += (c.target - c.u.uOn.value) * Math.min(1, dt * 5); if (!still) c.u.uPhase.value = (c.u.uPhase.value + c.speed * dt) % 1000; }
    if (!still) { M.fan.rotation.y += (M.fanSpeed || 0) * dt; M.dyson.spin(dt); M.dyson.tick(clock); dome.time.value = clock; const wd = shown ? shown.wind || 1 : 1; M.crowns.forEach((c, i) => { c.rotation.z = Math.sin(clock * 1.1 + i * 2) * .012 * wd; c.rotation.x = Math.cos(clock * .9 + i) * .009 * wd; }); }
    if (M.drops.length) { M.drops = M.drops.filter(d => { d.t += dt / .7; const e = clamp(d.t, 0, 1), q = 1 - Math.pow(1 - e, 3); d.g.position.y = 1.7 * (1 - q) + Math.sin(e * 3.1416) * .08; d.g.scale.setScalar(Math.max(.01, Math.min(1, q * 1.4))); return e < 1; }); renderer.shadowMap.needsUpdate = true; }
    if (vill && vill.step(dt)) renderer.shadowMap.needsUpdate = true; if (vill) heaven(dt);
    if (!still) fly(dt); stepCam(dt); Bench.step(dt);
    if (Bench.active) { renderer.shadowMap.needsUpdate = true; renderer.render(benchScene, camera); wasBench = true; } else { if (wasBench) { renderer.shadowMap.needsUpdate = true; wasBench = false; } renderer.render(scene, camera); }
    placeLabels();
  };
  Stage.snap = (type = 'image/jpeg', q = .9) => { Stage.render(0); return renderer.domElement.toDataURL(type, q); };

  Stage.init = function () {
    const view = Stage.view = document.createElement('div'); view.className = 'stage-view'; Stage.labelBox = document.createElement('div'); Stage.labelBox.className = 'labels';
    try {
      renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!window.GG_TEST }); if (!renderer.capabilities.isWebGL2) throw 0;
    } catch (e) { view.classList.add('no3d'); view.append(Stage.labelBox); window.Bench = { step() {}, show() {}, open() {}, close() {}, list: {} }; return; }
    view.append(renderer.domElement, Stage.labelBox); renderer.domElement.setAttribute('role', 'img'); renderer.domElement.setAttribute('aria-label', '3D model of the house with solar panels, converter, battery, inverter and grid connection');
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.shadowMap.autoUpdate = false; renderer.toneMapping = T.NeutralToneMapping; renderer.toneMappingExposure = 1;
    scene = new T.Scene(); camera = new T.PerspectiveCamera(26, 1.6, .3, 220);
    dome = buildDome(scene); hemi = new T.HemisphereLight(0xffffff, 0x998877, 1); scene.add(hemi);
    sunLight = new T.DirectionalLight(0xffffff, 3); sunLight.castShadow = true; sunLight.shadow.mapSize.set(2048, 2048); Object.assign(sunLight.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 2, far: 46 }); sunLight.shadow.bias = -.0004; sunLight.shadow.normalBias = .025; sunLight.shadow.radius = 3; scene.add(sunLight);
    const pl = (c, x, y, z, d) => { const l = new T.PointLight(c, 0, d, 1.7); l.position.set(x, y, z); scene.add(l); return l; };
    ballast = { a: pl(0xffe3b8, 2, 2.55, .7, 9), b: pl(0xffecd2, -2.1, 2.6, .9, 8), c: pl(0xffc983, 6.2, 5, -2.8, 9) };
    // soft studio reflections for glass and metal
    const env = new T.Scene(); env.add(new T.Mesh(new T.SphereGeometry(10, 24, 16), new T.ShaderMaterial({ side: T.BackSide, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 d;void main(){vec3 v=normalize(d);float y=v.y;vec3 c=mix(vec3(.42,.4,.36),vec3(.75,.9,.95),smoothstep(-.2,.5,y));c+=vec3(2.2)*smoothstep(.86,.97,dot(v,normalize(vec3(.4,.8,.5))));c+=vec3(1.1)*smoothstep(.9,.96,dot(v,normalize(vec3(-.8,.35,.4))));gl_FragColor=vec4(c,1.);}' })));
    const pm = new T.PMREMGenerator(renderer), et = pm.fromScene(env, .02).texture; scene.environment = et; scene.environmentIntensity = .5;
    Stage.ok = true; buildWorld(); benchScene = Bench.build({ T, V, std, add, box, cyl, tex, tube, cable, flow, cables, env: et, M, COL, lerp, clamp, rnd });
    bindPointer(renderer.domElement); new ResizeObserver(resize).observe(view); addEventListener('resize', resize);
    document.fonts && document.fonts.ready.then(() => { if (shown) { live.conv.set('', ''); live.bat.set('', ''); live.inv.set('', ''); Stage.show(shown); } });
    requestAnimationFrame(frame);
  };
  window.Stage = Stage;
})();
