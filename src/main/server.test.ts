import assert from 'node:assert/strict';
import { mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test, { type TestContext } from 'node:test';
import { startServer, type Handlers } from './server';
import type { HookEvent } from './sessions/hooks';

const IGNORE: Handlers = { event: () => {}, permission: () => undefined, drop: () => {} };
type Asked = { ask: Parameters<Handlers['permission']>[0]; reply: Parameters<Handlers['permission']>[1] };

// Waits until the server has seen what was sent.
async function until(done: () => boolean) {
  for (let i = 0; i < 200 && !done(); i++) {
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  assert.ok(done());
}

function askPermission(socketPath: string) {
  const headers = { 'Content-Type': 'application/json' };
  const req = request({ socketPath, path: '/permission', method: 'POST', headers });
  const response = new Promise<{ status: number; body: string }>((resolve, reject) => {
    req.on('error', reject);
    req.on('response', (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => resolve({ status: res.statusCode!, body }));
    });
  });
  req.end(JSON.stringify({ session_id: 'a', hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'ls' } }));
  return { req, response };
}

async function start(t: TestContext) {
  const dir = await mkdtemp(path.join(tmpdir(), 'mk-'));
  const socket = path.join(dir, 'run', 'm.sock');
  const events: HookEvent[] = [];
  const asked: Asked[] = [];
  const dropped: string[] = [];
  const server = await startServer(socket, {
    event: (event) => events.push(event),
    permission: (ask, reply) => {
      asked.push({ ask, reply });
      return String(asked.length);
    },
    drop: (id) => dropped.push(id),
  });
  t.after(async () => {
    await server.close();
    await rm(dir, { recursive: true, force: true });
  });
  return { socket, events, asked, dropped };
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

test('keeps a fingerprint of the tool input, not the input', async (t) => {
  const { socket, events } = await start(t);
  for (const command of ['ls', 'ls', 'rm x']) {
    await post(socket, JSON.stringify({ session_id: 'a', hook_event_name: 'PostToolUse', tool_input: { command } }));
  }
  const keys = events.map((e) => e.input_key);

  assert.equal(keys[0], keys[1]);
  assert.notEqual(keys[0], keys[2]);
  assert.ok(!JSON.stringify(events).includes('rm x'));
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
  const server = await startServer(socket, IGNORE);
  t.after(async () => {
    await server.close();
    await rm(dir, { recursive: true, force: true });
  });

  assert.equal(await post(socket, '{"session_id":"a","hook_event_name":"Stop"}'), 204);
});

test('does not take the socket from a server that answers', async (t) => {
  const { socket, events } = await start(t);

  await assert.rejects(startServer(socket, IGNORE), /already/);
  assert.equal(await post(socket, '{"session_id":"a","hook_event_name":"Stop"}'), 204);
  assert.equal(events.length, 1);
});

test('answers a permission request with the decision, when it is made', async (t) => {
  const { socket, asked, dropped } = await start(t);
  const { response } = askPermission(socket);
  await until(() => asked.length === 1);
  assert.deepEqual(asked[0].ask.tool_input, { command: 'ls' });
  asked[0].reply('allow');
  const { status, body } = await response;

  assert.equal(status, 200);
  assert.deepEqual(JSON.parse(body), {
    hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: { behavior: 'allow' } },
  });
  assert.deepEqual(dropped, []);
});

test('says why when it denies, and sends nothing without a decision', async (t) => {
  const { socket, asked } = await start(t);
  const denied = askPermission(socket);
  await until(() => asked.length === 1);
  asked[0].reply('deny');
  const none = askPermission(socket);
  await until(() => asked.length === 2);
  asked[1].reply(undefined);

  assert.equal(JSON.parse((await denied.response).body).hookSpecificOutput.decision.behavior, 'deny');
  assert.deepEqual(await none.response, { status: 204, body: '' });
});

test('drops the request when the hook goes away', async (t) => {
  const { socket, asked, dropped } = await start(t);
  const { req, response } = askPermission(socket);
  response.catch(() => {});
  await until(() => asked.length === 1);
  req.destroy();

  await until(() => dropped.length === 1);
  assert.deepEqual(dropped, ['1']);
});
