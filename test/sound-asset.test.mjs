import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { resolveTaskEndSound } from '../index.js';

test('the task-end sound resolves inside this plugin, independent of other plugins', async () => {
  const resolved = resolveTaskEndSound();
  const expected = fileURLToPath(new URL('../assets/cost-default.wav', import.meta.url));

  assert.equal(resolved, expected);
  assert.equal(existsSync(resolved), true);
  assert.doesNotMatch(resolved, /dsh-whale-widget/);

  const wav = await readFile(resolved);
  assert.equal(wav.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(wav.subarray(8, 12).toString('ascii'), 'WAVE');
  assert.ok(wav.length > 44);
});
