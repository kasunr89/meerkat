import { execFile } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import type { Session, Status } from './types';

// What we need to ask macOS about running programs. Tests pass in their own.
export interface Processes {
  list(): Promise<Map<number, string>>;
  folderOf(pid: number): Promise<string | undefined>;
}

// The order sessions are listed in.
const ORDER: Status[] = ['working', 'idle', 'running'];

// The process name may be a bare "claude" or a full path to it.
function isClaude(command: string | undefined): boolean {
  return command !== undefined && path.basename(command) === 'claude';
}

function toStatus(value: unknown): Status {
  if (value === 'busy') {
    return 'working';
  }
  if (value === 'idle') {
    return 'idle';
  }
  return 'running';
}

// Claude Code does not document this file, so trust nothing in it.
function toSession(text: string): Session | undefined {
  let file;
  try {
    file = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!Number.isInteger(file?.pid)) {
    return undefined;
  }

  const session: Session = { pid: file.pid, status: toStatus(file.status) };
  for (const key of ['sessionId', 'cwd', 'name'] as const) {
    if (typeof file[key] === 'string') {
      session[key] = file[key];
    }
  }
  if (typeof file.statusUpdatedAt === 'number') {
    session.statusUpdatedAt = file.statusUpdatedAt;
  }
  return session;
}

// Only *.json is opened: the .key files beside them are never read.
async function readSessionFiles(dir: string): Promise<Session[]> {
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

function byStatusThenNewest(a: Session, b: Session): number {
  return (
    ORDER.indexOf(a.status) - ORDER.indexOf(b.status) ||
    (b.statusUpdatedAt ?? 0) - (a.statusUpdatedAt ?? 0)
  );
}

// Used when there are no session files. All we can tell is that claude is running.
async function scanProcesses(commands: Map<number, string>, processes: Processes): Promise<Session[]> {
  const pids = [...commands.keys()].filter((pid) => isClaude(commands.get(pid)));
  return Promise.all(
    pids.map(async (pid): Promise<Session> => {
      const cwd = await processes.folderOf(pid);
      return cwd === undefined ? { pid, status: 'running' } : { pid, cwd, status: 'running' };
    }),
  );
}

export async function findSessions(dir: string, processes: Processes): Promise<Session[]> {
  const commands = await processes.list();
  const sessions = (await readSessionFiles(dir)).filter((s) => isClaude(commands.get(s.pid)));
  if (sessions.length === 0) {
    return scanProcesses(commands, processes);
  }
  return sessions.sort(byStatusThenNewest);
}

// Each line is a process ID, spaces, then the command, which may contain spaces.
export function parsePs(output: string): Map<number, string> {
  const commands = new Map<number, string>();
  for (const line of output.split('\n')) {
    const match = line.match(/^\s*(\d+) (.+)$/);
    if (match) {
      commands.set(Number(match[1]), match[2]);
    }
  }
  return commands;
}

// With -Fn, lsof puts the folder on the line that starts with "n".
export function parseLsof(output: string): string | undefined {
  return output.split('\n').find((line) => line.startsWith('n'))?.slice(1);
}

async function run(program: string, args: string[]): Promise<string> {
  // Apps opened from Finder have no locale, which garbles non-English folder names.
  const env = { ...process.env, LC_ALL: 'en_US.UTF-8' };
  const { stdout } = await promisify(execFile)(program, args, { env, timeout: 5000 });
  return stdout;
}

export const macProcesses: Processes = {
  list: async () => parsePs(await run('/bin/ps', ['-axo', 'pid=,comm='])),
  // lsof fails if the process has just ended.
  folderOf: (pid) =>
    run('/usr/sbin/lsof', ['-a', '-p', String(pid), '-d', 'cwd', '-Fn']).then(parseLsof, () => undefined),
};

export const SESSIONS_DIR = path.join(homedir(), '.claude', 'sessions');

// Scans again and again, and reports the list when it differs from last time.
export function watchSessions(
  find: () => Promise<Session[]>,
  onChange: (sessions: Session[]) => void,
  intervalMs: number,
): { current(): Session[] | undefined; stop(): void } {
  let sessions: Session[] | undefined;
  let timer: NodeJS.Timeout | undefined;
  let stopped = false;

  async function scan() {
    try {
      const found = await find();
      if (!stopped && JSON.stringify(found) !== JSON.stringify(sessions)) {
        sessions = found;
        onChange(found);
      }
    } catch (error) {
      console.error('Could not list sessions:', error);
    }
    // The next scan is booked only after this one ends, so they never overlap.
    if (!stopped) {
      timer = setTimeout(scan, intervalMs);
    }
  }
  void scan();

  return {
    current: () => sessions,
    stop: () => {
      stopped = true;
      clearTimeout(timer);
    },
  };
}
