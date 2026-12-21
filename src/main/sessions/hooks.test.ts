import assert from 'node:assert/strict';
import test from 'node:test';
import type { Session, Status } from '../../shared/types';
import { createHookState } from './hooks';

function session(status: Status, statusUpdatedAt?: number): Session {
  return { pid: 1, sessionId: 'a', status, statusUpdatedAt };
}

// The status shown after these events, each one later than the last, starting at time 100.
function statusAfter(file: Session, ...events: Array<[string, object?]>) {
  const state = createHookState();
  events.forEach(([name, extra], i) => state.record({ session_id: 'a', hook_event_name: name, ...extra }, 100 + i));
  return state.apply([file])[0]?.status;
}

test('each event gives its status', () => {
  const expected: Array<[string, object, Status]> = [
    ['SessionStart', {}, 'idle'],
    ['UserPromptSubmit', {}, 'working'],
    ['PostToolUse', {}, 'working'],
    ['PostToolUseFailure', {}, 'working'],
    ['PermissionRequest', {}, 'needs-you'],
    ['Elicitation', {}, 'needs-you'],
    ['PreToolUse', { tool_name: 'AskUserQuestion' }, 'needs-you'],
    ['PreToolUse', { tool_name: 'ExitPlanMode' }, 'needs-you'],
    ['Notification', { notification_type: 'permission_prompt' }, 'needs-you'],
    ['Notification', { notification_type: 'agent_needs_input' }, 'needs-you'],
    ['Stop', {}, 'finished'],
    ['StopFailure', {}, 'finished'],
  ];
  for (const [name, extra, status] of expected) {
    assert.equal(statusAfter(session('running'), [name, extra]), status, name);
  }
});

test('events that say nothing about status change nothing', () => {
  assert.equal(statusAfter(session('running'), ['Stop'], ['Notification', { notification_type: 'idle_prompt' }]), 'finished');
  assert.equal(statusAfter(session('running'), ['Stop'], ['PreToolUse', { tool_name: 'Bash' }]), 'finished');
  assert.equal(statusAfter(session('working'), ['Something']), 'working');
  assert.equal(statusAfter(session('working'), ['toString']), 'working');
});

test('the newer of the file and the event wins', () => {
  assert.equal(statusAfter(session('idle', 50), ['UserPromptSubmit']), 'working');
  assert.equal(statusAfter(session('idle', 150), ['UserPromptSubmit']), 'idle');
  assert.equal(statusAfter(session('working', 150), ['Stop']), 'working');
  assert.equal(statusAfter(session('running', 150), ['Stop']), 'finished');
});

test('idle does not replace finished', () => {
  assert.equal(statusAfter(session('idle', 150), ['Stop']), 'finished');
});

test('needs you gives way once the file shows something newer', () => {
  assert.equal(statusAfter(session('idle', 150), ['PermissionRequest']), 'idle');
  assert.equal(statusAfter(session('working', 150), ['PermissionRequest']), 'working');
  assert.equal(statusAfter(session('working', 50), ['PermissionRequest']), 'needs-you');
  assert.equal(statusAfter(session('running', 150), ['PermissionRequest']), 'needs-you');
});

test('an ended session is removed until something newer is heard of it', () => {
  assert.equal(statusAfter(session('idle', 50), ['SessionEnd']), undefined);
  assert.equal(statusAfter(session('idle', 150), ['SessionEnd']), 'idle');
  assert.equal(statusAfter(session('idle', 50), ['SessionEnd'], ['SessionStart']), 'idle');
});

test('takes the time of the event, and leaves other sessions alone', () => {
  const state = createHookState();
  state.record({ session_id: 'a', hook_event_name: 'Stop' }, 100);
  const other: Session = { pid: 2, status: 'idle' };

  assert.deepEqual(state.apply([session('running', 50), other]), [session('finished', 100), other]);
});
