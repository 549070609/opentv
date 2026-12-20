import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { stageResolver } from '../desktop/scripts/stage-resolver.mjs';

async function run(version: string) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'opentv-stage-resolver-'));
  await writeFile(path.join(root, 'package.json'), JSON.stringify({ version }));
  try {
    const file = async (_cache: string, _url: string, asset: { name?: string }) => Buffer.from(asset.name ?? 'fixture');
    await stageResolver('linux', 'x64', root, { file });
    return readFile(path.join(root, '.stage', 'resolver', 'NOTICE.txt'), 'utf8');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

test('stages NOTICE source URL from the supplied desktop package version', async () => {
  const notice = await run('9.9.9');
  assert.match(notice, /https:\/\/releases\.open-design\.ai\/opentv\/desktop\/stable\/9\.9\.9\/resolver-sources\.tar/);
});

test('development package links to the fixed resolver source script commit', async () => {
  const notice = await run('0.1.3');
  assert.match(notice, /https:\/\/github\.com\/nexu-io\/opentv\/blob\/[0-9a-f]{40}\/scripts\/release\/resolver-sources\.py/);
  assert.doesNotMatch(notice, /stable\/0\.1\.3/);
});
