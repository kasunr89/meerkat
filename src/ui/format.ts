export function projectName(cwd: string | undefined): string {
  if (cwd === undefined) {
    return 'Unknown folder';
  }
  return cwd.split('/').filter(Boolean).pop() ?? cwd;
}

// How long ago, as 40s, 2m, 3h or 1d.
export function age(since: number | undefined, now: number): string {
  if (since === undefined) {
    return '';
  }
  const seconds = Math.max(0, Math.floor((now - since) / 1000));
  if (seconds < 60) {
    return `${seconds}s`;
  }
  if (seconds < 3600) {
    return `${Math.floor(seconds / 60)}m`;
  }
  if (seconds < 86400) {
    return `${Math.floor(seconds / 3600)}h`;
  }
  return `${Math.floor(seconds / 86400)}d`;
}

// Characters that are invisible or reorder text, which could disguise a command.
const HIDDEN = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g;

function reveal(text: string): string {
  return text.replace(HIDDEN, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

// Every field of a tool's input as text, with nothing cut off.
export function inputFields(input: Record<string, unknown>): Array<[string, string]> {
  return Object.entries(input).map(([key, value]) => [
    reveal(key),
    reveal(typeof value === 'string' ? value : JSON.stringify(value, null, 2)),
  ]);
}
