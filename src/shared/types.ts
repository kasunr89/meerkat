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

export type Decision = 'allow' | 'deny';

// A permission request that is waiting for an answer.
export interface ApprovalRequest {
  id: string;
  sessionId: string;
  cwd?: string;
  toolName: string;
  input: Record<string, unknown>;
  createdAt: number;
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
  getRequests(): Promise<ApprovalRequest[]>;
  onRequests(listener: (requests: ApprovalRequest[]) => void): () => void;
  answer(id: string, decision: Decision): Promise<void>;
  getConnection(): Promise<Connection>;
  connect(): Promise<Connection>;
  disconnect(): Promise<Connection>;
}
