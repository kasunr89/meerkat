import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';

// What we need to ask macOS about running programs. Tests pass in their own.
export interface Processes {
  list(): Promise<Map<number, string>>;
  folderOf(pid: number): Promise<string | undefined>;
}

// The process name may be a bare "claude" or a full path to it.
export function isClaude(command: string | undefined): boolean {
  return command !== undefined && path.basename(command) === 'claude';
}

// Each line is a process ID, spaces, then the command, which may contain spaces.
export function parsePs(output: string): Map<number, string> {
  const commands = new Map<number, string>();
  for (const line of output.split('\n')) {
    const match = line.match(/^\s*(\d+) (.+)$/);
    if (match) {
      commands.set(Number(match[1]), match[2]);
    }
  }
  return commands;
}

// With -Fn, lsof puts the folder on the line that starts with "n".
export function parseLsof(output: string): string | undefined {
  return output.split('\n').find((line) => line.startsWith('n'))?.slice(1);
}

async function run(program: string, args: string[]): Promise<string> {
  // Apps opened from Finder have no locale, which garbles non-English folder names.
  const env = { ...process.env, LC_ALL: 'en_US.UTF-8' };
  const { stdout } = await promisify(execFile)(program, args, { env, timeout: 5000 });
  return stdout;
}

export const macProcesses: Processes = {
  list: async () => parsePs(await run('/bin/ps', ['-axo', 'pid=,comm='])),
  // lsof fails if the process has just ended.
  folderOf: (pid) =>
    run('/usr/sbin/lsof', ['-a', '-p', String(pid), '-d', 'cwd', '-Fn']).then(parseLsof, () => undefined),
};
