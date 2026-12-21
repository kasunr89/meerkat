import { mood, type Mood } from '../avatar';
import type { Status } from '../../shared/types';

const EYES: Record<Mood, React.ReactNode> = {
	plain: (
		<>
			<circle cx="15" cy="23" r="2" fill="#fff" />
			<circle cx="29" cy="23" r="2" fill="#fff" />
		</>
	),
	busy: (
		<>
			<circle cx="15" cy="23" r="2.4" fill="#fff" />
			<circle cx="29" cy="23" r="2.4" fill="#fff" />
			<circle cx="16" cy="23.5" r="1" fill="#222" />
			<circle cx="30" cy="23.5" r="1" fill="#222" />
		</>
	),
	alert: (
		<>
			<circle cx="15" cy="22" r="3.2" fill="#fff" />
			<circle cx="29" cy="22" r="3.2" fill="#fff" />
			<circle cx="15" cy="22" r="1.4" fill="#222" />
			<circle cx="29" cy="22" r="1.4" fill="#222" />
		</>
	),
	happy: <path d="M11.5 24 q3.5 -4 7 0 M25.5 24 q3.5 -4 7 0" stroke="#fff" strokeWidth="1.8" fill="none" strokeLinecap="round" />,
	sleepy: <path d="M12 23.5 h6 M26 23.5 h6" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />,
};

export function Avatar({ status, colour }: { status: Status; colour: string }) {
	const look = mood(status);

	return (
		<svg className={`avatar ${look}`} viewBox="0 0 44 44" aria-hidden="true">
			<circle cx="12" cy="10" r="5" fill={colour} />
			<circle cx="32" cy="10" r="5" fill={colour} />
			<ellipse cx="22" cy="25" rx="16" ry="16" fill={colour} />
			<ellipse cx="22" cy="31" rx="9" ry="7" fill="#fff" opacity="0.28" />
			<ellipse cx="15" cy="23" rx="5.5" ry="6.5" fill="#26262b" />
			<ellipse cx="29" cy="23" rx="5.5" ry="6.5" fill="#26262b" />
			{EYES[look]}
			<ellipse cx="22" cy="32" rx="2.6" ry="2" fill="#26262b" />
			{look === 'alert' && (
				<>
					<circle cx="37" cy="7" r="6" fill="#ff9f0a" />
					<path d="M37 4 v4 M37 9.6 v.4" stroke="#1c1c1e" strokeWidth="1.8" strokeLinecap="round" />
				</>
			)}
		</svg>
	);
}
