const { app, BrowserWindow, session, systemPreferences } = require('electron');

app.whenReady().then(async () => {
  if (process.platform === 'darwin') await systemPreferences.askForMediaAccess('microphone');
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(perm === 'media'));
  const win = new BrowserWindow({
    width: 1440, height: 900, backgroundColor: '#07080c',
    titleBarStyle: 'hiddenInset', autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false }
  });
  win.loadFile('index.html');
});
app.on('window-all-closed', () => app.quit());
