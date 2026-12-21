import assert from 'node:assert/strict';
import test from 'node:test';
import { avatarColour, mood } from './avatar';

test('a session keeps its colour', () => {
	assert.equal(avatarColour('abc'), avatarColour('abc'));
	assert.match(avatarColour(42), /^#[0-9a-f]{6}$/);
});

test('different sessions mostly get different colours', () => {
	const colours = new Set(['a', 'b', 'c', 'd', 'e', 'f'].map(avatarColour));

	assert.ok(colours.size >= 4);
});

test('each status has its own look', () => {
	const moods = (['needs-you', 'finished', 'working', 'idle', 'running'] as const).map(mood);

	assert.equal(new Set(moods).size, 5);
});
