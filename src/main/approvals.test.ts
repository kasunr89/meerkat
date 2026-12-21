import assert from 'node:assert/strict';
import test from 'node:test';
import { createApprovals, type Decision } from './approvals';

const ASK = { sessionId: 'a', toolName: 'Bash', input: { command: 'ls' }, inputKey: 'k1', cwd: '/code/x' };

function setUp(timeoutMs = 60_000) {
  const approvals = createApprovals({ timeoutMs, now: () => 10_000 });
  const replies: Array<Decision | undefined> = [];
  const add = (ask = ASK) => approvals.add(ask, (decision) => replies.push(decision));
  return { approvals, replies, add };
}

test('lists a request until it is answered, once', () => {
  const { approvals, replies, add } = setUp();
  const id = add();

  assert.deepEqual(approvals.list(), [
    { id, sessionId: 'a', toolName: 'Bash', input: { command: 'ls' }, cwd: '/code/x', createdAt: 10_000 },
  ]);
  assert.equal(approvals.answer(id, 'allow'), true);
  assert.equal(approvals.answer(id, 'deny'), false);
  assert.deepEqual(replies, ['allow']);
  assert.deepEqual(approvals.list(), []);
});

test('an answer applies only to its own request', () => {
  const { approvals, replies, add } = setUp();
  add();
  const second = add();
  approvals.answer(second, 'deny');

  assert.deepEqual(replies, ['deny']);
  assert.equal(approvals.list().length, 1);
});

test('nothing but allow or deny is a decision', () => {
  const { approvals, replies, add } = setUp();
  const id = add();

  for (const value of ['yes', undefined, true, {}]) {
    assert.equal(approvals.answer(id, value as Decision), false);
  }
  assert.equal(approvals.answer('unknown', 'allow'), false);
  assert.deepEqual(replies, []);
});

test('gives no decision when the time runs out', async () => {
  const { approvals, replies, add } = setUp(5);
  const id = add();
  await new Promise((resolve) => setTimeout(resolve, 30));

  assert.deepEqual(replies, [undefined]);
  assert.equal(approvals.answer(id, 'allow'), false);
});

test('a dropped request can no longer be answered', () => {
  const { approvals, replies, add } = setUp();
  const id = add();
  approvals.drop(id);

  assert.deepEqual(approvals.list(), []);
  assert.equal(approvals.answer(id, 'allow'), false);
  assert.deepEqual(replies, [undefined]);
});

test('withdraws the request for a tool that has run', () => {
  const { approvals, replies, add } = setUp();
  add();
  add({ ...ASK, inputKey: 'k2' });
  approvals.event({ session_id: 'b', hook_event_name: 'PostToolUse', tool_name: 'Bash', input_key: 'k1' });
  approvals.event({ session_id: 'a', hook_event_name: 'PostToolUse', tool_name: 'Bash', input_key: 'k1' });

  assert.deepEqual(replies, [undefined]);
  assert.equal(approvals.list().length, 1);
});

test('withdraws every request of a session when its turn ends', () => {
  for (const name of ['Stop', 'StopFailure', 'UserPromptSubmit', 'SessionEnd']) {
    const { approvals, replies, add } = setUp();
    add();
    add();
    approvals.event({ session_id: 'a', hook_event_name: name });

    assert.deepEqual(replies, [undefined, undefined], name);
  }
});

test('withdraws once the session file shows it is no longer waiting', () => {
  const { approvals, replies, add } = setUp();
  add();
  const file = { pid: 1, sessionId: 'a' };
  approvals.files([{ ...file, status: 'needs-you', statusUpdatedAt: 20_000 }]);
  approvals.files([{ ...file, status: 'working', statusUpdatedAt: 9_000 }]);
  approvals.files([{ ...file, status: 'running', statusUpdatedAt: 20_000 }]);
  assert.deepEqual(replies, []);

  approvals.files([{ ...file, status: 'working', statusUpdatedAt: 20_000 }]);
  assert.deepEqual(replies, [undefined]);
});
