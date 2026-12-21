// Listens on a private socket for the events that hook.sh sends.
import { chmod, mkdir, rm } from 'node:fs/promises';
import { createConnection } from 'node:net';
import path from 'node:path';
import fastify, { type FastifyInstance } from 'fastify';
import type { HookEvent } from './sessions/hooks';

// PostToolUse carries the tool's whole result. Rejecting one would leave a session on the wrong status.
const MAX_BODY_BYTES = 16 * 1024 * 1024;

const text = { type: 'string', maxLength: 200 };
const eventSchema = {
  type: 'object',
  required: ['session_id', 'hook_event_name'],
  properties: { session_id: text, hook_event_name: text, tool_name: { type: 'string' }, notification_type: text },
};

function isAnswered(socketPath: string): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = createConnection(socketPath);
    socket.on('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.on('error', () => resolve(false));
  });
}

export async function startServer(
  socketPath: string,
  onEvent: (event: HookEvent) => void,
): Promise<FastifyInstance> {
  await mkdir(path.dirname(socketPath), { recursive: true });
  // Before listening, so nobody else can reach the socket in the moment before its own mode is set.
  await chmod(path.dirname(socketPath), 0o700);
  if (await isAnswered(socketPath)) {
    throw new Error(`Another program is already listening on ${socketPath}`);
  }
  // Left behind if the app crashed.
  await rm(socketPath, { force: true });

  const server = fastify({ bodyLimit: MAX_BODY_BYTES, forceCloseConnections: true });
  server.post('/event', { schema: { body: eventSchema } }, (request, reply) => {
    // Only these are kept, so prompts and tool results are dropped here.
    const { session_id, hook_event_name, tool_name, notification_type } = request.body as HookEvent;
    const event: HookEvent = { session_id, hook_event_name };
    if (tool_name !== undefined) {
      event.tool_name = tool_name;
    }
    if (notification_type !== undefined) {
      event.notification_type = notification_type;
    }
    onEvent(event);
    reply.code(204).send();
  });
  await server.listen({ path: socketPath });
  await chmod(socketPath, 0o600);
  return server;
}
