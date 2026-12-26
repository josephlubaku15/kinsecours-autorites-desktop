/* KinSecours – Espace autorités (centre de contrôle, postes, agents) – Firebase */
'use strict';
const CFG = window.KS_CONFIG;
firebase.initializeApp(CFG);
const auth = firebase.auth();
const db = firebase.firestore();
const TS = () => firebase.firestore.FieldValue.serverTimestamp();
const newId = () => Date.now() * 1000 + Math.floor(Math.random() * 1000);
/** Document Firestore -> objet simple (dates en ISO, identifiant numérique si possible). */
function plain(doc) {
  const d = doc.data({ serverTimestamps: 'estimate' }) || {};
  const o = { id: /^\d+$/.test(doc.id) ? Number(doc.id) : doc.id };
  for (const [k, v] of Object.entries(d)) o[k] = v && typeof v.toDate === 'function' ? v.toDate().toISOString() : v;
  return o;
}
const rows = (snap) => snap.docs.map(plain);
const ICONS = window.KS_ICONS;
Object.assign(ICONS, {
  soleil: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  oeil: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  oeilbarre: '<path d="M10.6 5.1A10.9 10.9 0 0 1 12 5c6.4 0 10 7 10 7a17.8 17.8 0 0 1-3.2 4.2M6.6 6.6A17.6 17.6 0 0 0 2 12s3.6 7 10 7a10.6 10.6 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18"/>',
  fleche: '<path d="M5 12h14M13 6l6 6-6 6"/>',
});

// ---------- Thème clair / sombre ----------
const Theme = {
  mq: window.matchMedia('(prefers-color-scheme: dark)'),
  mode() { try { return localStorage.getItem('ks_theme') || 'system'; } catch (e) { return 'system'; } },
  dark() { const m = this.mode(); return m === 'dark' || (m === 'system' && this.mq.matches); },
  apply() { document.documentElement.dataset.theme = this.dark() ? 'dark' : 'light'; const mt = document.querySelector('meta[name=theme-color]'); if (mt) mt.content = this.dark() ? '#0D1730' : '#0B1F4B'; },
  toggle() { try { localStorage.setItem('ks_theme', this.dark() ? 'light' : 'dark'); } catch (e) {} this.apply(); onThemeChange(); },
};
Theme.apply();
Theme.mq.addEventListener?.('change', () => { if (Theme.mode() === 'system') { Theme.apply(); onThemeChange(); } });
const themeBtn = () => `<button type="button" class="themebtn" data-theme-toggle title="${Theme.dark() ? 'Passer en mode clair' : 'Passer en mode sombre'}" aria-label="${Theme.dark() ? 'Passer en mode clair' : 'Passer en mode sombre'}">${ic(Theme.dark() ? 'soleil' : 'lune', 19)}</button>`;
document.addEventListener('click', (e) => { if (e.target.closest('[data-theme-toggle]')) Theme.toggle(); });
function onThemeChange() {
  $$('[data-theme-toggle]').forEach((b) => { b.outerHTML = themeBtn(); });
  if (S.me) route(); // redessine les cartes avec le bon fond
}
const COMMUNES = ['Bandalungwa', 'Barumbu', 'Bumbu', 'Gombe', 'Kalamu', 'Kasa-Vubu', 'Kimbanseke', 'Kinshasa', 'Kintambo', 'Kisenso', 'Lemba', 'Limete',
  'Lingwala', 'Makala', 'Maluku', 'Masina', 'Matete', 'Mont-Ngafula', "N'djili", 'Ngaba', 'Ngaliema', 'Ngiri-Ngiri', "N'sele", 'Selembao'];
const KINDS = { sos: 'SOS', enlevement: 'Enlèvement', agression: 'Agression', vol: 'Vol / braquage', incendie: 'Incendie', accident: 'Accident',
  medical: 'Urgence médicale', abus: "Abus d'agent", autre: 'Autre' };
const STATUS = { nouvelle: 'En attente', prise_en_charge: 'Prise en charge', cloturee: 'Clôturée', fausse_alerte: 'Fausse alerte', annulee: 'Annulée' };
const ROLES = { citizen: 'Citoyen', agent: 'Agent', chef: 'Chef de poste', superadmin: 'Centre de contrôle' };
const PLACE_KINDS = { police: 'Police', hopital: 'Hôpital', pompiers: 'Pompiers', administration: 'Administration', justice: 'Justice' };
const NUM_CATS = { police: 'Police', secours: 'Secours', pompiers: 'Pompiers', sante: 'Santé', abus: 'Abus', autre: 'Autre' };
const KIN = [-4.35, 15.31];
const TILES = () => Theme.dark() ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png' : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';
const ATTR = '© contributeurs <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · © <a href="https://carto.com/attributions">CARTO</a>';

const S = { me: null, alerts: [], places: [], ack: new Set(JSON.parse(localStorage.getItem('ks_ack') || '[]')),
  sound: localStorage.getItem('ks_sound') !== '0', audioOk: false, online: true, tab: 'attente', maps: [], timers: [], channel: null, route: '' };

// ---------- Outils ----------
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ic = (n, s = 20, c) => `<svg class="i" viewBox="0 0 24 24" style="width:${s}px;height:${s}px${c ? ';color:' + c : ''}" aria-hidden="true">${ICONS[n] || ''}</svg>`;
const pill = (st) => `<span class="pill p-${esc(st)}">${esc(STATUS[st] || st)}</span>`;
const initials = (n) => (n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
const isSuper = () => S.me?.role === 'superadmin';
const isManager = () => ['chef', 'superadmin'].includes(S.me?.role);
function ago(t) {
  const s = Math.max(0, (Date.now() - new Date(t).getTime()) / 1000);
  if (s < 60) return `il y a ${Math.floor(s)} s`;
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
  return fmtDate(t);
}
const fmtDate = (t) => t ? new Date(t).toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
const fmtFull = (t) => new Date(t).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const dur = (a, b) => { const m = Math.round((new Date(b) - new Date(a)) / 60000); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
function toast(msg, ms = 3200) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), ms); }
function errMsg(e) {
  const c = (e && e.code) || '';
  const m = (e && e.message) || String(e);
  if (/invalid-credential|wrong-password|user-not-found|invalid-login/.test(c)) return 'E-mail ou mot de passe incorrect.';
  if (/email-already-in-use/.test(c)) return 'Cette adresse e-mail a déjà un compte.';
  if (/weak-password/.test(c)) return 'Mot de passe trop faible (8 caractères minimum).';
  if (/invalid-email/.test(c)) return 'Adresse e-mail invalide.';
  if (/too-many-requests/.test(c)) return "Trop d'essais. Patientez quelques minutes.";
  if (/network-request-failed|unavailable/.test(c) || /Failed to fetch|NetworkError/i.test(m)) return 'Pas de connexion internet. Réessayez.';
  if (/permission-denied/.test(c)) return "Action refusée : votre compte n'a pas ce droit.";
  if (/failed-precondition/.test(c) && /index/i.test(m)) return 'Index de la base en cours de création. Réessayez dans quelques minutes.';
  return m;
}
/** Journal d'administration (qui a fait quoi). */
function logRef(batch, action, target, detail = '') {
  batch.set(db.collection('admin_log').doc(String(newId())), { by: S.me.id, actor_name: S.me.full_name, action, target: String(target || ''), detail: String(detail || ''), at: TS() });
}
function modal(title, inner, onOk, okLabel = 'Enregistrer', okClass = '') {
  const bg = document.createElement('div'); bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><h3>${esc(title)}</h3><div class="mbody">${inner}</div>
    <div class="err" hidden></div><div class="acts"><button class="btn ghost" data-x>Annuler</button>${onOk ? `<button class="btn ${okClass}" data-ok>${esc(okLabel)}</button>` : ''}</div></div>`;
  document.body.appendChild(bg);
  const close = () => bg.remove();
  bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('[data-x]')) close(); });
  if (onOk) $('[data-ok]', bg).addEventListener('click', async () => {
    const b = $('[data-ok]', bg); b.disabled = true; $('.err', bg).hidden = true;
    try { await onOk(bg); close(); } catch (e) { $('.err', bg).textContent = errMsg(e); $('.err', bg).hidden = false; b.disabled = false; }
  });
  setTimeout(() => $('input,select,textarea', bg)?.focus(), 30);
  return bg;
}
const val = (root, sel) => ($(sel, root)?.value ?? '').trim();
const opts = (obj, cur) => Object.entries(obj).map(([k, v]) => `<option value="${esc(k)}"${k === cur ? ' selected' : ''}>${esc(v)}</option>`).join('');
const communeOpts = (cur, empty = '') => (empty ? `<option value="">${esc(empty)}</option>` : '') + COMMUNES.map((c) => `<option${c === cur ? ' selected' : ''}>${esc(c)}</option>`).join('');

// ---------- Sonnerie (sirène générée, aucun fichier) ----------
const Alarm = {
  ctx: null, timer: null,
  unlock() { try { this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)(); this.ctx.resume(); S.audioOk = true; } catch (e) {} renderSoundBar(); },
  beep() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'square'; o.frequency.setValueAtTime(880, t); o.frequency.linearRampToValueAtTime(1320, t + 0.45); o.frequency.linearRampToValueAtTime(880, t + 0.9);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.05); g.gain.setValueAtTime(0.25, t + 0.85); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
    o.connect(g).connect(this.ctx.destination); o.start(t); o.stop(t + 1);
  },
  start() { if (this.timer || !S.sound) return; this.beep(); this.timer = setInterval(() => this.beep(), 1200); },
  stop() { clearInterval(this.timer); this.timer = null; },
};
function pendingUnacked() { return S.alerts.filter((a) => a.status === 'nouvelle' && !S.ack.has(a.id)); }
function syncAlarm() {
  const p = pendingUnacked();
  if (p.length && S.sound) Alarm.start(); else Alarm.stop();
  document.title = p.length ? `(${p.length}) 🔴 Nouvelle alerte – KinSecours` : 'KinSecours – Espace autorités';
  const b = $('#badge-alertes'); if (b) { const n = S.alerts.filter((a) => a.status === 'nouvelle').length; b.textContent = n; b.hidden = !n; }
}
function ack(id) { S.ack.add(id); localStorage.setItem('ks_ack', JSON.stringify([...S.ack].slice(-500))); syncAlarm(); }
function renderSoundBar() {
  const el = $('#soundbar'); if (!el) return;
  el.innerHTML = S.audioOk ? '' : `<div class="soundbar">${ic('son', 20)}<span style="flex:1">Le navigateur bloque le son tant que vous n'avez pas cliqué. Activez la sonnerie pour entendre chaque nouvelle alerte.</span>
    <button class="btn navy sm" id="unlock">Activer la sonnerie</button></div>`;
  $('#unlock', el)?.addEventListener('click', () => { Alarm.unlock(); if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); syncAlarm(); });
}
function notifyNew(a) {
  try {
    if ('Notification' in window && Notification.permission === 'granted') {
      const n = new Notification(`Nouvelle alerte ${a.code || ''} · ${KINDS[a.kind] || a.kind}`, { body: `${a.commune || 'Commune inconnue'} · ${a.anonymous ? 'Anonyme' : (a.citizen_name || '')}`, icon: 'icon-192.png', requireInteraction: true, tag: 'ks-' + a.id });
      n.onclick = () => { window.focus(); location.hash = '#/alerte/' + a.id; n.close(); };
    }
  } catch (e) {}
}

// ---------- Données ----------
/** Alertes visibles par ce compte depuis [days] jours (le centre voit tout, un poste voit sa commune). */
function alertsQuery(days) {
  let q = db.collection('alerts');
  if (!isSuper() && S.me.commune) q = q.where('commune', '==', S.me.commune);
  return q.where('created_at', '>=', new Date(Date.now() - days * 86400000)).orderBy('created_at', 'desc').limit(1000);
}
async function loadPlaces() {
  S.places = rows(await db.collection('places').get()).sort((a, b) => (a.commune || '').localeCompare(b.commune || '') || (a.name || '').localeCompare(b.name || ''));
}
function upsertAlert(a) {
  const i = S.alerts.findIndex((x) => x.id === a.id);
  const isNew = i < 0;
  if (isNew) S.alerts.unshift(a); else S.alerts[i] = { ...S.alerts[i], ...a };
  if (isNew && a.status === 'nouvelle') notifyNew(a);
  syncAlarm();
}
function startRealtime() {
  if (S.channel) S.channel();
  let first = true;
  S.channel = alertsQuery(7).onSnapshot({ includeMetadataChanges: true }, (snap) => {
    const online = !snap.metadata.fromCache;
    if (online !== S.online) { S.online = online; const l = $('#live'); if (l) l.outerHTML = liveHtml(); }
    if (first) { first = false; S.alerts = rows(snap); syncAlarm(); refreshView('poll'); return; }
    snap.docChanges().forEach((ch) => {
      const a = plain(ch.doc);
      if (ch.type === 'removed') { S.alerts = S.alerts.filter((x) => x.id !== a.id); return; }
      upsertAlert(a); refreshView('alert', a.id);
    });
  }, (e) => { S.online = false; const l = $('#live'); if (l) l.outerHTML = liveHtml(); toast(errMsg(e), 6000); });
  // Rafraîchit l'affichage (délais « il y a … ») toutes les 20 s
  S.timers.push(setInterval(() => refreshView('poll'), 20000));
}
const liveHtml = () => `<span id="live" class="live${S.online ? '' : ' off'}"><i></i>${S.online ? 'En direct' : 'Reconnexion…'}</span>`;

// ---------- Mise en page ----------
const NAV = [['centre', 'Centre de contrôle', 'centre'], ['alertes', 'Alertes', 'alertes'], ['lieux', 'Lieux de la carte', 'carte'],
  ['postes', 'Postes et agents', 'agents'], ['numeros', "Numéros d'urgence", 'telephone'], ['citoyens', 'Citoyens', 'profil'], ['stats', 'Statistiques et journal', 'stats']];
function shell(active, title, sub, right, body) {
  const nav = NAV.filter(([k]) => !(['citoyens', 'postes'].includes(k) && !isManager()))
    .map(([k, t, i]) => `<a href="#/${k}" class="${k === active ? 'on' : ''}"${k === active ? ' aria-current="page"' : ''}>${ic(i)}<span>${esc(t)}</span>${k === 'alertes' ? '<em id="badge-alertes" class="badge" hidden></em>' : ''}</a>`).join('');
  const scope = S.me.role === 'superadmin' ? 'tout Kinshasa' : (S.me.commune || 'toutes communes');
  $('#app').innerHTML = `<div class="layout"><aside class="side"><a class="brand" href="#/centre"><img src="logo-160.png" alt=""><span><b>Kin<span>Secours</span></b><small>Espace autorités</small></span></a>
    <nav class="menu" aria-label="Menu"><div class="sec">Opérations</div>${nav}</nav>
    <div class="me"><span class="avatar">${esc(initials(S.me.full_name))}</span><span class="who"><strong>${esc(S.me.full_name)}</strong><span>${esc(ROLES[S.me.role])} · ${esc(scope)}</span></span>
    <button id="logout" title="Se déconnecter" aria-label="Se déconnecter">${ic('deconnexion', 19)}</button></div></aside>
    <main><header class="top"><div><h1>${esc(title)}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="right">${right || ''}${liveHtml()}${themeBtn()}</div></header>
    <div class="content"><div id="soundbar"></div>${body}</div></main></div>`;
  $('#logout').onclick = async () => { Alarm.stop(); S.me = null; await auth.signOut(); location.hash = ''; boot(); };
  renderSoundBar(); syncAlarm();
}
function clearMaps() { S.maps.forEach((m) => { try { m.remove(); } catch (e) {} }); S.maps = []; }
function newMap(el, zoom = 11, center = KIN) {
  const m = L.map(el, { zoomControl: true, attributionControl: true }).setView(center, zoom);
  L.tileLayer(TILES(), { attribution: ATTR, subdomains: 'abcd', maxZoom: 19 }).addTo(m);
  S.maps.push(m); return m;
}
const TCOL = { nouvelle: 'var(--red2)', prise_en_charge: 'var(--amber)', cloturee: 'var(--green)', fausse_alerte: 'var(--txt3)', annulee: 'var(--txt3)' };
const COLORS = { nouvelle: '#C8161D', prise_en_charge: '#B86E00', cloturee: '#11744A', fausse_alerte: '#6B7690', annulee: '#6B7690' };
const alertIcon = (a) => L.divIcon({ className: '', html: `<div class="mk${a.status === 'nouvelle' ? ' pulse' : ''}" style="background:${COLORS[a.status]}"></div>`, iconSize: [22, 22], iconAnchor: [11, 11] });
const policeIcon = L.divIcon({ className: '', html: '<div class="mk-p"></div>', iconSize: [14, 14], iconAnchor: [7, 7] });

// ---------- Routeur ----------
let refreshHandler = null;
function refreshView(kind, id) { if (refreshHandler) refreshHandler(kind, id); }
async function route() {
  if (!S.me) return;
  S.timers.splice(1).forEach(clearInterval); // garde le minuteur de rafraîchissement (index 0)
  clearMaps(); refreshHandler = null;
  const h = location.hash.replace(/^#\/?/, '') || 'centre';
  const [page, arg] = h.split('/');
  S.route = page;
  try {
    if (page === 'alerte' && arg) await viewAlert(Number(arg));
    else if (page === 'alertes') await viewAlerts();
    else if (page === 'lieux') await viewPlaces();
    else if (page === 'postes' && isManager()) await viewStaff();
    else if (page === 'numeros') await viewNumbers();
    else if (page === 'citoyens' && isManager()) await viewCitizens();
    else if (page === 'stats') await viewStats();
    else await viewCentre();
  } catch (e) { toast(errMsg(e), 5000); }
}
window.addEventListener('hashchange', route);

// ---------- Connexion ----------
function authScreen(inner) {
  clearMaps();
  $('#app').innerHTML = `<div class="auth">
    <aside class="auth-brand">
      <div class="ab-top"><img src="logo-160.png" alt=""><div><b>Kin<span>Secours</span></b><small>Espace autorités</small></div></div>
      <div class="ab-mid">
        <h2>Centre de veille et d'intervention de Kinshasa</h2>
        <p>Recevez les alertes des citoyens en temps réel, localisez-les et coordonnez les postes de police jusqu'à la fin de l'intervention.</p>
        <ul class="ab-feat">
          <li>${ic('alertes', 20)}Alertes SOS en direct, avec sirène et notification</li>
          <li>${ic('position', 20)}Position du citoyen suivie en continu</li>
          <li>${ic('agents', 20)}Un compte pour chaque poste et chaque agent</li>
          <li>${ic('bouclier', 20)}Accès réservé, chaque action est journalisée</li>
        </ul>
      </div>
      <div class="ab-foot"><div class="flag" aria-hidden="true"><i></i><i></i><i></i></div><span>© ${new Date().getFullYear()} DÉVELOP TM · Service indépendant, non officiel de la Police nationale</span></div>
    </aside>
    <div class="auth-main">
      <div class="auth-tools">${themeBtn()}</div>
      <form class="authcard" id="authform" autocomplete="on" novalidate>
        <div class="mlogo"><img src="logo-160.png" alt=""><b>Kin<span>Secours</span></b></div>
        ${inner}
      </form>
    </div></div>`;
  $$('.eye').forEach((b) => b.onclick = () => {
    const i = b.parentElement.querySelector('input'); const show = i.type === 'password';
    i.type = show ? 'text' : 'password'; b.innerHTML = ic(show ? 'oeilbarre' : 'oeil', 19); b.setAttribute('aria-label', show ? 'Cacher le mot de passe' : 'Afficher le mot de passe');
  });
}
const inp = (id, label, icon, type, attrs = '', extra = '') => `<div class="inp"><label for="${id}">${label}${extra}</label><div class="box">${ic(icon, 19)}
  <input id="${id}" type="${type}" ${attrs}>${type === 'password' ? `<button type="button" class="eye" aria-label="Afficher le mot de passe">${ic('oeil', 19)}</button>` : ''}</div></div>`;
async function showLogin(msg) {
  let exists = true;
  try { exists = (await db.doc('meta/bootstrap').get()).exists; } catch (e) {}
  if (!exists) return showBootstrap();
  authScreen(`<span class="kicker">${ic('cadenas', 15)}Accès réservé aux autorités</span>
    <h1>Connexion</h1>
    <p class="lead">Utilisez le compte fourni par le centre de contrôle.</p>
    ${msg ? `<div class="err">${esc(msg)}</div>` : '<div class="err" hidden></div>'}
    ${inp('em', 'Adresse e-mail', 'email', 'email', 'autocomplete="username" placeholder="agent@police.cd" required')}
    ${inp('pw', 'Mot de passe', 'cadenas', 'password', 'autocomplete="current-password" placeholder="Votre mot de passe" required', '<a href="#" id="forgot">Mot de passe oublié ?</a>')}
    <button class="btn lg" type="submit">Se connecter ${ic('fleche', 18)}</button>
    <div class="authnote">${ic('info', 18)}<span>Pas de compte ? Les comptes des agents et des chefs de poste sont créés par le centre de contrôle. Il n'y a pas d'inscription libre.</span></div>`);
  $('#forgot').onclick = async (e) => {
    e.preventDefault(); const er = $('.err'); const em = $('#em').value.trim();
    if (!em) { er.textContent = "Entrez d'abord votre adresse e-mail, puis cliquez sur « Mot de passe oublié ? »."; er.hidden = false; $('#em').focus(); return; }
    try { await auth.sendPasswordResetEmail(em); er.hidden = true; toast(`Un lien pour choisir un nouveau mot de passe a été envoyé à ${em}.`, 6000); } catch (x) { er.textContent = errMsg(x); er.hidden = false; }
  };
  $('#authform').onsubmit = async (e) => {
    e.preventDefault(); const b = $('button[type=submit]'); const er = $('.err'); er.hidden = true;
    const em = $('#em').value.trim(), pw = $('#pw').value;
    if (!em || !pw) { er.textContent = 'Entrez votre adresse e-mail et votre mot de passe.'; er.hidden = false; return; }
    b.disabled = true; b.textContent = 'Connexion…';
    try { await auth.signInWithEmailAndPassword(em, pw); boot(); }
    catch (x) { er.textContent = errMsg(x); er.hidden = false; b.disabled = false; b.innerHTML = `Se connecter ${ic('fleche', 18)}`; }
  };
}
function showBootstrap() {
  authScreen(`<span class="kicker">${ic('parametres', 15)}Première configuration</span>
    <h1>Créer le compte du centre</h1>
    <p class="lead">Ce compte super-administrateur gère les postes, les agents, les lieux et les numéros d'urgence. Cette page disparaît dès qu'il est créé.</p>
    <div class="err" hidden></div>
    ${inp('nm', 'Nom complet', 'profil', 'text', 'autocomplete="name" placeholder="Ex. : Joseph Lubaku" required')}
    ${inp('ph', 'Téléphone', 'telephone', 'tel', 'autocomplete="tel" placeholder="+243 …"')}
    ${inp('em', 'Adresse e-mail', 'email', 'email', 'autocomplete="username" placeholder="nom@exemple.cd" required')}
    ${inp('pw', 'Mot de passe', 'cadenas', 'password', 'autocomplete="new-password" minlength="10" placeholder="10 caractères minimum" required')}
    <button class="btn lg" type="submit">Créer le compte du centre ${ic('fleche', 18)}</button>
    <div class="authnote">${ic('info', 18)}<span>À la première connexion, la console charge automatiquement les lieux de la carte (postes de police, hôpitaux…) et les numéros d'urgence.</span></div>`);
  $('#authform').onsubmit = async (e) => {
    e.preventDefault(); const b = $('button[type=submit]'); const er = $('.err'); er.hidden = true;
    try {
      const name = $('#nm').value.trim(), pw = $('#pw').value, em = $('#em').value.trim();
      if (name.length < 3) throw new Error('Entrez votre nom complet.');
      if (!em.includes('@')) throw new Error('Entrez une adresse e-mail valide.');
      if (pw.length < 10) throw new Error('Mot de passe trop court : 10 caractères minimum.');
      b.disabled = true; b.textContent = 'Création du compte…';
      const cred = await auth.createUserWithEmailAndPassword(em, pw);
      const u = cred.user;
      const batch = db.batch();
      batch.set(db.doc('profiles/' + u.uid), { role: 'superadmin', full_name: name, phone: $('#ph').value.trim(), email: u.email, commune: null,
        poste: 'Centre de contrôle', blocked: false, created_at: TS(), updated_at: TS() });
      batch.set(db.doc('meta/bootstrap'), { uid: u.uid, created_at: TS() });
      await batch.commit();
      boot();
    } catch (x) { er.textContent = errMsg(x); er.hidden = false; b.disabled = false; b.innerHTML = `Créer le compte du centre ${ic('fleche', 18)}`; }
  };
}
/** Premier démarrage : charge les lieux et numéros de départ (seed.json) si la base est vide. */
async function seedIfEmpty() {
  if (!isSuper()) return;
  const [pl, nu] = await Promise.all([db.collection('places').limit(1).get(), db.collection('numbers').limit(1).get()]);
  if (!pl.empty && !nu.empty) return;
  const seed = await fetch('seed.json', { cache: 'no-store' }).then((r) => r.json());
  const put = async (col, list) => {
    for (let i = 0; i < list.length; i += 200) {
      const b = db.batch();
      list.slice(i, i + 200).forEach(({ id, ...row }) => b.set(db.collection(col).doc(String(id)), { ...row, updated_at: TS() }));
      await b.commit();
    }
  };
  toast('Première connexion : chargement des lieux et des numéros…', 6000);
  if (pl.empty) await put('places', seed.places);
  if (nu.empty) await put('numbers', seed.numbers);
  toast(`${seed.places.length} lieux et ${seed.numbers.length} numéros chargés.`, 5000);
}
const authReady = new Promise((r) => { const u = auth.onAuthStateChanged((x) => { u(); r(x); }); });
async function boot() {
  S.timers.forEach(clearInterval); S.timers = []; if (S.channel) { S.channel(); S.channel = null; }
  S.me = null;
  await authReady;
  const user = auth.currentUser;
  if (!user) return showLogin();
  let snap;
  try { snap = await db.doc('profiles/' + user.uid).get(); } catch (e) { return showLogin(errMsg(e)); }
  const me = snap.exists ? plain(snap) : null;
  if (!me) { await auth.signOut(); return showLogin('Profil introuvable.'); }
  if (me.blocked) { await auth.signOut(); return showLogin('Ce compte est bloqué. Contactez le centre de contrôle.'); }
  if (!['agent', 'chef', 'superadmin'].includes(me.role)) { await auth.signOut(); return showLogin("Ce compte est un compte citoyen : il n'a pas accès à l'espace autorités."); }
  S.me = me;
  try { await seedIfEmpty(); } catch (e) { toast('Chargement des lieux impossible : ' + errMsg(e), 6000); }
  try { await loadPlaces(); } catch (e) { toast(errMsg(e), 5000); }
  startRealtime();
  route();
}
auth.onAuthStateChanged((u) => { if (!u && S.me) { S.me = null; Alarm.stop(); showLogin('Vous avez été déconnecté.'); } });

// ---------- Centre de contrôle ----------
async function viewCentre() {
  const scope = isSuper() ? 'Tout Kinshasa' : (S.me.commune || 'Toutes communes');
  const right = `<label class="check">${ic('son', 19)}Sonnerie <input type="checkbox" id="snd" ${S.sound ? 'checked' : ''}></label>`;
  shell('centre', 'Centre de contrôle', `${esc(scope)} · <span id="now"></span>`, right,
    `<div id="banner"></div><div class="row" id="kpis"></div>
     <div class="row"><section class="panel" style="flex:2 1 560px"><h2>Carte en direct <span class="r">Alertes en cours des 7 derniers jours · postes de police</span></h2><div class="map" id="map"></div>
     <div class="row small muted" style="gap:14px;margin-top:10px">${[['#C8161D', 'En attente'], ['#B86E00', 'Prise en charge'], ['#10265C', 'Poste de police']].map(([c, t]) => `<span style="display:inline-flex;align-items:center;gap:6px"><span style="width:11px;height:11px;border-radius:6px;background:${c}"></span>${t}</span>`).join('')}</div></section>
     <section class="panel" style="flex:1 1 320px"><h2>Alertes à traiter</h2><div class="tabs" role="tablist"><button data-t="attente">En attente</button><button data-t="cours">En cours</button></div><ul class="list" id="side"></ul></section></div>`);
  $('#snd').onchange = (e) => { S.sound = e.target.checked; localStorage.setItem('ks_sound', S.sound ? '1' : '0'); if (S.sound) Alarm.unlock(); syncAlarm(); };
  const tick = () => { const n = $('#now'); if (n) n.textContent = fmtFull(new Date()); };
  tick(); S.timers.push(setInterval(() => { tick(); draw(false); }, 15000));
  const map = newMap($('#map'));
  const policeLayer = L.layerGroup().addTo(map), alertLayer = L.layerGroup().addTo(map);
  S.places.filter((p) => p.kind === 'police' && p.active).forEach((p) => L.marker([p.lat, p.lng], { icon: policeIcon }).bindTooltip(`${esc(p.name)} · ${esc(p.commune || '')}`).addTo(policeLayer));
  $$('.tabs button').forEach((b) => b.onclick = () => { S.tab = b.dataset.t; draw(false); });
  let fitted = false;
  function draw(fit) {
    const open = S.alerts.filter((a) => ['nouvelle', 'prise_en_charge'].includes(a.status));
    const wait = open.filter((a) => a.status === 'nouvelle'), cur = open.filter((a) => a.status === 'prise_en_charge');
    const today = S.alerts.filter((a) => new Date(a.created_at).toDateString() === new Date().toDateString());
    const taken = today.filter((a) => a.taken_at);
    const avg = taken.length ? Math.round(taken.reduce((s, a) => s + (new Date(a.taken_at) - new Date(a.created_at)), 0) / taken.length / 1000) : null;
    $('#kpis').innerHTML = [['En attente', wait.length, "personne n'a encore répondu", 'var(--red2)'], ['En cours', cur.length, 'agents en route ou sur place', 'var(--amber)'],
      ["Aujourd'hui", today.length, 'SOS et signalements', ''], ['Délai de prise en charge', avg == null ? '—' : `${Math.floor(avg / 60)} min ${String(avg % 60).padStart(2, '0')}`, "moyenne d'aujourd'hui", '']]
      .map(([l, v, s, c]) => `<div class="kpi"><span>${l}</span><b style="${c ? 'color:' + c : ''}">${v}</b><small>${s}</small></div>`).join('');
    const hot = pendingUnacked()[0];
    $('#banner').innerHTML = hot ? `<section class="banner" role="alert"><span class="ic">${ic('son', 24)}</span><div style="flex:1 1 300px"><strong>Nouveau ${hot.source === 'sos' ? 'SOS' : 'signalement'} · ${esc(KINDS[hot.kind])} · ${esc(hot.commune || 'commune inconnue')}</strong>
      <span>${esc(hot.code)} · ${ago(hot.created_at)} · ${hot.anonymous ? 'Anonyme' : esc(hot.citizen_name || '')}${hot.nearest_police ? ` · poste le plus proche : ${esc(hot.nearest_police)} (${Number(hot.nearest_police_km || 0).toFixed(1).replace('.', ',')} km)` : ''}</span></div>
      <button class="btn ghost" id="mute">${ic('son', 18)}Couper la sonnerie</button><a class="btn white" href="#/alerte/${hot.id}">${ic('valider', 18)}Ouvrir l'alerte</a></section>` : '';
    $('#mute')?.addEventListener('click', () => { pendingUnacked().forEach((a) => ack(a.id)); draw(false); });
    $$('.tabs button').forEach((b) => { b.classList.toggle('on', b.dataset.t === S.tab); b.textContent = (b.dataset.t === 'attente' ? 'En attente' : 'En cours') + ` (${b.dataset.t === 'attente' ? wait.length : cur.length})`; });
    const list = S.tab === 'attente' ? wait : cur;
    $('#side').innerHTML = list.length ? list.map((a) => `<li class="card-a${a.status === 'nouvelle' && !S.ack.has(a.id) ? ' hot' : ''}" data-id="${a.id}">
      <div class="t"><strong>${esc(a.code)} · ${esc(KINDS[a.kind])}</strong><span class="small" style="font-weight:700;color:${TCOL[a.status]}">${ago(a.created_at)}</span></div>
      <span class="small muted">${esc(a.commune || 'Commune inconnue')} · ${a.anonymous ? 'Anonyme' : esc(a.citizen_name || '')}${a.tracking ? ' · position en direct' : ''}</span>
      ${a.assigned_name ? `<span class="small" style="color:var(--amber);font-weight:600">${ic('agent', 15)} ${esc(a.assigned_name)}</span>` : ''}
      ${a.nearest_police ? `<span class="small muted">${ic('police', 15, 'var(--blue)')} ${esc(a.nearest_police)}</span>` : ''}</li>`).join('')
      : `<li class="empty">${S.tab === 'attente' ? 'Aucune alerte en attente.' : 'Aucune alerte en cours.'}</li>`;
    $$('#side li[data-id]').forEach((li) => li.onclick = () => { location.hash = '#/alerte/' + li.dataset.id; });
    alertLayer.clearLayers();
    const pts = [];
    open.filter((a) => a.lat != null).forEach((a) => { pts.push([a.lat, a.lng]); L.marker([a.lat, a.lng], { icon: alertIcon(a), zIndexOffset: 1000 }).bindTooltip(`${esc(a.code)} · ${esc(KINDS[a.kind])} · ${esc(STATUS[a.status])}`).on('click', () => location.hash = '#/alerte/' + a.id).addTo(alertLayer); });
    if (fit && pts.length && !fitted) { map.fitBounds(pts, { padding: [60, 60], maxZoom: 14 }); fitted = true; }
  }
  draw(true);
  refreshHandler = (k) => { if (k !== 'event') draw(false); };
}

// ---------- Liste des alertes ----------
async function viewAlerts() {
  shell('alertes', 'Alertes', 'SOS et signalements visibles pour votre poste', '', `<section class="panel"><div class="filters">
    <div class="field"><label for="fs">Statut</label><select id="fs"><option value="">Tous</option>${opts(STATUS)}</select></div>
    <div class="field"><label for="fk">Type</label><select id="fk"><option value="">Tous</option>${opts(KINDS)}</select></div>
    <div class="field"><label for="fc">Commune</label><select id="fc">${communeOpts('', 'Toutes')}</select></div>
    <div class="field"><label for="fp">Période</label><select id="fp"><option value="1">24 heures</option><option value="7" selected>7 jours</option><option value="30">30 jours</option><option value="365">12 mois</option></select></div>
    <div class="field" style="width:200px"><label for="fq">Rechercher</label><input id="fq" placeholder="N° KS-…, nom, téléphone"></div></div></section>
    <section class="panel"><div class="tablewrap"><table><thead><tr><th>N°</th><th>Type</th><th>Commune</th><th>Citoyen</th><th>Statut</th><th>Agent</th><th>Envoyée</th></tr></thead><tbody id="tb"></tbody></table></div><p class="small muted" id="cnt"></p></section>`);
  let list = [];
  async function load() {
    let data;
    try { data = rows(await alertsQuery(Number($('#fp').value)).get()); } catch (e) { return toast(errMsg(e)); }
    const st = $('#fs').value, k = $('#fk').value, c = $('#fc').value;
    list = data.filter((a) => (!st || a.status === st) && (!k || a.kind === k) && (!c || a.commune === c)); draw();
  }
  function draw() {
    const f = $('#fq').value.trim().toLowerCase();
    const r = list.filter((a) => !f || [a.code, a.citizen_name, a.citizen_phone, a.description].some((x) => (x || '').toLowerCase().includes(f)));
    $('#tb').innerHTML = r.length ? r.map((a) => `<tr class="click" data-id="${a.id}"><td><b>${esc(a.code)}</b></td><td>${a.source === 'sos' ? `<span class="pill p-red">SOS</span> ` : ''}${esc(KINDS[a.kind])}</td>
      <td>${esc(a.commune || '—')}</td><td>${a.anonymous ? `<span class="pill p-grey">${ic('anonyme', 14)} Anonyme</span>` : esc(a.citizen_name || '—')}</td><td>${pill(a.status)}</td>
      <td class="small">${esc(a.assigned_name || '—')}</td><td class="small">${fmtDate(a.created_at)}</td></tr>`).join('') : '<tr><td colspan="7" class="empty">Aucune alerte pour ces filtres.</td></tr>';
    $('#cnt').textContent = `${r.length} alerte${r.length > 1 ? 's' : ''}`;
    $$('#tb tr[data-id]').forEach((tr) => tr.onclick = () => location.hash = '#/alerte/' + tr.dataset.id);
  }
  ['#fs', '#fk', '#fc', '#fp'].forEach((s) => $(s).onchange = load);
  $('#fq').oninput = draw;
  await load();
  refreshHandler = (k) => { if (k === 'alert') load(); };
}

// ---------- Détail d'une alerte ----------
async function viewAlert(id) {
  let a = null;
  try { const d = await db.doc('alerts/' + id).get(); if (d.exists) a = plain(d); } catch (e) {}
  if (!a) { toast('Alerte introuvable ou hors de votre commune.'); location.hash = '#/alertes'; return; }
  ack(a.id);
  const gmaps = a.lat != null ? `https://www.google.com/maps/dir/?api=1&destination=${a.lat},${a.lng}&travelmode=driving` : null;
  shell('alertes', `${a.source === 'sos' ? 'SOS' : 'Signalement'} ${a.code} · ${KINDS[a.kind]}`, `${esc(a.commune || 'Commune inconnue')} · envoyé le ${esc(fmtFull(a.created_at))}`,
    `<a class="btn ghost sm" href="#/alertes">${ic('retour', 16)}Toutes les alertes</a>`,
    `<div class="row"><section class="panel" style="flex:2 1 520px"><h2>Position ${a.tracking ? '<span class="pill p-red">en direct</span>' : ''}<span class="r" id="lastpos"></span></h2>
      ${a.lat != null ? '<div class="map" id="map" style="height:440px"></div>' : '<div class="empty">Le citoyen n\'a pas partagé sa position.</div>'}
      <div class="row" style="gap:10px;margin-top:12px">${gmaps ? `<a class="btn" href="${gmaps}" target="_blank" rel="noopener">${ic('itineraire', 18)}Itinéraire (Google Maps)</a>` : ''}
      ${!a.anonymous && a.citizen_phone ? `<a class="btn green" href="tel:${esc(a.citizen_phone)}">${ic('telephone', 18)}Appeler ${esc(a.citizen_phone)}</a>` : ''}</div></section>
     <section class="panel" style="flex:1 1 340px;display:flex;flex-direction:column;gap:14px"><h2>Détails <span class="r" id="stpill">${pill(a.status)}</span></h2>
      <dl class="kv" id="kv"></dl><div id="photo"></div><div id="acts" style="display:flex;flex-direction:column;gap:10px"></div></section></div>
     <section class="panel"><h2>Suivi et messages <span class="r">Les messages publics sont visibles par le citoyen dans l'appli</span></h2><ul class="timeline" id="tl"></ul></section>`);
  let cur = a, map, mk, line;
  function drawInfo() {
    const x = cur;
    $('#stpill').innerHTML = pill(x.status);
    $('#kv').innerHTML = [['Type', `${x.source === 'sos' ? 'SOS · ' : ''}${esc(KINDS[x.kind])}`], ['Citoyen', x.anonymous ? `${ic('anonyme', 15)} Anonyme (identité cachée)` : esc(x.citizen_name || '—')],
      ['Téléphone', x.anonymous ? '—' : esc(x.citizen_phone || '—')], ['Commune', esc(x.commune || '—')],
      ['Poste le plus proche', x.nearest_police ? `${esc(x.nearest_police)} (${Number(x.nearest_police_km || 0).toFixed(1).replace('.', ',')} km)` : '—'],
      ['Description', esc(x.description || '—')], ['Pris en charge par', esc(x.assigned_name || '—')],
      ['Délai', x.taken_at ? dur(x.created_at, x.taken_at) : (x.status === 'nouvelle' ? `<span style="color:var(--red2)">en attente depuis ${ago(x.created_at).replace('il y a ', '')}</span>` : '—')]]
      .map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
    const o = ['nouvelle', 'prise_en_charge'].includes(x.status);
    $('#acts').innerHTML = (o ? `${x.status === 'nouvelle' || x.assigned_to !== S.me.id ? `<button class="btn red lg" data-a="prendre">${ic('valider', 18)}${x.status === 'nouvelle' ? 'Prendre en charge' : 'Reprendre en charge'}</button>` : ''}
      <button class="btn ghost" data-a="message">${ic('sms', 18)}Envoyer un message au citoyen</button>
      <button class="btn ghost" data-a="note">${ic('journal', 18)}Ajouter une note interne</button>
      <div class="row" style="gap:10px"><button class="btn green" style="flex:1" data-a="cloturer">${ic('valider', 18)}Clôturer</button><button class="btn ghost red" style="flex:1" data-a="fausse">Fausse alerte</button></div>`
      : `<div class="ok">Alerte ${esc((STATUS[x.status] || x.status).toLowerCase())}${x.closed_at ? ' le ' + esc(fmtDate(x.closed_at)) : ''}.</div><button class="btn ghost" data-a="note">${ic('journal', 18)}Ajouter une note interne</button>`)
      + (isManager() && x.user_id ? `<button class="btn ghost red sm" data-a="bloquer">${ic('bloquer', 16)}Bloquer l'auteur (abus)</button>` : '');
    $$('#acts [data-a]').forEach((b) => b.onclick = () => act(b.dataset.a));
  }
  async function act(kind) {
    const run = async (action, note = '', pub = true) => {
      const ref = db.doc('alerts/' + id), b = db.batch();
      const ev = { alert_id: id, by: S.me.id, actor_name: S.me.full_name, actor_role: S.me.role, public: pub, created_at: TS() };
      if (action === 'prendre') {
        b.update(ref, { status: 'prise_en_charge', assigned_to: S.me.id, assigned_name: S.me.full_name, ...(cur.taken_at ? {} : { taken_at: TS() }), updated_at: TS() });
        b.set(ref.collection('events').doc(String(newId())), { ...ev, action: 'prise_en_charge', note: `Votre alerte est prise en charge par ${S.me.full_name}${S.me.poste ? ' (' + S.me.poste + ')' : ''}.` });
        logRef(b, 'alerte_prendre', cur.code);
      } else if (action === 'message') {
        b.set(ref.collection('events').doc(String(newId())), { ...ev, action: pub ? 'message' : 'note', note });
        b.update(ref, { updated_at: TS() });
        logRef(b, 'alerte_message', cur.code, note);
      } else {
        const st = action === 'fausse' ? 'fausse_alerte' : 'cloturee';
        b.update(ref, { status: st, tracking: false, closed_at: TS(), updated_at: TS(), ...(cur.assigned_to ? {} : { assigned_to: S.me.id, assigned_name: S.me.full_name }) });
        b.set(ref.collection('events').doc(String(newId())), { ...ev, action: st, note: note || (st === 'cloturee' ? 'Alerte clôturée.' : 'Alerte classée sans suite.') });
        logRef(b, action === 'fausse' ? 'alerte_fausse' : 'alerte_cloturer', cur.code, note);
      }
      await b.commit(); await reload();
    };
    try {
      if (kind === 'prendre') { await run('prendre', ''); toast('Alerte prise en charge. Le citoyen est prévenu.'); }
      else if (kind === 'message' || kind === 'note') modal(kind === 'message' ? 'Message au citoyen' : 'Note interne (non visible par le citoyen)',
        `<div class="field"><label for="mt">${kind === 'message' ? 'Message' : 'Note'}</label><textarea id="mt" maxlength="1000" placeholder="${kind === 'message' ? 'Ex. : Une patrouille arrive dans 5 minutes. Restez dans un lieu éclairé.' : 'Ex. : Patrouille de Matonge envoyée.'}"></textarea></div>`,
        async (m) => { const t = val(m, '#mt'); if (!t) throw new Error('Écrivez un message.'); await run('message', t, kind === 'message'); toast('Envoyé.'); }, 'Envoyer');
      else if (kind === 'cloturer' || kind === 'fausse') modal(kind === 'fausse' ? 'Classer comme fausse alerte' : "Clôturer l'alerte",
        `<div class="field"><label for="mt">Compte rendu (visible par le citoyen)</label><textarea id="mt" maxlength="1000" placeholder="${kind === 'fausse' ? 'Ex. : Aucune situation d\'urgence constatée sur place.' : 'Ex. : Patrouille intervenue, suspect interpellé.'}"></textarea></div>`,
        async (m) => { await run(kind, val(m, '#mt')); toast(kind === 'fausse' ? 'Classée comme fausse alerte.' : 'Alerte clôturée.'); }, kind === 'fausse' ? 'Classer' : 'Clôturer', kind === 'fausse' ? 'red' : 'green');
      else if (kind === 'bloquer') modal("Bloquer l'auteur", `<p class="muted" style="margin:0">Le compte qui a envoyé cette alerte ne pourra plus envoyer d'alerte. ${cur.anonymous ? 'Son identité reste cachée.' : ''}</p><div class="field"><label for="mt">Motif</label><input id="mt" placeholder="Ex. : fausses alertes répétées"></div>`,
        async (m) => { await setBlocked(cur.user_id, true, val(m, '#mt'), 'blocage_auteur', cur.code); toast('Compte bloqué.'); }, 'Bloquer', 'red');
    } catch (e) { toast(errMsg(e), 4500); }
  }
  async function reload() {
    const ref = db.doc('alerts/' + id);
    const [xs, es, ts] = await Promise.all([ref.get(), ref.collection('events').orderBy('created_at').get(), ref.collection('track').orderBy('at').limitToLast(2000).get()]);
    const x = xs.exists ? plain(xs) : null, ev = rows(es), tr = rows(ts);
    if (x) { cur = x; upsertAlert(x); }
    drawInfo();
    $('#tl').innerHTML = ev.map((e) => `<li><span class="dot ${e.public ? (e.action === 'cloturee' ? 'green' : e.action === 'envoyee' ? 'red' : '') : 'int'}"></span><div><b>${esc(e.actor_name || '—')}</b>
      <span class="small muted"> · ${esc(fmtDate(e.created_at))}${e.public ? '' : ' · note interne'}</span><div>${esc(e.note)}</div></div></li>`).join('') || '<li class="empty">Aucun suivi.</li>';
    if (cur.lat != null && $('#map')) {
      const pts = tr.map((p) => [p.lat, p.lng]); if (!pts.length) pts.push([cur.lat, cur.lng]);
      if (!map) { map = newMap($('#map'), 15, [cur.lat, cur.lng]);
        S.places.filter((p) => p.kind === 'police' && p.active).forEach((p) => L.marker([p.lat, p.lng], { icon: policeIcon }).bindTooltip(esc(p.name)).addTo(map)); }
      if (line) line.remove(); if (mk) mk.remove();
      line = L.polyline(pts, { color: '#C8161D', weight: 4, opacity: .7 }).addTo(map);
      mk = L.marker([cur.lat, cur.lng], { icon: alertIcon(cur), zIndexOffset: 1000 }).addTo(map);
      if (cur.tracking) map.panTo([cur.lat, cur.lng]);
      $('#lastpos').textContent = cur.last_position_at ? `Dernière position ${ago(cur.last_position_at)}${cur.accuracy ? ` · précision ${Math.round(cur.accuracy)} m` : ''}` : '';
    }
    if (cur.has_photo && !$('#photo').dataset.done) {
      try {
        const ph = await db.doc('photos/' + id).get();
        const blob = ph.exists ? ph.data().data : null;
        if (blob) {
          const url = URL.createObjectURL(new Blob([blob.toUint8Array()], { type: 'image/jpeg' }));
          $('#photo').innerHTML = `<a href="${url}" target="_blank" rel="noopener"><img class="photo" src="${url}" alt="Photo jointe au signalement"></a>`; $('#photo').dataset.done = '1';
        }
      } catch (e) {}
    }
  }
  await reload();
  S.timers.push(setInterval(() => { if (['nouvelle', 'prise_en_charge'].includes(cur.status)) reload().catch(() => {}); }, 10000));
  refreshHandler = (k, aid) => { if (aid === id) reload().catch(() => {}); };
}

// ---------- Lieux de la carte ----------
async function viewPlaces() {
  await loadPlaces();
  const doubt = S.places.filter((p) => !p.verified).length;
  shell('lieux', 'Lieux de la carte', `${S.places.length} lieux · ${doubt} à vérifier · ajoutez un nouveau poste en moins d'une minute`,
    isManager() ? `<button class="btn" id="add">${ic('plus', 18)}Ajouter un lieu</button>` : '',
    `<div class="row"><section class="panel" style="flex:1 1 560px"><div class="filters">
      <div class="field"><label for="fk">Type</label><select id="fk"><option value="">Tous</option>${opts(PLACE_KINDS)}</select></div>
      <div class="field"><label for="fc">Commune</label><select id="fc">${communeOpts('', 'Toutes')}</select></div>
      <div class="field"><label for="fv">État</label><select id="fv"><option value="">Tous</option><option value="doubt">À vérifier</option><option value="ok">Vérifiés et affichés</option><option value="hidden">Masqués</option></select></div>
      <div class="field" style="width:200px"><label for="fq">Rechercher</label><input id="fq" placeholder="Nom, quartier"></div></div>
      <div class="tablewrap" style="margin-top:12px"><table><thead><tr><th>Nom</th><th>Type</th><th>Commune</th><th>Quartier</th><th>Téléphone</th><th>État</th></tr></thead><tbody id="tb"></tbody></table></div></section>
     <section class="panel" style="flex:1 1 420px"><h2>Carte <span class="r">Cliquez un point pour le modifier</span></h2><div class="map" id="map" style="height:600px"></div></section></div>`);
  const map = newMap($('#map')); const layer = L.layerGroup().addTo(map);
  const COL = { police: '#10265C', hopital: '#11744A', pompiers: '#C8161D', administration: '#5B4BB7', justice: '#B86E00' };
  function draw() {
    const k = $('#fk').value, c = $('#fc').value, v = $('#fv').value, q = $('#fq').value.trim().toLowerCase();
    const r = S.places.filter((p) => (!k || p.kind === k) && (!c || p.commune === c) && (!q || `${p.name} ${p.quartier || ''}`.toLowerCase().includes(q))
      && (!v || (v === 'doubt' && !p.verified) || (v === 'ok' && p.verified && p.active) || (v === 'hidden' && !p.active)));
    $('#tb').innerHTML = r.slice(0, 400).map((p) => `<tr class="click" data-id="${p.id}"><td><b>${esc(p.name)}</b></td><td>${esc(PLACE_KINDS[p.kind])}</td><td>${esc(p.commune || '—')}</td><td>${esc(p.quartier || '—')}</td>
      <td>${esc(p.phone || '—')}</td><td>${!p.verified ? '<span class="pill p-amber">À vérifier</span>' : p.active ? '<span class="pill p-green">Affiché</span>' : '<span class="pill p-grey">Masqué</span>'}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">Aucun lieu.</td></tr>';
    $$('#tb tr[data-id]').forEach((tr) => tr.onclick = () => edit(S.places.find((p) => String(p.id) === tr.dataset.id)));
    layer.clearLayers();
    r.forEach((p) => L.circleMarker([p.lat, p.lng], { radius: 6, color: '#fff', weight: 2, fillColor: COL[p.kind], fillOpacity: p.active ? 1 : .35 }).bindTooltip(esc(p.name)).on('click', () => edit(p)).addTo(layer));
  }
  function edit(p) {
    if (!isManager()) return toast('Seuls les chefs de poste et le centre modifient les lieux.');
    const n = !p; p = p || { kind: 'police', commune: S.me.commune || '', verified: true, active: true };
    const m = modal(n ? 'Ajouter un lieu' : 'Modifier le lieu', `<div class="field"><label for="pn">Nom usuel</label><input id="pn" value="${esc(p.name || '')}" placeholder="Ex. : Sous-commissariat de Kinioka"></div>
      <div class="grid2"><div class="field"><label for="pk">Type</label><select id="pk">${opts(PLACE_KINDS, p.kind)}</select></div><div class="field"><label for="pc">Commune</label><select id="pc">${communeOpts(p.commune, '—')}</select></div></div>
      <div class="grid2"><div class="field"><label for="pq">Quartier</label><input id="pq" value="${esc(p.quartier || '')}"></div><div class="field"><label for="pt">Téléphone</label><input id="pt" type="tel" value="${esc(p.phone || '')}" placeholder="+243 …"></div></div>
      <div class="field"><label>Position : cliquez sur la carte</label><div id="pm" style="height:240px;border-radius:10px;overflow:hidden"></div><span class="small muted" id="pll"></span></div>
      <div class="row" style="gap:18px"><label class="check"><input type="checkbox" id="pv" ${p.verified ? 'checked' : ''}>Vérifié sur le terrain</label><label class="check"><input type="checkbox" id="pa" ${p.active ? 'checked' : ''}>Affiché dans l'appli</label></div>
      ${!n && isSuper() ? '<button class="btn ghost red sm" id="pdel" style="align-self:flex-start">Supprimer ce lieu</button>' : ''}`,
      async (root) => {
        const row = { name: val(root, '#pn'), kind: val(root, '#pk'), commune: val(root, '#pc') || null, quartier: val(root, '#pq') || null, phone: val(root, '#pt') || null,
          lat: pos?.[0], lng: pos?.[1], verified: $('#pv', root).checked, active: $('#pa', root).checked, updated_at: TS() };
        if (row.name.length < 3) throw new Error('Entrez le nom du lieu.');
        if (row.lat == null) throw new Error('Cliquez sur la carte pour placer le lieu.');
        const pid = n ? Math.max(0, ...S.places.map((x) => Number(x.id) || 0)) + 1 : p.id;
        await db.collection('places').doc(String(pid)).set(row, { merge: true });
        toast(n ? "Lieu ajouté. Il apparaît dans l'appli." : 'Lieu modifié.'); await loadPlaces(); draw();
      });
    let pos = p.lat != null ? [p.lat, p.lng] : null;
    const pm = L.map($('#pm', m)).setView(pos || map.getCenter(), pos ? 16 : 13);
    L.tileLayer(TILES(), { attribution: ATTR, subdomains: 'abcd', maxZoom: 19 }).addTo(pm);
    let pmk = pos ? L.marker(pos).addTo(pm) : null;
    const showPos = () => { $('#pll', m).textContent = pos ? `${pos[0].toFixed(5)}, ${pos[1].toFixed(5)}` : 'Aucune position'; };
    showPos();
    pm.on('click', (e) => { pos = [e.latlng.lat, e.latlng.lng]; if (pmk) pmk.setLatLng(pos); else pmk = L.marker(pos).addTo(pm); showPos(); });
    setTimeout(() => pm.invalidateSize(), 80);
    $('#pdel', m)?.addEventListener('click', async () => {
      if (!confirm(`Supprimer définitivement « ${p.name} » ?`)) return;
      try { await db.collection('places').doc(String(p.id)).delete(); } catch (e) { return toast(errMsg(e)); }
      m.remove(); toast('Lieu supprimé.'); await loadPlaces(); draw();
    });
  }
  ['#fk', '#fc', '#fv'].forEach((s) => $(s).onchange = draw); $('#fq').oninput = draw;
  $('#add')?.addEventListener('click', () => edit(null));
  draw();
}

// ---------- Postes et agents ----------
async function viewStaff() {
  shell('postes', 'Postes et agents', isSuper() ? 'Comptes du centre, des chefs de poste et des agents' : `Agents de ${esc(S.me.commune || 'votre commune')}`,
    `<button class="btn" id="add">${ic('plus', 18)}Créer un compte agent</button>`,
    `<section class="panel"><div class="tablewrap"><table><thead><tr><th>Nom</th><th>Rôle</th><th>Commune couverte</th><th>Poste</th><th>Téléphone</th><th>E-mail</th><th>État</th><th></th></tr></thead><tbody id="tb"></tbody></table></div>
     <p class="small muted">Les comptes agents sont créés ici uniquement : il n'y a pas d'inscription libre. Transmettez l'e-mail et le mot de passe à l'agent en main propre.</p></section>`);
  async function load() {
    let q = db.collection('profiles').where('role', 'in', ['agent', 'chef', 'superadmin']);
    if (!isSuper()) q = q.where('commune', '==', S.me.commune);
    let data;
    try { data = rows(await q.get()).sort((a, b) => ['superadmin', 'chef', 'agent'].indexOf(a.role) - ['superadmin', 'chef', 'agent'].indexOf(b.role) || (a.full_name || '').localeCompare(b.full_name || '')); }
    catch (e) { return toast(errMsg(e)); }
    $('#tb').innerHTML = data.map((p) => `<tr><td><b>${esc(p.full_name)}</b>${p.id === S.me.id ? ' <span class="pill p-blue">vous</span>' : ''}</td><td>${esc(ROLES[p.role])}</td><td>${esc(p.commune || 'Tout Kinshasa')}</td>
      <td>${esc(p.poste || '—')}</td><td>${esc(p.phone || '—')}</td><td class="small">${esc(p.email)}</td><td>${p.blocked ? '<span class="pill p-red">Bloqué</span>' : '<span class="pill p-green">Actif</span>'}</td>
      <td style="white-space:nowrap">${p.id !== S.me.id || isSuper() ? `<button class="btn ghost sm" data-e="${p.id}">Modifier</button> <button class="btn ghost sm" data-p="${p.id}">Lien mot de passe</button>` : ''}
      ${p.id !== S.me.id && p.role !== 'superadmin' ? ` <button class="btn ghost sm ${p.blocked ? '' : 'red'}" data-b="${p.id}" data-v="${p.blocked ? 0 : 1}">${p.blocked ? 'Débloquer' : 'Bloquer'}</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">Aucun agent.</td></tr>';
    const byId = Object.fromEntries(data.map((p) => [p.id, p]));
    $$('[data-e]').forEach((b) => b.onclick = () => editAgent(byId[b.dataset.e]));
    $$('[data-p]').forEach((b) => b.onclick = () => resetPw(byId[b.dataset.p], load));
    $$('[data-b]').forEach((b) => b.onclick = async () => {
      try { await setBlocked(b.dataset.b, b.dataset.v === '1', '', b.dataset.v === '1' ? 'blocage' : 'deblocage', byId[b.dataset.b]?.full_name); } catch (e) { return toast(errMsg(e)); }
      toast(b.dataset.v === '1' ? 'Compte bloqué.' : 'Compte débloqué.'); load();
    });
  }
  function editAgent(p) {
    const n = !p; p = p || { role: 'agent', commune: S.me.commune || '' };
    modal(n ? 'Créer un compte agent' : `Modifier ${p.full_name}`, `<div class="field"><label for="an">Nom complet</label><input id="an" value="${esc(p.full_name || '')}"></div>
      <div class="grid2"><div class="field"><label for="ar">Rôle</label><select id="ar" ${isSuper() ? '' : 'disabled'}>${opts(isSuper() ? { agent: 'Agent', chef: 'Chef de poste', superadmin: 'Centre de contrôle' } : { agent: 'Agent' }, p.role)}</select></div>
      <div class="field"><label for="ac">Commune couverte</label><select id="ac" ${isSuper() ? '' : 'disabled'}>${communeOpts(p.commune, 'Tout Kinshasa (centre)')}</select></div></div>
      <div class="grid2"><div class="field"><label for="ap">Poste</label><input id="ap" value="${esc(p.poste || '')}" placeholder="Ex. : Commissariat de Matonge"></div><div class="field"><label for="at">Téléphone</label><input id="at" type="tel" value="${esc(p.phone || '')}"></div></div>
      ${n ? `<div class="grid2"><div class="field"><label for="ae">E-mail de connexion</label><input id="ae" type="email" autocomplete="off"></div><div class="field"><label for="aw">Mot de passe (8 caractères min.)</label><input id="aw" type="text" autocomplete="new-password" value="${genPw()}"></div></div>
      <p class="small muted" style="margin:0">Notez ce mot de passe et donnez-le à l'agent : il ne sera plus affiché.</p>` : ''}`,
      async (root) => {
        const body = { full_name: val(root, '#an'), role: isSuper() ? val(root, '#ar') : 'agent', commune: (isSuper() ? val(root, '#ac') : S.me.commune) || null, poste: val(root, '#ap'), phone: val(root, '#at') };
        if (body.full_name.length < 3) throw new Error('Entrez le nom complet.');
        if (n) await createStaff(body, val(root, '#ae'), val(root, '#aw'));
        else {
          const b = db.batch();
          const upd = isSuper() ? body : { full_name: body.full_name, poste: body.poste, phone: body.phone };
          b.update(db.doc('profiles/' + p.id), { ...upd, updated_at: TS(), updated_by: S.me.id });
          logRef(b, 'modification_agent', body.full_name); await b.commit();
        }
        toast(n ? 'Compte créé.' : 'Compte modifié.'); load();
      }, n ? 'Créer le compte' : 'Enregistrer');
  }
  $('#add').onclick = () => editAgent(null);
  await load();
}
function genPw() { const c = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const a = new Uint32Array(10); crypto.getRandomValues(a); return [...a].map((x) => c[x % c.length]).join(''); }
function resetPw(p, after) {
  modal(`Nouveau mot de passe · ${p.full_name || p.email}`, `<p class="muted" style="margin:0">Un e-mail va être envoyé à <b>${esc(p.email)}</b> avec un lien pour choisir un nouveau mot de passe. Vérifiez d'abord l'identité de la personne.</p>`,
    async () => { await auth.sendPasswordResetEmail(p.email); const b = db.batch(); logRef(b, 'mot_de_passe', p.full_name || p.email); await b.commit(); toast('E-mail de réinitialisation envoyé.'); after && after(); }, "Envoyer l'e-mail");
}
/** Bloque ou débloque un compte. */
async function setBlocked(uid, blocked, reason, action, target) {
  if (!uid) throw new Error('Compte inconnu.');
  const b = db.batch();
  b.update(db.doc('profiles/' + uid), { blocked, blocked_reason: blocked ? (reason || '') : '', updated_at: TS(), updated_by: S.me.id });
  logRef(b, action, target || uid, reason);
  await b.commit();
}
/** Crée un compte agent/chef sans déconnecter la personne connectée (deuxième instance Firebase). */
async function createStaff(body, email, password) {
  if (!email) throw new Error("Entrez l'e-mail de connexion.");
  if ((password || '').length < 8) throw new Error('Mot de passe trop court : 8 caractères minimum.');
  const sec = firebase.apps.find((a) => a.name === 'staff') || firebase.initializeApp(CFG, 'staff');
  const cred = await sec.auth().createUserWithEmailAndPassword(email.trim(), password);
  const uid = cred.user.uid, mail = cred.user.email;
  await sec.auth().signOut();
  const b = db.batch();
  b.set(db.doc('profiles/' + uid), { ...body, email: mail, blocked: false, created_at: TS(), updated_at: TS(), created_by: S.me.id });
  logRef(b, 'creation_agent', body.full_name, `${ROLES[body.role]} · ${body.commune || 'Tout Kinshasa'}`);
  await b.commit();
}

// ---------- Numéros d'urgence ----------
async function viewNumbers() {
  shell('numeros', "Numéros d'urgence", "Affichés dans l'appli citoyen. Un changement ici est visible tout de suite, sans nouvelle version.",
    isSuper() ? `<button class="btn" id="add">${ic('plus', 18)}Ajouter un numéro</button>` : '',
    `<section class="panel"><div class="tablewrap"><table><thead><tr><th>Ordre</th><th>Nom</th><th>Numéro</th><th>Catégorie</th><th>Description</th><th>État</th><th>SOS par SMS</th></tr></thead><tbody id="tb"></tbody></table></div>
     <p class="small muted">Tant qu'un numéro n'est pas confirmé par la PNC, l'appli l'affiche avec la mention « à vérifier ». Le numéro coché « SOS par SMS » reçoit le SMS d'alerte quand internet ne passe pas.</p></section>`);
  let curList = [];
  async function load() {
    let data;
    try { data = rows(await db.collection('numbers').get()).sort((a, b) => (a.sort ?? 100) - (b.sort ?? 100) || a.id - b.id); } catch (e) { return toast(errMsg(e)); }
    curList = data;
    $('#tb').innerHTML = data.map((n) => `<tr class="${isSuper() ? 'click' : ''}" data-id="${n.id}"><td>${n.sort ?? ''}</td><td><b>${esc(n.label)}</b></td><td><a href="tel:${esc(n.number)}">${esc(n.number)}</a></td>
      <td>${esc(NUM_CATS[n.category] || n.category)}</td><td class="small muted" style="max-width:360px">${esc(n.description)}</td>
      <td>${!n.active ? '<span class="pill p-grey">Masqué</span>' : n.verified ? '<span class="pill p-green">Confirmé</span>' : '<span class="pill p-amber">À vérifier</span>'}</td><td>${n.sms ? '<span class="pill p-blue">Oui</span>' : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">Aucun numéro.</td></tr>';
    const byId = Object.fromEntries(data.map((n) => [n.id, n]));
    if (isSuper()) $$('#tb tr[data-id]').forEach((tr) => tr.onclick = () => edit(byId[tr.dataset.id]));
  }
  function edit(n0) {
    const n = n0 || { category: 'police', sort: 100, active: true };
    const m = modal(n0 ? 'Modifier le numéro' : 'Ajouter un numéro', `<div class="grid2"><div class="field"><label for="nl">Nom</label><input id="nl" value="${esc(n.label || '')}"></div><div class="field"><label for="nn">Numéro</label><input id="nn" type="tel" value="${esc(n.number || '')}" placeholder="+243 … ou 112"></div></div>
      <div class="field"><label for="nd">Description</label><input id="nd" value="${esc(n.description || '')}"></div>
      <div class="grid2"><div class="field"><label for="nc">Catégorie</label><select id="nc">${opts(NUM_CATS, n.category)}</select></div><div class="field"><label for="no">Ordre d'affichage</label><input id="no" type="number" value="${n.sort ?? 100}"></div></div>
      <div class="row" style="gap:18px"><label class="check"><input type="checkbox" id="nv" ${n.verified ? 'checked' : ''}>Confirmé par la PNC</label><label class="check"><input type="checkbox" id="ns" ${n.sms ? 'checked' : ''}>Reçoit les SOS par SMS</label><label class="check"><input type="checkbox" id="na" ${n.active ? 'checked' : ''}>Affiché</label></div>
      ${n0 ? '<button class="btn ghost red sm" id="ndel" style="align-self:flex-start">Supprimer ce numéro</button>' : ''}`,
      async (root) => {
        const row = { label: val(root, '#nl'), number: val(root, '#nn').replace(/[^\d+]/g, ''), description: val(root, '#nd'), category: val(root, '#nc'), sort: Number(val(root, '#no')) || 100,
          verified: $('#nv', root).checked, sms: $('#ns', root).checked, active: $('#na', root).checked, updated_at: TS() };
        if (!row.label || row.number.length < 3) throw new Error('Entrez un nom et un numéro.');
        const nid = n0 ? n0.id : Math.max(0, ...curList.map((x) => Number(x.id) || 0)) + 1;
        await db.collection('numbers').doc(String(nid)).set(row, { merge: true });
        toast('Numéro enregistré.'); load();
      });
    $('#ndel', m)?.addEventListener('click', async () => { if (!confirm(`Supprimer « ${n0.label} » ?`)) return; try { await db.collection('numbers').doc(String(n0.id)).delete(); } catch (e) { return toast(errMsg(e)); } m.remove(); load(); });
  }
  $('#add')?.addEventListener('click', () => edit(null));
  await load();
}

// ---------- Citoyens ----------
async function viewCitizens() {
  shell('citoyens', 'Citoyens', 'Recherche, blocage des comptes abusifs, lien pour un nouveau mot de passe', '',
    `<section class="panel"><div class="filters"><div class="field" style="width:320px"><label for="fq">Rechercher</label><input id="fq" placeholder="Nom, téléphone ou e-mail"></div>
     <div class="field"><label for="fb">État</label><select id="fb"><option value="">Tous</option><option value="1">Bloqués</option></select></div></div>
     <div class="tablewrap" style="margin-top:12px"><table><thead><tr><th>Nom</th><th>Téléphone</th><th>E-mail</th><th>Commune</th><th>Inscrit le</th><th>État</th><th></th></tr></thead><tbody id="tb"></tbody></table></div><p class="small muted" id="cnt"></p></section>`);
  let t, all = null;
  async function load(force) {
    if (!all || force) { try { all = rows(await db.collection('profiles').where('role', '==', 'citizen').limit(5000).get()).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || '')); } catch (e) { return toast(errMsg(e)); } }
    const q0 = $('#fq').value.trim().toLowerCase();
    const data = all.filter((p) => (!q0 || [p.full_name, p.phone, p.email].some((x) => (x || '').toLowerCase().includes(q0))) && (!$('#fb').value || p.blocked)).slice(0, 200);
    $('#tb').innerHTML = data.map((p) => `<tr><td><b>${esc(p.full_name)}</b></td><td>${esc(p.phone || '—')}</td><td class="small">${esc(p.email)}</td><td>${esc(p.commune || '—')}</td>
      <td class="small">${esc(fmtDate(p.created_at))}</td><td>${p.blocked ? `<span class="pill p-red" title="${esc(p.blocked_reason || '')}">Bloqué</span>` : '<span class="pill p-green">Actif</span>'}</td>
      <td style="white-space:nowrap"><button class="btn ghost sm ${p.blocked ? '' : 'red'}" data-b="${p.id}" data-v="${p.blocked ? 0 : 1}">${p.blocked ? 'Débloquer' : 'Bloquer'}</button> <button class="btn ghost sm" data-p="${p.id}">Lien mot de passe</button></td></tr>`).join('') || '<tr><td colspan="7" class="empty">Aucun citoyen trouvé.</td></tr>';
    $('#cnt').textContent = `${data.length} résultat(s) · 200 au maximum`;
    const byId = Object.fromEntries(data.map((p) => [p.id, p]));
    $$('[data-b]').forEach((b) => b.onclick = () => {
      const p = byId[b.dataset.b];
      if (b.dataset.v === '0') return setBlocked(p.id, false, '', 'deblocage', p.full_name).then(() => { toast('Compte débloqué.'); load(true); }).catch((e) => toast(errMsg(e)));
      modal(`Bloquer ${p.full_name}`, '<div class="field"><label for="br">Motif</label><input id="br" placeholder="Ex. : fausses alertes répétées"></div>',
        async (root) => { await setBlocked(p.id, true, val(root, '#br'), 'blocage', p.full_name); toast('Compte bloqué.'); load(true); }, 'Bloquer', 'red');
    });
    $$('[data-p]').forEach((b) => b.onclick = () => resetPw(byId[b.dataset.p]));
  }
  $('#fq').oninput = () => { clearTimeout(t); t = setTimeout(() => load(), 200); }; $('#fb').onchange = () => load();
  await load();
}

// ---------- Statistiques et journal ----------
async function viewStats() {
  shell('stats', 'Statistiques et journal', 'Pour placer les patrouilles et suivre le travail des postes',
    `<div class="field" style="width:160px"><select id="fd" aria-label="Période"><option value="7">7 jours</option><option value="30" selected>30 jours</option><option value="90">90 jours</option><option value="365">12 mois</option></select></div>`,
    `<div class="row" id="kpis"></div><div class="row"><section class="panel" style="flex:1 1 420px"><h2>Par commune</h2><div id="bc" class="bars"></div></section>
     <section class="panel" style="flex:1 1 360px"><h2>Par type</h2><div id="bk" class="bars"></div></section></div>
     <section class="panel"><h2>Par jour</h2><div id="bd" style="display:flex;align-items:flex-end;gap:3px;height:160px"></div></section>
     ${isManager() ? '<section class="panel"><h2>Journal des actions <span class="r">200 dernières actions</span></h2><div class="tablewrap"><table><thead><tr><th>Date</th><th>Agent</th><th>Action</th><th>Cible</th><th>Détail</th></tr></thead><tbody id="lg"></tbody></table></div></section>' : ''}`);
  const LOG = { alerte_prendre: 'Prise en charge', alerte_cloturer: 'Clôture', alerte_fausse: 'Fausse alerte', alerte_message: 'Message / note', blocage: 'Blocage', deblocage: 'Déblocage',
    blocage_auteur: "Blocage de l'auteur", creation_agent: 'Création de compte', modification_agent: 'Modification de compte', mot_de_passe: 'Lien mot de passe envoyé' };
  const bars = (el, list, lab) => { const mx = Math.max(1, ...list.map((r) => r.n)); el.innerHTML = list.length ? list.map((r) => `<div class="bar"><span class="lab" title="${esc(lab(r))}">${esc(lab(r))}</span><span class="track"><span class="fill" style="width:${(r.n / mx) * 100}%"></span></span><b>${r.n}</b></div>`).join('') : '<p class="muted">Aucune donnée.</p>'; };
  async function load() {
    let A;
    try { A = rows(await alertsQuery(Number($('#fd').value)).get()); } catch (e) { return toast(errMsg(e)); }
    const count = (f) => Object.entries(A.reduce((m, a) => { const k = f(a); m[k] = (m[k] || 0) + 1; return m; }, {})).map(([k, n]) => ({ k, n })).sort((x, y) => y.n - x.n);
    const tk = A.filter((a) => a.taken_at);
    const s = { total: A.length, sos: A.filter((a) => a.source === 'sos').length, signalements: A.filter((a) => a.source !== 'sos').length,
      ouvertes: A.filter((a) => ['nouvelle', 'prise_en_charge'].includes(a.status)).length, fausses: A.filter((a) => a.status === 'fausse_alerte').length,
      delai_min: tk.length ? Math.round(tk.reduce((t, a) => t + (new Date(a.taken_at) - new Date(a.created_at)), 0) / tk.length / 6000) / 10 : null };
    $('#kpis').innerHTML = [['Alertes', s.total, `${s.sos} SOS · ${s.signalements} signalements`], ['Encore ouvertes', s.ouvertes, 'en attente ou en cours'], ['Fausses alertes', s.fausses, s.total ? `${Math.round(s.fausses / s.total * 100)} % du total` : '—'],
      ['Délai moyen de prise en charge', s.delai_min == null ? '—' : `${String(s.delai_min).replace('.', ',')} min`, "entre l'envoi et la prise en charge"]].map(([l, v, sub]) => `<div class="kpi"><span>${l}</span><b>${v}</b><small>${sub}</small></div>`).join('');
    bars($('#bc'), count((a) => a.commune || 'Inconnue'), (r) => r.k); bars($('#bk'), count((a) => a.kind), (r) => KINDS[r.k] || r.k);
    const days = count((a) => (a.created_at || '').slice(0, 10)).sort((x, y) => x.k.localeCompare(y.k));
    const mx = Math.max(1, ...days.map((r) => r.n));
    $('#bd').innerHTML = days.length ? days.map((r) => `<div title="${esc(r.k)} : ${r.n}" style="flex:1;min-width:4px;background:var(--blue);border-radius:4px 4px 0 0;height:${Math.max(4, r.n / mx * 150)}px"></div>`).join('') : '<p class="muted">Aucune donnée.</p>';
    if (isManager()) {
      let lg = [];
      try { lg = rows(await db.collection('admin_log').orderBy('at', 'desc').limit(200).get()); } catch (e) {}
      $('#lg').innerHTML = lg.map((l) => `<tr><td class="small">${esc(fmtDate(l.at))}</td><td>${esc(l.actor_name)}</td><td>${esc(LOG[l.action] || l.action)}</td><td class="small">${esc(l.target)}</td><td class="small muted">${esc(l.detail)}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Aucune action.</td></tr>';
    }
  }
  $('#fd').onchange = load;
  await load();
}

// ---------- Démarrage ----------
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
document.addEventListener('click', () => { if (!S.audioOk) Alarm.unlock(); }, { once: true });
boot();
