import path from 'node:path';
import { app, BrowserWindow, screen, type Tray } from 'electron';

// Set by scripts/dev.ts. A packaged app always loads the built files.
const devUrl = app.isPackaged ? undefined : process.env.VITE_DEV_SERVER_URL;

const WINDOW_WIDTH = 360;
const WINDOW_HEIGHT = 420;

export function createWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT,
    show: false,
    frame: false,
    resizable: false,
    fullscreenable: false,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.js'),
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
  return window;
}

// Centre the window under the menu bar icon, without leaving the screen.
export function showWindow(window: BrowserWindow, tray: Tray) {
  const icon = tray.getBounds();
  const { workArea } = screen.getDisplayMatching(icon);
  const centred = Math.round(icon.x + icon.width / 2 - WINDOW_WIDTH / 2);
  const x = Math.min(Math.max(centred, workArea.x), workArea.x + workArea.width - WINDOW_WIDTH);

  window.setPosition(x, workArea.y);
  window.show();
}

export function toggleWindow(window: BrowserWindow, tray: Tray) {
  if (window.isVisible()) {
    window.hide();
  } else {
    showWindow(window, tray);
  }
}
