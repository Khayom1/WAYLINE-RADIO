import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const workflow = await readFile(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');

test('third-party GitHub Actions are pinned to immutable commit SHAs', () => {
  const references = [...workflow.matchAll(/^\s*-\s*uses:\s*([^\s#]+)/gm)].map((match) => match[1]);
  assert.ok(references.length >= 2, 'the workflow should declare its required actions');
  for (const reference of references) {
    assert.match(reference, /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+@[a-f0-9]{40}$/, reference);
  }
});

test('CI cancels superseded branch runs and bounds both validation jobs', () => {
  assert.match(workflow, /cancel-in-progress:\s*true/);
  assert.match(workflow, /node-validation:\s*\n\s+runs-on: ubuntu-latest\s*\n\s+timeout-minutes: 15/);
  assert.match(workflow, /docker-validation:\s*\n\s+runs-on: ubuntu-latest\s*\n\s+timeout-minutes: 20/);
});
