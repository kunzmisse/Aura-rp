/* Rendu 3D (Three.js) : remplace l'affichage 2D si la bibliothèque est chargée. */
if (window.THREE) {
  const K = 0.05, T = THREE;
  window.CAM3D = true; window.CAM_YAW = -Math.PI / 2;
  let R, scene, cam, built = false, meEnt = null, camInit = false;
  const ents = {};
  const hash = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };
  const SKIN = [0xf1c9a5, 0xd9a273, 0x9b6a45, 0x6b4428], PANTS = [0x20242f, 0x2b3f6b, 0x59473a, 0x3c3c3c], HAIR = [0x1b1b1f, 0x3a2a1c, 0x6b4a2b, 0xb58b4a];
  const TINT = [0xd9d2c5, 0xbfc9d6, 0xe3c9b8, 0xc4d9c9, 0xd6c4e0, 0xf0e2b8];
  const mat = c => new T.MeshLambertMaterial({ color: c });
  const box = (w, h, d, c, x = 0, y = 0, z = 0) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat(c)); m.position.set(x, y, z); return m; };
  const wheel = (r, wd, x, y, z) => { const w = new T.Mesh(new T.CylinderGeometry(r, r, wd, 14), mat(0x0b0d14)); w.rotation.x = Math.PI / 2; w.position.set(x, y, z); return w; };

  function makeChar(shirt, seed) {
    const g = new T.Group(), sk = SKIN[seed % 4], pn = PANTS[(seed >> 2) % 4], hr = HAIR[(seed >> 4) % 4];
    const legL = new T.Group(), legR = new T.Group(), armL = new T.Group(), armR = new T.Group();
    [[legL, -.13], [legR, .13]].forEach(([l, z]) => { l.position.set(0, .8, z); l.add(box(.2, .8, .2, pn, 0, -.4, 0), box(.28, .12, .24, 0x15161c, .04, -.78, 0)); g.add(l); });
    [[armL, -.33], [armR, .33]].forEach(([a, z]) => { a.position.set(0, 1.42, z); a.add(box(.14, .62, .14, shirt, 0, -.3, 0), box(.12, .12, .12, sk, 0, -.66, 0)); g.add(a); });
    g.add(box(.3, .66, .46, shirt, 0, 1.12, 0));
    const head = new T.Mesh(new T.SphereGeometry(.16, 12, 10), mat(sk)); head.position.y = 1.64; g.add(head);
    g.add(box(.2, .1, .34, hr, -.02, 1.77, 0));
    return { g, legL, legR, armL, armR };
  }
  function makeCar(c) {
    const g = new T.Group();
    g.add(box(4.4, .7, 1.9, c, 0, .65, 0), box(2.2, .62, 1.7, 0x1a2540, -.3, 1.25, 0),
      box(.1, .2, .5, 0xfff2b0, 2.2, .7, .6), box(.1, .2, .5, 0xfff2b0, 2.2, .7, -.6), box(.1, .2, .5, 0xff2a2a, -2.2, .7, .6), box(.1, .2, .5, 0xff2a2a, -2.2, .7, -.6));
    [[1.4, .95], [1.4, -.95], [-1.4, .95], [-1.4, -.95]].forEach(([x, z]) => g.add(wheel(.38, .28, x, .38, z)));
    return g;
  }
  function makeBike(c) { const g = new T.Group(); g.add(box(1.5, .35, .3, c, 0, .6, 0), box(.1, .5, .7, 0x1a1a1a, .7, .95, 0), wheel(.36, .14, .75, .36, 0), wheel(.36, .14, -.75, .36, 0)); return g; }
  function tag(name) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 56; const x = c.getContext('2d');
    x.fillStyle = 'rgba(7,10,28,.75)'; x.fillRect(0, 0, 256, 56); x.fillStyle = '#fff'; x.font = '600 30px Outfit,sans-serif'; x.textAlign = 'center'; x.fillText(name, 128, 39);
    const s = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), depthTest: false })); s.scale.set(2.4, .52, 1); s.renderOrder = 9; return s;
  }
  function mkEnt(color, name) {
    const hex = new T.Color(color).getHex(), ch = makeChar(hex, hash(name)), g = new T.Group(), car = makeCar(hex), bike = makeBike(0xff4fa3), t = tag(name);
    g.add(ch.g, car, bike, t); scene.add(g); return { g, ch, car, bike, t, ph: 0, lx: 0, ly: 0 };
  }
  function place(e, x, y, ang, mode, spd) {
    e.g.position.set(x * K, 0, y * K); e.g.rotation.y = -ang;
    e.ch.g.visible = mode !== 2; e.car.visible = mode === 2; e.bike.visible = mode === 1;
    e.ch.g.position.y = mode === 1 ? -.35 : 0; e.t.position.y = mode === 2 ? 2.7 : 2.3;
    e.ph += spd * .0013;
    const s = mode === 0 ? Math.sin(e.ph * 6.28) * Math.min(1, spd / 80) : 0;
    e.ch.legL.rotation.z = s * .9; e.ch.legR.rotation.z = -s * .9; e.ch.armL.rotation.z = -s * .8; e.ch.armR.rotation.z = s * .8;
  }
  function tree(x, z) {
    const g = new T.Group(); g.add(box(.35, 2.4, .35, 0x6b4a2b, 0, 1.2, 0));
    const l = new T.Mesh(new T.SphereGeometry(1.5, 8, 6), mat(0x2f8f4e)); l.position.y = 3.4; g.add(l); g.position.set(x, .3, z); scene.add(g);
  }

  function init3D() {
    if (built) return; built = true;
    $('cv').style.display = 'none';
    R = new T.WebGLRenderer({ antialias: true }); R.setPixelRatio(Math.min(2, devicePixelRatio || 1)); R.setSize(innerWidth, innerHeight);
    R.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%'; $('game').insertBefore(R.domElement, $('game').firstChild);
    scene = new T.Scene(); scene.background = new T.Color(0x87c8ff); scene.fog = new T.Fog(0x9fd3ff, 70, 280);
    cam = new T.PerspectiveCamera(65, innerWidth / innerHeight, .1, 400);
    scene.add(new T.HemisphereLight(0xffffff, 0x556677, .95)); const sun = new T.DirectionalLight(0xfff1d6, .85); sun.position.set(80, 140, 40); scene.add(sun);
    const S = SIZE * K, flat = (w, d, c, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, d), mat(c)); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); scene.add(m); };
    flat(S, S, 0x3b3f4a, S / 2, 0, S / 2); flat(14, S, 0xe9d6a2, -7, .01, S / 2); flat(400, S + 200, 0x1f8fd0, -214, .02, S / 2);
    for (let k = 0; k < 14; k++) tree(-4, 8 + k * 16.5);
    const dc = document.createElement('canvas'); dc.width = 64; dc.height = 8; const dx = dc.getContext('2d'); dx.fillStyle = '#f2c94c'; dx.fillRect(0, 0, 36, 8);
    const dt = new T.CanvasTexture(dc); dt.wrapS = T.RepeatWrapping; dt.repeat.set(S / 3.2, 1);
    for (let i = 0; i <= N; i++) for (const r of [0, 1]) {
      const m = new T.Mesh(new T.PlaneGeometry(S, .22), new T.MeshBasicMaterial({ map: dt, transparent: true }));
      m.rotation.x = -Math.PI / 2; if (!r) m.rotation.z = Math.PI / 2; m.position.set(r ? S / 2 : i * SEG * K, .03, r ? i * SEG * K : S / 2); scene.add(m);
    }
    const wc = document.createElement('canvas'); wc.width = 64; wc.height = 128; const wx = wc.getContext('2d'); wx.fillStyle = '#e8e8ee'; wx.fillRect(0, 0, 64, 128);
    for (let r = 0; r < 8; r++) for (let c = 0; c < 4; c++) { wx.fillStyle = (r * 7 + c * 3) % 5 ? '#6f88a8' : '#ffd986'; wx.fillRect(6 + c * 15, 6 + r * 15, 10, 9); }
    const winTex = new T.CanvasTexture(wc); winTex.wrapS = winTex.wrapT = T.RepeatWrapping;
    blocks.forEach((b, i) => {
      const cx = (b.x + b.w / 2) * K, cz = (b.y + b.h / 2) * K, bw = b.w * K, bd = b.h * K;
      scene.add(box(bw + 1.4, .3, bd + 1.4, 0x8d93a8, cx, .15, cz));
      if (b.park) { scene.add(box(bw - .8, .34, bd - .8, 0x2f9e5f, cx, .17, cz)); for (let k = 0; k < 6; k++) tree(cx + ((k * 37 % 11) - 5) * bw / 14, cz + ((k * 53 % 11) - 5) * bd / 14); return; }
      scene.add(box(bw - 1, .32, bd - 1, b.mil ? 0x3f5f4a : 0x9aa0b5, cx, .16, cz));
      const w = (b.w - 72) * K, d = (b.h - 72) * K, h = b.mil ? 7 : 10 + ((b.x * 7 + b.y * 13) % 29);
      const t = winTex.clone(); t.needsUpdate = true; t.repeat.set(Math.max(1, Math.round(w / 8)), Math.max(1, Math.round(h / 12)));
      const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshLambertMaterial({ map: t, color: b.mil ? 0x9fb8a6 : TINT[i % 6] }));
      m.position.set(cx, h / 2 + .3, cz); scene.add(m);
    });
    let drag = null;
    R.domElement.addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && e.clientX < innerWidth * .5) return; drag = { id: e.pointerId, x: e.clientX }; });
    addEventListener('pointermove', e => { if (drag && e.pointerId === drag.id) { window.CAM_YAW += (e.clientX - drag.x) * .006; drag.x = e.clientX; } });
    addEventListener('pointerup', e => { if (drag && e.pointerId === drag.id) drag = null; });
    addEventListener('resize', () => { R.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); });
    toast('Glisse le doigt à droite de l’écran pour tourner la caméra.');
  }

  draw = function () {
    init3D();
    if (P.mode && P.sp > 30) { let d = P.ang - window.CAM_YAW; d = Math.atan2(Math.sin(d), Math.cos(d)); window.CAM_YAW += d * .03; }
    if (!meEnt) meEnt = mkEnt((chr.appearance || {}).color || color, prof.pseudo);
    place(meEnt, P.x, P.y, P.ang, P.mode, P.sp);
    for (const k in others) {
      const o = others[k]; let e = ents[k]; if (!e) { e = ents[k] = mkEnt(o.c || '#ffffff', o.n || '?'); e.lx = o.x; e.ly = o.y; }
      const sp = Math.hypot(o.x - e.lx, o.y - e.ly) * 60; e.lx = o.x; e.ly = o.y; place(e, o.x, o.y, o.a || 0, o.v || 0, sp);
    }
    for (const k in ents) if (!others[k]) { scene.remove(ents[k].g); delete ents[k]; }
    const d = P.mode ? 7.5 : 4.2, h = P.mode ? 3.4 : 2.1, y = window.CAM_YAW;
    const goal = new T.Vector3(P.x * K - Math.cos(y) * d, h, P.y * K - Math.sin(y) * d);
    if (!camInit) { cam.position.copy(goal); camInit = true; } else cam.position.lerp(goal, .3);
    cam.lookAt(P.x * K, P.mode ? 1.1 : 1.5, P.y * K);
    R.render(scene, cam);
  };
}
