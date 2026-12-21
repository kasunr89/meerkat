// What Claude Code's hooks have said about each session, and how that combines with its file.
import type { Session, Status } from '../../shared/types';

// The only parts of a hook event that are kept.
export interface HookEvent {
  session_id: string;
  hook_event_name: string;
  tool_name?: string;
  notification_type?: string;
  // A fingerprint of the tool input. The input itself is not kept.
  input_key?: string;
}

type HookStatus = Status | 'ended';

const BY_EVENT: Record<string, HookStatus> = {
  SessionStart: 'idle',
  UserPromptSubmit: 'working',
  PostToolUse: 'working',
  PostToolUseFailure: 'working',
  PermissionRequest: 'needs-you',
  Elicitation: 'needs-you',
  Stop: 'finished',
  StopFailure: 'finished',
  SessionEnd: 'ended',
};

// Tools and notifications that mean Claude is waiting for the user.
const ASKING_TOOLS = ['AskUserQuestion', 'ExitPlanMode'];
const ASKING_NOTIFICATIONS = ['permission_prompt', 'elicitation_dialog', 'elicitation_url_dialog', 'agent_needs_input'];

function statusOf(event: HookEvent): HookStatus | undefined {
  if (event.hook_event_name === 'PreToolUse') {
    return ASKING_TOOLS.includes(event.tool_name ?? '') ? 'needs-you' : undefined;
  }
  if (event.hook_event_name === 'Notification') {
    return ASKING_NOTIFICATIONS.includes(event.notification_type ?? '') ? 'needs-you' : undefined;
  }
  return Object.hasOwn(BY_EVENT, event.hook_event_name) ? BY_EVENT[event.hook_event_name] : undefined;
}

export interface HookState {
  record(event: HookEvent, at: number): void;
  apply(sessions: Session[]): Session[];
  // The user answered a request, so the session carries on.
  resume(sessionId: string, at: number): void;
  // What was heard no longer holds, so the file decides.
  forget(sessionId: string): void;
}

export function createHookState(): HookState {
  const latest = new Map<string, { status: HookStatus; at: number }>();

  // Undefined means the session has ended.
  function merge(session: Session): Session | undefined {
    const hook = latest.get(session.sessionId ?? '');
    if (!hook) {
      return session;
    }
    const fileIsNewer = session.status !== 'running' && (session.statusUpdatedAt ?? 0) > hook.at;
    const hookHolds = hook.status === 'finished' && session.status === 'idle';
    if (fileIsNewer && !hookHolds) {
      return session;
    }
    if (hook.status === 'ended') {
      return undefined;
    }
    return { ...session, status: hook.status, statusUpdatedAt: hook.at };
  }

  return {
    record: (event, at) => {
      const status = statusOf(event);
      if (status) {
        latest.set(event.session_id, { status, at });
      }
    },
    resume: (sessionId, at) => {
      latest.set(sessionId, { status: 'working', at });
    },
    forget: (sessionId) => {
      latest.delete(sessionId);
    },
    apply: (sessions) => sessions.map(merge).filter((session) => session !== undefined),
  };
}
