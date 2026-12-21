import { app, type BrowserWindow, type Tray } from 'electron';
import { handleConnection, startSessionList } from './ipc';
import { createTray } from './tray';
import { createWindow, showWindow, toggleWindow } from './window';

let tray: Tray;
let window: BrowserWindow;

if (app.requestSingleInstanceLock()) {
	app.on('second-instance', () => showWindow(window, tray));

	app.whenReady().then(() => {
		app.dock?.hide();
		tray = createTray(() => toggleWindow(window, tray));
		window = createWindow();
		const sessionList = startSessionList(window, tray);

		handleConnection(sessionList.setConnected);
	});
} else {
	app.quit();
}
