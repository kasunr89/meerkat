import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test, { type TestContext } from 'node:test';
import { findSessions } from './find';
import { createHookState } from './hooks';
import type { Processes } from './processes';

// A temporary sessions folder. Objects are written as JSON, strings as they are.
async function folderWith(t: TestContext, files: Record<string, unknown>) {
  const dir = await mkdtemp(path.join(tmpdir(), 'meerkat-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  for (const [file, content] of Object.entries(files)) {
    const text = typeof content === 'string' ? content : JSON.stringify(content);
    await writeFile(path.join(dir, file), text);
  }
  return dir;
}

function running(commands: Record<number, string>, folders: Record<number, string> = {}): Processes {
  return {
    list: async () => new Map(Object.entries(commands).map(([pid, c]) => [Number(pid), c])),
    folderOf: async (pid) => folders[pid],
  };
}

test('reads a session from its file', async (t) => {
  const file = {
    pid: 10,
    sessionId: 'abc',
    cwd: '/code/my-app',
    name: 'Fix login',
    status: 'busy',
    statusUpdatedAt: 1000,
    version: '2.1.351',
  };
  const dir = await folderWith(t, { '10.json': file });

  assert.deepEqual(await findSessions(dir, running({ 10: 'claude' })), [
    {
      pid: 10,
      sessionId: 'abc',
      cwd: '/code/my-app',
      name: 'Fix login',
      status: 'working',
      statusUpdatedAt: 1000,
    },
  ]);
});

test('shows idle, and shows missing or unknown status as running', async (t) => {
  const dir = await folderWith(t, {
    '1.json': { pid: 1, status: 'idle' },
    '2.json': { pid: 2 },
    '3.json': { pid: 3, status: 'something-new' },
    '4.json': { pid: 4, status: 'toString' },
  });
  const sessions = await findSessions(dir, running({ 1: 'claude', 2: 'claude', 3: 'claude', 4: 'claude' }));

  assert.deepEqual(
    sessions.map((s) => [s.pid, s.status]),
    [[1, 'idle'], [2, 'running'], [3, 'running'], [4, 'running']],
  );
});

test('shows waiting as needs you', async (t) => {
  const dir = await folderWith(t, { '1.json': { pid: 1, status: 'waiting', waitingFor: 'permission prompt' } });

  assert.deepEqual(await findSessions(dir, running({ 1: 'claude' })), [{ pid: 1, status: 'needs-you' }]);
});

test('leaves out fields that have the wrong type', async (t) => {
  const dir = await folderWith(t, { '1.json': { pid: 1, name: 5, cwd: null, statusUpdatedAt: 'now' } });

  assert.deepEqual(await findSessions(dir, running({ 1: 'claude' })), [{ pid: 1, status: 'running' }]);
});

test('ignores dead processes and reused process IDs', async (t) => {
  const dir = await folderWith(t, {
    '1.json': { pid: 1 },
    '2.json': { pid: 2 },
    '3.json': { pid: 3 },
  });
  const sessions = await findSessions(dir, running({ 1: '/Applications/x/native-binary/claude', 3: '/bin/zsh' }));

  assert.deepEqual(sessions.map((s) => s.pid), [1]);
});

test('skips unreadable content and files that are not .json', async (t) => {
  const dir = await folderWith(t, {
    '1.json': { pid: 1 },
    '2.json': '{ half written',
    '3.json': 'null',
    '4.json': { name: 'no pid' },
    '5.abc.key': { pid: 5 },
  });
  const sessions = await findSessions(dir, running({ 1: 'claude', 5: 'claude' }));

  assert.deepEqual(sessions.map((s) => s.pid), [1]);
});

test('sorts working, idle, running, and the latest change first', async (t) => {
  const dir = await folderWith(t, {
    '1.json': { pid: 1 },
    '2.json': { pid: 2, status: 'idle', statusUpdatedAt: 100 },
    '3.json': { pid: 3, status: 'busy' },
    '4.json': { pid: 4, status: 'idle', statusUpdatedAt: 200 },
  });
  const sessions = await findSessions(dir, running({ 1: 'claude', 2: 'claude', 3: 'claude', 4: 'claude' }));

  assert.deepEqual(sessions.map((s) => s.pid), [3, 4, 2, 1]);
});

test('scans processes when the sessions folder is missing', async () => {
  const processes = running(
    { 7: '/x/native-binary/claude', 8: '/bin/zsh', 9: '/Applications/Claude.app/Contents/MacOS/Claude' },
    { 7: '/code/my-app' },
  );

  assert.deepEqual(await findSessions('/no/such/folder', processes), [
    { pid: 7, cwd: '/code/my-app', status: 'running' },
  ]);
});

test('scans processes when no file is usable', async (t) => {
  const dir = await folderWith(t, { '1.json': { pid: 1 }, 'notes.txt': 'x' });

  assert.deepEqual(await findSessions(dir, running({ 7: 'claude' })), [{ pid: 7, status: 'running' }]);
});

test('does not add scanned processes when a file is usable', async (t) => {
  const dir = await folderWith(t, { '1.json': { pid: 1 } });
  const sessions = await findSessions(dir, running({ 1: 'claude', 7: 'claude' }));

  assert.deepEqual(sessions.map((s) => s.pid), [1]);
});

test('lists needs you and finished first, using what the hooks said', async (t) => {
  const dir = await folderWith(t, {
    '1.json': { pid: 1, sessionId: 'a', status: 'busy' },
    '2.json': { pid: 2, sessionId: 'b', status: 'idle' },
    '3.json': { pid: 3, sessionId: 'c', status: 'idle' },
  });
  const hooks = createHookState();
  hooks.record({ session_id: 'b', hook_event_name: 'Stop' }, 100);
  hooks.record({ session_id: 'c', hook_event_name: 'PermissionRequest' }, 100);
  const sessions = await findSessions(dir, running({ 1: 'claude', 2: 'claude', 3: 'claude' }), hooks);

  assert.deepEqual(sessions.map((s) => s.pid), [3, 2, 1]);
});

test('an ended session does not bring back the process scan', async (t) => {
  const dir = await folderWith(t, { '1.json': { pid: 1, sessionId: 'a' } });
  const hooks = createHookState();
  hooks.record({ session_id: 'a', hook_event_name: 'SessionEnd' }, 100);

  assert.deepEqual(await findSessions(dir, running({ 1: 'claude' }), hooks), []);
});

test('leaves out one-shot claude -p runs, without scanning for them instead', async (t) => {
  const dir = await folderWith(t, { '1.json': { pid: 1, entrypoint: 'sdk-cli' } });

  assert.deepEqual(await findSessions(dir, running({ 1: 'claude' })), []);
});
