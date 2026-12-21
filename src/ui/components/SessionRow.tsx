import type { Session, Status } from '../../shared/types';
import { avatarColour } from '../avatar';
import { age, projectName } from '../format';
import { Avatar } from './Avatar';

const LABELS: Record<Status, string> = {
	'needs-you': 'needs you',
	finished: 'finished',
	working: 'working',
	idle: 'idle',
	running: 'running',
};

export function SessionRow({ session, now }: { session: Session; now: number }) {
	const colour = avatarColour(session.sessionId ?? session.pid);

	return (
		<li className={session.status}>
			<Avatar status={session.status} colour={colour} />
			<div className="text">
				<span className="project" title={session.cwd}>
					{projectName(session.cwd)}
				</span>
				{session.name && <span className="name">{session.name}</span>}
				<span className="state">
					{LABELS[session.status]}
					{session.statusUpdatedAt !== undefined && ` · ${age(session.statusUpdatedAt, now)}`}
				</span>
				{session.status === 'working' && <span className="bar" />}
			</div>
		</li>
	);
}
