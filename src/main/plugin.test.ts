import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test, { type TestContext } from 'node:test';
import { startServer } from './server';
import type { HookEvent } from './sessions/hooks';

// Tests run from dist/node/src/main/.
const plugin = path.join(__dirname, '..', '..', '..', '..', 'plugin');
const EVENT = { session_id: 'a', hook_event_name: 'Stop' };

async function tempSocket(t: TestContext) {
  const dir = await mkdtemp(path.join(tmpdir(), 'mk-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return path.join(dir, 'm.sock');
}

function runHook(socket: string, input = JSON.stringify(EVENT), args: string[] = []) {
  return new Promise<{ code: number | null; output: string; ms: number }>((resolve, reject) => {
    const started = Date.now();
    const env = { ...process.env, MEERKAT_SOCKET: socket };
    const child = spawn('/bin/sh', [path.join(plugin, 'hooks', 'hook.sh'), ...args], { env });
    let output = '';
    child.stdout.on('data', (chunk) => (output += chunk));
    child.stderr.on('data', (chunk) => (output += chunk));
    child.stdin.on('error', reject);
    child.on('close', (code) => resolve({ code, output, ms: Date.now() - started }));
    child.stdin.end(input);
  });
}

test('the hook passes the event to the app and prints nothing', async (t) => {
  const socket = await tempSocket(t);
  const events: HookEvent[] = [];
  const server = await startServer(socket, { event: (e) => events.push(e), permission: () => undefined, drop: () => {} });
  t.after(() => server.close());
  const result = await runHook(socket);

  assert.deepEqual([result.code, result.output], [0, '']);
  assert.deepEqual(events, [EVENT]);
});

test('the hook succeeds quietly when the app is closed', async (t) => {
  const large = JSON.stringify({ ...EVENT, tool_response: 'x'.repeat(1_000_000) });
  const result = await runHook(await tempSocket(t), large);

  assert.deepEqual([result.code, result.output], [0, '']);
});

test('the hook gives up when the app does not answer', async (t) => {
  const socket = await tempSocket(t);
  const clients: Socket[] = [];
  const server = createServer((client) => clients.push(client));
  await new Promise<void>((resolve) => server.listen(socket, resolve));
  t.after(() => {
    clients.forEach((client) => client.destroy());
    server.close();
  });
  const result = await runHook(socket);

  assert.deepEqual([result.code, result.output], [0, '']);
  assert.ok(result.ms < 4000, `took ${result.ms}ms`);
});

test('every hook runs the script, and SessionEnd waits less', async () => {
  const { hooks } = JSON.parse(await readFile(path.join(plugin, 'hooks', 'hooks.json'), 'utf8'));
  const events = [
    'SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PostToolUseFailure',
    'PermissionRequest', 'Notification', 'Elicitation', 'Stop', 'StopFailure', 'SessionEnd',
  ];

  assert.deepEqual(Object.keys(hooks).sort(), [...events].sort());
  const args: Record<string, string> = { SessionEnd: ' 1', PermissionRequest: ' permission' };
  for (const event of events) {
    assert.equal(hooks[event][0].hooks[0].command, `/bin/sh "\${CLAUDE_PLUGIN_ROOT}/hooks/hook.sh"${args[event] ?? ''}`);
  }
  // Longer than the app's 5 minutes and curl's 310 seconds, so those give up first.
  assert.equal(hooks.PermissionRequest[0].hooks[0].timeout, 320);
});

const ASK = JSON.stringify({ session_id: 'a', hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: {} });

test('the permission hook waits for the app and prints its decision', async (t) => {
  const socket = await tempSocket(t);
  const server = await startServer(socket, {
    event: () => {},
    permission: (_ask, reply) => {
      setTimeout(() => reply('allow'), 2500);
      return '1';
    },
    drop: () => {},
  });
  t.after(() => server.close());
  const result = await runHook(socket, ASK, ['permission']);

  assert.equal(result.code, 0);
  assert.equal(JSON.parse(result.output).hookSpecificOutput.decision.behavior, 'allow');
});

test('the permission hook decides nothing when the app is closed or quits', async (t) => {
  const socket = await tempSocket(t);
  const closed = await runHook(socket, ASK, ['permission']);
  const server = await startServer(socket, {
    event: () => {},
    permission: () => {
      setTimeout(() => void server.close(), 100);
      return '1';
    },
    drop: () => {},
  });
  const quit = await runHook(socket, ASK, ['permission']);

  assert.deepEqual([closed.code, closed.output], [0, '']);
  assert.deepEqual([quit.code, quit.output], [0, '']);
});

test('stopping the permission hook drops the request', async (t) => {
  const socket = await tempSocket(t);
  let asked = () => {};
  let dropped = () => {};
  const wasAsked = new Promise<void>((resolve) => (asked = resolve));
  const wasDropped = new Promise<void>((resolve) => (dropped = resolve));
  const server = await startServer(socket, {
    event: () => {},
    permission: () => {
      asked();
      return '1';
    },
    drop: () => dropped(),
  });
  t.after(() => server.close());
  const env = { ...process.env, MEERKAT_SOCKET: socket };
  const child = spawn('/bin/sh', [path.join(plugin, 'hooks', 'hook.sh'), 'permission'], { env });
  child.stdin.end(ASK);
  await wasAsked;
  // Only the shell is signalled, so it has to stop curl itself.
  child.kill('SIGTERM');

  await wasDropped;
});
