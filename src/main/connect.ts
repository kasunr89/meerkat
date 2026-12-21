import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, rm } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const PLUGIN = 'meerkat@meerkat';

type Claude = (args: string[]) => Promise<string>;

// Apps opened from Finder have a short PATH, so common install places are tried too.
export function findClaude(home: string, searchPath: string, exists: (file: string) => boolean = existsSync): string | undefined {
	const folders = [
		...searchPath.split(':').filter(Boolean),
		path.join(home, '.local', 'bin'),
		path.join(home, '.claude', 'local'),
		'/opt/homebrew/bin',
		'/usr/local/bin',
	];

	return folders.map((folder) => path.join(folder, 'claude')).find((file) => exists(file));
}

export async function runProgram(program: string, args: string[]): Promise<string> {
	const { stdout } = await promisify(execFile)(program, args, { timeout: 60_000 });

	return stdout;
}

export function createConnector(source: string, target: string, claude: Claude) {
	const ignore = () => {};

	return {
		connect: async () => {
			// Claude Code keeps using this copy, so it must not live inside the app.
			await rm(target, { recursive: true, force: true });
			await cp(source, target, { recursive: true });
			await claude(['plugin', 'uninstall', PLUGIN]).catch(ignore);
			await claude(['plugin', 'marketplace', 'remove', 'meerkat']).catch(ignore);
			await claude(['plugin', 'marketplace', 'add', target]);
			await claude(['plugin', 'install', PLUGIN]);
		},
		disconnect: async () => {
			await claude(['plugin', 'uninstall', PLUGIN]);
			await claude(['plugin', 'marketplace', 'remove', 'meerkat']);
		},
		isConnected: async () => {
			const plugins: Array<{ id: string; enabled: boolean }> = JSON.parse(await claude(['plugin', 'list', '--json']));

			return plugins.some((plugin) => plugin.id === PLUGIN && plugin.enabled);
		},
	};
}
