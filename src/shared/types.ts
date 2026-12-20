// Types shared by the main process, the preload and the window.
export type Status = 'working' | 'idle' | 'running';

export interface Session {
  pid: number;
  sessionId?: string;
  cwd?: string;
  name?: string;
  status: Status;
  statusUpdatedAt?: number;
}

// What the preload offers the window as `window.meerkat`.
export interface MeerkatApi {
  // Undefined until the first scan has finished.
  getSessions(): Promise<Session[] | undefined>;
  onSessions(listener: (sessions: Session[]) => void): () => void;
}
