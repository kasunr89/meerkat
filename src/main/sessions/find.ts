import type { Session, Status } from '../../shared/types';
import { readSessionFiles } from './files';
import type { HookState } from './hooks';
import { isClaude, type Processes } from './processes';

// The order sessions are listed in.
const ORDER: Status[] = ['needs-you', 'finished', 'working', 'idle', 'running'];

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

export async function findSessions(
  dir: string,
  processes: Processes,
  hooks?: Pick<HookState, 'apply'>,
): Promise<Session[]> {
  const commands = await processes.list();
  const sessions = (await readSessionFiles(dir)).filter((s) => isClaude(commands.get(s.pid)));
  if (sessions.length === 0) {
    return scanProcesses(commands, processes);
  }
  const listed = sessions.filter((s) => !s.oneShot);
  return (hooks?.apply(listed) ?? listed).sort(byStatusThenNewest);
}
