'use strict';

// Desktop window for Game Boy Game Maker. The studio itself is the same
// browser app that runs on the web: main.js only opens it in a Chromium
// window and serves nothing else.

const path = require('node:path');
const { app, BrowserWindow, Menu, shell } = require('electron');

const APP_ID = 'app.freemilk.gameboygamemaker';

function webFolder() {
  // The build copies index.html, styles.css, js/ and the icons into the
  // app's resources/web folder; a plain checkout opens the repo folder.
  return app.isPackaged
    ? path.join(process.resourcesPath, 'web')
    : path.join(__dirname, '..');
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 880,
    minWidth: 960,
    minHeight: 640,
    title: 'Game Boy Game Maker',
    backgroundColor: '#12140f',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  win.once('ready-to-show', function () {
    win.show();
  });

  win.loadFile(path.join(webFolder(), 'index.html'));

  // Outside links open in the user's browser, never in a second app window.
  win.webContents.setWindowOpenHandler(function (details) {
    if (/^https?:\/\//i.test(details.url)) {
      shell.openExternal(details.url);
    }
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', function (event, url) {
    if (url.lastIndexOf('file://', 0) !== 0) {
      event.preventDefault();
      if (/^https?:\/\//i.test(url)) {
        shell.openExternal(url);
      }
    }
  });
}

app.setAppUserModelId(APP_ID);

app.whenReady().then(function () {
  Menu.setApplicationMenu(null);
  createWindow();

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
