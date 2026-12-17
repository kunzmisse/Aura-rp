const sb = supabase.createClient(AURA_CONFIG.url, AURA_CONFIG.key);
const $ = id => document.getElementById(id);
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
let prof = null;
function toast(m) { const t = $('toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => t.style.display = 'none', 4500); }
async function run(p) { const { error } = await p; if (error) return toast(error.message); load(); }
function btn(txt, fn, g) { const b = el('button', g ? 'g' : '', txt); b.type = 'button'; b.addEventListener('click', fn); return b; }

async function init() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return void ($('msg').textContent = 'Connecte-toi d’abord depuis la page du jeu, puis reviens ici.');
  prof = (await sb.from('profiles').select('*').eq('id', session.user.id).single()).data;
  if (!prof || !['admin', 'moderator'].includes(prof.role)) return void ($('msg').textContent = 'Accès réservé à l’équipe.');
  $('msg').hidden = true; $('app').hidden = false; $('who').textContent = prof.pseudo + ' (' + prof.role + ')';
  load();
}
async function load() {
  const admin = prof.role === 'admin'; $('adm').hidden = !admin;
  const [ps, cs, ct, rp] = await Promise.all([
    sb.from('profiles').select('id,pseudo,role').order('created_at', { ascending: false }),
    sb.from('characters').select('*'), sb.from('cities').select('id,name'),
    sb.from('reports').select('*').neq('status', 'closed').order('created_at', { ascending: false })
  ]);
  const names = {}; (ps.data || []).forEach(x => names[x.id] = x.pseudo);
  if (admin) {
    const s = await sb.rpc('admin_stats');
    if (!s.error) { $('stats').replaceChildren(); [['users', 'Comptes'], ['characters', 'Personnages'], ['cities', 'Villes'], ['open_reports', 'Signalements ouverts']].forEach(([k, l]) => { const d = el('div', 'stat'); d.appendChild(el('b', '', String(s.data[k]))); d.appendChild(el('span', 'muted', l)); $('stats').appendChild(d); }); }
    const cur = $('city').value; $('city').replaceChildren(...(ct.data || []).map(c => { const o = el('option', '', c.name); o.value = c.id; return o; })); if (cur) $('city').value = cur;
    const box = $('players'); box.replaceChildren();
    (ps.data || []).forEach(u => {
      const c = (cs.data || []).find(x => x.user_id === u.id), l = el('div', 'line'), t = el('div');
      t.appendChild(el('b', '', u.pseudo + ' · ' + u.role));
      t.appendChild(el('div', 'muted', c ? c.first_name + ' ' + c.last_name + ' · niv. ' + c.level + ' · ' + c.money + ' $ · ' + c.coins + ' coins' : 'Pas de personnage'));
      const a = el('div');
      if (c) a.appendChild(btn('Coins', () => { const v = parseInt(prompt('Coins à ajouter (négatif pour retirer) :', '100'), 10); if (v) run(sb.rpc('admin_credit_coins', { p_user: u.id, p_amount: v, p_note: 'Admin' })); }));
      if (c) a.appendChild(btn('Argent', () => { const v = parseInt(prompt('Argent à ajouter en $ (négatif pour retirer) :', '5000'), 10); if (v) run(sb.rpc('admin_credit_money', { p_user: u.id, p_amount: v, p_note: 'Admin' })); }));
      if (u.id !== prof.id) {
        a.appendChild(btn(u.role === 'moderator' ? 'Retirer modo' : 'Nommer modo', () => run(sb.rpc('admin_set_role', { p_user: u.id, p_role: u.role === 'moderator' ? 'player' : 'moderator' })), true));
        if (u.role === 'moderator') { a.appendChild(btn('+ ville', () => run(sb.rpc('admin_assign_city_mod', { p_user: u.id, p_city: $('city').value, p_on: true })), true)); a.appendChild(btn('− ville', () => run(sb.rpc('admin_assign_city_mod', { p_user: u.id, p_city: $('city').value, p_on: false })), true)); }
      }
      l.append(t, a); box.appendChild(l);
    });
  }
  const rb = $('reports'); rb.replaceChildren();
  if (!(rp.data || []).length) rb.appendChild(el('p', 'muted', 'Aucun signalement en cours.'));
  (rp.data || []).forEach(r => {
    const l = el('div', 'line'), t = el('div');
    t.appendChild(el('b', '', (names[r.reporter_id] || '?') + ' signale ' + (names[r.target_id] || 'un joueur') + ' · ' + r.status));
    t.appendChild(el('div', 'muted', r.reason + ' · ' + new Date(r.created_at).toLocaleString('fr-FR')));
    const ctx = Array.isArray(r.context) ? r.context.map(m => (names[m.user] || '?') + ' : ' + m.body).join('\n') : '';
    if (ctx) { const d = el('details'); d.appendChild(el('summary', 'muted', 'Derniers messages')); const p = el('pre', 'muted', ctx); p.style.whiteSpace = 'pre-wrap'; d.appendChild(p); t.appendChild(d); }
    const a = el('div');
    if (r.status === 'new') a.appendChild(btn('Prendre en charge', () => run(sb.rpc('claim_report', { p_id: r.id }))));
    if (r.x != null) { const g = el('a', 'b g', 'Aller sur place'); g.href = 'jeu.html?tp=' + r.x + ',' + r.y; a.appendChild(g); }
    a.appendChild(btn('Clore', () => { const n = prompt('Note de clôture :', 'Traité'); if (n !== null) run(sb.rpc('close_report', { p_id: r.id, p_note: n })); }));
    l.append(t, a); rb.appendChild(l);
  });
}
init();
