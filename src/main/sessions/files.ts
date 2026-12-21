// The only file that knows the format of Claude Code's session files.
import { readdir, readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import type { Session, Status } from '../../shared/types';

export const SESSIONS_DIR = path.join(homedir(), '.claude', 'sessions');

// A session file, and whether it is a `claude -p` run that nobody can act on.
export type SessionFile = Session & { oneShot?: boolean };

function toStatus(value: unknown): Status {
  if (value === 'waiting') {
    return 'needs-you';
  }
  if (value === 'busy') {
    return 'working';
  }
  if (value === 'idle') {
    return 'idle';
  }
  return 'running';
}

// Claude Code does not document this file, so trust nothing in it.
function toSession(text: string): SessionFile | undefined {
  let file;
  try {
    file = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!Number.isInteger(file?.pid)) {
    return undefined;
  }

  const session: SessionFile = { pid: file.pid, status: toStatus(file.status) };
  for (const key of ['sessionId', 'cwd', 'name'] as const) {
    if (typeof file[key] === 'string') {
      session[key] = file[key];
    }
  }
  if (typeof file.statusUpdatedAt === 'number') {
    session.statusUpdatedAt = file.statusUpdatedAt;
  }
  if (file.entrypoint === 'sdk-cli') {
    session.oneShot = true;
  }
  return session;
}

// Only *.json is opened: the .key files beside them are never read.
export async function readSessionFiles(dir: string): Promise<SessionFile[]> {
  // A missing or unreadable folder is the same as an empty one.
  const names = await readdir(dir).catch(() => []);
  const sessions = await Promise.all(
    names
      .filter((name) => name.endsWith('.json'))
      // A file can disappear between listing and reading it.
      .map((name) => readFile(path.join(dir, name), 'utf8').then(toSession, () => undefined)),
  );
  return sessions.filter((session) => session !== undefined);
}
