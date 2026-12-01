import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// Agent files, questions and secrets must never reach a public repo, and dist/ must stay tracked (GitHub Pages serves it).
// The .gitignore is pinned as text, like the template and the stylesheet. Specs, plans and mockups (docs/) ARE committed
// to this local repo (Todd: never leave work uncommitted) and kept off GitHub by the publish step, which exports
// `git archive main | tar --exclude=docs` (kit publishing.md); the second test pins that note in the .gitignore.
const lines = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '.gitignore'), 'utf8')
  .split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));

test('.gitignore keeps secrets, agent files and questions out of the repo', () => {
  for (const must of ['.env', '*.pem', '*.key', '*secret*', '*token*', '*password*', 'node_modules/', '.superpowers/', '.claude/', 'questions.md']) {
    assert.ok(lines.includes(must), `.gitignore lacks "${must}"`);
  }
});

test('.gitignore says docs/ is committed here but excluded at publish', () => {
  const text = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '.gitignore'), 'utf8');
  assert.match(text, /excluded at publish \(git archive \| tar --exclude=docs\)/);
});

test('.gitignore does not hide dist/ (the built page is committed for GitHub Pages) unless you decide so on purpose', () => {
  assert.ok(!lines.includes('dist/') && !lines.includes('dist'), 'dist/ is ignored: remove this test if you do not serve the repo as it is');
});
