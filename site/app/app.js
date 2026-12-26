'use strict';
// KinSecours – version web pour iPhone (et tout navigateur). Même service et mêmes données que l'appli Android.

firebase.initializeApp(window.KS_CONFIG);
const auth = firebase.auth();
const db = firebase.firestore();
const TS = () => firebase.firestore.FieldValue.serverTimestamp();
const SITE = 'https://kinsecours.vercel.app/';
const PRIVACY = SITE + 'confidentialite.html';
const FALLBACK = '+243900003921';

// ---------- Outils ----------
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ICONS = window.KS_ICONS;
Object.assign(ICONS, {
  soleil: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  oeil: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  oeilbarre: '<path d="M10.6 5.1A10.9 10.9 0 0 1 12 5c6.4 0 10 7 10 7a17.8 17.8 0 0 1-3.2 4.2M6.6 6.6A17.6 17.6 0 0 0 2 12s3.6 7 10 7a10.6 10.6 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18"/>',
  fleche: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  partager: '<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
});
const ic = (n, s = 20, c) => `<svg class="i" viewBox="0 0 24 24" style="width:${s}px;height:${s}px${c ? ';color:' + c : ''}" aria-hidden="true">${ICONS[n] || ''}</svg>`;
function toast(msg, ms = 3500) { $$('.toast').forEach((t) => t.remove()); const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), ms); }
const store = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }, del(k) { try { localStorage.removeItem(k); } catch {} } };
const newId = () => Date.now() * 1000 + Math.floor(Math.random() * 1000);
const plain = (doc) => {
  const d = doc.data({ serverTimestamps: 'estimate' }) || {};
  const o = { id: /^\d+$/.test(doc.id) ? Number(doc.id) : doc.id };
  for (const [k, v] of Object.entries(d)) o[k] = v && typeof v.toDate === 'function' ? v.toDate().toISOString() : v;
  return o;
};
function distKm(a, b, c, d) {
  const r = Math.PI / 180, x = Math.sin((c - a) * r / 2), y = Math.sin((d - b) * r / 2);
  return 12742 * Math.asin(Math.sqrt(x * x + Math.cos(a * r) * Math.cos(c * r) * y * y));
}
const fmtKm = (k) => k < 1 ? `${Math.round(k * 1000 / 10) * 10} m` : `${k.toFixed(1).replace('.', ',')} km`;
const fmtDate = (t) => t ? new Date(t).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
function ago(t) {
  const s = Math.max(0, (Date.now() - new Date(t).getTime()) / 1000);
  if (s < 60) return "à l'instant"; if (s < 3600) return `il y a ${Math.floor(s / 60)} min`; if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`; return fmtDate(t);
}
const telHref = (n) => 'tel:' + String(n || '').replace(/[^\d+]/g, '');
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => window.navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
function smsHref(number, body) { return `sms:${String(number).replace(/[^\d+]/g, '')}${isIOS ? '&' : '?'}body=${encodeURIComponent(body)}`; }
function mapsHref(lat, lng) { return `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lng.toFixed(6)}`; }

const KINDS = { agression: 'Agression', enlevement: 'Enlèvement', vol: 'Vol / braquage', accident: 'Accident', incendie: 'Incendie', medical: 'Malaise / santé', abus: "Abus d'agent", autre: 'Autre', sos: 'SOS' };
const STATUS = { nouvelle: 'Envoyée', prise_en_charge: 'Prise en charge', cloturee: 'Clôturée', fausse_alerte: 'Fausse alerte', annulee: 'Annulée' };
const STCLS = { nouvelle: 'r', prise_en_charge: 'a', cloturee: 'g' };
const COMMUNES = ['Bandalungwa', 'Barumbu', 'Bumbu', 'Gombe', 'Kalamu', 'Kasa-Vubu', 'Kimbanseke', 'Kinshasa', 'Kintambo', 'Kisenso', 'Lemba', 'Limete',
  'Lingwala', 'Makala', 'Maluku', 'Masina', 'Matete', 'Mont-Ngafula', "N'djili", 'Ngaba', 'Ngaliema', 'Ngiri-Ngiri', "N'sele", 'Selembao'];
const SOS_TYPES = [['agression', 'Agression'], ['enlevement', 'Enlèvement'], ['vol', 'Vol'], ['incendie', 'Incendie'], ['accident', 'Accident'], ['medical', 'Médical']];
const REPORT_TYPES = ['agression', 'vol', 'enlevement', 'accident', 'incendie', 'medical', 'abus', 'autre'];
const PLACE_KINDS = [['police', 'Police', '#10265C'], ['hopital', 'Hôpitaux', '#11744A'], ['administration', 'Mairies', '#8A5300'], ['justice', 'Justice', '#5B4BB7'], ['pompiers', 'Pompiers', '#C8161D']];
const PLACE_LABEL = { police: 'Police', hopital: 'Hôpital', administration: 'Mairie', justice: 'Justice', pompiers: 'Pompiers' };
const PLACE_ICON = { police: 'police', hopital: 'hopital', administration: 'admin', justice: 'justice', pompiers: 'pompier' };
const placeColor = (k) => (PLACE_KINDS.find((p) => p[0] === k) || [0, 0, '#8A5300'])[2];

const S = {
  user: null, me: store.get('ks_me', null), places: store.get('ks_places', []), numbers: store.get('ks_numbers', []), alerts: [],
  pos: null, kind: 'agression', unsub: [], timers: [], maps: [], watch: null, placeFilter: 'tous', placeSel: null, q: '',
};

// ---------- Thème clair / sombre ----------
const Theme = {
  mode() { try { return localStorage.getItem('ks_theme') || 'system'; } catch { return 'system'; } },
  dark() { const m = this.mode(); return m === 'dark' || (m === 'system' && matchMedia('(prefers-color-scheme: dark)').matches); },
  set(m) { try { localStorage.setItem('ks_theme', m); } catch {} this.apply(); },
  apply() { document.documentElement.dataset.theme = this.dark() ? 'dark' : 'light'; },
};
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { if (Theme.mode() === 'system') { Theme.apply(); route(); } });

// ---------- Messages d'erreur en français ----------
function errMsg(e) {
  const c = e?.code || '';
  const map = {
    'auth/email-already-in-use': 'Cette adresse e-mail a déjà un compte. Connectez-vous.',
    'auth/invalid-credential': 'E-mail ou mot de passe incorrect.', 'auth/wrong-password': 'E-mail ou mot de passe incorrect.', 'auth/user-not-found': 'E-mail ou mot de passe incorrect.',
    'auth/invalid-login-credentials': 'E-mail ou mot de passe incorrect.', 'auth/weak-password': 'Mot de passe trop faible : 8 caractères minimum.',
    'auth/invalid-email': 'Adresse e-mail invalide.', 'auth/too-many-requests': "Trop d'essais. Patientez quelques minutes.",
    'auth/network-request-failed': 'Pas de connexion internet.', 'auth/user-disabled': 'Ce compte est désactivé.',
    'auth/requires-recent-login': 'Reconnectez-vous puis réessayez.',
    'permission-denied': 'Action refusée.', unavailable: 'Pas de connexion internet.', 'not-found': 'Introuvable.', 'resource-exhausted': 'Service saturé. Réessayez dans un instant.',
  };
  return map[c] || e?.message || 'Erreur. Réessayez.';
}
const offline = (e) => !navigator.onLine || e?.code === 'unavailable' || e?.code === 'auth/network-request-failed';

// ---------- Données ----------
async function loadSeed() {
  try {
    const r = await fetch('seed.json'); const s = await r.json();
    if (!S.places.length) S.places = s.places.filter((p) => p.active !== false);
    if (!S.numbers.length) S.numbers = s.numbers.filter((n) => n.active !== false).sort((a, b) => (a.sort ?? 99) - (b.sort ?? 99) || a.id - b.id);
  } catch {}
}
async function loadPlaces() {
  try {
    const list = (await db.collection('places').where('active', '==', true).get()).docs.map(plain);
    if (list.length) { S.places = list; store.set('ks_places', list.map(({ id, name, kind, commune, quartier, lat, lng, phone }) => ({ id, name, kind, commune, quartier, lat, lng, phone }))); }
  } catch {}
}
async function loadNumbers() {
  try {
    const list = (await db.collection('numbers').where('active', '==', true).get()).docs.map(plain).sort((a, b) => (a.sort ?? 99) - (b.sort ?? 99) || a.id - b.id);
    if (list.length) { S.numbers = list; store.set('ks_numbers', list); }
  } catch {}
}
async function loadProfile() {
  const u = auth.currentUser; if (!u) return null;
  let snap = await db.doc('profiles/' + u.uid).get();
  if (!snap.exists) {
    const pending = store.get('ks_pending_profile', null);
    if (!pending) return null;
    await db.doc('profiles/' + u.uid).set({ ...pending, created_at: TS(), updated_at: TS() });
    store.del('ks_pending_profile');
    snap = await db.doc('profiles/' + u.uid).get();
  }
  const p = plain(snap); const me = { id: u.uid, name: p.full_name || '', phone: p.phone || '', email: p.email || u.email, commune: p.commune || null, role: p.role, blocked: !!p.blocked };
  S.me = me; store.set('ks_me', me); return me;
}
async function loadAlerts() {
  const u = auth.currentUser; if (!u) return [];
  S.alerts = (await db.collection('alerts').where('user_id', '==', u.uid).get()).docs.map(plain).sort((a, b) => b.id - a.id).slice(0, 100);
  return S.alerts;
}
const policeNumber = () => (S.numbers.find((n) => n.category === 'police') || {}).number || FALLBACK;
const smsNumber = () => (S.numbers.find((n) => n.sms) || S.numbers.find((n) => n.category === 'police') || {}).number || FALLBACK;
function nearest(lat, lng, kind = 'police') {
  let best = null;
  for (const p of S.places) { if (p.kind !== kind) continue; const d = distKm(lat, lng, p.lat, p.lng); if (!best || d < best[1]) best = [p, d]; }
  return best;
}
function placeAround(lat, lng) {
  let best = null;
  for (const p of S.places) { const d = distKm(lat, lng, p.lat, p.lng); if (!best || d < best[1]) best = [p, d]; }
  return best;
}
const whereText = (pos) => {
  if (!pos) return null;
  const adm = nearest(pos.lat, pos.lng, 'administration'); if (adm && adm[1] < 6) return adm[0].commune || adm[0].name;
  const p = placeAround(pos.lat, pos.lng); return p ? [p[0].commune, p[0].quartier].filter(Boolean).join(' · ') : null;
};

// ---------- Position ----------
function getPos(timeout = 8000) {
  return new Promise((res) => {
    if (!navigator.geolocation) return res(null);
    navigator.geolocation.getCurrentPosition((p) => { S.pos = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() }; res(S.pos); },
      () => res(null), { enableHighAccuracy: true, timeout, maximumAge: 30000 });
  });
}

// ---------- Alertes ----------
const CODE_CHARS = 'ACDEFHJKMNPRTUVWXY3479';
async function createAlert({ kind, source, description = '', anonymous = false, pos = null, photo = null }) {
  const u = auth.currentUser; if (!u) throw new Error('Non connecté.');
  const me = S.me || await loadProfile(); if (!me) throw new Error('Profil introuvable. Reconnectez-vous.');
  if (me.blocked) throw new Error('Compte bloqué : appelez directement la police.');
  const id = newId();
  const code = 'KS-' + Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
  const hasPos = !!pos;
  const police = hasPos ? nearest(pos.lat, pos.lng) : null;
  const near = hasPos ? placeAround(pos.lat, pos.lng) : null;
  const commune = (near && near[1] < 8 ? near[0].commune : null) || me.commune || null;
  const acc = hasPos ? Number(pos.acc) + 0.001 : null; // toujours un nombre décimal, comme l'appli Android
  const b = db.batch();
  b.set(db.doc('alerts/' + id), {
    code, kind, source, description, anonymous, user_id: u.uid, citizen_name: anonymous ? null : me.name, citizen_phone: anonymous ? null : me.phone,
    lat: hasPos ? pos.lat : null, lng: hasPos ? pos.lng : null, accuracy: acc, commune,
    nearest_police: police ? police[0].name : null, nearest_police_km: police ? Math.round(police[1] * 100) / 100 + 0.0001 : null,
    status: 'nouvelle', assigned_to: null, assigned_name: null, has_photo: !!photo, tracking: source === 'sos' && hasPos, taken_at: null, closed_at: null,
    created_at: TS(), updated_at: TS(), ...(hasPos ? { last_position_at: TS() } : {}),
  });
  b.update(db.doc('profiles/' + u.uid), { last_alert_at: TS() });
  b.set(db.doc(`alerts/${id}/events/${newId()}`), { alert_id: id, action: 'envoyee', note: '', public: true, by: u.uid, actor_name: anonymous ? 'Citoyen' : me.name, actor_role: 'citizen', created_at: TS() });
  if (hasPos) b.set(db.doc(`alerts/${id}/track/${newId()}`), { lat: pos.lat, lng: pos.lng, accuracy: acc, at: TS() });
  if (photo) b.set(db.doc('photos/' + id), { data: firebase.firestore.Blob.fromUint8Array(photo), user_id: u.uid, commune, created_at: TS() });
  try { await withTimeout(b.commit(), 20000); } catch (e) {
    if (e.code === 'permission-denied') throw new Error('Alerte refusée : attendez 30 secondes entre deux alertes. Si cela continue, votre compte est peut-être bloqué.');
    throw e;
  }
  if (source === 'sos' && hasPos) store.set('ks_active', id);
  return { id, code };
}
function withTimeout(p, ms) { return Promise.race([p, new Promise((_, r) => setTimeout(() => r(Object.assign(new Error('Pas de connexion internet.'), { code: 'unavailable' })), ms))]); }
async function sendPosition(id, pos) {
  const acc = Number(pos.acc) + 0.001;
  const b = db.batch();
  b.update(db.doc('alerts/' + id), { lat: pos.lat, lng: pos.lng, accuracy: acc, last_position_at: TS(), updated_at: TS() });
  b.set(db.doc(`alerts/${id}/track/${newId()}`), { lat: pos.lat, lng: pos.lng, accuracy: acc, at: TS() });
  try { await b.commit(); return true; } catch (e) { if (e.code === 'permission-denied' || e.code === 'not-found') return false; throw e; }
}
async function stopAlert(a, cancel) {
  const u = auth.currentUser;
  const annule = cancel && a.status === 'nouvelle';
  const b = db.batch();
  b.update(db.doc('alerts/' + a.id), annule ? { tracking: false, status: 'annulee', closed_at: TS(), updated_at: TS() } : { tracking: false, updated_at: TS() });
  b.set(db.doc(`alerts/${a.id}/events/${newId()}`), { alert_id: a.id, action: annule ? 'annulee' : 'securite', note: annule ? 'Alerte annulée par le citoyen.' : 'Le citoyen indique être en sécurité.',
    public: true, by: u.uid, actor_name: a.anonymous ? 'Citoyen' : (S.me?.name || 'Citoyen'), actor_role: 'citizen', created_at: TS() });
  await b.commit();
  if (store.get('ks_active', 0) === a.id) store.del('ks_active');
}

// ---------- Mise en page ----------
function cleanup() {
  S.unsub.forEach((f) => { try { f(); } catch {} }); S.unsub = [];
  S.timers.forEach(clearInterval); S.timers = [];
  S.maps.forEach((m) => { try { m.remove(); } catch {} }); S.maps = [];
  if (S.watch != null) { navigator.geolocation.clearWatch(S.watch); S.watch = null; }
}
const flag = (cls = '') => `<div class="flag ${cls}" aria-hidden="true"><i></i><i></i><i></i></div>`;
function head(title, { back = null, right = '' } = {}) {
  return `<header class="head">${back ? `<button class="hback" data-back="${esc(back)}" aria-label="Retour">${ic('retour', 24)}</button>` : ''}<h1>${esc(title)}</h1>${right}</header>${flag()}`;
}
const TABS = [['accueil', 'Accueil', 'accueil'], ['carte', 'Carte', 'carte'], ['signaler', 'Signaler', 'signaler'], ['alertes', 'Alertes', 'alertes'], ['profil', 'Profil', 'profil']];
const tabbar = (on) => `<nav class="tabbar" aria-label="Navigation principale">${TABS.map(([k, t, i]) => `<a href="#/${k}" class="${on === k ? 'on' : ''}" ${on === k ? 'aria-current="page"' : ''}>${ic(i, 24)}${t}</a>`).join('')}</nav>`;
function render(html) {
  $('#app').innerHTML = html;
  $$('[data-back]').forEach((b) => b.onclick = () => { location.hash = b.dataset.back; });
  window.scrollTo(0, 0);
}
function busy(btn, on) {
  if (!btn) return;
  if (on) { btn.dataset.html = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spin" aria-hidden="true"></span><span class="sr">Patientez</span>'; }
  else { btn.disabled = false; if (btn.dataset.html) btn.innerHTML = btn.dataset.html; }
}
function tiles() {
  return Theme.dark()
    ? L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', { subdomains: 'abcd', maxZoom: 19, attribution: '© OpenStreetMap · © CARTO' })
    : L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', { subdomains: 'abcd', maxZoom: 19, attribution: '© OpenStreetMap · © CARTO' });
}
const pinIcon = (color, size = 24) => L.divIcon({ className: '', html: `<div class="pin" style="background:${color};width:${size}px;height:${size}px"></div>`, iconSize: [size, size], iconAnchor: [size / 2, size / 2] });
const meIcon = () => L.divIcon({ className: '', html: '<div class="pin me"></div>', iconSize: [20, 20], iconAnchor: [10, 10] });
function newMap(el, center, zoom) {
  const m = L.map(el, { zoomControl: false, attributionControl: true }).setView(center, zoom);
  tiles().addTo(m); m.attributionControl.setPrefix(false); S.maps.push(m); return m;
}

// ---------- Routeur ----------
async function route() {
  cleanup();
  if (!auth.currentUser) return viewAuth();
  const [p, arg] = location.hash.replace(/^#\/?/, '').split('/');
  switch (p) {
    case 'carte': return viewMap();
    case 'signaler': return viewReport();
    case 'alertes': return viewAlerts();
    case 'profil': return viewProfile();
    case 'modifier': return viewEdit();
    case 'numeros': return viewNumbers();
    case 'alerte': return viewAlert(Number(arg));
    default: return viewHome();
  }
}
window.addEventListener('hashchange', () => { if (!S.countdown) route(); });

// ---------- Connexion / inscription ----------
function inp(id, label, icon, type = 'text', attrs = '', extra = '') {
  const pw = type === 'password';
  return `<div class="field"><div class="lab"><label for="${id}">${label}</label>${extra}</div>
    <div class="box">${ic(icon, 20)}<input id="${id}" type="${type}" ${attrs}>${pw ? `<button type="button" class="eye" data-eye="${id}" aria-label="Afficher le mot de passe">${ic('oeil', 20)}</button>` : ''}</div></div>`;
}
function wireEyes() {
  $$('[data-eye]').forEach((b) => b.onclick = () => {
    const i = $('#' + b.dataset.eye); const show = i.type === 'password'; i.type = show ? 'text' : 'password';
    b.innerHTML = ic(show ? 'oeilbarre' : 'oeil', 20); b.setAttribute('aria-label', show ? 'Cacher le mot de passe' : 'Afficher le mot de passe');
  });
}
function viewAuth(create = false) {
  const dark = Theme.dark();
  render(`<div class="screen">
    <header class="authhead">
      <div class="top"><img src="logo-160.png" alt="Logo KinSecours"><div class="grow"><b>KinSecours</b><small>Alerte et secours · Kinshasa</small></div>
        <button class="hbtn" id="theme" aria-label="${dark ? 'Passer en mode clair' : 'Passer en mode sombre'}">${ic(dark ? 'soleil' : 'lune', 21)}</button></div>
      <div><h1>${create ? 'Créer votre compte' : 'Connexion à votre compte'}</h1>
        <p>${create ? 'Gratuit, en une minute. Votre numéro permet à la police de vous rappeler.' : 'Envoyez une alerte et suivez sa prise en charge par la police.'}</p></div>
    </header>${flag('static')}
    <main class="authbody">
      <div class="seg" role="tablist"><button role="tab" id="tLogin" class="${create ? '' : 'on'}" aria-selected="${!create}">Se connecter</button><button role="tab" id="tReg" class="${create ? 'on' : ''}" aria-selected="${create}">Créer un compte</button></div>
      <form id="f" class="col" style="gap:16px" novalidate>${create ? regForm() : loginForm()}</form>
      <div class="hr"></div>
      <div class="urg"><span class="round">${ic('avertissement', 20)}</span><div class="grow"><div class="b" style="color:var(--red2);font-size:14px">Urgence sans compte ?</div><div class="small muted">Appelez directement la police.</div></div>
        <a class="call" href="${telHref(policeNumber())}">${ic('telephone', 18)}Appeler</a></div>
      ${isIOS && !standalone() ? installHint() : ''}
      <p class="foot">KinSecours est un service indépendant édité par DÉVELOP TM. Ce n'est pas un service officiel de la Police nationale.<br><a href="${PRIVACY}" target="_blank" rel="noopener">Politique de confidentialité</a></p>
    </main></div>`);
  $('#theme').onclick = () => { Theme.set(Theme.dark() ? 'light' : 'dark'); viewAuth(create); };
  $('#tLogin').onclick = () => viewAuth(false); $('#tReg').onclick = () => viewAuth(true);
  wireEyes();
  if (create) wireRegister(); else wireLogin();
}
function loginForm() {
  return `${inp('em', 'Adresse e-mail', 'email', 'email', 'autocomplete="email" inputmode="email" placeholder="vous@exemple.cd" required')}
    ${inp('pw', 'Mot de passe', 'cadenas', 'password', 'autocomplete="current-password" placeholder="Votre mot de passe" required', '<button type="button" class="link" id="forgot">Mot de passe oublié ?</button>')}
    <button class="btn" type="submit" id="go">Se connecter ${ic('fleche', 20)}</button>
    <div class="note">${ic('bouclier', 17)}<span>Connexion chiffrée. Vos données sont protégées.</span></div>`;
}
function wireLogin() {
  $('#forgot').onclick = async () => {
    const em = $('#em').value.trim().toLowerCase();
    if (!em.includes('@')) return toast("Entrez d'abord votre adresse e-mail ci-dessus.");
    try { auth.languageCode = 'fr'; await auth.sendPasswordResetEmail(em); toast(`E-mail envoyé à ${em} : suivez le lien pour choisir un nouveau mot de passe.`, 6000); } catch (e) { toast(errMsg(e)); }
  };
  $('#f').onsubmit = async (ev) => {
    ev.preventDefault();
    const em = $('#em').value.trim().toLowerCase(), pw = $('#pw').value;
    if (!em || !pw) return toast('Entrez votre adresse e-mail et votre mot de passe.');
    const b = $('#go'); busy(b, true);
    try { await auth.signInWithEmailAndPassword(em, pw); } catch (e) { busy(b, false); toast(errMsg(e)); }
  };
}
function regForm() {
  return `<div class="b" style="font-size:15px">1 · Vos informations</div>
    ${inp('nm', 'Nom complet', 'profil', 'text', 'autocomplete="name" placeholder="Ex. : Grâce Mbala" required')}
    <div class="field"><label for="ph">Téléphone</label><div class="box">${ic('telephone', 20)}<span class="pre">+243</span><input id="ph" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="81 000 0000"></div></div>
    <div class="field"><label for="cm">Commune où vous habitez</label><div class="box">${ic('admin', 20)}<select id="cm"><option value="">Choisir la commune</option>${COMMUNES.map((c) => `<option>${esc(c)}</option>`).join('')}</select>${ic('bas', 18)}</div></div>
    <div class="b" style="font-size:15px;margin-top:2px">2 · Accès au compte</div>
    ${inp('em', 'Adresse e-mail', 'email', 'email', 'autocomplete="email" inputmode="email" placeholder="vous@exemple.cd" required')}
    <div class="col" style="gap:8px">${inp('pw', 'Mot de passe', 'cadenas', 'password', 'autocomplete="new-password" placeholder="8 caractères minimum" required')}<div class="meter" id="meter" hidden><i></i><i></i><i></i><i></i><span></span></div></div>
    <label class="check"><input type="checkbox" id="ok"><span class="grow"><span class="b" style="font-size:14px;display:block">J'accepte la politique de confidentialité</span><a href="${PRIVACY}" target="_blank" rel="noopener" class="small b">Lire la politique</a></span></label>
    <button class="btn" type="submit" id="go">${ic('profil', 20)}Créer mon compte</button>
    <div class="note" style="color:var(--amber)">${ic('avertissement', 17)}<span>Les fausses alertes entraînent le blocage du compte.</span></div>`;
}
function wireRegister() {
  $('#pw').oninput = () => {
    const v = $('#pw').value, m = $('#meter'); m.hidden = !v;
    const score = [v.length >= 8, v.length >= 12, /\d/.test(v) && /[a-z]/i.test(v), /[^a-z0-9]/i.test(v)].filter(Boolean).length;
    const [lab, col] = v.length < 8 ? ['Trop court', 'var(--red)'] : score <= 2 ? ['Correct', 'var(--amber)'] : ['Solide', 'var(--green)'];
    $$('#meter i').forEach((i, k) => i.style.background = (v.length >= 8 ? k < score : k === 0) ? col : '');
    const s = $('#meter span'); s.textContent = lab; s.style.color = col;
  };
  $('#f').onsubmit = async (ev) => {
    ev.preventDefault();
    const name = $('#nm').value.trim(), digits = $('#ph').value.replace(/\D/g, '').replace(/^0+/, ''), commune = $('#cm').value;
    const em = $('#em').value.trim().toLowerCase(), pw = $('#pw').value;
    if (name.length < 3) return toast('Entrez votre nom complet.');
    if (digits.length < 9) return toast('Entrez votre numéro de téléphone (9 chiffres).');
    if (!commune) return toast('Choisissez la commune où vous habitez.');
    if (!em.includes('@')) return toast('Entrez une adresse e-mail valide.');
    if (pw.length < 8) return toast('Mot de passe trop court : 8 caractères minimum.');
    if (!$('#ok').checked) return toast('Acceptez la politique de confidentialité pour continuer.');
    const fiche = { role: 'citizen', full_name: name, phone: '+243' + digits, email: em, commune, poste: null, blocked: false };
    const b = $('#go'); busy(b, true);
    try {
      store.set('ks_pending_profile', fiche);
      S.creating = true;
      const cred = await auth.createUserWithEmailAndPassword(em, pw);
      try { await db.doc('profiles/' + cred.user.uid).set({ ...fiche, created_at: TS(), updated_at: TS() }); store.del('ks_pending_profile'); } catch {}
      S.creating = false; start();
    } catch (e) { S.creating = false; busy(b, false); toast(errMsg(e)); }
  };
}
function installHint() {
  return `<div class="install">${ic('partager', 22)}<div class="small"><b>Installez KinSecours sur l'iPhone</b><br>Dans Safari, touchez <b>Partager</b> puis <b>« Sur l'écran d'accueil »</b>. L'appli s'ouvrira comme une vraie application.</div></div>`;
}

// ---------- Accueil ----------
function viewHome() {
  const me = S.me || {};
  const initials = (me.name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';
  render(`<div class="screen">
    <header class="head"><img class="logo" src="logo-160.png" alt="Logo KinSecours"><span class="brand">KinSecours</span>
      <a class="hbtn" href="#/numeros" aria-label="Numéros d'urgence">${ic('telephone', 21)}</a>
      <a class="avatar" href="#/profil" aria-label="Mon profil" style="display:inline-flex;align-items:center;justify-content:center">${esc(initials)}</a></header>${flag()}
    <main class="body">
      <div id="open"></div>
      <div class="card row" style="padding:12px 14px"><span class="ibox">${ic('cible', 20)}</span><div class="grow"><div class="small muted">Votre position</div><div class="b ell" id="where">Recherche de votre position…</div></div><span id="gps"></span></div>
      <section class="sos" aria-labelledby="sosT">
        <div class="col" style="gap:4px"><h2 class="t" id="sosT">Besoin d'aide immédiate ?</h2><p class="muted" style="font-size:14px">Choisissez la situation, puis glissez pour alerter la police.</p></div>
        <div class="grid3" role="radiogroup" aria-label="Situation">${SOS_TYPES.map(([k, t]) => `<button role="radio" aria-checked="${S.kind === k}" class="${S.kind === k ? 'on' : ''}" data-k="${k}">${t}</button>`).join('')}</div>
        <div class="slide" id="slide" role="slider" tabindex="0" aria-label="Glisser pour envoyer l'alerte" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div class="knob">${ic('fleche', 26)}</div><span>GLISSER POUR ALERTER</span></div>
        <div class="note">${ic('horloge', 17)}<span>3 secondes pour annuler. Sans internet, vous pourrez envoyer l'alerte par SMS avec votre position.</span></div>
      </section>
      <div class="label">Appeler directement</div>
      <div class="two"><a class="tile" id="nearCall" href="${telHref(policeNumber())}"><span class="ibox">${ic('police', 20)}</span><span class="b" style="font-size:14px;line-height:1.3" id="nearName">Poste le plus proche</span><span class="small muted" id="nearKm">Activez la position</span></a>
        <a class="tile" href="${telHref(policeNumber())}"><span class="ibox r">${ic('telephone', 20)}</span><span class="b" style="font-size:14px;line-height:1.3">Police – urgences</span><span class="small muted">${esc(policeNumber())}</span></a></div>
      <a class="lrow" href="#/numeros">${ic('telephone', 20, 'var(--txt2)')}<span class="grow b" style="font-weight:600">Tous les numéros d'urgence</span>${ic('chevron', 20, 'var(--txt2)')}</a>
      <div id="last"></div>
      ${isIOS && !standalone() && !store.get('ks_hide_install', false) ? `<div id="inst">${installHint()}</div>` : ''}
    </main>${tabbar('accueil')}</div>`);
  $$('.grid3 button').forEach((b) => b.onclick = () => { S.kind = b.dataset.k; $$('.grid3 button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); }); });
  wireSlide($('#slide'), () => startCountdown(S.kind));
  const paint = () => {
    const p = S.pos;
    $('#where').textContent = p ? (whereText(p) || 'Position trouvée') : (S.posDenied ? 'Position non autorisée' : 'Recherche de votre position…');
    $('#gps').innerHTML = p ? `<span class="chip g">GPS ± ${Math.round(p.acc)} m</span>` : '';
    const n = p && nearest(p.lat, p.lng);
    if (n) { $('#nearName').textContent = n[0].name; $('#nearKm').textContent = `Le plus proche · ${fmtKm(n[1])}`; $('#nearCall').href = telHref(n[0].phone || policeNumber()); }
    const open = S.alerts.find((a) => ['nouvelle', 'prise_en_charge'].includes(a.status));
    $('#open').innerHTML = open ? `<a class="lrow alert" href="#/alerte/${open.id}"><span class="round">${ic('avertissement', 20)}</span><span class="grow"><span class="b" style="color:var(--red2);display:block">Alerte en cours · ${esc(open.code)}</span><span class="small muted">Touchez pour suivre la réponse de la police</span></span>${ic('chevron', 20, 'var(--red2)')}</a>` : '';
    const last = S.alerts[0];
    $('#last').innerHTML = last ? `<div class="label" style="margin-bottom:14px">Dernière alerte</div><a class="lrow" href="#/alerte/${last.id}"><span class="grow"><span class="b ell" style="display:block">${esc(last.code)} · ${esc(KINDS[last.kind] || last.kind)}</span><span class="small muted">${esc([fmtDate(last.created_at), last.commune].filter(Boolean).join(' · '))}</span></span><span class="chip ${STCLS[last.status] || 'n'}">${esc(STATUS[last.status] || last.status)}</span>${ic('chevron', 20, 'var(--txt2)')}</a>` : '';
  };
  paint();
  getPos().then((p) => { if (!p) S.posDenied = true; if ($('#where')) paint(); });
  loadAlerts().then(() => { if ($('#last')) paint(); }).catch(() => {});
  if ($('#inst')) $('#inst').onclick = () => { store.set('ks_hide_install', true); $('#inst').remove(); };
}
function wireSlide(el, done) {
  const knob = $('.knob', el), label = $('span', el);
  let x0 = null, x = 0, max = 0;
  const set = (v) => { x = Math.max(0, Math.min(max, v)); knob.style.transform = `translateX(${x}px)`; label.style.opacity = String(1 - (x / max) * 0.8); el.setAttribute('aria-valuenow', String(Math.round((x / max) * 100))); };
  el.addEventListener('pointerdown', (e) => { max = el.clientWidth - knob.offsetWidth - 10; x0 = e.clientX - x; el.setPointerCapture(e.pointerId); knob.style.transition = 'none'; });
  el.addEventListener('pointermove', (e) => { if (x0 != null) set(e.clientX - x0); });
  const end = () => { if (x0 == null) return; x0 = null; knob.style.transition = 'transform .2s'; label.style.transition = 'opacity .2s'; if (x >= max * 0.85) { set(0); done(); } else set(0); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); done(); } });
}

// ---------- Compte à rebours puis envoi du SOS ----------
function startCountdown(kind) {
  if (S.countdown) return;
  let n = 3; const label = KINDS[kind] || 'SOS';
  const ov = document.createElement('div'); ov.className = 'over'; ov.setAttribute('role', 'alertdialog'); ov.setAttribute('aria-label', 'Envoi de l\'alerte');
  document.body.appendChild(ov);
  const posP = getPos(7000);
  const draw = () => {
    ov.innerHTML = `<h2>Alerte ${esc(label)}</h2><div class="num" aria-live="assertive">${n}</div><p>L'alerte part dans ${n} seconde${n > 1 ? 's' : ''} avec votre position.</p><button class="btn white" id="cx">Annuler</button>`;
    $('#cx', ov).onclick = () => { clearInterval(S.countdown); S.countdown = null; ov.remove(); toast('Alerte annulée.'); };
  };
  draw();
  S.countdown = setInterval(async () => {
    n--; if (n > 0) return draw();
    clearInterval(S.countdown);
    ov.innerHTML = `<h2>Envoi de l'alerte…</h2><div class="num"><span class="spin" style="width:56px;height:56px;border-width:5px"></span></div><p>Recherche de votre position et envoi à la police.</p>`;
    const pos = await posP;
    try {
      const r = await createAlert({ kind, source: 'sos', pos });
      S.countdown = null; ov.remove();
      if (navigator.vibrate) navigator.vibrate(200);
      location.hash = '#/alerte/' + r.id;
    } catch (e) {
      const body = `SOS KinSecours : ${S.me?.name || ''} a besoin d'aide (${label}).${pos ? ` Position : https://maps.google.com/?q=${pos.lat.toFixed(6)},${pos.lng.toFixed(6)}` : ''}`;
      ov.innerHTML = `<h2>${offline(e) ? 'Pas de connexion internet' : "L'alerte n'est pas partie"}</h2><p>${esc(offline(e) ? "Envoyez l'alerte par SMS ou appelez directement. Le SMS contient votre position." : errMsg(e))}</p>
        <a class="btn white" href="${smsHref(smsNumber(), body)}">${ic('sms', 20)}Envoyer par SMS</a>
        <a class="btn" style="background:#A61117" href="${telHref(policeNumber())}">${ic('telephone', 20)}Appeler la police</a>
        <button class="btn" style="background:transparent;border:1.5px solid #fff" id="cl">Fermer</button>`;
      $('#cl', ov).onclick = () => { S.countdown = null; ov.remove(); route(); };
    }
  }, 1000);
}

// ---------- Suivi d'une alerte ----------
function viewAlert(id) {
  render(`<div class="screen">${head('Suivi de l\'alerte', { back: '#/alertes' })}<main class="body" id="ab"><div class="boot" style="min-height:40vh"><i></i></div></main>${tabbar('alertes')}</div>`);
  let a = null, events = [], map = null, mk = null, police = null, lastSent = 0;
  const draw = () => {
    if (!a) return;
    const open = ['nouvelle', 'prise_en_charge'].includes(a.status);
    const mine = a.user_id === auth.currentUser.uid;
    const n = a.lat != null ? nearest(a.lat, a.lng) : null;
    $('#ab').innerHTML = `
      <div class="card col" style="gap:10px">
        <div class="row"><span class="chip ${STCLS[a.status] || 'n'}">${esc(STATUS[a.status] || a.status)}</span><span class="grow"></span><span class="small b muted">${esc(KINDS[a.kind] || a.kind)}</span></div>
        <div><div class="b" style="font-size:20px">${esc(a.code)}</div><div class="small muted">${esc(fmtDate(a.created_at))}${a.commune ? ' · ' + esc(a.commune) : ''}</div></div>
        ${a.status === 'nouvelle' ? '<p class="small" style="color:var(--red2)"><b>Alerte transmise.</b> Les postes de police de votre commune la voient en ce moment.</p>' : ''}
        ${a.status === 'prise_en_charge' ? `<p class="small" style="color:var(--amber)"><b>Prise en charge</b>${a.assigned_name ? ' par ' + esc(a.assigned_name) : ''}. Restez joignable.</p>` : ''}
        ${a.tracking && open && mine ? `<p class="small muted">${ic('position', 15)} Votre position est partagée tant que cette page est ouverte.</p>` : ''}
      </div>
      ${a.lat != null ? '<div class="map" id="amap"></div>' : ''}
      ${n ? `<div class="card row"><span class="ibox">${ic('police', 20)}</span><div class="grow"><div class="b ell">${esc(n[0].name)}</div><div class="small muted">Poste le plus proche · ${fmtKm(n[1])}</div></div></div>` : ''}
      <div class="two"><a class="btn sm ghost" href="${telHref((n && n[0].phone) || policeNumber())}">${ic('telephone', 18)}Appeler</a>
        ${n ? `<a class="btn sm" href="${mapsHref(n[0].lat, n[0].lng)}" target="_blank" rel="noopener">${ic('itineraire', 18)}Itinéraire</a>` : `<a class="btn sm" href="#/numeros">${ic('telephone', 18)}Numéros</a>`}</div>
      ${open && mine ? `<button class="btn green" id="safe">${ic('valider', 20)}Je suis en sécurité</button>${a.status === 'nouvelle' ? `<button class="btn ghost" id="cancel">Annuler l'alerte</button>` : ''}` : ''}
      <div class="label">Suivi</div>
      <div class="card"><div class="timeline">${events.length ? events.map((e) => `<div class="ev"><span class="dot"></span><div class="grow"><div class="b" style="font-size:14px">${esc(evLabel(e))}</div>${e.note ? `<div class="small muted">${esc(e.note)}</div>` : ''}<div class="small muted">${esc(e.actor_name || '')}${e.created_at ? ' · ' + esc(ago(e.created_at)) : ''}</div></div></div>`).join('') : '<p class="small muted">En attente des premières informations…</p>'}</div></div>`;
    $('#safe')?.addEventListener('click', () => confirmSheet('Vous êtes en sécurité ?', 'Le partage de votre position s\'arrête et la police est prévenue.', 'Oui, je suis en sécurité', async () => { const b = $('#safe'); busy(b, true); try { await stopAlert(a, false); toast('Merci. La police est prévenue.'); } catch (e) { busy(b, false); toast(errMsg(e)); } }));
    $('#cancel')?.addEventListener('click', () => confirmSheet("Annuler l'alerte ?", "Faites-le seulement si l'alerte est partie par erreur.", "Annuler l'alerte", async () => { const b = $('#cancel'); busy(b, true); try { await stopAlert(a, true); toast('Alerte annulée.'); } catch (e) { busy(b, false); toast(errMsg(e)); } }, true));
    if (a.lat != null) {
      const el = $('#amap');
      S.maps.forEach((m) => { try { m.remove(); } catch {} }); S.maps = [];
      map = newMap(el, [a.lat, a.lng], 15);
      mk = L.marker([a.lat, a.lng], { icon: meIcon() }).addTo(map);
      if (n) { police = L.marker([n[0].lat, n[0].lng], { icon: pinIcon('#10265C') }).addTo(map); map.fitBounds([[a.lat, a.lng], [n[0].lat, n[0].lng]], { padding: [40, 40], maxZoom: 15 }); }
    }
  };
  const evLabel = (e) => ({ envoyee: 'Alerte envoyée', prise_en_charge: 'Prise en charge par la police', en_route: 'Agents en route', sur_place: 'Agents sur place', cloturee: 'Intervention terminée', securite: 'Vous êtes en sécurité', annulee: 'Alerte annulée', fausse_alerte: 'Classée fausse alerte', message: 'Message de la police', note: 'Message de la police' }[e.action] || e.action || 'Mise à jour');
  S.unsub.push(db.doc('alerts/' + id).onSnapshot((snap) => {
    if (!snap.exists) { $('#ab').innerHTML = '<div class="empty"><span class="ibox">' + ic('alertes', 30) + '</span><b>Alerte introuvable</b></div>'; return; }
    a = plain(snap); draw(); track();
  }, (e) => toast(errMsg(e))));
  S.unsub.push(db.collection(`alerts/${id}/events`).where('public', '==', true).onSnapshot((snap) => {
    events = snap.docs.map(plain).sort((x, y) => x.id - y.id); if (a) draw();
  }, () => {}));
  // Partage de la position pendant un SOS (tant que la page est ouverte)
  function track() {
    if (!a || S.watch != null || !a.tracking || a.user_id !== auth.currentUser.uid || !['nouvelle', 'prise_en_charge'].includes(a.status) || !navigator.geolocation) return;
    S.watch = navigator.geolocation.watchPosition(async (p) => {
      if (Date.now() - lastSent < 20000) return;
      lastSent = Date.now();
      const pos = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy };
      try { const ok = await sendPosition(a.id, pos); if (!ok && S.watch != null) { navigator.geolocation.clearWatch(S.watch); S.watch = null; } } catch {}
      if (mk) mk.setLatLng([pos.lat, pos.lng]);
    }, () => {}, { enableHighAccuracy: true, maximumAge: 10000 });
  }
}
function confirmSheet(title, text, ok, onOk, danger = false) {
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<div class="sheetm" role="dialog" aria-modal="true" aria-label="${esc(title)}"><h3 class="t" style="font-size:19px">${esc(title)}</h3><p class="muted">${esc(text)}</p>
    <button class="btn ${danger ? 'red' : ''}" id="ok">${esc(ok)}</button><button class="btn ghost" id="no">Retour</button></div>`;
  document.body.appendChild(m);
  const close = () => m.remove();
  m.onclick = (e) => { if (e.target === m) close(); };
  $('#no', m).onclick = close; $('#ok', m).onclick = () => { close(); onOk(); };
}

// ---------- Signaler ----------
function viewReport() {
  let kind = 'agression', photo = null;
  render(`<div class="screen">${head('Signaler un fait')}<main class="body">
    <p class="muted">Pour un fait qui n'est pas une urgence immédiate. En cas de danger, utilisez le bouton d'alerte de l'accueil.</p>
    <div class="field"><span class="lab">Type de fait</span><div class="grid3" id="kinds" style="grid-template-columns:repeat(2,minmax(0,1fr))">${REPORT_TYPES.map((k) => `<button data-k="${k}" class="${k === kind ? 'on' : ''}">${esc(KINDS[k])}</button>`).join('')}</div></div>
    <div class="field"><label for="desc">Que s'est-il passé ?</label><div class="box" style="align-items:flex-start"><textarea id="desc" maxlength="1000" placeholder="Où, quand, ce que vous avez vu…"></textarea></div></div>
    <div class="field"><span class="lab">Photo (facultatif)</span><label class="lrow" for="ph" style="cursor:pointer">${ic('photo', 20, 'var(--txt2)')}<span class="grow" id="phl">Ajouter une photo</span></label><input id="ph" type="file" accept="image/*" class="sr"><img id="prev" alt="Photo jointe" style="display:none;max-width:100%;border-radius:12px;border:1px solid var(--border)"></div>
    <label class="check"><input type="checkbox" id="pos" checked><span class="grow"><b style="font-size:14px">Joindre ma position</b><br><span class="small muted">Aide la police à trouver le lieu.</span></span></label>
    <label class="check"><input type="checkbox" id="anon"><span class="grow"><b style="font-size:14px">Signaler anonymement</b><br><span class="small muted">Votre nom et votre numéro ne sont pas montrés à la police.</span></span></label>
    <button class="btn" id="send">${ic('signaler', 20)}Envoyer le signalement</button>
    <div class="note" style="color:var(--amber)">${ic('avertissement', 17)}<span>Les faux signalements entraînent le blocage du compte.</span></div>
  </main>${tabbar('signaler')}</div>`);
  $$('#kinds button').forEach((b) => b.onclick = () => { kind = b.dataset.k; $$('#kinds button').forEach((x) => x.classList.toggle('on', x === b)); });
  $('#ph').onchange = async () => {
    const f = $('#ph').files[0]; if (!f) return;
    try { photo = await compress(f); const url = URL.createObjectURL(new Blob([photo], { type: 'image/jpeg' })); $('#prev').src = url; $('#prev').style.display = 'block'; $('#phl').textContent = 'Changer la photo'; }
    catch { toast('Photo illisible. Essayez une autre.'); }
  };
  $('#send').onclick = async () => {
    const desc = $('#desc').value.trim();
    if (desc.length < 5) return toast('Décrivez le fait en quelques mots.');
    const btn = $('#send'); busy(btn, true);
    const pos = $('#pos').checked ? await getPos(7000) : null;
    try { const r = await createAlert({ kind, source: 'signalement', description: desc, anonymous: $('#anon').checked, pos, photo }); toast(`Signalement ${r.code} envoyé.`); location.hash = '#/alerte/' + r.id; }
    catch (e) { busy(btn, false); toast(errMsg(e), 5000); }
  };
}
/** Réduit la photo (1024 px, JPEG) pour l'envoyer vite même avec un petit forfait. */
async function compress(file) {
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
  const sc = Math.min(1, 1024 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * sc); c.height = Math.round(img.naturalHeight * sc);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  let q = 0.7, out;
  do { out = await new Promise((r) => c.toBlob(r, 'image/jpeg', q)); q -= 0.1; } while (out.size > 350000 && q >= 0.3);
  return new Uint8Array(await out.arrayBuffer());
}

// ---------- Mes alertes ----------
async function viewAlerts() {
  render(`<div class="screen">${head('Mes alertes')}<main class="body" id="al"><div class="boot" style="min-height:40vh"><i></i></div></main>${tabbar('alertes')}</div>`);
  try { await loadAlerts(); } catch (e) { toast(errMsg(e)); }
  const el = $('#al'); if (!el) return;
  el.innerHTML = S.alerts.length ? S.alerts.map((a) => `<a class="lrow" href="#/alerte/${a.id}"><span class="ibox ${a.source === 'sos' ? 'r' : ''}">${ic(a.source === 'sos' ? 'alertes' : 'signaler', 20)}</span>
      <span class="grow"><span class="b ell" style="display:block">${esc(a.code)} · ${esc(KINDS[a.kind] || a.kind)}</span><span class="small muted">${esc(fmtDate(a.created_at))}${a.commune ? ' · ' + esc(a.commune) : ''}</span></span>
      <span class="chip ${STCLS[a.status] || 'n'}">${esc(STATUS[a.status] || a.status)}</span></a>`).join('')
    : `<div class="empty"><span class="ibox">${ic('alertes', 30)}</span><b style="color:var(--txt)">Aucune alerte</b><span class="small">Vos alertes et signalements apparaîtront ici, avec leur suivi.</span></div>`;
}

// ---------- Carte des lieux ----------
function viewMap() {
  render(`<div class="screen">${head('Lieux proches', { right: `<button class="hbtn" id="srch" aria-label="Rechercher un lieu">${ic('recherche', 21)}</button>` })}
    <div id="sbox" style="display:${S.q ? 'block' : 'none'};background:var(--card);padding:10px 16px"><div class="box">${ic('recherche', 20)}<input id="q" type="search" placeholder="Nom, commune ou quartier" value="${esc(S.q)}"></div></div>
    <div class="chips" role="radiogroup" aria-label="Type de lieu"><button data-k="tous" class="${S.placeFilter === 'tous' ? 'on' : ''}">Tous</button>${PLACE_KINDS.map(([k, t, c]) => `<button data-k="${k}" class="${S.placeFilter === k ? 'on' : ''}"><i class="d" style="background:${c}"></i>${t}</button>`).join('')}</div>
    <div class="bigmap" id="map"><div class="mapbtns"><button id="zin" aria-label="Zoomer">+</button><button id="zout" aria-label="Dézoomer">−</button></div>
      <button class="recenter" id="rc" aria-label="Revenir à ma position">${ic('cible', 22)}</button></div>
    <section class="sheet"><div class="grip" aria-hidden="true"></div><div class="row" style="justify-content:space-between"><h3 class="t" id="sh">Les plus proches</h3><span class="small muted" id="sc"></span></div><div id="list" class="col" style="gap:4px"></div></section>
    ${tabbar('carte')}</div>`);
  const map = newMap($('#map'), S.pos ? [S.pos.lat, S.pos.lng] : [-4.33, 15.31], S.pos ? 14 : 12);
  ['zin', 'zout', 'rc'].forEach((i) => L.DomEvent.disableClickPropagation($('#' + i)));
  $('#zin').onclick = () => map.zoomIn(); $('#zout').onclick = () => map.zoomOut();
  const layer = L.layerGroup().addTo(map); let meMk = null;
  const draw = (fit) => {
    const q = S.q.trim().toLowerCase();
    const shown = S.places.filter((p) => (S.placeFilter === 'tous' || p.kind === S.placeFilter) && (!q || [p.name, p.commune, p.quartier].some((v) => (v || '').toLowerCase().includes(q))));
    const d = (p) => S.pos ? distKm(S.pos.lat, S.pos.lng, p.lat, p.lng) : null;
    const sorted = S.pos ? [...shown].sort((a, b) => d(a) - d(b)) : shown;
    const first = S.placeSel || sorted[0];
    layer.clearLayers();
    shown.forEach((p) => L.marker([p.lat, p.lng], { icon: pinIcon(placeColor(p.kind), p === first ? 30 : 24), title: p.name }).on('click', () => { S.placeSel = p; draw(false); map.setView([p.lat, p.lng], Math.max(map.getZoom(), 15)); }).addTo(layer));
    if (S.pos) { if (meMk) meMk.setLatLng([S.pos.lat, S.pos.lng]); else meMk = L.marker([S.pos.lat, S.pos.lng], { icon: meIcon(), zIndexOffset: 1000 }).addTo(map); }
    const within = S.pos && sorted[0] && d(sorted[0]) <= 2;
    $('#sh').textContent = S.placeSel ? 'Lieu choisi' : !S.pos ? 'Activez la position pour voir les plus proches' : within ? 'À moins de 2 km' : 'Les plus proches de vous';
    $('#sc').innerHTML = S.placeSel ? '<button class="link" id="all">Voir la liste</button>' : esc(whereText(S.pos) || '');
    $('#all')?.addEventListener('click', () => { S.placeSel = null; draw(true); });
    const row = (p) => `<button class="prow" data-id="${esc(p.id)}"><span class="ibox" style="background:var(--soft);color:${Theme.dark() ? 'var(--txt)' : placeColor(p.kind)}">${ic(PLACE_ICON[p.kind] || 'admin', 20)}</span><span class="grow"><span class="b ell" style="display:block;font-size:14.5px">${esc(p.name)}</span><span class="small muted ell" style="display:block">${esc([PLACE_LABEL[p.kind], p.quartier || p.commune].filter(Boolean).join(' · '))}</span></span>${d(p) != null ? `<span class="small b muted">${fmtKm(d(p))}</span>` : ''}</button>`;
    $('#list').innerHTML = !first ? `<p class="small muted" style="padding:8px 0">${S.places.length ? 'Aucun lieu trouvé.' : 'Chargement des lieux…'}</p>` :
      `<div class="pcard"><div class="row"><span class="ibox" style="color:${Theme.dark() ? 'var(--link)' : placeColor(first.kind)}">${ic(PLACE_ICON[first.kind] || 'admin', 20)}</span><div class="grow"><div class="b" style="font-size:15px">${esc(first.name)}</div><div class="small muted">${esc([PLACE_LABEL[first.kind], first.quartier || first.commune, d(first) != null ? fmtKm(d(first)) : null].filter(Boolean).join(' · '))}</div></div></div>
        <div class="two tight"><a class="btn sm ghost" href="${telHref(first.phone || policeNumber())}">${ic('telephone', 18)}${first.phone ? 'Appeler' : 'Appeler la police'}</a><a class="btn sm" href="${mapsHref(first.lat, first.lng)}" target="_blank" rel="noopener">${ic('itineraire', 18)}Itinéraire</a></div></div>`
      + (S.placeSel ? '' : sorted.filter((p) => p !== first).slice(0, 30).map(row).join(''));
    $$('#list .prow').forEach((b) => b.onclick = () => { const p = S.places.find((x) => String(x.id) === b.dataset.id); S.placeSel = p; draw(false); map.setView([p.lat, p.lng], Math.max(map.getZoom(), 15)); window.scrollTo({ top: 0, behavior: 'smooth' }); });
    if (fit && !S.placeSel) { if (S.pos) map.setView([S.pos.lat, S.pos.lng], 14); else if (shown.length) map.fitBounds(shown.map((p) => [p.lat, p.lng]), { padding: [30, 30], maxZoom: 14 }); }
  };
  $$('.chips button').forEach((b) => b.onclick = () => { S.placeFilter = b.dataset.k; S.placeSel = null; $$('.chips button').forEach((x) => x.classList.toggle('on', x === b)); draw(true); });
  $('#srch').onclick = () => { const s = $('#sbox'); const show = s.style.display === 'none'; s.style.display = show ? 'block' : 'none'; if (show) $('#q').focus(); else { S.q = ''; $('#q').value = ''; draw(true); } };
  $('#q').oninput = () => { S.q = $('#q').value; S.placeSel = null; draw(true); };
  $('#rc').onclick = async () => { const p = await getPos(); if (!p) return toast('Position non disponible. Autorisez la localisation pour Safari.'); S.placeSel = null; draw(true); };
  draw(true);
  getPos().then(() => { if ($('#map')) draw(!S.placeSel); });
}

// ---------- Numéros ----------
function viewNumbers() {
  render(`<div class="screen">${head("Numéros d'urgence", { back: '#/accueil' })}<main class="body nonav">
    ${S.numbers.map((n) => `<div class="card col" style="gap:10px"><div class="row"><span class="ibox ${n.category === 'police' ? 'r' : ''}">${ic(n.category === 'police' ? 'police' : n.category === 'sante' ? 'hopital' : 'telephone', 20)}</span><div class="grow"><div class="b">${esc(n.label)}</div><div class="small muted">${esc(n.number)}${n.verified === false ? ' · à vérifier' : ''}</div></div></div>
      ${n.description ? `<p class="small muted">${esc(n.description)}</p>` : ''}<a class="btn sm" href="${telHref(n.number)}">${ic('telephone', 18)}Appeler</a></div>`).join('') || '<p class="muted">Chargement…</p>'}
    <p class="small muted">Numéros marqués « à vérifier » : en cas de doute, appelez le numéro de la police.</p></main></div>`);
}

// ---------- Profil ----------
function viewProfile() {
  const me = S.me || {};
  const mode = Theme.mode();
  render(`<div class="screen">${head('Profil')}<main class="body">
    <div class="card row"><span class="avatar" style="display:inline-flex;align-items:center;justify-content:center">${esc((me.name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join(''))}</span>
      <div class="grow"><div class="b ell">${esc(me.name || '')}</div><div class="small muted ell">${esc(me.phone || '')}${me.commune ? ' · ' + esc(me.commune) : ''}</div><div class="small muted ell">${esc(me.email || auth.currentUser.email || '')}</div></div></div>
    <a class="lrow" href="#/modifier">${ic('modifier', 20, 'var(--txt2)')}<span class="grow b" style="font-weight:600">Modifier mes informations</span>${ic('chevron', 20, 'var(--txt2)')}</a>
    <a class="lrow" href="#/numeros">${ic('telephone', 20, 'var(--txt2)')}<span class="grow b" style="font-weight:600">Numéros d'urgence</span>${ic('chevron', 20, 'var(--txt2)')}</a>
    <div class="label">Apparence</div>
    <div class="seg" role="radiogroup" aria-label="Apparence">${[['system', 'Système'], ['light', 'Clair'], ['dark', 'Sombre']].map(([k, t]) => `<button role="radio" aria-checked="${mode === k}" class="${mode === k ? 'on' : ''}" data-m="${k}">${t}</button>`).join('')}</div>
    ${isIOS && !standalone() ? installHint() : ''}
    <div class="label">Compte</div>
    <a class="lrow" href="${PRIVACY}" target="_blank" rel="noopener">${ic('document', 20, 'var(--txt2)')}<span class="grow b" style="font-weight:600">Politique de confidentialité</span>${ic('chevron', 20, 'var(--txt2)')}</a>
    <button class="btn ghost" id="out">${ic('deconnexion', 20)}Se déconnecter</button>
    <button class="link" id="del" style="color:var(--red);align-self:center">Supprimer mon compte</button>
    <p class="foot">KinSecours · version web · DÉVELOP TM</p>
  </main>${tabbar('profil')}</div>`);
  $$('.seg button').forEach((b) => b.onclick = () => { Theme.set(b.dataset.m); viewProfile(); });
  $('#out').onclick = () => confirmSheet('Se déconnecter ?', 'Vous devrez entrer à nouveau votre e-mail et votre mot de passe.', 'Se déconnecter', async () => { store.del('ks_me'); S.me = null; await auth.signOut(); });
  $('#del').onclick = () => deleteSheet();
}
function deleteSheet() {
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<form class="sheetm" id="df"><h3 class="t" style="font-size:19px">Supprimer mon compte</h3><p class="muted small">Votre fiche et vos photos sont effacées. Vos alertes passées restent pour le suivi, sans nom ni téléphone. Cette action est définitive.</p>
    ${inp('dpw', 'Mot de passe (pour confirmer)', 'cadenas', 'password', 'autocomplete="current-password" required')}
    <button class="btn red" id="ok" type="submit">Supprimer définitivement</button><button class="btn ghost" type="button" id="no">Retour</button></form>`;
  document.body.appendChild(m); wireEyes();
  $('#no', m).onclick = () => m.remove();
  $('#df', m).onsubmit = async (ev) => {
    ev.preventDefault(); const pw = $('#dpw').value; if (!pw) return;
    const b = $('#ok', m); busy(b, true);
    try {
      const u = auth.currentUser;
      await u.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(u.email, pw));
      const mine = (await db.collection('alerts').where('user_id', '==', u.uid).get()).docs.map(plain);
      const ops = [];
      mine.forEach((a) => { ops.push((bt) => bt.update(db.doc('alerts/' + a.id), { citizen_name: null, citizen_phone: null, anonymized: true, updated_at: TS() })); if (a.has_photo) ops.push((bt) => bt.delete(db.doc('photos/' + a.id))); });
      ops.push((bt) => bt.delete(db.doc('profiles/' + u.uid)));
      for (let i = 0; i < ops.length; i += 400) { const bt = db.batch(); ops.slice(i, i + 400).forEach((f) => f(bt)); await bt.commit(); }
      await u.delete(); store.del('ks_me'); S.me = null; m.remove(); toast('Compte supprimé.');
    } catch (e) { busy(b, false); toast(errMsg(e)); }
  };
}
function viewEdit() {
  const me = S.me || {};
  render(`<div class="screen">${head('Mes informations', { back: '#/profil' })}<main class="body nonav"><form id="f" class="col" style="gap:16px">
    ${inp('nm', 'Nom complet', 'profil', 'text', `autocomplete="name" value="${esc(me.name || '')}"`)}
    <div class="field"><label for="ph">Téléphone</label><div class="box">${ic('telephone', 20)}<span class="pre">+243</span><input id="ph" type="tel" inputmode="tel" value="${esc((me.phone || '').replace(/^\+243/, ''))}"></div></div>
    <div class="field"><label for="cm">Commune où vous habitez</label><div class="box">${ic('admin', 20)}<select id="cm">${COMMUNES.map((c) => `<option ${c === me.commune ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>${ic('bas', 18)}</div></div>
    <button class="btn" id="go" type="submit">${ic('valider', 20)}Enregistrer</button></form></main></div>`);
  $('#f').onsubmit = async (ev) => {
    ev.preventDefault();
    const name = $('#nm').value.trim(), digits = $('#ph').value.replace(/\D/g, '').replace(/^0+/, ''), commune = $('#cm').value;
    if (name.length < 3) return toast('Entrez votre nom complet.'); if (digits.length < 9) return toast('Entrez votre numéro de téléphone (9 chiffres).');
    const b = $('#go'); busy(b, true);
    const f = (me.role || 'citizen') === 'citizen' ? { full_name: name, phone: '+243' + digits, commune } : { full_name: name, phone: '+243' + digits };
    try { await db.doc('profiles/' + auth.currentUser.uid).update({ ...f, updated_at: TS() }); await loadProfile(); toast('Informations enregistrées.'); location.hash = '#/profil'; }
    catch (e) { busy(b, false); toast(errMsg(e)); }
  };
}

// ---------- Démarrage ----------
async function start() {
  if (S.creating) return;
  const u = auth.currentUser;
  if (!u) { cleanup(); return viewAuth(); }
  try {
    const me = await loadProfile();
    if (me && me.role && me.role !== 'citizen') { toast("Ce compte est un compte de la police : utilisez l'espace autorités.", 6000); }
    if (!me && navigator.onLine) { await auth.signOut(); return toast('Profil introuvable. Créez un compte ou contactez KinSecours.', 6000); }
  } catch (e) { if (!S.me) toast(errMsg(e)); }
  route();
  loadNumbers(); loadPlaces();
}
(async () => {
  await loadSeed();
  auth.onAuthStateChanged(() => start());
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
