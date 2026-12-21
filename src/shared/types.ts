// Types shared by the main process, the preload and the window.
export type Status = 'needs-you' | 'finished' | 'working' | 'idle' | 'running';

export interface Session {
  pid: number;
  sessionId?: string;
  cwd?: string;
  name?: string;
  status: Status;
  statusUpdatedAt?: number;
}

// Whether our plugin is installed in Claude Code, and why the last change failed.
export interface Connection {
  connected: boolean;
  error?: string;
}

// What the preload offers the window as `window.meerkat`.
export interface MeerkatApi {
  // Undefined until the first scan has finished.
  getSessions(): Promise<Session[] | undefined>;
  onSessions(listener: (sessions: Session[]) => void): () => void;
  getConnection(): Promise<Connection>;
  connect(): Promise<Connection>;
  disconnect(): Promise<Connection>;
}
