// Runs in the window before the page. It is the only way the page can reach the main process.
// A sandboxed preload can load nothing but electron, so only types are imported besides that.
import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type { ApprovalRequest, MeerkatApi, Session } from '../shared/types';

const meerkat: MeerkatApi = {
  getSessions: () => ipcRenderer.invoke('sessions:get'),
  onSessions: (listener) => {
    const receive = (_event: IpcRendererEvent, sessions: Session[]) => listener(sessions);
    ipcRenderer.on('sessions:changed', receive);
    return () => ipcRenderer.off('sessions:changed', receive);
  },
  getRequests: () => ipcRenderer.invoke('requests:get'),
  onRequests: (listener) => {
    const receive = (_event: IpcRendererEvent, requests: ApprovalRequest[]) => listener(requests);
    ipcRenderer.on('requests:changed', receive);
    return () => ipcRenderer.off('requests:changed', receive);
  },
  answer: (id, decision) => ipcRenderer.invoke('requests:answer', id, decision),
  getConnection: () => ipcRenderer.invoke('connection:get'),
  connect: () => ipcRenderer.invoke('connection:connect'),
  disconnect: () => ipcRenderer.invoke('connection:disconnect'),
};

contextBridge.exposeInMainWorld('meerkat', meerkat);
