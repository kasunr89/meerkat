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

function runHook(socket: string, input = JSON.stringify(EVENT)) {
  return new Promise<{ code: number | null; output: string; ms: number }>((resolve, reject) => {
    const started = Date.now();
    const env = { ...process.env, MEERKAT_SOCKET: socket };
    const child = spawn('/bin/sh', [path.join(plugin, 'hooks', 'hook.sh')], { env });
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
  const server = await startServer(socket, (event) => events.push(event));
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
  for (const event of events) {
    const seconds = event === 'SessionEnd' ? ' 1' : '';
    assert.equal(hooks[event][0].hooks[0].command, `/bin/sh "\${CLAUDE_PLUGIN_ROOT}/hooks/hook.sh"${seconds}`);
  }
});
