// The permission requests waiting for an answer. Held in memory only, and never logged.
import { randomUUID } from 'node:crypto';
import type { ApprovalRequest, Decision, Session } from '../shared/types';
import type { HookEvent } from './sessions/hooks';

export type { Decision };

// What the hook asks. The input key recognises the same tool call in a later event.
export type Ask = Omit<ApprovalRequest, 'id' | 'createdAt'> & { inputKey: string };

// Undefined means no decision: Claude's own prompt applies.
export type Reply = (decision: Decision | undefined) => void;

// The turn these events belong to is over, so nothing in the session is still being asked.
const TURN_OVER = ['Stop', 'StopFailure', 'UserPromptSubmit', 'SessionEnd'];

// The session file can be written just as the hook starts, so only later changes count.
const FILE_MARGIN_MS = 1000;

export function createApprovals({
  timeoutMs,
  now,
  onChange = () => {},
}: {
  timeoutMs: number;
  now: () => number;
  onChange?: () => void;
}) {
  const pending = new Map<string, { ask: Ask; createdAt: number; reply: Reply; timer: NodeJS.Timeout }>();

  // The only way a request ends, so each is replied to once.
  function settle(id: string, decision: Decision | undefined): boolean {
    const request = pending.get(id);
    if (!request) {
      return false;
    }
    pending.delete(id);
    clearTimeout(request.timer);
    request.reply(decision);
    onChange();
    return true;
  }

  function withdraw(matches: (ask: Ask, createdAt: number) => boolean) {
    for (const [id, { ask, createdAt }] of [...pending]) {
      if (matches(ask, createdAt)) {
        settle(id, undefined);
      }
    }
  }

  return {
    add(ask: Ask, reply: Reply): string {
      const id = randomUUID();
      const timer = setTimeout(() => settle(id, undefined), timeoutMs);
      // A waiting request is no reason to keep the program running.
      timer.unref();
      pending.set(id, { ask, createdAt: now(), reply, timer });
      onChange();
      return id;
    },
    list: (): ApprovalRequest[] =>
      [...pending].map(([id, { ask, createdAt }]) => {
        const { inputKey, ...shown } = ask;
        return { id, ...shown, createdAt };
      }),
    answer(id: string, decision: Decision): boolean {
      if (decision !== 'allow' && decision !== 'deny') {
        return false;
      }
      return settle(id, decision);
    },
    drop(id: string) {
      settle(id, undefined);
    },
    // A later event can show that the user already answered in Claude.
    event(event: HookEvent) {
      const ran = event.hook_event_name === 'PostToolUse' || event.hook_event_name === 'PostToolUseFailure';
      withdraw(
        (ask) =>
          ask.sessionId === event.session_id &&
          (TURN_OVER.includes(event.hook_event_name) ||
            (ran && ask.toolName === event.tool_name && ask.inputKey === event.input_key)),
      );
    },
    // So can the session file, which says "waiting" while Claude's prompt is up.
    files(sessions: Session[]) {
      for (const session of sessions) {
        if (session.status === 'needs-you' || session.status === 'running') {
          continue;
        }
        const changedAt = session.statusUpdatedAt ?? 0;
        withdraw((ask, createdAt) => ask.sessionId === session.sessionId && changedAt > createdAt + FILE_MARGIN_MS);
      }
    },
  };
}
