import assert from 'node:assert/strict';
import test from 'node:test';
import { trayTitle } from './title';

test('counts the sessions that need you, and shows nothing when none do', () => {
	assert.equal(trayTitle([{ pid: 1, status: 'working' }], true), '');
	assert.equal(trayTitle([{ pid: 1, status: 'needs-you' }, { pid: 2, status: 'idle' }], true), '1 needs you');
	assert.equal(trayTitle([{ pid: 1, status: 'needs-you' }, { pid: 2, status: 'needs-you' }], true), '2 need you');
});

test('shows nothing until Meerkat is connected to Claude Code', () => {
	assert.equal(trayTitle([{ pid: 1, status: 'needs-you' }], false), '');
});
