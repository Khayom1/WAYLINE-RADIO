import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readHiddenInput } from '../scripts/secret-prompt.mjs';

class FakeInput extends EventEmitter {
  constructor(isTTY = true) { super(); this.isTTY = isTTY; this.isRaw = false; }
  setRawMode(value) { this.isRaw = value; }
  resume() {}
  pause() {}
}
class FakeOutput { constructor() { this.value = ''; } write(value) { this.value += value; } }

test('hidden password prompt masks input and restores terminal mode', async () => {
  const input = new FakeInput();
  const output = new FakeOutput();
  const result = readHiddenInput(input, output, 'Password: ');
  input.emit('data', Buffer.from('s3cret'));
  input.emit('data', Buffer.from('\\x7f!\\r'));
  assert.equal(await result, 's3cre!');
  assert.equal(output.value, 'Password: ******\\b \\b*\\n');
  assert.equal(input.isRaw, false);
});

test('hidden password prompt rejects non-interactive input', async () => {
  await assert.rejects(readHiddenInput(new FakeInput(false), new FakeOutput()), /interactive terminal/);
});

test('hidden password prompt handles cancellation without returning a partial secret', async () => {
  const input = new FakeInput();
  const result = readHiddenInput(input, new FakeOutput());
  input.emit('data', Buffer.from('partial\\u0003'));
  await assert.rejects(result, /cancelled/);
  assert.equal(input.isRaw, false);
});
