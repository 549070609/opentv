import { receiveVisionSession, visionSession } from '../server/voice-services.ts';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { test } from 'node:test';
import { voiceCompanionRoutes } from '../server/voice-companion.ts';

test('voice never probes implicit transcription, inference or EOU ports, even for audio and screen input', async t => {
  const calls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    calls.push(url);
    return Response.json({});
  });
  const routes = voiceCompanionRoutes();
  const status = await (await routes.request('/status')).json() as { streamingAsrWsUrl?: string };
  await routes.request('/local-models');
  await routes.request('/transcribe', { method: 'POST', body: new Uint8Array(256) });
  assert.ok(!calls.some(url => /:808[0-6]\b/.test(url)));
  assert.ok(!status.streamingAsrWsUrl);
});

test('the Python vision listener binds port zero and authenticates before processing a request', {
  skip: process.platform === 'win32',
}, async t => {
  // Exercise the real HTTP handler without Apple hardware, model weights or downloads.
  const script = `
import runpy, sys, types
for name in ['mlx_vlm', 'mlx_vlm.prompt_utils', 'mlx_vlm.utils']:
    sys.modules[name] = types.SimpleNamespace(generate=None, load=lambda _: (1, 1), stream_generate=None,
        apply_chat_template=None, load_config=lambda _: {})
sys.argv = ['server/scripts/mlx_vlm_server.py', '--model', '.']
runpy.run_path(sys.argv[0], run_name='__main__')
`;
  const proc = spawn('python3', ['-c', script], { stdio: ['ignore', 'ignore', 'pipe', 'pipe'], timeout: 15000 });
  t.after(() => { proc.kill(); });
  const channel = proc.stdio[3]!;
  receiveVisionSession(proc);
  await Promise.race([once(channel, 'end'), once(proc, 'exit')]);
  const session = visionSession(proc);
  assert.ok(session, 'missing private readiness message');
  const { origin, headers } = session;
  assert.ok(new URL(origin).port && new URL(origin).port !== '8086');
  assert.equal((await fetch(origin + '/v1/models')).status, 401);
  assert.equal((await fetch(origin + '/v1/chat/completions', { method: 'POST', headers: { Authorization: 'Bearer invalid' } })).status, 401);
  assert.equal((await fetch(origin + '/v1/models', { headers })).status, 200);
});

test('streaming speech is offered only for WebSocket origins allowed by Studio CSP', async () => {
  const { voiceServices } = await import('../server/voice-services.ts');
  const service = (url: string) => voiceServices({ OPENTV_VOICE_STREAMING_ASR_URL: url }).streaming;
  for (const url of ['http://localhost:9080/asr', 'http://127.0.0.1:8082']) assert.equal(service(url), url);
  for (const url of ['https://example.org/asr', 'http://[::1]:8082', 'http://example.org']) assert.equal(service(url), undefined);
});

test('explicit transcription servers can omit GET / while still accepting audio', async () => {
  const script = `
    import { voiceCompanionRoutes } from './server/voice-companion.ts';
    globalThis.fetch = async (url, init) => init?.method === 'POST'
      ? Response.json({ text: 'hello' }) : new Response(null, { status: 404 });
    const routes = voiceCompanionRoutes();
    const status = await (await routes.request('/status')).json();
    const result = await (await routes.request('/transcribe', { method: 'POST', body: new Uint8Array(256) })).json();
    if (!status.whisperReady || result.text !== 'hello') process.exitCode = 1;
    globalThis.fetch = async (url, init) => new Response(null, {
      status: new URL(url).pathname === '/v1/audio/transcriptions' && init?.method === 'HEAD' ? 405 : 401,
      headers: { Allow: 'OPTIONS, POST' },
    });
    if (!(await (await routes.request('/status?speech=1')).json()).whisperReady) process.exitCode = 1;
    for (const code of [404, 405, 501]) {
      globalThis.fetch = async (url, init) => new Response(null, { status: init?.method === 'HEAD' ? code : 404 });
      if ((await (await routes.request('/status?speech=1')).json()).whisperReady) process.exitCode = 1;
    }
  `;
  for (const origin of ['http://localhost:9012', 'https://speech.example.org']) {
    const child = spawn(process.execPath, ['--experimental-strip-types', '--input-type=module', '-e', script], {
      env: { OPENTV_VOICE_WHISPER_URL: origin + '/v1/audio/transcriptions' }, stdio: 'inherit',
    });
    assert.deepEqual(await once(child, 'exit'), [0, null], origin);
  }
});

test('speech readiness does not wait on the vision inventory', async () => {
  const routes = voiceCompanionRoutes();
  const status = await (await routes.request('/status?speech=1')).json();
  assert.deepEqual(Object.keys(status).sort(), ['sensevoiceReady', 'streamingAsrReady', 'whisperReady']);
});

test('explicit POST and streaming targets retain trailing slashes, while service bases accept suffixes', async () => {
  const { voiceServices } = await import('../server/voice-services.ts');
  const route = 'http://localhost:9012/speech/';
  const services = voiceServices({
    OPENTV_VOICE_WHISPER_URL: route, OPENTV_VOICE_SENSEVOICE_URL: route,
    OPENTV_VOICE_STREAMING_ASR_URL: route, OPENTV_VOICE_LOCAL_MLX_URL: route,
    OPENTV_VOICE_LIVEKIT_EOU_URL: route, OPENTV_VOICE_DEXTER_URL: route,
  });
  for (const url of [services.whisper, services.sensevoice, services.streaming, services.mlx]) assert.equal(url, route);
  for (const base of [services.livekit, services.dexter]) assert.equal(base, route.slice(0, -1));
});

test('loaded local settings and the model inventory agree on POST-only SenseVoice paths', async t => {
  const { mkdir, mkdtemp, rm, truncate, writeFile } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const home = await mkdtemp(join(tmpdir(), 'voice settings '));
  t.after(() => rm(home, { recursive: true, force: true }));
  const weights = join(home, 'sensevoice', 'sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17');
  await mkdir(weights, { recursive: true });
  await writeFile(join(weights, 'model.onnx'), '');
  await truncate(join(weights, 'model.onnx'), 230 * 1024 * 1024);
  await writeFile(join(home, '.env.local'), [
    'OPENTV_VOICE_SENSEVOICE_URL=http://localhost:9234/transcribe',
    'OPENTV_VOICE_STREAMING_ASR_URL=http://localhost:9235/asr',
  ].join('\n'));
  const script = `
    import assert from 'node:assert/strict';
    import { voiceCompanionRoutes } from './server/voice-companion.ts';
    import { loadLocalEnvOnce } from './server/providers/store.ts';
    loadLocalEnvOnce(process.argv[1]);
    const routes = voiceCompanionRoutes();
    for (const ready of [true, false]) {
      globalThis.fetch = async (url, init) => {
        const route = new URL(url).pathname === '/transcribe';
        return new Response(null, { status: route ? (ready && init?.method === 'POST' ? 200 : 404) : (ready ? 404 : 200) });
      };
      const status = await (await routes.request('/status?speech=1')).json();
      assert.equal(status.streamingAsrWsUrl, 'ws://localhost:9235/asr');
      assert.equal(status.sensevoiceReady, ready);
      const { models } = await (await routes.request('/local-models')).json();
      assert.equal(models.find(m => m.id === 'sensevoice').running, ready);
    }
  `;
  const child = spawn(process.execPath, ['--experimental-strip-types', '--input-type=module', '-e', script, home], {
    env: { OPENTV_OPENSKYDIVE_HOME: home, HOME: home, USERPROFILE: home }, stdio: 'inherit',
  });
  assert.deepEqual(await once(child, 'exit'), [0, null]);
});

test('voice base health probes retain the configured proxy path', async t => {
  const { voiceReady } = await import('../server/local-models.ts');
  const observed: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string | URL) => {
    observed.push(String(url));
    return new Response(null, { status: new URL(url).pathname === '/speech/' ? 200 : 404 });
  });
  assert.equal(await voiceReady('http://localhost:9012/speech'), true);
  assert.equal(await voiceReady('https://proxy.example.test/speech/'), true);
  assert.deepEqual(observed, ['http://localhost:9012/speech/', 'https://proxy.example.test/speech/']);
});
