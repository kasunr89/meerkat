import path from 'node:path';
import { app, BrowserWindow, ipcMain, Menu, Tray, screen } from 'electron';
import { findSessions, macProcesses, SESSIONS_DIR, watchSessions } from './sessions';

// Set by dev.ts. A packaged app always loads the built files.
const devUrl = app.isPackaged ? undefined : process.env.VITE_DEV_SERVER_URL;

const WINDOW_WIDTH = 360;
const WINDOW_HEIGHT = 420;
const SCAN_INTERVAL_MS = 2000;

// Kept at module level so the menu bar icon is not garbage collected.
let tray: Tray;
let window: BrowserWindow;

function createWindow() {
  window = new BrowserWindow({
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT,
    show: false,
    frame: false,
    resizable: false,
    fullscreenable: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });

  // The window only ever shows our own page.
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.on('blur', () => window.hide());

  if (devUrl) {
    window.loadURL(devUrl);
  } else {
    window.loadFile(path.join(app.getAppPath(), 'dist', 'ui', 'index.html'));
  }
}

// Centre the window under the menu bar icon, without leaving the screen.
function showWindow() {
  const icon = tray.getBounds();
  const { workArea } = screen.getDisplayMatching(icon);
  const centred = Math.round(icon.x + icon.width / 2 - WINDOW_WIDTH / 2);
  const x = Math.min(Math.max(centred, workArea.x), workArea.x + workArea.width - WINDOW_WIDTH);

  window.setPosition(x, workArea.y);
  window.show();
}

function toggleWindow() {
  if (window.isVisible()) {
    window.hide();
  } else {
    showWindow();
  }
}

function createTray() {
  // macOS tints "Template" images to suit a light or dark menu bar.
  tray = new Tray(path.join(app.getAppPath(), 'assets', 'trayTemplate.png'));
  tray.setToolTip('Session Radar');

  const menu = Menu.buildFromTemplate([{ label: 'Quit Session Radar', role: 'quit' }]);
  tray.on('click', toggleWindow);
  tray.on('right-click', () => tray.popUpContextMenu(menu));
}

// Keeps the session list up to date and passes changes to the window.
function startSessionList() {
  const watcher = watchSessions(
    () => findSessions(SESSIONS_DIR, macProcesses),
    (sessions) => window.webContents.send('sessions:changed', sessions),
    SCAN_INTERVAL_MS,
  );
  ipcMain.handle('sessions:get', () => watcher.current());
  app.on('will-quit', () => watcher.stop());
}

if (app.requestSingleInstanceLock()) {
  app.on('second-instance', () => showWindow());

  app.whenReady().then(() => {
    // Menu bar app: no Dock icon.
    app.dock?.hide();
    createTray();
    createWindow();
    startSessionList();
  });
} else {
  app.quit();
}
