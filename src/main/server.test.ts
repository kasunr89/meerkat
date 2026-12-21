import assert from 'node:assert/strict';
import { mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test, { type TestContext } from 'node:test';
import { startServer } from './server';
import type { HookEvent } from './sessions/hooks';

async function start(t: TestContext) {
  const dir = await mkdtemp(path.join(tmpdir(), 'mk-'));
  const socket = path.join(dir, 'run', 'm.sock');
  const events: HookEvent[] = [];
  const server = await startServer(socket, (event) => events.push(event));
  t.after(async () => {
    await server.close();
    await rm(dir, { recursive: true, force: true });
  });
  return { socket, events };
}

function post(socketPath: string, body: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const headers = { 'Content-Type': 'application/json' };
    const req = request({ socketPath, path: '/event', method: 'POST', headers }, (res) => {
      res.resume();
      res.on('end', () => resolve(res.statusCode!));
    });
    req.on('error', reject);
    req.end(body);
  });
}

test('keeps only the fields it needs from an event', async (t) => {
  const { socket, events } = await start(t);
  const body = { session_id: 'a', hook_event_name: 'UserPromptSubmit', prompt: 'secret', tool_name: 'Bash' };

  assert.equal(await post(socket, JSON.stringify(body)), 204);
  assert.deepEqual(events, [{ session_id: 'a', hook_event_name: 'UserPromptSubmit', tool_name: 'Bash' }]);
});

test('accepts a large tool result', async (t) => {
  const { socket, events } = await start(t);
  const body = { session_id: 'a', hook_event_name: 'PostToolUse', tool_response: 'x'.repeat(3_000_000) };

  assert.equal(await post(socket, JSON.stringify(body)), 204);
  assert.equal(events.length, 1);
});

test('rejects malformed events', async (t) => {
  const { socket, events } = await start(t);

  for (const body of ['{ nope', '{}', '{"session_id":"a"}', '[]', '{"session_id":{},"hook_event_name":"Stop"}']) {
    assert.equal(await post(socket, body), 400, body);
  }
  assert.deepEqual(events, []);
});

test('only the user can reach the socket', async (t) => {
  const { socket } = await start(t);

  assert.equal((await stat(socket)).mode & 0o777, 0o600);
  assert.equal((await stat(path.dirname(socket))).mode & 0o777, 0o700);
});

test('replaces a socket file that nothing answers', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'mk-'));
  const socket = path.join(dir, 'm.sock');
  await writeFile(socket, '');
  const server = await startServer(socket, () => {});
  t.after(async () => {
    await server.close();
    await rm(dir, { recursive: true, force: true });
  });

  assert.equal(await post(socket, '{"session_id":"a","hook_event_name":"Stop"}'), 204);
});

test('does not take the socket from a server that answers', async (t) => {
  const { socket, events } = await start(t);

  await assert.rejects(startServer(socket, () => {}), /already/);
  assert.equal(await post(socket, '{"session_id":"a","hook_event_name":"Stop"}'), 204);
  assert.equal(events.length, 1);
});
