import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import type { Session } from '../../shared/types';
import { watchSessions } from './watch';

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
