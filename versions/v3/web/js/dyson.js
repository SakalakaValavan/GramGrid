/* The sun in the sky: a star of moving plasma inside a half-built Dyson sphere.
   Hexagon panels close one side, thin out towards the other and leave the star open there. */
(function () {
  'use strict';
  function build({ T, V, std, tex }) {
    const R = .8, root = new T.Group(), shell = new T.Group();
    let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;

    // the star: hot plasma that flows and folds over itself, bright along the currents and dark between them
    const time = { value: 0 }, NOISE = `
        float h(vec3 q){q=fract(q*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
        float n(vec3 q){vec3 i=floor(q),u=fract(q);u=u*u*(3.-2.*u);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),u.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),u.x),u.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),u.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),u.x),u.y),u.z);}
        float m(vec3 q){return n(q)*.55+n(q*2.1+7.)*.3+n(q*4.3+3.)*.15;}`;
    const core = new T.Mesh(new T.SphereGeometry(.5, 48, 32), new T.ShaderMaterial({ uniforms: { time }, toneMapped: false,
      vertexShader: 'varying vec3 p;varying float f;void main(){p=normalize(position);vec4 m=modelViewMatrix*vec4(position,1.);f=max(0.,dot(normalize(normalMatrix*normal),normalize(-m.xyz)));gl_Position=projectionMatrix*m;}',
      fragmentShader: `varying vec3 p;varying float f;uniform float time;${NOISE}
        void main(){float t=time*.3;vec3 q=p*2.1+20.;
          vec3 w=vec3(n(q+vec3(0,t,0)),n(q+vec3(5.2,-t,1.3)),n(q+vec3(1.7,9.2,t)))*2.-1.;
          vec3 z=q+w*1.25+vec3(t*.3);float a=n(z*1.5),b=n(z*3.1+9.-t);
          float big=pow(1.-abs(2.*a-1.),5.),thin=pow(1.-abs(2.*b-1.),9.),heat=smoothstep(.15,.85,a*.6+b*.4);
          vec3 c=mix(vec3(.42,.005,.07),vec3(.95,.13,.01),smoothstep(.1,.6,heat));c=mix(c,vec3(1.,.34,.02),smoothstep(.55,1.,heat)*.8);
          c=mix(c,vec3(1.,.56,.10),big*.7);c=mix(c,vec3(1.,.98,.86),clamp(thin*(.35+big)+big*big*.35,0.,1.));
          c=mix(c,vec3(1.,.42,.05),pow(1.-f,2.2)*.85);
          gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
        }` })); root.add(core);
    // tongues of plasma around the edge, always facing the viewer
    const flames = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: { time }, transparent: true, depthWrite: false, toneMapped: false,
      vertexShader: 'varying vec2 u;void main(){u=position.xy;vec4 m=modelViewMatrix*vec4(0.,0.,0.,1.);float s=length(modelMatrix[0].xyz);m.xy+=position.xy*s*.82;gl_Position=projectionMatrix*m;}',
      fragmentShader: `varying vec2 u;uniform float time;${NOISE}
        void main(){float r=length(u)*.82,x=(r-.47)/.33;if(x<0.||x>1.)discard;vec2 d=normalize(u);
          float a=m(vec3(d*3.4+20.,x*1.5-time*.55+30.)),b=m(vec3(d*8.+40.,x*2.2-time*.9+50.)),v=smoothstep(.0,.42,a*.72+b*.42-.30-x*.62);
          vec3 c=mix(vec3(1.,.24,.03),vec3(1.,.86,.42),clamp(v*1.3-x,0.,1.));gl_FragColor=vec4(c,v*(1.-x)*.95);
          #include <colorspace_fragment>
        }` })); flames.renderOrder = 2; root.add(flames);
    // thin arcs of plasma that jump from the star to the frame, like in a plasma ball
    const bolts = [], BN = 9; for (let k = 0; k < BN; k++) { const y = 1 - 2 * (k + .5) / BN, a = k * 2.39996, d = V(Math.sqrt(1 - y * y) * Math.cos(a), y, Math.sqrt(1 - y * y) * Math.sin(a)), g = new T.CylinderGeometry(.5, .5, 1, 5, 26, true); g.translate(0, .5, 0);
      const N = g.attributes.position.count, D = new Float32Array(N * 3), S = new Float32Array(N); for (let i = 0; i < N; i++) { D.set([d.x, d.y, d.z], i * 3); S[i] = k; } g.setAttribute('dir', new T.BufferAttribute(D, 3)); g.setAttribute('seed', new T.BufferAttribute(S, 1)); bolts.push(g); }
    const arcs = new T.Mesh(T.mergeGeometries(bolts), new T.ShaderMaterial({ uniforms: { time }, transparent: true, depthWrite: false, toneMapped: false,
      vertexShader: `attribute vec3 dir;attribute float seed;uniform float time;varying float y,on;
        void main(){y=position.y;float s=seed*4.7,k=floor(time*.45+seed*.37),q=fract(time*.45+seed*.37);on=smoothstep(0.,.08,q)*smoothstep(1.,.55,q);
          vec3 d=normalize(dir+.55*vec3(sin(k*2.3+s),sin(k*3.1+s*1.7),sin(k*1.9+s*2.3))+.16*vec3(sin(time*1.3+s),cos(time*1.1+s),0.)),a=normalize(cross(d,abs(d.y)<.9?vec3(0,1,0):vec3(1,0,0))),b=cross(d,a);
          float e=sin(y*3.1416);vec2 j=e*(.075*vec2(sin(y*7.+time*5.+s),cos(y*8.-time*4.4+s))+.03*vec2(sin(y*23.-time*13.+s),cos(y*19.+time*15.+s)));
          float w=.014*(1.-.45*y);vec3 v=d*mix(.47,${R.toFixed(2)},y)+a*(j.x+position.x*2.*w)+b*(j.y+position.z*2.*w);gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);}`,
      fragmentShader: `varying float y,on;void main(){if(on<.02)discard;gl_FragColor=vec4(mix(vec3(1.,.98,.86),vec3(1.,.74,.30),y),on);
          #include <colorspace_fragment>
        }` })); arcs.frustumCulled = false; arcs.renderOrder = 3; root.add(arcs);
    const glow = new T.Sprite(new T.SpriteMaterial({ blending: T.AdditiveBlending, depthWrite: false, transparent: true, map: tex(256, 256, g => { const r = g.createRadialGradient(128, 128, 0, 128, 128, 128); r.addColorStop(0, 'rgba(255,208,120,.95)'); r.addColorStop(.2, 'rgba(255,176,70,.5)'); r.addColorStop(.48, 'rgba(255,150,40,.13)'); r.addColorStop(1, 'rgba(255,140,30,0)'); g.fillStyle = r; g.fillRect(0, 0, 256, 256); }) })); glow.scale.setScalar(4); root.add(glow);

    // hexagon cells: one around every corner of a ball made of triangles (twelve of them are pentagons)
    const ico = new T.IcosahedronGeometry(1, 3).attributes.position, corners = new Map(), key = v => [v.x, v.y, v.z].map(q => Math.round(q * 1e3)).join();
    for (let i = 0; i < ico.count; i += 3) { const t = [0, 1, 2].map(k => new T.Vector3().fromBufferAttribute(ico, i + k)), mid = t[0].clone().add(t[1]).add(t[2]).normalize(); for (const v of t) { const k = key(v); if (!corners.has(k)) corners.set(k, { v: v.normalize(), c: [] }); corners.get(k).c.push(mid); } }
    const open = V(0, 1, 0), out = [], inn = [], tone = [], warm = [], edges = new Map(), dk = [new T.Color(0x12304f), new T.Color(0x1a4468), new T.Color(0x0d2440)];
    for (const { v, c } of corners.values()) {
      const u = V(0, 1, 0).cross(v).normalize(), w = v.clone().cross(u); c.sort((a, b) => Math.atan2(a.dot(w), a.dot(u)) - Math.atan2(b.dot(w), b.dot(u)));
      const side = v.dot(open), n = c.length; c.forEach((a, i) => { const b = c[(i + 1) % n], k = [key(a), key(b)].sort().join('|'); edges.set(k, Math.min(side, edges.has(k) ? edges.get(k)[2] : 9) === side ? [a, b, side] : edges.get(k)); });
      if (side > .06 + (rnd() - .5) * .75) continue; // left open
      const at = (p, r) => p.clone().lerp(v, .1).normalize().multiplyScalar(r), hi = R + .014, lo = R - .02, col = dk[Math.floor(rnd() * 3)], am = new T.Color(0x6e2c08).lerp(new T.Color(0xd9771a), rnd() * .75);
      const tri = (L, a, b, d) => { for (const q of [a, b, d]) L.push(q.x, q.y, q.z); for (let q = 0; q < 3; q++) L === out ? tone.push(col.r, col.g, col.b) : warm.push(am.r, am.g, am.b); };
      const top = v.clone().multiplyScalar(hi), low = v.clone().multiplyScalar(lo);
      for (let i = 0; i < n; i++) { const a = c[i], b = c[(i + 1) % n]; tri(out, top, at(a, hi), at(b, hi)); tri(out, at(a, hi), at(a, lo), at(b, lo)); tri(out, at(a, hi), at(b, lo), at(b, hi)); tri(inn, low, at(b, lo), at(a, lo)); }
    }
    const geo = L => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(L, 3)); g.computeVertexNormals(); return g; };
    const go = geo(out); go.setAttribute('color', new T.Float32BufferAttribute(tone, 3)); shell.add(new T.Mesh(go, std(0xffffff, .28, .45, { vertexColors: true, envMapIntensity: 1.6 })));
    const gi = geo(inn); gi.setAttribute('color', new T.Float32BufferAttribute(warm, 3)); shell.add(new T.Mesh(gi, new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }))); // the inside of each panel, lit by the star
    // gold frame, which runs a little further than the panels
    const gold = std(0xf0b44a, .3, .7, { emissive: 0xc4761a, emissiveIntensity: .55 }), bars = [], up = V(0, 1, 0), q = new T.Quaternion();
    for (const [a, b, side] of edges.values()) if (side < .42) { const A = a.clone().multiplyScalar(R), B = b.clone().multiplyScalar(R), g = new T.CylinderGeometry(.012, .012, A.distanceTo(B), 5, 1, true); q.setFromUnitVectors(up, B.clone().sub(A).normalize()); g.applyQuaternion(q); const m = A.add(B).multiplyScalar(.5); g.translate(m.x, m.y, m.z); bars.push(g); }
    shell.add(new T.Mesh(T.mergeGeometries(bars), gold)); root.add(shell);

    // the shell turns around its own opening, and the opening looks past the viewer's right shoulder, so the star always shows
    const spin = o => dt => o.rotateY(dt * .4);
    shell.quaternion.setFromUnitVectors(up, V(.93, .42, .26).normalize());
    const api = { group: root, tick: t => { time.value = t; }, spin: spin(shell) };
    return api;
  }
  window.Dyson = { build };
})();
