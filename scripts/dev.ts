import { spawn } from 'node:child_process';
import path from 'node:path';

const electronPath = require('electron') as unknown as string;
const appDir = path.join(__dirname, '..', '..', '..');

async function main() {
	const { createServer } = await import('vite');
	const server = await createServer();

	await server.listen();

	const electron = spawn(electronPath, [appDir], {
		stdio: 'inherit',
		env: { ...process.env, VITE_DEV_SERVER_URL: server.resolvedUrls!.local[0] },
	});

	electron.on('exit', async (code) => {
		await server.close();
		process.exit(code ?? 0);
	});

	for (const signal of ['SIGINT', 'SIGTERM'] as const) {
		process.on(signal, () => electron.kill(signal));
	}
}

main();
