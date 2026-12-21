import type { Session, Status } from '../../shared/types';
import { age, projectName } from '../format';

const LABELS: Record<Status, string> = {
  'needs-you': 'needs you',
  finished: 'finished',
  working: 'working',
  idle: 'idle',
  running: 'running',
};

export function SessionRow({ session, now }: { session: Session; now: number }) {
  return (
    <li className={session.status}>
      <span className="dot" />
      <span className="project" title={session.cwd}>
        {projectName(session.cwd)}
      </span>
      <span className="status">{LABELS[session.status]}</span>
      <span className="age">{age(session.statusUpdatedAt, now)}</span>
      {session.name && <span className="name">{session.name}</span>}
    </li>
  );
}
