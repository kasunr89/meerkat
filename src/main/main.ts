import { app, type BrowserWindow, type Tray } from 'electron';
import { handleConnection, startSessionList } from './ipc';
import { createTray } from './tray';
import { createWindow, showWindow, toggleWindow } from './window';

// Kept at module level so the menu bar icon is not garbage collected.
let tray: Tray;
let window: BrowserWindow;

if (app.requestSingleInstanceLock()) {
  app.on('second-instance', () => showWindow(window, tray));

  app.whenReady().then(() => {
    // Menu bar app: no Dock icon.
    app.dock?.hide();
    tray = createTray(() => toggleWindow(window, tray));
    window = createWindow();
    handleConnection();
    startSessionList(window, tray);
  });
} else {
  app.quit();
}
