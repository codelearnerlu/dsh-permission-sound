import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const root = new URL('../', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('package.json', root), 'utf8'));
const patch = await readFile(new URL('cordis.patch.yml', root), 'utf8');

test('package has a public identity and valid DSH Host bundle metadata', () => {
  assert.equal(manifest.name, 'dsh-permission-sound');
  assert.equal(manifest.private, undefined);
  assert.equal(manifest.license, 'MIT');
  assert.equal(manifest.type, 'module');
  assert.equal(manifest.engines.dsh, '>=0.2.1-rc.2 <0.5.0-0');
  assert.equal(manifest.repository.url, 'git+https://github.com/codelearnerlu/dsh-permission-sound.git');
  assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml');
  assert.equal(manifest.dsh.client, undefined, 'this release is Host-only');
  assert.deepEqual([...manifest.files].sort(), ['CHANGELOG.md', 'LICENSE', 'README.md', 'cordis.patch.yml', 'icon.svg', 'index.js', 'locale/*.json'].sort());
});

test('bundle patch and localized display metadata are present', async () => {
  assert.match(patch, /^- insert:/m);
  assert.match(patch, /id: permission-sound/);
  assert.match(patch, /name: dsh-permission-sound/);
  for (const locale of ['en', 'zh']) {
    const value = JSON.parse(await readFile(new URL(`locale/${locale}.json`, root), 'utf8'));
    assert.equal(typeof value.meta.title, 'string');
    assert.ok(value.meta.title.length > 0);
    assert.ok(value.meta.description.length > 20);
  }
  const zh = JSON.parse(await readFile(new URL('locale/zh.json', root), 'utf8'));
  assert.equal(zh.meta.title, '反馈提示音');
});
