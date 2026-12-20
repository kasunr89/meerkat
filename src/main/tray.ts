import path from 'node:path';
import { app, Menu, Tray } from 'electron';

export function createTray(onClick: () => void): Tray {
  // macOS tints "Template" images to suit a light or dark menu bar.
  const tray = new Tray(path.join(app.getAppPath(), 'assets', 'trayTemplate.png'));
  tray.setToolTip('Meerkat');

  const menu = Menu.buildFromTemplate([{ label: 'Quit Meerkat', role: 'quit' }]);
  tray.on('click', onClick);
  tray.on('right-click', () => tray.popUpContextMenu(menu));
  return tray;
}
