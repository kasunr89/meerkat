// Messages between the main process and the window.
import { app, ipcMain, type BrowserWindow } from 'electron';
import { SESSIONS_DIR } from './sessions/files';
import { findSessions } from './sessions/find';
import { macProcesses } from './sessions/processes';
import { watchSessions } from './sessions/watch';

const SCAN_INTERVAL_MS = 2000;

// Keeps the session list up to date and passes changes to the window.
export function startSessionList(window: BrowserWindow) {
  const watcher = watchSessions(
    () => findSessions(SESSIONS_DIR, macProcesses),
    (sessions) => window.webContents.send('sessions:changed', sessions),
    SCAN_INTERVAL_MS,
  );
  ipcMain.handle('sessions:get', () => watcher.current());
  app.on('will-quit', () => watcher.stop());
}
