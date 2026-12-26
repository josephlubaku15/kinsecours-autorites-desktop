// KinSecours – Espace autorités, version de bureau (Mac et Windows).
// La fenêtre ouvre la console en ligne : elle est donc toujours à jour, sans réinstaller.
const { app, BrowserWindow, Menu, shell, session } = require('electron');
const path = require('path');

const CONSOLE_URL = 'https://kinsecours-admin.vercel.app/';
const ORIGIN = new URL(CONSOLE_URL).origin;

// La sirène doit pouvoir sonner sans clic préalable dans la fenêtre.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.setAppUserModelId('cd.kinsecours.autorites'); // notifications Windows

let win = null;

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });
  app.whenReady().then(start);
}

function isOurs(url) {
  try { return new URL(url).origin === ORIGIN; } catch { return false; }
}

function openOutside(url) {
  if (/^(https?:|mailto:|tel:)/i.test(url)) shell.openExternal(url);
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1024, minHeight: 680,
    title: 'KinSecours – Espace autorités',
    backgroundColor: '#0B1F4B',
    autoHideMenuBar: true,
    show: false,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, spellcheck: false },
  });
  win.once('ready-to-show', () => { win.maximize(); win.show(); });

  // Liens vers d'autres sites (Google Maps, appels, e-mails) : dans le navigateur ou l'appli du système.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isOurs(url)) return { action: 'allow' };
    openOutside(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (isOurs(url) || url.startsWith('file:')) return;
    e.preventDefault();
    openOutside(url);
  });

  // Pas d'Internet : page d'attente qui réessaie toute seule.
  win.webContents.on('did-fail-load', (_e, code, _desc, url, isMain) => {
    if (!isMain || code === -3) return; // -3 = chargement annulé
    if (isOurs(url) || url === CONSOLE_URL) win.loadFile(path.join(__dirname, 'offline.html'), { query: { u: CONSOLE_URL } });
  });

  win.loadURL(CONSOLE_URL);
}

function start() {
  // Autorise seulement les notifications ; refuse le reste (caméra, micro…).
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => {
    cb(permission === 'notifications' && isOurs(wc.getURL()));
  });
  session.defaultSession.setPermissionCheckHandler((wc, permission, origin) => permission === 'notifications' && origin === ORIGIN);

  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac ? [{ label: app.name, submenu: [
      { role: 'about', label: 'À propos de KinSecours Autorités' }, { type: 'separator' },
      { role: 'hide', label: 'Masquer' }, { role: 'hideOthers', label: 'Masquer les autres' }, { role: 'unhide', label: 'Tout afficher' },
      { type: 'separator' }, { role: 'quit', label: 'Quitter KinSecours Autorités' }] }] : []),
    { label: 'Édition', submenu: [
      { role: 'undo', label: 'Annuler' }, { role: 'redo', label: 'Rétablir' }, { type: 'separator' },
      { role: 'cut', label: 'Couper' }, { role: 'copy', label: 'Copier' }, { role: 'paste', label: 'Coller' }, { role: 'selectAll', label: 'Tout sélectionner' }] },
    { label: 'Affichage', submenu: [
      { label: 'Recharger', accelerator: 'CmdOrCtrl+R', click: () => win && win.loadURL(CONSOLE_URL) },
      { type: 'separator' },
      { role: 'resetZoom', label: 'Taille normale' }, { role: 'zoomIn', label: 'Agrandir' }, { role: 'zoomOut', label: 'Réduire' },
      { type: 'separator' }, { role: 'togglefullscreen', label: 'Plein écran' }] },
    { label: 'Fenêtre', submenu: [{ role: 'minimize', label: 'Réduire dans le Dock' }, ...(isMac ? [{ role: 'front', label: 'Tout ramener au premier plan' }] : [{ role: 'close', label: 'Fermer' }])] },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));

  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); else if (win) win.show(); });
}

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
