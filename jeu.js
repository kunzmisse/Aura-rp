const sb = supabase.createClient(AURA_CONFIG.url, AURA_CONFIG.key);
const $ = id => document.getElementById(id);
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
let me = null, prof = null, chr = null, cityId = null, cityName = '', chan = null, signup = false, color = '#7c5cff', names = {};
const COLORS = ['#7c5cff', '#19d3ff', '#ff4fa3', '#ffb020', '#3ddc84', '#ff6b4a'];

function toast(m) { const t = $('toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => t.style.display = 'none', 4500); }
function screen(n) { ['s-auth', 's-create', 's-ready'].forEach(i => $(i).hidden = i !== 's-' + n); $('game').hidden = true; document.body.classList.remove('playing'); }

/* ---------- Connexion ---------- */
function setMode(s) {
  signup = s; $('a-title').textContent = s ? 'Créer un compte' : 'Connexion';
  $('a-go').textContent = s ? 'S’inscrire' : 'Se connecter';
  $('a-switch').textContent = s ? 'J’ai déjà un compte' : 'Créer un compte'; $('a-pseudo-box').hidden = !s;
}
$('a-switch').addEventListener('click', () => setMode(!signup));
$('a-form').addEventListener('submit', async e => {
  e.preventDefault();
  const email = $('a-mail').value.trim(), password = $('a-pass').value;
  if (signup) {
    const pseudo = $('a-pseudo').value.trim();
    if (!/^[A-Za-z0-9_]{3,20}$/.test(pseudo)) return toast('Pseudo : 3 à 20 lettres, chiffres ou _.');
    if (password.length < 8) return toast('Mot de passe : 8 caractères minimum.');
    const { data, error } = await sb.auth.signUp({ email, password, options: { data: { pseudo } } });
    if (error) return toast(error.message);
    if (!data.session) return toast('Compte créé. Confirme ton e-mail puis connecte-toi.');
  } else {
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) return toast('E-mail ou mot de passe incorrect.');
  }
  start();
});
$('r-out').addEventListener('click', async () => { await sb.auth.signOut(); screen('auth'); });

async function start() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return screen('auth');
  me = session.user;
  prof = (await sb.from('profiles').select('*').eq('id', me.id).single()).data;
  chr = (await sb.from('characters').select('*').eq('user_id', me.id).maybeSingle()).data;
  if (!chr) {
    const cs = (await sb.from('cities').select('id,name').eq('is_active', true)).data || [];
    $('c-city').replaceChildren(...cs.map(c => { const o = el('option', '', c.name); o.value = c.id; return o; }));
    return screen('create');
  }
  cityId = chr.city_id;
  cityName = ((await sb.from('cities').select('name').eq('id', cityId).single()).data || {}).name || 'Ville';
  $('r-name').textContent = chr.first_name + ' ' + chr.last_name;
  $('r-info').textContent = cityName + ' · ' + chr.money + ' $ · ' + chr.coins + ' State coins';
  screen('ready');
}

/* ---------- Création du personnage ---------- */
COLORS.forEach((c, i) => { const b = el('button', i === 0 ? 'on' : ''); b.type = 'button'; b.style.background = c; b.setAttribute('aria-label', 'Couleur ' + (i + 1));
  b.addEventListener('click', () => { color = c; document.querySelectorAll('#c-sw button').forEach(x => x.classList.toggle('on', x === b)); }); $('c-sw').appendChild(b); });
$('c-form').addEventListener('submit', async e => {
  e.preventDefault();
  if (!$('c-city').value) return toast('Aucune ville disponible pour le moment. Contacte l’administrateur.');
  const { error } = await sb.rpc('create_character', { p_first: $('c-first').value.trim(), p_last: $('c-last').value.trim(), p_app: { color }, p_city: $('c-city').value });
  if (error) return toast(/check|violates/i.test(error.message) ? 'Prénom et nom : 2 à 20 lettres.' : error.message);
  start();
});

/* ---------- Monde 2D ---------- */
const SEG = 480, ROAD = 140, N = 10, SIZE = SEG * N;
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const PAL = ['#3b2f8f', '#1a6c8f', '#8f2f68', '#8f6a1a', '#1f7a52', '#5a3a9e', '#2b4aa8'];
const blocks = [];
for (let bx = 0; bx < N; bx++) for (let by = 0; by < N; by++) {
  const mil = bx >= 7 && by >= 7, park = !mil && rnd() < .12;
  blocks.push({ x: bx * SEG + ROAD / 2, y: by * SEG + ROAD / 2, w: SEG - ROAD, h: SEG - ROAD, mil, park, c: PAL[Math.floor(rnd() * PAL.length)], bw: [Math.floor(rnd() * 3)] });
}
const solids = blocks.filter(b => !b.park).map(b => ({ x: b.x + 36, y: b.y + 36, w: b.w - 72, h: b.h - 72 }));
const hit = (x, y, r) => x < r || y < r || x > SIZE - r || y > SIZE - r || solids.some(s => x > s.x - r && x < s.x + s.w + r && y > s.y - r && y < s.y + s.h + r);

const MODES = [{ n: 'À pied', s: 150 }, { n: 'Moto', s: 340 }, { n: 'Voiture', s: 300 }];
const P = { x: SEG, y: SEG, ang: 0, mode: 0, sp: 0, zoomR: 0 };
const others = {}, keys = {}; let joy = { x: 0, y: 0 };
const cv = $('cv'), ctx = cv.getContext('2d');
let W = 0, H = 0, dpr = 1, running = false;
function resize() { dpr = Math.min(2, window.devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; }
addEventListener('resize', resize);

/* ---------- Son (moteur) ---------- */
let ac, osc, flt, gain, muted = false;
function audioInit() {
  if (ac) return; ac = new (window.AudioContext || window.webkitAudioContext)();
  osc = ac.createOscillator(); osc.type = 'sawtooth'; flt = ac.createBiquadFilter(); flt.type = 'lowpass';
  gain = ac.createGain(); gain.gain.value = 0; osc.connect(flt); flt.connect(gain); gain.connect(ac.destination); osc.start();
}
function engine(r) {
  if (!ac) return; const t = ac.currentTime;
  if (P.mode === 0 || muted) return void gain.gain.setTargetAtTime(0, t, .1);
  const moto = P.mode === 1;
  osc.frequency.setTargetAtTime((moto ? 95 : 55) + r * (moto ? 260 : 170), t, .08);
  flt.frequency.setTargetAtTime(500 + r * 1800, t, .1);
  gain.gain.setTargetAtTime(.04 + r * .09, t, .1);
}
$('b-snd').addEventListener('click', () => { muted = !muted; $('b-snd').textContent = muted ? 'Son coupé' : 'Son'; });

/* ---------- Entrée dans la ville ---------- */
$('r-go').addEventListener('click', async () => {
  audioInit(); if (ac.state === 'suspended') ac.resume();
  await refreshChar(); if (chr.x > 40 && chr.y > 40) { P.x = chr.x; P.y = chr.y; }
  const tp = new URLSearchParams(location.search).get('tp');
  if (tp && isStaff()) { const [a, b] = tp.split(',').map(Number); if (a && b) { P.x = a; P.y = b; } }
  $('b-adm').hidden = !isStaff();
  screen('none'); $('game').hidden = false; document.body.classList.add('playing');
  $('h-who').textContent = prof.pseudo; resize(); await joinCity();
  if (!running) { running = true; last = performance.now(); requestAnimationFrame(loop); }
});
async function joinCity() {
  capChecked = false;
  const { data } = await sb.from('public_profiles').select('id,pseudo'); (data || []).forEach(x => names[x.id] = x.pseudo);
  const { data: old } = await sb.from('messages').select('*').eq('city_id', cityId).order('created_at', { ascending: false }).limit(30);
  $('log').replaceChildren(); (old || []).reverse().forEach(addMsg);
  chan = sb.channel('city-' + cityId, { config: { presence: { key: me.id } } });
  chan.on('broadcast', { event: 'pos' }, ({ payload: p }) => {
    const o = others[p.id] || (others[p.id] = { x: p.x, y: p.y });
    Object.assign(o, { tx: p.x, ty: p.y, a: p.a, v: p.v, c: p.c, n: p.p, seen: performance.now() });
    maybeCall(p);
  });
  chan.on('presence', { event: 'leave' }, ({ key }) => { delete others[key]; dropPeer(key); });
  chan.on('broadcast', { event: 'sig' }, onSig);
  chan.on('presence', { event: 'sync' }, () => {
    const st = chan.presenceState(), n = Object.keys(st).length;
    $('h-on').textContent = n + ' / 50 en ligne';
    if (!capChecked && me.id in st) { capChecked = true; if (n > 50 && prof.role !== 'admin') leaveCity(); }
  });
  chan.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: 'city_id=eq.' + cityId }, p => {
    if (!names[p.new.user_id]) sb.from('public_profiles').select('id,pseudo').then(r => { (r.data || []).forEach(x => names[x.id] = x.pseudo); addMsg(p.new); }); else addMsg(p.new);
  });
  chan.subscribe(s => { if (s === 'SUBSCRIBED') chan.track({ p: prof.pseudo }); });
}

/* ---------- Chat ---------- */
function addMsg(m) {
  const d = el('div'); d.appendChild(el('b', '', (names[m.user_id] || '?') + ' : ')); d.appendChild(document.createTextNode(m.body));
  const l = $('log'); l.appendChild(d); while (l.children.length > 60) l.firstChild.remove(); l.scrollTop = l.scrollHeight;
}
$('chat-in').addEventListener('keydown', async e => {
  e.stopPropagation();
  if (e.key !== 'Enter') return;
  const body = $('chat-in').value.trim(); if (!body) return; $('chat-in').value = '';
  const { error } = await sb.from('messages').insert({ user_id: me.id, city_id: cityId, zone: 'centre', body });
  if (error) toast('Message refusé.');
});

/* ---------- Commandes ---------- */
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  keys[e.key.toLowerCase()] = true; if (e.key.toLowerCase() === 'v') cycle(); if (e.key.toLowerCase() === 'e') P.mode = 0;
});
addEventListener('keyup', e => keys[e.key.toLowerCase()] = false);
function cycle() {
  const ok = m => m === 0 || isStaff() || owned.has(m === 1 ? 'scooter' : 'sportcar');
  let m = P.mode; for (let i = 0; i < 3; i++) { m = (m + 1) % 3; if (ok(m)) break; }
  if (m === P.mode) return toast('Achète un véhicule dans la Boutique.');
  P.mode = m;
}
$('b-veh').addEventListener('click', cycle);
$('b-off').addEventListener('click', () => { P.mode = 0; });
$('b-mic').addEventListener('click', toggleMic);
$('b-fs').addEventListener('click', () => { const d = document.documentElement; (d.requestFullscreen ? d.requestFullscreen() : Promise.reject()).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => toast('Plein écran indisponible ici.')); });
const st = $('stick'), kb = $('knob'); let origin = null;
st.addEventListener('touchstart', e => { const t = e.changedTouches[0]; origin = { x: t.clientX, y: t.clientY }; kb.style.display = 'block'; kb.style.left = origin.x - 45 + 'px'; kb.style.top = origin.y - 45 + 'px'; e.preventDefault(); }, { passive: false });
st.addEventListener('touchmove', e => { if (!origin) return; const t = e.changedTouches[0]; let dx = t.clientX - origin.x, dy = t.clientY - origin.y; const d = Math.hypot(dx, dy), m = 60; if (d > m) { dx = dx / d * m; dy = dy / d * m; } joy = { x: dx / m, y: dy / m }; e.preventDefault(); }, { passive: false });
const endJoy = () => { origin = null; joy = { x: 0, y: 0 }; kb.style.display = 'none'; };
st.addEventListener('touchend', endJoy); st.addEventListener('touchcancel', endJoy);

/* ---------- Boucle de jeu ---------- */
let last = 0, sendT = 0, capChecked = false, saveT = 0;
function loop(now) {
  if (!running) return;
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  let ix = (keys['arrowright'] || keys['d'] ? 1 : 0) - (keys['arrowleft'] || keys['q'] || keys['a'] ? 1 : 0) + joy.x;
  let iy = (keys['arrowdown'] || keys['s'] ? 1 : 0) - (keys['arrowup'] || keys['z'] || keys['w'] ? 1 : 0) + joy.y;
  if (window.CAM3D) { const c3 = Math.cos(window.CAM_YAW), s3 = Math.sin(window.CAM_YAW); [ix, iy] = [c3 * -iy - s3 * ix, s3 * -iy + c3 * ix]; }
  const mag = Math.min(1, Math.hypot(ix, iy)); const M = MODES[P.mode];
  const target = mag * M.s; P.sp += (target - P.sp) * Math.min(1, dt * (P.mode ? 3 : 10));
  if (mag > .05) {
    const h = Math.hypot(ix, iy) || 1; ix /= h; iy /= h; const a = Math.atan2(iy, ix);
    let da = a - P.ang; da = Math.atan2(Math.sin(da), Math.cos(da)); P.ang += da * Math.min(1, dt * (P.mode ? 6 : 14));
    const nx = P.x + Math.cos(P.ang) * P.sp * dt, ny = P.y + Math.sin(P.ang) * P.sp * dt, r = P.mode ? 28 : 18;
    if (!hit(nx, P.y, r)) P.x = nx; else P.sp *= .5;
    if (!hit(P.x, ny, r)) P.y = ny; else P.sp *= .5;
  }
  const ratio = P.sp / 340; P.zoomR += (ratio - P.zoomR) * Math.min(1, dt * 2); engine(ratio);
  $('h-mode').textContent = M.n + ' · ' + Math.round(P.sp * .36) + ' km/h';
  sendT += dt;
  if (chan && sendT > .12) { sendT = 0; chan.send({ type: 'broadcast', event: 'pos', payload: { id: me.id, p: prof.pseudo, x: Math.round(P.x), y: Math.round(P.y), a: +P.ang.toFixed(2), v: P.mode, c: (chr.appearance || {}).color || color } }); }
  for (const k in others) { const o = others[k]; if (now - o.seen > 6000) { delete others[k]; continue; } o.x += (o.tx - o.x) * .25; o.y += (o.ty - o.y) * .25; }
  voiceTick(); draw(); drawMini(); saveT += dt;
  if (saveT > 6) { saveT = 0; sb.rpc('save_position', { p_x: Math.round(P.x), p_y: Math.round(P.y) }).then(() => {}); }
  requestAnimationFrame(loop);
}

function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function body(x, y, ang, mode, c, name) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(0, 8, mode ? 40 : 20, mode ? 20 : 12, 0, 0, 7); ctx.fill();
  ctx.rotate(ang);
  if (mode === 0) {
    ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(0, 0, 10, 20, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = '#f1c9a5'; ctx.beginPath(); ctx.arc(3, 0, 10, 0, 7); ctx.fill();
    ctx.fillStyle = '#20222e'; ctx.beginPath(); ctx.arc(0, 0, 10, Math.PI * .55, Math.PI * 1.45); ctx.fill();
  } else {
    const l = mode === 1 ? 66 : 94, w = mode === 1 ? 26 : 46;
    ctx.fillStyle = 'rgba(255,246,192,.13)'; ctx.beginPath(); ctx.moveTo(l / 2, -w / 3); ctx.lineTo(l / 2 + 260, -110); ctx.lineTo(l / 2 + 260, 110); ctx.lineTo(l / 2, w / 3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#0b0d1a';
    if (mode === 2) [[-.3, -1], [.3, -1], [-.3, 1], [.3, 1]].forEach(([a, b]) => ctx.fillRect(a * l - 10, b * (w / 2 + 1) - 3, 20, 7)); else ctx.fillRect(-l / 2, -4, l, 8);
    ctx.fillStyle = c; rr(-l / 2, -w / 2, l, w, mode === 1 ? 12 : 14); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = 'rgba(15,22,52,.9)';
    if (mode === 2) { rr(l * .03, -w / 2 + 6, l * .26, w - 12, 7); ctx.fill(); rr(-l * .36, -w / 2 + 6, l * .17, w - 12, 6); ctx.fill(); }
    else { ctx.fillStyle = '#20222e'; ctx.beginPath(); ctx.arc(-l * .05, 0, 9, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#fff6c0'; ctx.fillRect(l / 2 - 6, -w / 2 + 3, 6, 7); ctx.fillRect(l / 2 - 6, w / 2 - 10, 6, 7);
  }
  ctx.restore();
  ctx.font = '600 16px Outfit,sans-serif'; ctx.textAlign = 'center';
  const tw = ctx.measureText(name).width + 18; ctx.fillStyle = 'rgba(7,10,28,.7)'; rr(x - tw / 2, y - 58, tw, 24, 12); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillText(name, x, y - 41);
}
function draw() {
  const z = Math.max(.7, Math.min(2.4, H / (215 + 300 * P.zoomR)));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = '#0e1230'; ctx.fillRect(0, 0, W, H);
  ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * (W / 2 - P.x * z), dpr * (H / 2 - P.y * z));
  const vx0 = P.x - W / 2 / z - 60, vx1 = P.x + W / 2 / z + 60, vy0 = P.y - H / 2 / z - 60, vy1 = P.y + H / 2 / z + 60;
  ctx.fillStyle = '#232842'; ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.strokeStyle = 'rgba(255,214,102,.55)'; ctx.lineWidth = 4; ctx.setLineDash([36, 28]);
  for (let i = 0; i <= N; i++) { const q = i * SEG; ctx.beginPath(); ctx.moveTo(q, 0); ctx.lineTo(q, SIZE); ctx.moveTo(0, q); ctx.lineTo(SIZE, q); ctx.stroke(); }
  ctx.setLineDash([]);
  for (const b of blocks) {
    if (b.x > vx1 || b.x + b.w < vx0 || b.y > vy1 || b.y + b.h < vy0) continue;
    ctx.fillStyle = '#4d5481'; ctx.fillRect(b.x - 14, b.y - 14, b.w + 28, b.h + 28);
    ctx.fillStyle = b.mil ? '#243d2f' : '#343a63'; ctx.fillRect(b.x, b.y, b.w, b.h);
    if (b.park) {
      ctx.fillStyle = '#1f7a52'; ctx.fillRect(b.x + 20, b.y + 20, b.w - 40, b.h - 40);
      for (let k = 0; k < 7; k++) { const tx = b.x + 60 + ((k * 97 + b.x) % (b.w - 120)), ty = b.y + 60 + ((k * 61 + b.y) % (b.h - 120)); ctx.fillStyle = '#145a3a'; ctx.beginPath(); ctx.arc(tx, ty, 26, 0, 7); ctx.fill(); ctx.fillStyle = '#2fae74'; ctx.beginPath(); ctx.arc(tx - 5, ty - 5, 17, 0, 7); ctx.fill(); }
      continue;
    }
    const x = b.x + 36, y = b.y + 36, w = b.w - 72, h = b.h - 72, col = b.mil ? '#4a6b55' : b.c;
    ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(x + 16, y + 22, w, h);
    ctx.fillStyle = col; ctx.fillRect(x, y + 18, w, h); ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(x, y + 18, w, h);
    for (let wx = 14; wx < w - 20; wx += 30) { ctx.fillStyle = ((wx / 30 + (b.x / SEG | 0)) | 0) % 3 ? '#ffd986' : '#2a2f55'; ctx.fillRect(x + wx, y + h + 4, 16, 9); }
    ctx.fillStyle = col; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = 3; ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fillRect(x + 18, y + 18, w - 36, h - 36);
    ctx.fillStyle = 'rgba(0,0,0,.25)'; for (let k = 0; k < 3; k++) ctx.fillRect(x + 34 + k * 64, y + 34 + (k % 2) * 40, 40, 28);
  }
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    const lx = i * SEG, ly = j * SEG; if (lx < vx0 || lx > vx1 || ly < vy0 || ly > vy1) continue;
    const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, 170); g.addColorStop(0, 'rgba(255,200,120,.28)'); g.addColorStop(1, 'rgba(255,200,120,0)');
    ctx.fillStyle = g; ctx.fillRect(lx - 170, ly - 170, 340, 340);
  }
  ctx.fillStyle = '#ffb020'; ctx.font = '800 40px Unbounded,sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('BASE MILITAIRE', SEG * 8.5, SEG * 7 + 40); ctx.fillStyle = '#19d3ff'; ctx.fillText('AURA CITY', SEG * 2.5, 60);
  for (const k in others) { const o = others[k]; body(o.x, o.y, o.a || 0, o.v || 0, o.c || '#fff', o.n || '?'); }
  ctx.strokeStyle = 'rgba(25,211,255,.85)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(P.x, P.y, (P.mode ? 62 : 34) + 3 * Math.sin(performance.now() / 250), 0, 7); ctx.stroke();
  body(P.x, P.y, P.ang, P.mode, (chr.appearance || {}).color || color, prof.pseudo);
}

/* ---------- Voix de proximité (WebRTC, gratuit) ---------- */
const peers = {}; let micStream = null, micOn = false;
const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
const sig = (to, type, data) => chan.send({ type: 'broadcast', event: 'sig', payload: { from: me.id, to, type, data } });
const myTrack = () => micStream && micStream.getAudioTracks()[0];
function peerFor(id, init) {
  if (peers[id]) return peers[id];
  const pc = new RTCPeerConnection(ICE), o = { pc, cand: [], audio: null, sender: null }; peers[id] = o;
  pc.onicecandidate = e => { if (e.candidate) sig(id, 'ice', e.candidate); };
  pc.ontrack = e => { if (!o.audio) { o.audio = new Audio(); o.audio.autoplay = true; o.audio.playsInline = true; } o.audio.srcObject = e.streams[0]; o.audio.play().catch(() => {}); };
  pc.onconnectionstatechange = () => { if (['failed', 'closed'].includes(pc.connectionState)) dropPeer(id); };
  if (init) { const t = pc.addTransceiver('audio', { direction: 'sendrecv' }); o.sender = t.sender; if (myTrack()) t.sender.replaceTrack(myTrack()); }
  return o;
}
function dropPeer(id) { const o = peers[id]; if (!o) return; try { o.pc.close(); } catch (e) {} if (o.audio) { o.audio.srcObject = null; } delete peers[id]; }
async function call(id) { const o = peerFor(id, true); const off = await o.pc.createOffer(); await o.pc.setLocalDescription(off); sig(id, 'offer', off); }
function flush(o) { o.cand.splice(0).forEach(c => o.pc.addIceCandidate(c).catch(() => {})); }
async function onSig({ payload: s }) {
  if (s.to !== me.id) return;
  try {
    if (s.type === 'offer') {
      const o = peerFor(s.from, false); await o.pc.setRemoteDescription(s.data);
      const t = o.pc.getTransceivers()[0]; if (t) { t.direction = 'sendrecv'; o.sender = t.sender; if (myTrack()) await t.sender.replaceTrack(myTrack()); }
      flush(o); const a = await o.pc.createAnswer(); await o.pc.setLocalDescription(a); sig(s.from, 'answer', a);
    } else if (s.type === 'answer' && peers[s.from]) { await peers[s.from].pc.setRemoteDescription(s.data); flush(peers[s.from]); }
    else if (s.type === 'ice' && peers[s.from]) { const o = peers[s.from]; if (o.pc.remoteDescription) await o.pc.addIceCandidate(s.data); else o.cand.push(s.data); }
  } catch (e) {}
}
function maybeCall(p) { if (p.id === me.id || peers[p.id] || me.id > p.id || Object.keys(peers).length >= 6) return; if (Math.hypot(p.x - P.x, p.y - P.y) < 800) call(p.id).catch(() => dropPeer(p.id)); }
function voiceTick() {
  for (const id in peers) { const o = peers[id], q = others[id]; if (!q) { if (o.audio) o.audio.volume = 0; continue; }
    const d = Math.hypot(q.x - P.x, q.y - P.y); if (o.audio) o.audio.volume = Math.max(0, Math.min(1, 1 - d / 900)); if (d > 1500) dropPeer(id); }
}
async function toggleMic() {
  if (!micStream) {
    try { micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch (e) { return toast('Micro refusé ou introuvable. Autorise-le dans ton navigateur, ou utilise le chat.'); }
    micOn = true; for (const id in peers) if (peers[id].sender) peers[id].sender.replaceTrack(myTrack()).catch(() => {});
  } else { micOn = !micOn; micStream.getAudioTracks().forEach(t => t.enabled = micOn); }
  $('b-mic').textContent = micOn ? 'Micro actif' : 'Micro coupé';
}

/* ---------- Boutique, signalement, minicarte ---------- */
let owned = new Set();
const isStaff = () => prof.role === 'admin' || prof.role === 'moderator';
async function refreshChar() {
  chr = (await sb.from('characters').select('*').eq('user_id', me.id).single()).data;
  const inv = (await sb.from('inventory').select('item_id').eq('character_id', chr.id)).data || [];
  owned = new Set(inv.map(x => x.item_id));
  $('h-cash').textContent = chr.money + ' $ · ' + chr.coins + ' coins'; $('h-lv').textContent = 'Niv. ' + chr.level;
}
function openModal(title, build) {
  const b = $('mbox'); b.replaceChildren(el('h2', '', title)); build(b);
  const c = el('button', 'btn ghost', 'Fermer'); c.type = 'button'; c.addEventListener('click', () => $('modal').hidden = true);
  b.appendChild(c); $('modal').hidden = false;
}
async function openShop() {
  const items = (await sb.from('items').select('*').eq('is_active', true).order('price_money')).data || [];
  await refreshChar();
  openModal('Boutique', b => {
    b.appendChild(el('p', 'muted', chr.money + ' $ · ' + chr.coins + ' State coins'));
    items.forEach(i => {
      const r = el('div', 'row'), t = el('div'), a = el('div');
      t.appendChild(el('b', '', i.label));
      t.appendChild(el('div', 'muted', (i.kind === 'weapon' ? 'Arme' : i.kind === 'vehicle' ? 'Véhicule' : 'Objet') + ' · niveau ' + i.min_level + (owned.has(i.id) ? ' · possédé' : '')));
      [['money', i.price_money, ' $'], ['coins', i.price_coins, ' coins']].forEach(([w, pr, u]) => {
        if (pr <= 0) return;
        const k = el('button', 'btn', pr + u); k.type = 'button'; k.style.margin = '.2rem';
        k.addEventListener('click', async () => { const { error } = await sb.rpc('buy_item', { p_item: i.id, p_with: w }); if (error) return toast(error.message); toast('Acheté : ' + i.label); openShop(); });
        a.appendChild(k);
      });
      r.append(t, a); b.appendChild(r);
    });
  });
}
function openReport() {
  openModal('Signaler un joueur', b => {
    const s = el('select'); Object.keys(others).forEach(id => { const o = el('option', '', others[id].n || '?'); o.value = id; s.appendChild(o); });
    if (!s.children.length) return void b.appendChild(el('p', 'muted', 'Aucun joueur en ligne près de toi à signaler.'));
    const t = el('input'); t.placeholder = 'Raison (3 caractères minimum)'; t.maxLength = 500;
    const k = el('button', 'btn', 'Envoyer'); k.type = 'button';
    k.addEventListener('click', async () => { const { error } = await sb.rpc('create_report', { p_target: s.value, p_reason: t.value.trim() }); if (error) return toast(error.message); $('modal').hidden = true; toast('Signalement envoyé à la modération.'); });
    b.append(s, t, k);
  });
}
$('b-shop').addEventListener('click', openShop);
$('b-rep').addEventListener('click', openReport);
const mc = $('mini').getContext('2d');
function drawMini() {
  const R = 700, S = 120 / (2 * R);
  mc.fillStyle = '#232842'; mc.fillRect(0, 0, 120, 120);
  for (const b of blocks) { const x = (b.x - P.x + R) * S, y = (b.y - P.y + R) * S; if (x > 120 || y > 120 || x + b.w * S < 0 || y + b.h * S < 0) continue; mc.fillStyle = b.mil ? '#243d2f' : b.park ? '#1f7a52' : '#4d5481'; mc.fillRect(x, y, b.w * S, b.h * S); }
  mc.fillStyle = '#fff'; for (const k in others) mc.fillRect((others[k].x - P.x + R) * S - 2, (others[k].y - P.y + R) * S - 2, 4, 4);
  mc.fillStyle = '#19d3ff'; mc.beginPath(); mc.arc(60, 60, 5, 0, 7); mc.fill();
}

function leaveCity() {
  running = false; for (const id in peers) dropPeer(id); for (const k in others) delete others[k];
  if (chan) { sb.removeChannel(chan); chan = null; }
  screen('ready'); toast('La ville est pleine (50 joueurs maximum). Réessaie dans un moment.');
}
start();
