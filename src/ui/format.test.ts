import assert from 'node:assert/strict';
import test from 'node:test';
import { age, projectName, inputFields } from './format';

test('names a project after its folder', () => {
  assert.equal(projectName('/code/my-app'), 'my-app');
  assert.equal(projectName('/code/my-app/'), 'my-app');
  assert.equal(projectName('/'), '/');
  assert.equal(projectName(undefined), 'Unknown folder');
});

test('shows an age in the largest whole unit', () => {
  const now = 1_000_000_000;
  const ago = (seconds: number) => age(now - seconds * 1000, now);

  assert.deepEqual([0, 59, 60, 3599, 3600, 86399, 86400].map(ago), ['0s', '59s', '1m', '59m', '1h', '23h', '1d']);
});

test('shows no age without a time, and never a negative one', () => {
  assert.equal(age(undefined, 5000), '');
  assert.equal(age(9000, 5000), '0s');
});

test('shows every field of a tool input in full', () => {
  assert.deepEqual(inputFields({ command: 'a\nb', timeout: 5, list: ['x'] }), [
    ['command', 'a\nb'],
    ['timeout', '5'],
    ['list', '[\n  "x"\n]'],
  ]);
});

test('makes characters that could hide part of a command visible', () => {
  assert.deepEqual(inputFields({ command: 'ls\r\u202Egnp\u200B' }), [['command', 'ls\\u000d\\u202egnp\\u200b']]);
});
