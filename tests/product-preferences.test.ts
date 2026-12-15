import assert from 'node:assert/strict';
import { test } from 'node:test';
import manifest from '../packages/opentv/open-design.json' with { type: 'json' };
import { localPreferences } from '../web/src/store/preferences.ts';

test('standalone migrates each legacy preference once using the product schema', () => {
  const values = new Map<string, string>();
  const preferences = localPreferences({
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value); },
    removeItem: (key) => { values.delete(key); },
  });
  const { schemaVersion, legacyKeys } = manifest.od.storage;
  assert.deepEqual(legacyKeys.map(({ key }) => key), [
    'theme', 'locale', 'userPresets', 'canvasInputMode', 'canvasScrollbarMode',
  ]);
  for (const { key, legacy } of legacyKeys) {
    const destination = `od.${manifest.name}.v${schemaVersion}.${key}`;
    values.set(legacy, 'old');
    assert.equal(preferences.get(key), 'old');
    assert.equal(values.get(destination), 'old');
    assert.ok(!values.has(legacy));
    preferences.set(key, 'new');
    values.set(legacy, 'stale');
    assert.equal(preferences.get(key), 'new');
    assert.equal(values.get(destination), 'new');
  }
});

test('standalone can still read the original value if migration cannot write', () => {
  const preferences = localPreferences({
    getItem: (key) => key === 'opentv.theme' ? 'light' : null,
    setItem() { throw new Error('quota exceeded'); },
    removeItem() { assert.fail('must not discard a preference before writing it'); },
  });
  assert.equal(preferences.get('theme'), 'light');
});
