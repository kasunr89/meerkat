// Messages between the main process and the window.
import { homedir } from 'node:os';
import path from 'node:path';
import { app, ipcMain, type BrowserWindow, type Tray } from 'electron';
import type { Connection, Decision } from '../shared/types';
import { createConnector, findClaude, runProgram } from './connect';
import { startServer } from './server';
import { SESSIONS_DIR } from './sessions/files';
import { findSessions } from './sessions/find';
import { macProcesses } from './sessions/processes';
import { watchSessions } from './sessions/watch';
import { trayTitle } from './title';
import { createTracker } from './tracker';

const SCAN_INTERVAL_MS = 2000;
const SOCKET_PATH = path.join(homedir(), '.meerkat', 'meerkat.sock');

// Keeps the session list up to date and passes changes to the window and menu bar.
export function startSessionList(window: BrowserWindow, tray: Tray) {
  const tracker = createTracker({
    now: Date.now,
    onChange: () => {
      window.webContents.send('requests:changed', tracker.requests());
      watcher.refresh();
    },
  });
  const watcher = watchSessions(
    () => findSessions(SESSIONS_DIR, macProcesses, tracker),
    (sessions) => {
      window.webContents.send('sessions:changed', sessions);
      tray.setTitle(trayTitle(sessions));
    },
    SCAN_INTERVAL_MS,
  );
  ipcMain.handle('sessions:get', () => watcher.current());
  ipcMain.handle('requests:get', () => tracker.requests());
  // The tracker accepts nothing but 'allow' or 'deny' for a request that is still waiting.
  ipcMain.handle('requests:answer', (_event, id: unknown, decision: unknown) => {
    tracker.answer(String(id), decision as Decision);
  });

  const server = startServer(SOCKET_PATH, tracker);
  // Without the socket the list still works, from the session files alone.
  server.catch((error) => console.error('Could not listen for hooks:', error));

  app.on('will-quit', () => {
    watcher.stop();
    void server.then((s) => s.close()).catch(() => {});
  });
}

// Lets the window install and remove the Claude Code plugin.
export function handleConnection() {
  const pluginDir = path.join(app.getPath('userData'), 'plugin');
  const claude = findClaude(homedir(), process.env.PATH ?? '');
  const connector = createConnector(path.join(app.getAppPath(), 'plugin'), pluginDir, async (args) => {
    if (!claude) {
      throw new Error(
        `Could not find claude. Run: claude plugin marketplace add "${pluginDir}" && claude plugin install meerkat@meerkat`,
      );
    }
    return runProgram(claude, args);
  });

  // Makes the change, then reports what Claude Code now says.
  async function report(change?: () => Promise<void>): Promise<Connection> {
    let error: string | undefined;
    try {
      await change?.();
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
    const connected = await connector.isConnected().catch(() => false);
    return { connected, error };
  }

  ipcMain.handle('connection:get', () => report());
  ipcMain.handle('connection:connect', () => report(connector.connect));
  ipcMain.handle('connection:disconnect', () => report(connector.disconnect));
}
