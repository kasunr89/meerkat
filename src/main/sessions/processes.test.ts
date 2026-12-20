import assert from 'node:assert/strict';
import test from 'node:test';
import { parseLsof, parsePs } from './processes';

test('reads process IDs and commands from ps output', () => {
  const output = '    1 /sbin/launchd\n  123 claude\n  456 /a folder/native-binary/claude\n';

  assert.deepEqual([...parsePs(output)], [
    [1, '/sbin/launchd'],
    [123, 'claude'],
    [456, '/a folder/native-binary/claude'],
  ]);
});

test('reads the folder from lsof output', () => {
  assert.equal(parseLsof('p123\nfcwd\nn/code/my app\n'), '/code/my app');
  assert.equal(parseLsof(''), undefined);
});
