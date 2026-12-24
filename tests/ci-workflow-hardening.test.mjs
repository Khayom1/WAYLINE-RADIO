import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const workflow = await readFile(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
const packageJson = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));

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

test('checkout steps do not persist the read-only GitHub token in the workspace', () => {
  const checkoutBlocks = workflow.split(/(?=^\s*- uses:)/m)
    .filter(block => /^\s*- uses: actions\/checkout@/m.test(block));
  assert.equal(checkoutBlocks.length, 2, 'both jobs must use the pinned checkout action');
  for (const block of checkoutBlocks) {
    assert.match(block, /with:\s*\n\s+persist-credentials:\s*false/,
      'checkout must not leave the GitHub token in local git configuration');
  }
});


test('syntax validation covers every API and browser entry module', () => {
  for (const path of [
    'apps/api/src/slug.js',
    'apps/api/src/live-mount-cache.js',
    'apps/web/js/api.js',
    'apps/web/js/app.js',
    'apps/web/js/config.js'
  ]) {
    assert.ok(packageJson.scripts.check.includes('node --check ' + path), path + ' must be syntax-checked in CI');
  }
});

test('documentation and policy changes trigger validation on both push and pull request', () => {
  for (const path of ['docs/**', 'README.md', 'CONTRIBUTING.md', 'SECURITY.md', 'REQUIREMENTS.md', 'LICENSE', '.github/dependabot.yml', 'docker-compose.ci.yml']) {
    assert.equal(workflow.split('"' + path + '"').length - 1, 2, path + ' must be covered by push and pull_request filters');
  }
});

test('CI audits production dependencies and Dependabot monitors npm and GitHub Actions', async () => {
  const dependabot = await readFile(new URL('../.github/dependabot.yml', import.meta.url), 'utf8');
  assert.match(workflow, /name: Audit production dependencies\s+run: npm audit --omit=dev --audit-level=high/);
  assert.match(dependabot, /package-ecosystem: npm/);
  assert.match(dependabot, /package-ecosystem: github-actions/);
  assert.equal((dependabot.match(/interval: weekly/g) || []).length, 2);
});
