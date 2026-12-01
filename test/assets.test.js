import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ASSETS, inlineAssets } from '../build.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const NAMES = ['floor_smooth.webp', 'wall.webp', 'aluminum.webp', 'hand_push.webp'];   // Codex images (sources in assets/source/)

test('assets-present: the four images are in assets/ and each is under 25 KB', () => {
  assert.deepEqual([...ASSETS].sort(), [...NAMES].sort());
  for (const n of NAMES) {
    const p = join(root, 'assets', n);
    assert.ok(existsSync(p), `missing assets/${n}`);
    assert.ok(statSync(p).size < 25_000, `assets/${n} is ${statSync(p).size} bytes`);
  }
});

test('assets-referenced: scene.js uses every image, and every image it names exists', () => {
  const scene = readFileSync(join(root, 'src', 'scene.js'), 'utf8');
  const used = [...scene.matchAll(/\{\{asset:([\w.-]+)\}\}/g)].map(m => m[1]);
  assert.deepEqual([...new Set(used)].sort(), [...NAMES].sort());
});

test('build-inlines-assets: {{asset:…}} becomes a webp data URI; an unknown name fails', () => {
  const out = inlineAssets('a {{asset:wall.webp}} b');
  assert.match(out, /^a data:image\/webp;base64,[A-Za-z0-9+/=]+ b$/);
  assert.throws(() => inlineAssets('{{asset:nope.webp}}'), /unknown asset/);
});

test('built page carries the three images and no placeholder (a fresh build, not the committed dist/)', async () => {
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { main, PAGES } = await import('../build.js');
  const out = mkdtempSync(join(tmpdir(), 'friction-assets-'));
  try {
    const log = console.log; console.log = () => {};
    try { main(out); } finally { console.log = log; }
    const html = readFileSync(join(out, PAGES[0].out), 'utf8');
    assert.equal(html.includes('{{asset:'), false);
    assert.ok(html.split('data:image/webp;base64,').length - 1 >= 3);
  } finally { rmSync(out, { recursive: true, force: true }); }
});
