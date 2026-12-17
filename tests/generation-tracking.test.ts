import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { currentGeneration, GenerationTrace } from '../server/generation-tracking.ts';
import { createWorkflowProviderAdapter, ProviderService } from '../server/providers/store.ts';
import { OpenTvTracker } from '../server/tracking.ts';

function fixture(t: TestContext, nodeType: string) {
  const tracker = new OpenTvTracker({ spmA: null });
  const capture = t.mock.method(tracker, 'capture');
  const trace = new GenerationTrace(tracker, { nodeType });
  return { trace, result: () => capture.mock.calls.find(c => c.arguments[0] === 'generation_finished')!.arguments[1]! };
}

test('direct Sculta rendering is timed as generation', async t => {
  const { trace, result } = fixture(t, 'stage3d');
  await delay(15);
  trace.finish({ model: 'sculta-3d', modelProvider: 'sculta', outcome: 'success', estimatedCostUsd: 0 });
  assert.ok(Number(result().t4_ms) > 0);
  assert.equal(result().estimated_cost_usd, 0);
});

for (const explicit of [true, false]) {
  test('platform text inference records direct time and distinguishes zero from unpriced, explicit=' + explicit, async t => {
    const { trace, result } = fixture(t, 'text');
    const service = new ProviderService();
    const modelId = 'opendesign:test-text';
    const providerId = 'opendesign-account';
    t.mock.method(service, 'generateText', async () => {
      currentGeneration()?.resolved(modelId, providerId);
      await delay(15);
      return { modelId, providerId, content: 'test', estimatedCostUsd: 0, usage: explicit ? { costUsd: 0 } : {} };
    });
    const output = await trace.run(() => createWorkflowProviderAdapter(service).generateText({ prompt: 'test' }));
    trace.finish({ outcome: 'success', estimatedCostUsd: output.costUsd });
    assert.equal(result().estimated_cost_usd, explicit ? 0 : 'unknown');
    assert.ok(Number(result().t4_ms) > 0);
    assert.equal(result().billing_route, 'platform');
  });
}

test('compatible text failures report only the response status', async t => {
  const { generateCompatibleText } = await import('../server/providers/compatible.ts');
  const { trace, result } = fixture(t, 'text');
  t.mock.method(globalThis, 'fetch', async () => new Response('PRIVATE_ERROR', { status: 503 }));
  await assert.rejects(trace.run(() => generateCompatibleText({
    model: 'test-model', messages: [], baseUrl: 'https://example.invalid',
  })), /503/);
  trace.finish({ outcome: 'failure' });
  assert.equal(result().http_status, 503);
  assert.doesNotMatch(JSON.stringify(result()), /PRIVATE_ERROR/);
});
