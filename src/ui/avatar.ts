import type { Status } from '../shared/types';

const COLOURS = ['#4f9dff', '#ff6fa8', '#ffb454', '#a78bfa', '#3dd68c', '#f4d35e'];

export type Mood = 'alert' | 'happy' | 'busy' | 'sleepy' | 'plain';

const MOODS: Record<Status, Mood> = {
	'needs-you': 'alert',
	finished: 'happy',
	working: 'busy',
	idle: 'sleepy',
	running: 'plain',
};

export const mood = (status: Status): Mood => MOODS[status];

export function avatarColour(key: string | number): string {
	let hash = 0;

	for (const char of String(key)) {
		hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
	}

	return COLOURS[hash % COLOURS.length];
}
