// Joins what the hooks say with the permission requests they are waiting on.
import type { Session } from '../shared/types';
import { createApprovals, type Decision, type Reply } from './approvals';
import { createHookState, type HookEvent } from './sessions/hooks';

const APPROVAL_TIMEOUT_MS = 5 * 60_000;

// Allow or Deny cannot answer these, so they are left to Claude.
const NOT_APPROVABLE = ['AskUserQuestion', 'ExitPlanMode'];

export interface PermissionAsk {
  session_id: string;
  tool_name: string;
  tool_input: Record<string, unknown>;
  input_key: string;
  cwd?: string;
}

export function createTracker({ now, onChange }: { now: () => number; onChange: () => void }) {
  const hooks = createHookState();
  const approvals = createApprovals({ timeoutMs: APPROVAL_TIMEOUT_MS, now, onChange });
  const isAsking = (sessionId: string | undefined) => approvals.list().some((r) => r.sessionId === sessionId);
  const sessionOf = (id: string) => approvals.list().find((r) => r.id === id)?.sessionId;

  return {
    event(event: HookEvent) {
      hooks.record(event, now());
      approvals.event(event);
      onChange();
    },
    // Gives the request's ID, or undefined if it was replied to at once.
    permission(ask: PermissionAsk, reply: Reply): string | undefined {
      hooks.record({ session_id: ask.session_id, hook_event_name: 'PermissionRequest' }, now());
      if (NOT_APPROVABLE.includes(ask.tool_name)) {
        reply(undefined);
        onChange();
        return undefined;
      }
      const { session_id: sessionId, tool_name: toolName, tool_input: input, input_key: inputKey, cwd } = ask;
      return approvals.add({ sessionId, toolName, input, inputKey, cwd }, reply);
    },
    answer(id: string, decision: Decision) {
      const sessionId = sessionOf(id);
      if (sessionId !== undefined && approvals.answer(id, decision) && !isAsking(sessionId)) {
        hooks.resume(sessionId, now());
        onChange();
      }
    },
    // The hook went away, usually because the user declined in Claude.
    drop(id: string) {
      const sessionId = sessionOf(id);
      if (sessionId === undefined) {
        return;
      }
      approvals.drop(id);
      if (!isAsking(sessionId)) {
        hooks.forget(sessionId);
        onChange();
      }
    },
    requests: approvals.list,
    // Takes the sessions as their files describe them.
    apply(sessions: Session[]): Session[] {
      approvals.files(sessions);
      return hooks
        .apply(sessions)
        .map((s) => (isAsking(s.sessionId) ? { ...s, status: 'needs-you' as const } : s));
    },
  };
}
