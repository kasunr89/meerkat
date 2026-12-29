import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test, { type TestContext } from 'node:test';
import { createConnector, findClaude, pluginSource } from './connect';

async function setUp(t: TestContext, reply: (args: string[]) => string | Error = () => '') {
	const dir = await mkdtemp(path.join(tmpdir(), 'mk-'));

	t.after(() => rm(dir, { recursive: true, force: true }));
	const source = path.join(dir, 'source');

	await mkdir(path.join(source, 'hooks'), { recursive: true });
	await writeFile(path.join(source, 'hooks', 'hook.sh'), 'new');
	const target = path.join(dir, 'app', 'plugin');
	const calls: string[] = [];
	const connector = createConnector(source, target, async (args) => {
		calls.push(args.join(' '));
		const result = reply(args);

		if (result instanceof Error) {
			throw result;
		}

		return result;
	});

	return { connector, target, calls };
}

test('connect copies the plugin, then adds the marketplace and installs', async (t) => {
	const { connector, target, calls } = await setUp(t);

	await connector.connect();

	assert.equal(await readFile(path.join(target, 'hooks', 'hook.sh'), 'utf8'), 'new');
	assert.deepEqual(calls, [
		'plugin uninstall meerkat@meerkat',
		'plugin marketplace remove meerkat',
		`plugin marketplace add ${target}`,
		'plugin install meerkat@meerkat',
	]);
});

test('connect works when there is nothing to remove first, and fails if the install does', async (t) => {
	const fresh = await setUp(t, (args) => (args.includes('uninstall') || args.includes('remove') ? new Error('no') : ''));

	await fresh.connector.connect();

	const broken = await setUp(t, (args) => (args.includes('install') ? new Error('bad plugin') : ''));

	await assert.rejects(broken.connector.connect(), /bad plugin/);
});

test('disconnect uninstalls and removes the marketplace', async (t) => {
	const { connector, calls } = await setUp(t);

	await connector.disconnect();

	assert.deepEqual(calls, ['plugin uninstall meerkat@meerkat', 'plugin marketplace remove meerkat']);
});

test('is connected only when the plugin is installed and enabled', async (t) => {
	for (const [list, expected] of [
		[[{ id: 'meerkat@meerkat', enabled: true }], true],
		[[{ id: 'meerkat@meerkat', enabled: false }], false],
		[[{ id: 'other@meerkat', enabled: true }], false],
		[[], false],
	] as const) {
		const { connector } = await setUp(t, () => JSON.stringify(list));

		assert.equal(await connector.isConnected(), expected);
	}
});

test('finds claude in a common place', () => {
	const exists = (file: string) => file === '/opt/homebrew/bin/claude';

	assert.equal(findClaude('/Users/x', '/usr/bin:/bin', exists), '/opt/homebrew/bin/claude');
	assert.equal(findClaude('/Users/x', '/somewhere:/bin', (f) => f === '/somewhere/claude'), '/somewhere/claude');
	assert.equal(findClaude('/Users/x', '/bin', () => false), undefined);
});

test('reads the plugin from the resources folder once packaged, and from the project in development', () => {
	assert.equal(pluginSource(true, '/Applications/Meerkat.app/Contents/Resources', '/x/app.asar'), '/Applications/Meerkat.app/Contents/Resources/plugin');
	assert.equal(pluginSource(false, '/electron/Resources', '/code/meerkat'), '/code/meerkat/plugin');
});
