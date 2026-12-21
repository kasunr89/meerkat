// Listens on a private socket for what hook.sh sends.
import { createHash } from 'node:crypto';
import { chmod, mkdir, rm } from 'node:fs/promises';
import { createConnection } from 'node:net';
import path from 'node:path';
import fastify, { type FastifyInstance } from 'fastify';
import type { Reply } from './approvals';
import type { HookEvent } from './sessions/hooks';
import type { PermissionAsk } from './tracker';

// PostToolUse carries the tool's whole result. Rejecting one would leave a session on the wrong status.
const MAX_BODY_BYTES = 16 * 1024 * 1024;

const text = { type: 'string', maxLength: 200 };
const eventSchema = {
  type: 'object',
  required: ['session_id', 'hook_event_name'],
  properties: { session_id: text, hook_event_name: text, tool_name: { type: 'string' }, notification_type: text },
};
const permissionSchema = {
  type: 'object',
  required: ['session_id', 'tool_name', 'tool_input'],
  properties: { session_id: text, tool_name: text, tool_input: { type: 'object' }, cwd: { type: 'string' } },
};

export interface Handlers {
  event(event: HookEvent): void;
  // Gives the request's ID, or undefined if it was replied to at once.
  permission(ask: PermissionAsk, reply: Reply): string | undefined;
  // The hook that was waiting has gone.
  drop(id: string): void;
}

function keyOf(input: unknown): string {
  return createHash('sha256').update(JSON.stringify(input)).digest('hex');
}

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
  handlers: Handlers,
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
    const { session_id, hook_event_name, tool_name, notification_type, tool_input } = request.body as HookEvent & {
      tool_input?: unknown;
    };
    const event: HookEvent = { session_id, hook_event_name };
    if (tool_name !== undefined) {
      event.tool_name = tool_name;
    }
    if (notification_type !== undefined) {
      event.notification_type = notification_type;
    }
    if (tool_input !== undefined) {
      event.input_key = keyOf(tool_input);
    }
    handlers.event(event);
    reply.code(204).send();
  });
  // Answers only once the user has, so the hook waits.
  server.post('/permission', { schema: { body: permissionSchema } }, (request, reply) => {
    const { session_id, tool_name, tool_input, cwd } = request.body as PermissionAsk;
    const ask = { session_id, tool_name, tool_input, cwd, input_key: keyOf(tool_input) };
    const id = handlers.permission(ask, (behavior) => {
      if (behavior === undefined) {
        reply.code(204).send();
        return;
      }
      const decision = behavior === 'deny' ? { behavior, message: 'Denied in Meerkat' } : { behavior };
      reply.send({ hookSpecificOutput: { hookEventName: 'PermissionRequest', decision } });
    });
    if (id !== undefined) {
      reply.raw.on('close', () => {
        if (!reply.raw.writableEnded) {
          handlers.drop(id);
        }
      });
    }
    return reply;
  });
  await server.listen({ path: socketPath });
  await chmod(socketPath, 0o600);
  return server;
}
