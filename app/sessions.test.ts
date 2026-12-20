import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test, { type TestContext } from 'node:test';
import { findSessions, parseLsof, parsePs, watchSessions, type Processes } from './sessions';
import type { Session } from './types';

// A temporary sessions folder. Objects are written as JSON, strings as they are.
async function folderWith(t: TestContext, files: Record<string, unknown>) {
  const dir = await mkdtemp(path.join(tmpdir(), 'radar-'));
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

test('reads process IDs and commands from ps output', () => {
  const output = '    1 /sbin/launchd\n  123 claude\n  456 /a folder/native-binary/claude\n';

  assert.deepEqual([...parsePs(output)], [
    [1, '/sbin/launchd'],
    [123, 'claude'],
    [456, '/a folder/native-binary/claude'],
  ]);
});

test('reads the folder from lsof output', () => {
  assert.equal(parseLsof('p123\nfcwd\nn/code/my app\n'), '/code/my app');
  assert.equal(parseLsof(''), undefined);
});

// Runs a watcher over the given results, one per scan, and collects what it reports.
async function watch(t: TestContext, results: (Session[] | Error)[]) {
  const reported: Session[][] = [];
  let scans = 0;
  let done = () => {};
  const finished = new Promise<void>((resolve) => (done = resolve));
  const find = async () => {
    const result = results[Math.min(scans++, results.length - 1)];
    // One scan past the end, so the last result has been handled.
    if (scans > results.length) {
      done();
    }
    if (result instanceof Error) {
      throw result;
    }
    return result;
  };
  const watcher = watchSessions(find, (sessions) => reported.push(sessions), 1);
  t.after(() => watcher.stop());
  const timeout = setTimeout(done, 500);
  await finished;
  clearTimeout(timeout);
  return { reported, watcher };
}

test('reports the list only when it changes', async (t) => {
  const idle: Session[] = [{ pid: 1, status: 'idle' }];
  const busy: Session[] = [{ pid: 1, status: 'working' }];
  const { reported, watcher } = await watch(t, [[], [], idle, [...idle], busy]);

  assert.deepEqual(reported, [[], idle, busy]);
  assert.deepEqual(watcher.current(), busy);
});

test('keeps the last list and carries on when a scan fails', async (t) => {
  t.mock.method(console, 'error', () => {});
  const idle: Session[] = [{ pid: 1, status: 'idle' }];
  const { reported, watcher } = await watch(t, [idle, new Error('ps failed'), []]);

  assert.deepEqual(reported, [idle, []]);
  assert.deepEqual(watcher.current(), []);
});
