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

test('refresh scans at once instead of waiting', async (t) => {
  let status: Session['status'] = 'idle';
  let report = (_sessions: Session[]) => {};
  const next = () => new Promise<Session[]>((resolve) => (report = resolve));
  const first = next();
  const watcher = watchSessions(async () => [{ pid: 1, status }], (s) => report(s), 60_000);
  t.after(() => watcher.stop());
  await first;

  status = 'working';
  const second = next();
  watcher.refresh();

  assert.deepEqual(await second, [{ pid: 1, status: 'working' }]);
});

test('a refresh during a scan scans once more afterwards', async (t) => {
  const releases: Array<() => void> = [];
  let scans = 0;
  const watcher = watchSessions(
    () => {
      scans++;
      return new Promise<Session[]>((resolve) => releases.push(() => resolve([])));
    },
    () => {},
    60_000,
  );
  t.after(() => watcher.stop());

  watcher.refresh();
  watcher.refresh();
  assert.equal(scans, 1);
  releases[0]();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(scans, 2);
});
