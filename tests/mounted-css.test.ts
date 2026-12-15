import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import postcss from 'postcss';
import config from '../packages/opentv/postcss.config.mjs';

const scope = '[data-od-product="opentv"]';
function transform(css: string) {
  return postcss(config.plugins).process(css, { from: undefined }).css;
}

test('product CSS maps root styles and scopes every selector in grouped rules', () => {
  const css = transform(`
    :root { --otv-test: red }
    html, body, #root { height: 100% }
    @media (min-width: 500px) { :is(.a, .b), *::-webkit-scrollbar { color: red } }
  `);
  assert.ok(css.includes(scope + ' { --otv-test'));
  assert.ok(css.includes(scope + ' { height'));
  assert.ok(css.includes(scope + ' :is(.a, .b), ' + scope + ' *::-webkit-scrollbar'));
  assert.throws(() => transform(':root + .host {}'), /siblings/);
  assert.throws(() => transform('.a { & .b {} }'), /Flatten/);
  assert.throws(() => transform('@page { margin: 0 }'), /Unsupported/);
});

test('product CSS drops font registrations, keyframes and animation references', () => {
  const css = transform(`
    @font-face { font-family: Sample; src: url(sample.woff2) }
    @property --test { syntax: "*"; inherits: false }
    @-webkit-keyframes spin { to { transform: rotate(360deg) } }
    .otv-spin { -webkit-animation: spin 1s; animation-name: spin }
  `);
  assert.doesNotMatch(css, /@|animation|woff2/);
  assert.ok(css.includes('var(--otv-accent-text)'));
});

test('actual product styles and React Flow stay inside the mount', () => {
  const files = [
    '../web/src/styles/tokens.css',
    '../web/src/styles/global.css',
    '../web/src/components/canvas/workspace-panels.css',
    '../web/src/components/settings/settings-center.css',
    '@xyflow/react/dist/style.css',
  ];
  for (const file of files) {
    const css = transform(readFileSync(createRequire(import.meta.url).resolve(file), 'utf8'));
    assert.doesNotMatch(css, /@(?:font-face|property|(?:-webkit-)?keyframes)|\banimation\s*:/);
    const root = postcss.parse(css);
    root.walkRules(rule => {
      for (const selector of rule.selectors) assert.ok(selector.startsWith(scope), selector);
    });
    root.walkAtRules('layer', layer => { assert.equal(layer.params, ''); });
  }
});
