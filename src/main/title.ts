import type { Session } from '../shared/types';

// The text beside the menu bar icon.
export function trayTitle(sessions: Session[]): string {
  const count = sessions.filter((session) => session.status === 'needs-you').length;
  if (count === 0) {
    return '';
  }
  return count === 1 ? '1 needs you' : `${count} need you`;
}
