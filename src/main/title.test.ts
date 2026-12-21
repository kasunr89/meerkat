import assert from 'node:assert/strict';
import test from 'node:test';
import { trayTitle } from './title';

test('counts the sessions that need you, and shows nothing when none do', () => {
  assert.equal(trayTitle([{ pid: 1, status: 'working' }]), '');
  assert.equal(trayTitle([{ pid: 1, status: 'needs-you' }, { pid: 2, status: 'idle' }]), '1 needs you');
  assert.equal(trayTitle([{ pid: 1, status: 'needs-you' }, { pid: 2, status: 'needs-you' }]), '2 need you');
});
