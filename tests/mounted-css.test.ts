import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { gzipSync } from 'node:zlib';
import postcss from 'postcss';
import parser from 'postcss-selector-parser';
import config from '../packages/opentv/postcss.config.mjs';

const scope = '[data-od-product="opentv"]';
function transform(css: string, from?: string) {
  return postcss(config.plugins).process(css, { from }).css;
}

test('product CSS handles document roots and rejects ambiguous root semantics', () => {
  const css = transform(`
    /* theme */ :ROOT { --otv-test: red }
    HTML, /* legacy */ BODY, #root { height: 100% }
    @media (min-width: 500px) { :is(.a, .b), *::-webkit-scrollbar { color: red } }
  `);
  assert.ok(css.includes(scope + ' { --otv-test'));
  assert.ok(css.includes(scope + ' { height'));
  assert.ok(css.includes(scope + ' :is(.a, .b)'));
  assert.doesNotMatch(css, /scrollbar/);
  assert.equal(transform('*, ::before, ::backdrop, button { margin: 0 }'), '');
  assert.throws(() => transform('.foo { --od-brand: red }'), /read-only/);
  assert.throws(() => transform(':root + .host {}'), /siblings/);
  assert.ok(transform(':root[data-theme="dark"] {}').includes(scope + ' > [data-theme="dark"]'));
  for (const selector of ['html body', ':is(html, body)', ':where(:root)', 'html[data-mode="dark"] .x']) {
    assert.throws(() => transform(selector + ' {}'), /document root/);
  }
  assert.throws(() => transform('.a { & .b {} }'), /Flatten/);
  assert.throws(() => transform('@page { margin: 0 }'), /Unsupported/);
});

test('product CSS drops preflight, registrations and animation declarations without changing icon color', () => {
  const css = transform(`
    @layer base { button { color: red } }
    @layer properties { @supports (display: flex) { *, ::before { --tw-x: 0 } } }
    @font-face { font-family: Sample; src: url(sample.woff2) }
    @property --test { syntax: "*"; inherits: false }
    @-webkit-keyframes spin { to { transform: rotate(360deg) } }
    .otv-spin { --animate-spin: spin; -webkit-animation: spin 1s; animation-name: spin }
  `);
  assert.doesNotMatch(css, /@|animat|woff2|color|button/);
});

test('actual product, design system, stage and React Flow styles stay inside the mount', () => {
  const files = [
    '../web/src/styles/tokens.css',
    '../web/src/styles/global.css',
    '../web/src/components/canvas/workspace-panels.css',
    '../web/src/components/canvas/nodes/Stage3DNode.css',
    '../web/src/components/settings/settings-center.css',
    '@xyflow/react/dist/style.css',
  ];
  for (const file of files) {
    const from = createRequire(import.meta.url).resolve(file);
    const css = transform(readFileSync(from, 'utf8'), from);
    if (file.endsWith('/tokens.css')) {
      assert.ok(css.includes('data-odui-component'));
      assert.ok(css.includes(scope + ' .inline-flex'));
      assert.ok(css.includes('--otv-compact-gap'));
      assert.doesNotMatch(css, /@(?:import|view-transition)|@layer\s+(?:properties|od)/);
      assert.ok(css.includes('var(--od-card, var(--od-panel))'));
    }
    assert.doesNotMatch(css, /@(?:font-face|property|(?:-webkit-)?keyframes)/i);
    const root = postcss.parse(css);
    root.walkDecls(decl => {
      assert.doesNotMatch(decl.prop, /^(?:--od-|--motion-|--animate-|(?:-webkit-)?animation(?:-|$))/i);
    });
    root.walkRules(rule => {
      for (const selector of rule.selectors) assert.ok(selector.startsWith(scope), selector);
      parser().astSync(rule.selector).walk(node => {
        if (node.type === 'tag') assert.doesNotMatch(node.value, /^(html|body)$/i);
        if (node.type === 'pseudo') assert.doesNotMatch(node.value, /^:(root|host)$/i);
      });
    });
    root.walkAtRules('layer', layer => { assert.equal(layer.params, ''); });
  }
});

test('first load counts shared imports and CSS once at gzip level 9, excluding lazy files', t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'opentv-size-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const manifest = {
    app: { file: 'App.js', isEntry: true, imports: ['state', 'state'], dynamicImports: ['settings', 'menu'] },
    state: { file: 'state.js', css: ['ui.css'] },
    'style.css': { file: 'ui.css' },
    settings: { file: 'settings.js', name: 'SettingsCenter' },
    menu: { file: 'switcher.js', name: 'ProjectSwitcher' },
  };
  let gzip = 0;
  for (const { file } of Object.values(manifest)) {
    const contents = Array.from({ length: 1200 }, (_, i) => file + (i % 117)).join(' ');
    writeFileSync(path.join(dir, file), contents);
    if (['App.js', 'state.js', 'ui.css'].includes(file)) gzip += gzipSync(contents, { level: 9 }).length;
  }
  const run = () => {
    const file = path.join(dir, 'manifest.map');
    writeFileSync(file, JSON.stringify(manifest));
    return execFileSync(process.execPath, ['scripts/product-size.mjs', dir, file], {
      encoding: 'utf8', stdio: 'pipe',
    });
  };
  assert.ok(run().includes(`/ ${gzip} gzip bytes (3 files)`));
  manifest.app.imports.push('settings');
  assert.throws(run, /Expected lazy SettingsCenter/);
  manifest.app.imports.push('missing');
  assert.throws(run, /Unknown Vite manifest key: missing/);
});
