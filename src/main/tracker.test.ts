import assert from 'node:assert/strict';
import test from 'node:test';
import type { Session } from '../shared/types';
import { createTracker } from './tracker';

const ASK = { session_id: 'a', tool_name: 'Bash', tool_input: { command: 'ls' }, input_key: 'k', cwd: '/x' };
const FILE: Session = { pid: 1, sessionId: 'a', status: 'working', statusUpdatedAt: 50 };

function setUp() {
  let time = 100;
  const tracker = createTracker({ now: () => time++, onChange: () => {} });
  const replies: unknown[] = [];
  const ask = () => tracker.permission(ASK, (decision) => replies.push(decision));
  const status = () => tracker.apply([FILE])[0].status;
  return { tracker, replies, ask, status };
}

test('a session with a request needs you, whatever else is heard', () => {
  const { tracker, ask, status } = setUp();
  ask();
  tracker.event({ session_id: 'a', hook_event_name: 'PostToolUse', tool_name: 'Read', input_key: 'other' });

  assert.equal(status(), 'needs-you');
  assert.equal(tracker.requests().length, 1);
});

test('answering sends the decision and the session works again', () => {
  const { tracker, replies, ask, status } = setUp();
  const id = ask();
  tracker.answer(id!, 'allow');

  assert.deepEqual(replies, ['allow']);
  assert.equal(status(), 'working');
});

test('a dropped request leaves the status to the session file', () => {
  const { tracker, ask, status } = setUp();
  tracker.drop(ask()!);

  assert.equal(status(), 'working');
});

test('questions and plans are left to Claude, with no decision', () => {
  const { tracker, replies, status } = setUp();
  for (const tool_name of ['AskUserQuestion', 'ExitPlanMode']) {
    assert.equal(tracker.permission({ ...ASK, tool_name }, (d) => replies.push(d)), undefined);
  }

  assert.deepEqual(replies, [undefined, undefined]);
  assert.deepEqual(tracker.requests(), []);
  assert.equal(status(), 'needs-you');
});
