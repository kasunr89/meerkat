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
