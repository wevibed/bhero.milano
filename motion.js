'use strict';
/* Motion layer: 3D ring hero, coverflow "Fresh in", card tilt, glass-slab viewer, scroll-driven ticker.
   Works on the existing photos: no 3D models needed. Respects prefers-reduced-motion. */
(function () {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const A = window.__ASSETS || {};
  const grid = (id) => A['assets/img/p/' + id + '.jpg'] || 'assets/img/p/' + id + '.jpg';
  const PR = window.PRODUCTS || [];
  const avail = PR.filter((p) => !p.sold);
  let visibleHero = true, scrollV = 0, lastY = window.scrollY;

  /* ---------- 3D ring ---------- */
  function initRing() {
    const stage = document.getElementById('stage'), ring = document.getElementById('ring');
    if (!stage || !ring) return;
    const picks = avail.filter((p) => p.cat !== 'jeans').filter((_, i) => i % 5 === 0).slice(0, 8);
    const n = picks.length;
    ring.innerHTML = picks.map((p, i) => '<button type="button" class="c" style="--a:' + (i * 360 / n) + 'deg" data-id="' + p.id + '" aria-label="Open ' + p.name.replace(/"/g, '') + '"><img src="' + grid(p.id) + '" alt="" draggable="false"><b>' + p.name + '<i>$' + p.price + '</i></b></button>').join('');
    const size = () => {
      const h = stage.clientHeight, ch = Math.min(h * (window.innerWidth < 900 ? 0.62 : 0.74), 500), cw = ch * 0.75;
      ring.style.setProperty('--cw', cw + 'px'); ring.style.setProperty('--ch', ch + 'px');
      ring.style.setProperty('--r', (cw / (2 * Math.tan(Math.PI / n)) * 1.18) + 'px');
    };
    size(); addEventListener('resize', size);
    let angle = 0, speed = 0.16, base = reduce ? 0 : 0.16, drag = false, sx = 0, lx = 0, lt = 0, moved = 0, tapped = null, tilt = 0;
    const apply = () => { ring.style.transform = 'rotateX(' + (-7 + tilt) + 'deg) rotateY(' + angle + 'deg)'; };
    stage.addEventListener('pointerdown', (e) => {
      drag = true; sx = lx = e.clientX; lt = performance.now(); moved = 0; tapped = e.target.closest('.c'); stage.classList.add('drag');
      try { stage.setPointerCapture(e.pointerId); } catch (_) {}
    });
    stage.addEventListener('pointermove', (e) => {
      if (fine) { const r = stage.getBoundingClientRect(); tilt = ((e.clientY - r.top) / r.height - 0.5) * -8; }
      if (!drag) return;
      const dx = e.clientX - lx, now = performance.now();
      angle += dx * 0.32; speed = dx * 0.32 / Math.max(1, now - lt) * 16; lx = e.clientX; lt = now; moved = Math.max(moved, Math.abs(e.clientX - sx));
    });
    const up = () => {
      if (!drag) return; drag = false; stage.classList.remove('drag');
      if (moved < 6 && tapped && window.openModal) { const ids = picks.map((p) => p.id); window.openModal(tapped.dataset.id, ids, tapped); }
      tapped = null;
    };
    stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
    new IntersectionObserver((es) => { visibleHero = es[0].isIntersecting; }).observe(stage);
    let last = performance.now();
    (function loop(now) {
      const dt = Math.min(48, now - last) / 16.7; last = now;
      if (visibleHero && !document.hidden) {
        if (!drag) { speed += (base - speed) * 0.04 * dt; angle += speed * dt; }
        apply();
      }
      requestAnimationFrame(loop);
    })(last);
  }


  /* ---------- WebGL hero: a spinning wall of pairs (Three.js) ---------- */
  function initGL() {
    const stage = document.getElementById('stage');
    if (!stage || !window.THREE) return false;
    const T = window.THREE;
    let renderer;
    try {
      renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
      if (!renderer.getContext()) return false;
    } catch (_) { return false; }
    const small = window.innerWidth < 900;
    const dpr = Math.min(window.devicePixelRatio || 1, small ? 1.5 : 1.75);
    renderer.setPixelRatio(dpr); renderer.setClearColor(0x000000, 0);
    const canvas = renderer.domElement; canvas.className = 'gl'; stage.insertBefore(canvas, stage.firstChild); stage.classList.add('gl');

    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(36, 1, 0.1, 60);
    const wall = new T.Group(), refl = new T.Group();
    scene.add(wall, refl);

    const picks = avail.filter((p) => p.cat !== 'jeans').filter((_, i) => i % (small ? 4 : 3) === 0).slice(0, small ? 14 : 20);
    const PER = small ? 7 : 10, RINGS = Math.ceil(picks.length / PER), R = small ? 3.7 : 4.5, CW = 1.5, CH = 2.0, floorY = -(RINGS * CH * 0.5 + 0.35);

    const vert = `
      varying vec2 vUv; varying float vFog; varying float vWy;
      uniform float uTime, uVel, uHover;
      void main() {
        vUv = uv; vec3 p = position;
        p.z += sin(uv.y * 3.0 + uTime * 0.9) * 0.018 * (1.0 - uHover);
        p.z += (uv.x - 0.5) * (uv.x - 0.5) * 0.22 + abs(uv.y - 0.5) * uVel * (uv.x - 0.5) * 0.55;
        p.xy *= 1.0 + uHover * 0.07;
        vec4 wp = modelMatrix * vec4(p, 1.0); vWy = wp.y;
        vec4 mv = viewMatrix * wp;
        vFog = smoothstep(8.5, 15.0, -mv.z);
        gl_Position = projectionMatrix * mv;
      }`;
    const frag = `
      uniform sampler2D uMap; uniform float uVel, uHover, uReveal, uRefl, uLoaded; varying vec2 vUv; varying float vFog; varying float vWy;
      float rbox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
      void main() {
        vec2 uv = (vUv - 0.5) / 1.1 + 0.5 + vec2(0.035, -0.02);
        float k = 0.003 + abs(uVel) * 0.007;
        vec3 col = vec3(texture2D(uMap, uv + vec2(k, 0.0)).r, texture2D(uMap, uv).g, texture2D(uMap, uv - vec2(k, 0.0)).b);
        col = mix(vec3(0.1, 0.085, 0.09), col, uLoaded);
        vec2 p = (vUv - 0.5) * vec2(3.0, 4.0);
        float d = rbox(p, vec2(1.5, 2.0), 0.2);
        float a = 1.0 - smoothstep(-0.02, 0.025, d);
        float edge = smoothstep(-0.07, 0.0, d) * a;
        col = mix(col, vec3(0.93, 0.89, 0.83), edge * 0.5);
        col *= mix(0.8, 1.06, smoothstep(1.25, 0.2, length(vUv - 0.5) * 1.5));
        col += uHover * vec3(0.16, 0.05, 0.09);
        col = mix(col, vec3(0.04, 0.035, 0.035), vFog * 0.85);
        a *= uReveal * (1.0 - vFog * 0.55);
        if (uRefl > 0.5) a *= 0.3 * smoothstep(${(floorY - 3.2).toFixed(2)}, ${floorY.toFixed(2)}, vWy);
        gl_FragColor = vec4(col, a);
      }`;
    const blank = new T.DataTexture(new Uint8Array([20, 18, 18, 255]), 1, 1, T.RGBAFormat); blank.needsUpdate = true;
    const geo = new T.PlaneGeometry(CW, CH, 16, 20);
    const cards = [];
    picks.forEach((p, i) => {
      const ring = Math.floor(i / PER), idx = i % PER;
      const th = idx * (Math.PI * 2 / PER) + ring * (Math.PI / PER);
      const y = (ring - (RINGS - 1) / 2) * (CH * 0.98);
      const mk = (refMode) => new T.ShaderMaterial({
        uniforms: { uMap: { value: blank }, uTime: { value: 0 }, uVel: { value: 0 }, uHover: { value: 0 }, uReveal: { value: 0 }, uRefl: { value: refMode ? 1 : 0 }, uLoaded: { value: 0 } },
        vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, side: refMode ? T.BackSide : T.FrontSide,
      });
      const m = new T.Mesh(geo, mk(false)), r = new T.Mesh(geo, mk(true));
      [m, r].forEach((o) => { o.position.set(Math.sin(th) * R, y, Math.cos(th) * R); o.rotation.y = th; });
      m.userData = { id: p.id, i, y, th, hover: 0, name: p.name, price: p.price, size: p.size };
      wall.add(m); refl.add(r); cards.push({ m, r });
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas'); const w = small ? 320 : 400; c.width = w; c.height = Math.round(w * 4 / 3);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        const tx = new T.CanvasTexture(c); tx.anisotropy = 4; tx.minFilter = T.LinearMipmapLinearFilter; tx.encoding = T.LinearEncoding;
        [m, r].forEach((o) => { o.material.uniforms.uMap.value = tx; o.material.uniforms.uLoaded.value = 1; });
      };
      img.src = grid(p.id);
    });
    refl.scale.y = -1; refl.position.y = floorY * 2;

    // floor glow + dust
    const glow = new T.Mesh(new T.PlaneGeometry(R * 2.3, R * 2.3), new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: {},
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'varying vec2 vUv; void main(){ float d=length(vUv-0.5)*2.0; gl_FragColor=vec4(0.72,0.22,0.42,pow(1.0-smoothstep(0.0,1.0,d),1.6)*0.4); }' }));
    glow.rotation.x = -Math.PI / 2; glow.position.y = floorY - 0.01; scene.add(glow);
    const NP = small ? 120 : 260, pp = new Float32Array(NP * 3), seed = new Float32Array(NP);
    for (let i = 0; i < NP; i++) { const a = Math.random() * 6.283, r = 1.5 + Math.random() * 8; pp[i * 3] = Math.sin(a) * r; pp[i * 3 + 1] = Math.random() * 10 - 5; pp[i * 3 + 2] = Math.cos(a) * r; seed[i] = Math.random(); }
    const pg = new T.BufferGeometry(); pg.setAttribute('position', new T.BufferAttribute(pp, 3)); pg.setAttribute('seed', new T.BufferAttribute(seed, 1));
    const dust = new T.Points(pg, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uTime: { value: 0 }, uPx: { value: dpr } },
      vertexShader: 'attribute float seed; uniform float uTime, uPx; varying float vA; void main(){ vec3 p=position; p.y=mod(p.y+uTime*(0.15+seed*0.3)+5.0,10.0)-5.0; p.x+=sin(uTime*0.4+seed*6.0)*0.25; vec4 mv=modelViewMatrix*vec4(p,1.0); gl_PointSize=(1.2+seed*2.2)*uPx*(9.0/-mv.z); vA=0.25+seed*0.5; gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'varying float vA; void main(){ float d=length(gl_PointCoord-0.5); if(d>0.5) discard; gl_FragColor=vec4(0.95,0.5,0.7,vA*(1.0-d*2.0)); }' }));
    scene.add(dust);

    // sizing
    function resize() {
      const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
      renderer.setSize(w, h, false); camera.aspect = w / h;
      camera.fov = w / h < 0.9 ? 44 : 34; camera.userData.z = small ? 11.6 : 13.8; camera.updateProjectionMatrix();
    }
    resize(); addEventListener('resize', resize);

    // interaction
    let ang = 0, vel = 0, drag = false, lx = 0, sx = 0, moved = 0, px = 0, py = 0, hoverCard = null, intro = 0, t0 = performance.now(), downCard = null;
    const ray = new T.Raycaster(), ndc = new T.Vector2(), tip = document.getElementById('glTip');
    const pick = (cx, cy) => {
      const r = canvas.getBoundingClientRect(); ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(wall.children, false)[0]; return hit ? hit.object : null;
    };
    canvas.style.touchAction = 'pan-y';
    canvas.addEventListener('pointerdown', (e) => { drag = true; lx = sx = e.clientX; moved = 0; vel = 0; downCard = pick(e.clientX, e.clientY); stage.classList.add('drag'); try { canvas.setPointerCapture(e.pointerId); } catch (_) {} });
    canvas.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect(); px = ((e.clientX - r.left) / r.width - 0.5) * 2; py = ((e.clientY - r.top) / r.height - 0.5) * 2;
      if (drag) { const dx = e.clientX - lx; lx = e.clientX; ang += dx * 0.0085; vel = dx * 0.0085; moved = Math.max(moved, Math.abs(e.clientX - sx)); }
      else if (fine) {
        hoverCard = pick(e.clientX, e.clientY);
        if (tip) { if (hoverCard) { tip.hidden = false; tip.innerHTML = hoverCard.userData.name + ' <i>$' + hoverCard.userData.price + '</i>'; tip.style.left = (e.clientX - r.left) + 'px'; tip.style.top = (e.clientY - r.top) + 'px'; } else tip.hidden = true; }
        canvas.style.cursor = hoverCard ? 'pointer' : 'grab';
      }
    });
    const end = (e) => {
      if (!drag) return; drag = false; stage.classList.remove('drag');
      if (moved < 6 && downCard && window.openModal) window.openModal(downCard.userData.id, picks.map((p) => p.id), null);
      downCard = null;
    };
    canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('pointerleave', () => { hoverCard = null; if (tip) tip.hidden = true; });

    let on = true; new IntersectionObserver((es) => { on = es[0].isIntersecting; }).observe(stage);
    let last = performance.now(), camZ = 14;
    const ease = (x) => 1 - Math.pow(1 - x, 3);
    window.__gl = { cards: cards.length, calls: 0 };
    renderer.setAnimationLoop((now) => {
      if (!on || document.hidden) return;
      const dt = Math.min(0.05, (now - last) / 1000); last = now; const time = (now - t0) / 1000;
      intro = Math.min(1, intro + dt / 1.9);
      if (!drag) { vel += ((reduce ? 0 : 0.0032) - vel) * Math.min(1, dt * 1.6); ang += vel; }
      const sp = Math.min(1, Math.abs(vel) * 28);
      const prog = clamp(window.scrollY / Math.max(1, innerHeight * 0.9), 0, 1);
      const wy = ang + prog * 1.1 + (1 - ease(intro)) * 2.4;
      [wall, refl].forEach((g) => { g.rotation.y = wy; });
      camZ += ((camera.userData.z || 11) + prog * 3 - camZ) * Math.min(1, dt * 2.5);
      camera.position.set(px * 0.55, 0.9 + (-py) * 0.35 - prog * 0.6, camZ); camera.lookAt(0, -0.1 - prog * 0.3, 0);
      cards.forEach(({ m, r }) => {
        const u = m.userData, st = clamp((intro * 1.5 - u.i * 0.04), 0, 1), e = ease(st), isH = hoverCard === m;
        u.hover += ((isH ? 1 : 0) - u.hover) * Math.min(1, dt * 8);
        const rad = R * (1 + (1 - e) * 1.2);
        [m, r].forEach((o) => {
          o.position.set(Math.sin(u.th) * rad, u.y + Math.sin(time * 0.8 + u.i) * 0.05, Math.cos(u.th) * rad);
          const U = o.material.uniforms; U.uTime.value = time; U.uVel.value = clamp(vel * 7, -0.9, 0.9); U.uHover.value = u.hover; U.uReveal.value = e;
        });
      });
      dust.material.uniforms.uTime.value = time;
      renderer.render(scene, camera);
      window.__gl.calls = renderer.info.render.calls;
    });
    return true;
  }

  /* ---------- coverflow for "Fresh in" ---------- */
  function initCoverflow() {
    const row = document.getElementById('freshRow');
    if (!row) return;
    let queued = false;
    const update = () => {
      queued = false;
      const rect = row.getBoundingClientRect(), mid = rect.left + rect.width / 2;
      row.querySelectorAll('.card').forEach((c) => {
        const r = c.getBoundingClientRect(), d = (r.left + r.width / 2 - mid) / r.width, ad = Math.min(Math.abs(d), 2.4);
        c.style.transform = 'translateZ(' + (-ad * 130) + 'px) rotateY(' + (-clamp(d, -2, 2) * 34) + 'deg) scale(' + (1 - ad * 0.06) + ')';
        c.style.opacity = String(1 - ad * 0.24);
        c.style.zIndex = String(10 - Math.round(ad * 3));
      });
    };
    const q = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
    row.addEventListener('scroll', q, { passive: true }); addEventListener('resize', q);
    update(); setTimeout(update, 400);
  }

  /* ---------- tilt and shine on shop cards (mouse only) ---------- */
  function initTilt() {
    if (!fine || reduce) return;
    const g = document.getElementById('grid');
    g.addEventListener('pointermove', (e) => {
      const ph = e.target.closest('.ph'); if (!ph) return;
      const r = ph.getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      ph.style.setProperty('--ry', ((px - 0.5) * 12) + 'deg'); ph.style.setProperty('--rx', ((0.5 - py) * 10) + 'deg');
      ph.style.setProperty('--gx', (px * 100) + '%'); ph.style.setProperty('--gy', (py * 100) + '%');
    });
    g.addEventListener('pointerout', (e) => { const ph = e.target.closest && e.target.closest('.ph'); if (ph) { ph.style.setProperty('--rx', '0deg'); ph.style.setProperty('--ry', '0deg'); } });
  }

  /* ---------- the viewer: photo as a glass slab you can turn ---------- */
  const S = { yaw: 0, pitch: 0, vy: 0, drag: false, x: 0, y: 0, y0: 0, on: false, t: 0 };
  function slabEl() { return document.getElementById('slab'); }
  function slabApply() {
    const el = slabEl(); if (!el) return;
    el.style.setProperty('--sy', S.yaw + 'deg'); el.style.setProperty('--sx', S.pitch + 'deg'); el.style.setProperty('--gl', (45 + S.yaw * 1.1) + '%');
  }
  function slabLoop(now) {
    if (!S.on) return;
    if (!S.drag) {
      const target = reduce ? 0 : Math.sin(now / 1500) * 9;
      S.yaw += S.vy; S.vy *= 0.92;
      S.yaw += (target - S.yaw) * 0.04; S.pitch += (0 - S.pitch) * 0.08;
    }
    slabApply(); requestAnimationFrame(slabLoop);
  }
  function slabStart() { S.yaw = -24; S.pitch = 0; S.vy = 0; if (!S.on) { S.on = true; requestAnimationFrame(slabLoop); } }
  function initSlab() {
    const host = document.getElementById('mImg'), modal = document.getElementById('modal');
    host.addEventListener('pointerdown', (e) => { const w = e.target.closest('.slab-wrap'); if (!w) return; S.drag = true; S.x = e.clientX; S.y = e.clientY; S.y0 = S.yaw; S.vy = 0; try { w.setPointerCapture(e.pointerId); } catch (_) {} });
    host.addEventListener('pointermove', (e) => {
      if (!S.drag) return;
      const ny = clamp(S.y0 + (e.clientX - S.x) * 0.42, -68, 68); S.vy = (ny - S.yaw) * 0.25; S.yaw = ny;
      S.pitch = clamp((S.y - e.clientY) * 0.12, -12, 12);
    });
    const end = () => { S.drag = false; }; host.addEventListener('pointerup', end); host.addEventListener('pointercancel', end);
    new MutationObserver(() => { if (modal.hidden) S.on = false; }).observe(modal, { attributes: true, attributeFilter: ['hidden'] });
    const orig = window.showModal;
    window.showModal = function () { orig(); slabStart(); };
  }

  /* ---------- ticker, speed follows scroll ---------- */
  function initTicker() {
    const t = document.getElementById('tickerTrack'); if (!t) return;
    const newest = avail.reduce((m, p) => (p.first > m ? p.first : m), '');
    const fresh = avail.filter((p) => p.first === newest).length;
    const d = new Date(newest + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }).toUpperCase();
    const items = ['Latest drop · ' + d, fresh + ' new pairs', 'Only thrifted originals', 'From $12', 'Shop P48, Park Street Mall', 'Reserve on WhatsApp'];
    t.innerHTML = items.concat(items, items, items).map((s) => '<span>' + s + '</span>').join('');
    let x = 0;
    (function loop() {
      const w = t.scrollWidth / 2; if (!reduce) x -= 0.55 + Math.min(18, Math.abs(scrollV) * 0.22);
      if (-x > w) x += w; t.style.transform = 'translateX(' + x + 'px)'; requestAnimationFrame(loop);
    })();
  }

  /* ---------- small touches ---------- */
  function initTouches() {
    addEventListener('scroll', () => { const y = scrollY; scrollV = y - lastY; lastY = y; }, { passive: true });
    setInterval(() => { scrollV *= 0.8; }, 60);
    const spot = document.getElementById('spot'), hero = document.getElementById('hero');
    if (fine && spot) hero.addEventListener('pointermove', (e) => { const r = hero.getBoundingClientRect(); spot.style.setProperty('--mx', (e.clientX - r.left) + 'px'); spot.style.setProperty('--my', (e.clientY - r.top) + 'px'); });
    const sc = document.getElementById('statCount');
    if (sc && !reduce) { const to = +sc.textContent || 0, t0 = performance.now(); (function f(now) { const k = Math.min(1, (now - t0) / 1400); sc.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(f); })(t0); }
    const els = Array.from(document.querySelectorAll('.section h2, .section .kicker, .band h2')); els.forEach((e) => e.classList.add('reveal'));
    if ('IntersectionObserver' in window) { const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.2 }); els.forEach((e) => io.observe(e)); }
    else els.forEach((e) => e.classList.add('in'));
  }

  document.addEventListener('DOMContentLoaded', () => { if (!initGL()) initRing(); initCoverflow(); initTilt(); initSlab(); initTicker(); initTouches(); });
})();
