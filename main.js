const { app, BrowserWindow, session, systemPreferences, screen, ipcMain, powerSaveBlocker } = require('electron');
const path = require('path');

let mainWin = null;
let pending = null;      // where the next output window should open (set by the page just before window.open)
let blockId = null;      // keep-awake blocker

const describe = (d) => ({
  id: d.id,
  label: d.label || '',
  w: d.size.width, h: d.size.height,
  x: d.bounds.x, y: d.bounds.y,
  primary: d.id === screen.getPrimaryDisplay().id,
  isMain: !!mainWin && !mainWin.isDestroyed() && screen.getDisplayMatching(mainWin.getBounds()).id === d.id
});

ipcMain.handle('displays:list', () => screen.getAllDisplays().map(describe));
ipcMain.handle('displays:prepare', (_e, id, fullscreen) => {
  const d = screen.getAllDisplays().find((x) => x.id === id);
  pending = d ? { bounds: d.bounds, fullscreen: !!fullscreen } : null;
  return !!d;
});
ipcMain.handle('power:block', (_e, on) => {
  if (on && blockId === null) blockId = powerSaveBlocker.start('prevent-display-sleep');
  else if (!on && blockId !== null) { powerSaveBlocker.stop(blockId); blockId = null; }
  return blockId !== null;
});

app.whenReady().then(async () => {
  if (process.platform === 'darwin') await systemPreferences.askForMediaAccess('microphone');
  // microphone/audio inputs, going fullscreen (F key / click on the output window), and listing displays
  const allowed = ['media', 'fullscreen', 'window-management'];
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(allowed.includes(perm)));
  session.defaultSession.setPermissionCheckHandler((_wc, perm) => allowed.includes(perm));
  const win = new BrowserWindow({
    width: 1440, height: 900, backgroundColor: '#000000',
    titleBarStyle: 'hiddenInset', autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, preload: path.join(__dirname, 'preload.js') }
  });
  mainWin = win;

  // lets "Open output window" create the projector window (on the chosen display if one was picked)
  let placing = null;
  win.webContents.setWindowOpenHandler(() => {
    placing = pending; pending = null;
    const opts = { backgroundColor: '#000000', autoHideMenuBar: true };
    if (placing) {
      Object.assign(opts, { x: placing.bounds.x, y: placing.bounds.y, width: placing.bounds.width, height: placing.bounds.height });
      if (placing.fullscreen) opts.frame = false;
    }
    return { action: 'allow', overrideBrowserWindowOptions: opts };
  });
  win.webContents.on('did-create-window', (child) => {
    const p = placing; placing = null;
    if (!p) return;
    child.setBounds(p.bounds);
    if (p.fullscreen) {
      const enter = () => (process.platform === 'darwin' ? child.setSimpleFullScreen(true) : child.setFullScreen(true));
      const leave = () => {
        if (process.platform === 'darwin') child.setSimpleFullScreen(false); else child.setFullScreen(false);
        child.setBounds({ x: p.bounds.x + 80, y: p.bounds.y + 80, width: Math.min(1280, p.bounds.width - 160), height: Math.min(720, p.bounds.height - 160) });
      };
      let entered = false;
      const go = () => { if (!entered && !child.isDestroyed()) { entered = true; enter(); } };
      child.once('ready-to-show', go);
      setTimeout(go, 500); // in case the window was already shown
      // Esc leaves fullscreen (the output window can then be moved or closed normally)
      child.webContents.on('before-input-event', (ev, input) => {
        if (input.type === 'keyDown' && input.key === 'Escape') { leave(); ev.preventDefault(); }
      });
    }
  });

  const notify = () => { if (!win.isDestroyed()) win.webContents.send('displays:changed'); };
  screen.on('display-added', notify);
  screen.on('display-removed', notify);
  screen.on('display-metrics-changed', notify);

  win.loadFile('index.html');
});
app.on('window-all-closed', () => { if (blockId !== null) powerSaveBlocker.stop(blockId); app.quit(); });
