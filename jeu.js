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
  screen('none'); $('game').hidden = false; document.body.classList.add('playing');
  $('h-who').textContent = prof.pseudo; resize(); await joinCity();
  if (!running) { running = true; last = performance.now(); requestAnimationFrame(loop); }
});
async function joinCity() {
  const { data } = await sb.from('public_profiles').select('id,pseudo'); (data || []).forEach(x => names[x.id] = x.pseudo);
  const { data: old } = await sb.from('messages').select('*').eq('city_id', cityId).order('created_at', { ascending: false }).limit(30);
  $('log').replaceChildren(); (old || []).reverse().forEach(addMsg);
  chan = sb.channel('city-' + cityId, { config: { presence: { key: me.id } } });
  chan.on('broadcast', { event: 'pos' }, ({ payload: p }) => {
    const o = others[p.id] || (others[p.id] = { x: p.x, y: p.y });
    Object.assign(o, { tx: p.x, ty: p.y, a: p.a, v: p.v, c: p.c, n: p.p, seen: performance.now() });
  });
  chan.on('presence', { event: 'leave' }, ({ key }) => delete others[key]);
  chan.on('presence', { event: 'sync' }, () => $('h-on').textContent = Object.keys(chan.presenceState()).length + ' en ligne');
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
  keys[e.key.toLowerCase()] = true; if (e.key.toLowerCase() === 'v') cycle();
});
addEventListener('keyup', e => keys[e.key.toLowerCase()] = false);
function cycle() { P.mode = (P.mode + 1) % MODES.length; }
$('b-veh').addEventListener('click', cycle);
$('b-fs').addEventListener('click', () => { const d = document.documentElement; (d.requestFullscreen ? d.requestFullscreen() : Promise.reject()).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => toast('Plein écran indisponible ici.')); });
const st = $('stick'), kb = $('knob'); let origin = null;
st.addEventListener('touchstart', e => { const t = e.changedTouches[0]; origin = { x: t.clientX, y: t.clientY }; kb.style.display = 'block'; kb.style.left = origin.x - 45 + 'px'; kb.style.top = origin.y - 45 + 'px'; e.preventDefault(); }, { passive: false });
st.addEventListener('touchmove', e => { if (!origin) return; const t = e.changedTouches[0]; let dx = t.clientX - origin.x, dy = t.clientY - origin.y; const d = Math.hypot(dx, dy), m = 60; if (d > m) { dx = dx / d * m; dy = dy / d * m; } joy = { x: dx / m, y: dy / m }; e.preventDefault(); }, { passive: false });
const endJoy = () => { origin = null; joy = { x: 0, y: 0 }; kb.style.display = 'none'; };
st.addEventListener('touchend', endJoy); st.addEventListener('touchcancel', endJoy);

/* ---------- Boucle de jeu ---------- */
let last = 0, sendT = 0;
function loop(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  let ix = (keys['arrowright'] || keys['d'] ? 1 : 0) - (keys['arrowleft'] || keys['q'] || keys['a'] ? 1 : 0) + joy.x;
  let iy = (keys['arrowdown'] || keys['s'] ? 1 : 0) - (keys['arrowup'] || keys['z'] || keys['w'] ? 1 : 0) + joy.y;
  const mag = Math.min(1, Math.hypot(ix, iy)); const M = MODES[P.mode];
  const target = mag * M.s; P.sp += (target - P.sp) * Math.min(1, dt * (P.mode ? 3 : 10));
  if (mag > .05) {
    const h = Math.hypot(ix, iy) || 1; ix /= h; iy /= h; const a = Math.atan2(iy, ix);
    let da = a - P.ang; da = Math.atan2(Math.sin(da), Math.cos(da)); P.ang += da * Math.min(1, dt * (P.mode ? 6 : 14));
    const nx = P.x + Math.cos(P.ang) * P.sp * dt, ny = P.y + Math.sin(P.ang) * P.sp * dt, r = P.mode ? 22 : 14;
    if (!hit(nx, P.y, r)) P.x = nx; else P.sp *= .5;
    if (!hit(P.x, ny, r)) P.y = ny; else P.sp *= .5;
  }
  const ratio = P.sp / 340; P.zoomR += (ratio - P.zoomR) * Math.min(1, dt * 2); engine(ratio);
  $('h-mode').textContent = M.n + ' · ' + Math.round(P.sp * .36) + ' km/h';
  sendT += dt;
  if (chan && sendT > .12) { sendT = 0; chan.send({ type: 'broadcast', event: 'pos', payload: { id: me.id, p: prof.pseudo, x: Math.round(P.x), y: Math.round(P.y), a: +P.ang.toFixed(2), v: P.mode, c: (chr.appearance || {}).color || color } }); }
  for (const k in others) { const o = others[k]; if (now - o.seen > 6000) { delete others[k]; continue; } o.x += (o.tx - o.x) * .25; o.y += (o.ty - o.y) * .25; }
  draw(); requestAnimationFrame(loop);
}

function body(x, y, ang, mode, c, name) {
  ctx.save(); ctx.translate(x, y); ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(0, 6, 20, 12, 0, 0, 7); ctx.fill();
  ctx.rotate(ang);
  if (mode === 0) { ctx.rotate(-ang); ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, 0, 14, 0, 7); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke(); }
  else { const l = mode === 1 ? 44 : 64, w = mode === 1 ? 18 : 34; ctx.fillStyle = c; ctx.fillRect(-l / 2, -w / 2, l, w); ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fillRect(l / 6, -w / 2 + 3, l / 4, w - 6); }
  ctx.restore();
  ctx.fillStyle = '#fff'; ctx.font = '600 14px Outfit,sans-serif'; ctx.textAlign = 'center'; ctx.fillText(name, x, y - 28);
}
function draw() {
  const z = Math.min(W, H) / (620 + 560 * P.zoomR);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = '#10142e'; ctx.fillRect(0, 0, W, H);
  ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * (W / 2 - P.x * z), dpr * (H / 2 - P.y * z));
  const vx0 = P.x - W / 2 / z - 40, vx1 = P.x + W / 2 / z + 40, vy0 = P.y - H / 2 / z - 40, vy1 = P.y + H / 2 / z + 40;
  ctx.fillStyle = '#1b2040'; ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 4; ctx.setLineDash([30, 30]);
  for (let i = 0; i <= N; i++) { const p = i * SEG; ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, SIZE); ctx.moveTo(0, p); ctx.lineTo(SIZE, p); ctx.stroke(); }
  ctx.setLineDash([]);
  for (const b of blocks) {
    if (b.x > vx1 || b.x + b.w < vx0 || b.y > vy1 || b.y + b.h < vy0) continue;
    ctx.fillStyle = b.mil ? '#1b3b2a' : '#262d52'; ctx.fillRect(b.x, b.y, b.w, b.h);
    if (b.park) { ctx.fillStyle = '#1f7a52'; ctx.fillRect(b.x + 24, b.y + 24, b.w - 48, b.h - 48); continue; }
    ctx.fillStyle = b.mil ? '#3f5f4a' : b.c; ctx.fillRect(b.x + 36, b.y + 36, b.w - 72, b.h - 72);
    ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(b.x + 52, b.y + 52, b.w - 104, b.h - 104);
  }
  ctx.fillStyle = '#ffb020'; ctx.font = '800 40px Unbounded,sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('BASE MILITAIRE', SEG * 8.5, SEG * 7 + 40); ctx.fillStyle = '#19d3ff'; ctx.fillText('AURA CITY', SEG * 2.5, 60);
  for (const k in others) { const o = others[k]; body(o.x, o.y, o.a || 0, o.v || 0, o.c || '#fff', o.n || '?'); }
  body(P.x, P.y, P.ang, P.mode, (chr.appearance || {}).color || color, prof.pseudo);
}

start();
