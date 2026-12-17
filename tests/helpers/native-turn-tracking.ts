import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { TestContext } from 'node:test';
import path from 'node:path';
import { createServer } from '../../server/index.ts';
import type { TextGenerationRequest } from '../../server/providers/store.ts';
import { startMockCollector } from './tracking-collector.ts';

export async function nativeTurnFixture(t: TestContext, dir: string) {
  const collector = await startMockCollector();
  const handle = await createServer({
    projectsDir: path.join(dir, 'projects'), configPath: path.join(dir, 'config.json'),
    templatesPath: path.join(dir, 'templates.json'), enableWatcher: false,
    tracking: { spmA: 99, endpoint: collector.url, environment: 'test', forceAllowInTests: true },
  });
  t.after(async () => {
    await handle.close();
    await collector.close();
  });
  const { agentRuntime, providers, tracker, store } = handle;
  const { url } = await handle.listen(0, '127.0.0.1');
  const { project } = await store.createProject({ name: 'Billing', kind: 'short-drama', aspectRatio: '9:16' });
  const baseUrl = 'https://provider.invalid/v1';
  const apiKey = randomUUID();
  t.mock.method(providers, 'listModels', async () => []);
  t.mock.method(providers, 'listProviders', async () => [
    { id: 'opendesign-account', kind: 'opendesign-account', enabled: true },
    { id: 'private-provider', kind: 'openai-compatible', enabled: true, baseUrl },
  ]);
  t.mock.method(providers, 'getAgentSessionIdentity', async () => ({ owner: 'test-owner' }));
  t.mock.method(providers, 'getAgentLinkProfile', async () => ({ linkBaseUrl: baseUrl, runtimeKey: apiKey }));
  t.mock.method(providers, 'getAgentProviderApiKey', async () => apiKey);
  let providerId = 'opendesign-account';
  t.mock.method(providers, 'generateText', async (request: TextGenerationRequest) => {
    await request.authorizeText!({ providerId, baseUrl, apiKey });
    return { content: 'ok', modelId: 'bare-model' };
  });
  return async (id: string) => {
    providerId = id;
    const session = await agentRuntime.createSession(project.id, { modelId: 'bare-model', mode: 'plan' });
    assert.equal(session.textTarget, undefined);
    const response = await fetch(`${url}/api/projects/${project.id}/agent/sessions/${session.id}/messages?wait=1`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: 'hello' }),
    });
    assert.equal(response.status, 200);
    assert.equal((await agentRuntime.getSession(project.id, session.id))?.textTarget?.providerId, id);
    await tracker.flush();
    const turns = collector.events.filter(e => e.event === 'turn_finished' && e.properties?.chat_id === session.id);
    assert.doesNotMatch(JSON.stringify(collector.events), /private-provider|provider\.invalid/);
    return turns;
  };
}
