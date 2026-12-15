import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { promisify } from 'node:util';
import { resolvePreferredPort } from '../desktop/src/sidecar.ts';
import {
  AgentRuntime,
  buildLocalCliInvocation,
  NATIVE_AGENT_TOOLS,
  stageAgySessionMcpPlugin,
} from '../server/agents/runtime.ts';
import { createServer } from '../server/index.ts';
import {
  checkHttpMcpEndpoint,
  checkStdioMcpTransport,
  redactSecrets,
} from '../server/mcp/doctor.ts';
import {
  isOwnedEntry,
  resolveExternalNodeRuntime,
  setupMcpHost,
  upsertCodexTomlSection,
} from '../server/mcp/hosts.ts';
import {
  clearRuntimeStateIfOwned,
  readRuntimeState,
  writeRuntimeState,
} from '../server/mcp/runtime-state.ts';
import { probeMedia, resolveMediaBinaries } from '../server/media/ffmpeg.ts';
import { CANVAS_REVISION_PATTERN, ProjectStore } from '../server/projects/store.ts';
import { TemplateStore } from '../server/projects/templates.ts';

const execFileAsync = promisify(execFile);

interface JsonRpcResponse {
  jsonrpc: '2.0';
  id?: number | string;
  result?: any;
  error?: { code: number; message: string };
}

describe('OpenTV Stage C MCP, Local Agent & Stitch Gate', () => {
  const tempDirs: string[] = [];

  async function makeTempDir(prefix: string): Promise<string> {
    const dir = await mkdtemp(path.join(os.tmpdir(), prefix));
    tempDirs.push(dir);
    return dir;
  }

  after(async () => {
    for (const dir of tempDirs) {
      await rm(dir, { recursive: true, force: true }).catch(() => undefined);
    }
  });

  it('runs Stdio MCP server (mcp/index.ts) cleanly without stdout pollution', async () => {
    const projectsDir = await makeTempDir('opentv-stdio-proj-');
    const cfgDir = await makeTempDir('opentv-stdio-cfg-');

    const child = spawn(
      process.execPath,
      ['--experimental-strip-types', 'mcp/index.ts'],
      {
        cwd: process.cwd(),
        env: {
          ...process.env,
          OPENTV_PROJECTS_DIR: projectsDir,
          OPENTV_CONFIG_PATH: path.join(cfgDir, 'config.json'),
        },
        stdio: ['pipe', 'pipe', 'pipe'],
      },
    );

    const stderrChunks: string[] = [];
    child.stderr.on('data', (chunk) => stderrChunks.push(chunk.toString('utf8')));

    let stdoutBuf = '';
    const pending = new Map<number, (msg: JsonRpcResponse) => void>();
    const nonJsonLines: string[] = [];

    child.stdout.on('data', (chunk) => {
      stdoutBuf += chunk.toString('utf8');
      let nl: number;
      while ((nl = stdoutBuf.indexOf('\n')) >= 0) {
        const line = stdoutBuf.slice(0, nl).trim();
        stdoutBuf = stdoutBuf.slice(nl + 1);
        if (!line) continue;
        try {
          const parsed = JSON.parse(line) as JsonRpcResponse;
          if (parsed.id !== undefined && pending.has(Number(parsed.id))) {
            const resolve = pending.get(Number(parsed.id))!;
            pending.delete(Number(parsed.id));
            resolve(parsed);
          }
        } catch {
          nonJsonLines.push(line);
        }
      }
    });

    function request(id: number, method: string, params: Record<string, unknown> = {}): Promise<JsonRpcResponse> {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`Stdio MCP timeout for ${method}; stderr=${stderrChunks.join('')}`));
        }, 15_000);
        pending.set(id, (msg) => {
          clearTimeout(timer);
          resolve(msg);
        });
        child.stdin.write(
          JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n',
        );
      });
    }

    try {
      const initRes = await request(1, 'initialize', {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'opentv-verifier', version: '1.0.0' },
      });
      assert.ok(initRes.result?.serverInfo?.name, 'Expected serverInfo.name');

      child.stdin.write(
        JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n',
      );

      const toolsRes = await request(2, 'tools/list');
      const tools = (toolsRes.result?.tools ?? []) as Array<{ name: string }>;
      assert.ok(tools.length >= 18, `Expected >= 18 MCP tools, got ${tools.length}`);
      const toolNames = new Set(tools.map((t) => t.name));
      assert.ok(toolNames.has('opentv_add_node'));
      assert.ok(toolNames.has('opentv_connect_nodes'));
      assert.ok(toolNames.has('opentv_stitch_video'));

      const resourcesRes = await request(3, 'resources/list');
      const resources = (resourcesRes.result?.resources ?? []) as Array<{ uri: string }>;
      assert.ok(resources.length >= 4, `Expected >= 4 resources, got ${resources.length}`);

      const createProjRes = await request(4, 'tools/call', {
        name: 'opentv_create_project',
        arguments: { name: 'Stdio MCP Drama', kind: 'short-drama', aspectRatio: '9:16' },
      });
      const projPayload = JSON.parse(createProjRes.result.content[0].text) as {
        project: { id: string };
        canvas: { id: string };
      };
      assert.ok(projPayload.project.id);

      const add1 = await request(5, 'tools/call', {
        name: 'opentv_add_node',
        arguments: {
          projectId: projPayload.project.id,
          canvasId: projPayload.canvas.id,
          type: 'text',
          label: '剧本节点',
          prompt: '暴雨夜霓虹街头',
        },
      });
      const n1 = JSON.parse(add1.result.content[0].text).node as { id: string };

      const add2 = await request(6, 'tools/call', {
        name: 'opentv_add_node',
        arguments: {
          projectId: projPayload.project.id,
          canvasId: projPayload.canvas.id,
          type: 'image',
          label: '分镜画面',
          model: 'google/nano-banana-3/text-to-image',
        },
      });
      const n2 = JSON.parse(add2.result.content[0].text).node as { id: string };

      const conn = await request(7, 'tools/call', {
        name: 'opentv_connect_nodes',
        arguments: {
          projectId: projPayload.project.id,
          canvasId: projPayload.canvas.id,
          source: n1.id,
          target: n2.id,
        },
      });
      const connOut = JSON.parse(conn.result.content[0].text) as {
        edge: { source: string; target: string };
        edgeCount: number;
      };
      assert.equal(connOut.edge.source, n1.id);
      assert.equal(connOut.edge.target, n2.id);
      assert.equal(connOut.edgeCount, 1);

      const getCanvas = await request(8, 'tools/call', {
        name: 'opentv_get_canvas',
        arguments: {
          projectId: projPayload.project.id,
          canvasId: projPayload.canvas.id,
        },
      });
      const canvasAfter = JSON.parse(getCanvas.result.content[0].text).canvas as {
        nodes: unknown[];
        edges: unknown[];
      };
      assert.equal(canvasAfter.nodes.length, 2);
      assert.equal(canvasAfter.edges.length, 1);
      assert.equal(nonJsonLines.length, 0, `Unexpected non-JSON stdout lines: ${nonJsonLines.join('\n')}`);
    } finally {
      child.kill('SIGTERM');
    }
  });

  it('verifies HTTP /mcp, local agent discovery, native session, and FFmpeg /stitch endpoint', async () => {
    const projectsDir = await makeTempDir('opentv-http-proj-');
    const cfgDir = await makeTempDir('opentv-http-cfg-');
    const templatesPath = path.join(cfgDir, 'custom-templates.json');

    const handle = await createServer({
      port: 0,
      host: '127.0.0.1',
      projectsDir,
      templatesPath,
      configPath: path.join(cfgDir, 'config.json'),
      enableWatcher: false,
    });
    const info = await handle.listen(0, '127.0.0.1');
    const baseUrl = info.url;

    try {
      const savedCustomTpl = await handle.templateStore.saveTemplate({
        name: 'Custom HTTP MCP Template',
        description: 'Verifies templateStore passthrough into handleMcpHttp',
        category: 'custom',
        aspectRatio: '9:16',
        tags: ['custom', 'mcp'],
        nodes: [],
        edges: [],
      });

      // 1. Health & MCP config snippets
      const healthRes = await fetch(`${baseUrl}/api/health`);
      assert.equal(healthRes.status, 200);
      const health = (await healthRes.json()) as {
        ok: boolean;
        ffmpegAvailable?: boolean;
        ffprobeAvailable?: boolean;
      };
      assert.equal(health.ok, true);
      assert.equal(health.ffmpegAvailable, true);
      assert.equal(health.ffprobeAvailable, true);

      const cfgRes = await fetch(`${baseUrl}/api/mcp/config`);
      assert.equal(cfgRes.status, 200);
      const mcpCfg = (await cfgRes.json()) as {
        endpoint: string;
        managedLauncherPath?: string;
        clients: Array<{ id: string; hostId?: string; setupCommand?: string }>;
      };
      assert.equal(mcpCfg.endpoint, `${baseUrl}/mcp`);
      assert.ok(mcpCfg.managedLauncherPath?.endsWith('run-mcp.mjs'));
      assert.ok(mcpCfg.clients.some((c) => c.id === 'codex' && c.hostId === 'codex'));
      assert.ok(mcpCfg.clients.some((c) => c.id === 'antigravity' && c.hostId === 'agy'));
      assert.ok(mcpCfg.clients.some((c) => c.id === 'claude-code' && c.hostId === 'claude'));

      // 2. HTTP /mcp session lifecycle + tools/list + tools/call
      const mcpInit = await fetch(`${baseUrl}/mcp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: {
            protocolVersion: '2025-03-26',
            capabilities: {},
            clientInfo: { name: 'http-verifier', version: '1.0' },
          },
        }),
      });
      assert.equal(mcpInit.status, 200);
      const sessionId = mcpInit.headers.get('mcp-session-id');
      assert.ok(sessionId, 'Expected Mcp-Session-Id header');

      const mcpHeaders = {
        'Content-Type': 'application/json',
        'Mcp-Session-Id': sessionId,
      };

      const notif = await fetch(`${baseUrl}/mcp`, {
        method: 'POST',
        headers: mcpHeaders,
        body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
      });
      assert.equal(notif.status, 202);

      const toolsRes = await fetch(`${baseUrl}/mcp`, {
        method: 'POST',
        headers: mcpHeaders,
        body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }),
      });
      const toolsJson = (await toolsRes.json()) as JsonRpcResponse;
      assert.ok((toolsJson.result?.tools?.length ?? 0) >= 18);

      // Verify templateStore passthrough in handleMcpHttp
      const listTplRes = await fetch(`${baseUrl}/mcp`, {
        method: 'POST',
        headers: mcpHeaders,
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 20,
          method: 'tools/call',
          params: { name: 'opentv_list_templates', arguments: { category: 'custom' } },
        }),
      });
      const listTplJson = (await listTplRes.json()) as JsonRpcResponse;
      assert.equal(listTplJson.error, undefined);
      assert.ok(!listTplJson.result?.isError, `Expected opentv_list_templates to succeed: ${JSON.stringify(listTplJson.result)}`);
      const tplPayload = JSON.parse(listTplJson.result.content[0].text) as {
        templates: Array<{ id: string; name: string }>;
      };
      assert.ok(
        tplPayload.templates.some((t) => t.id === savedCustomTpl.id),
        'Expected HTTP /mcp opentv_list_templates to read custom template from server templateStore',
      );

      const projCall = await fetch(`${baseUrl}/mcp`, {
        method: 'POST',
        headers: mcpHeaders,
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 3,
          method: 'tools/call',
          params: {
            name: 'opentv_create_project',
            arguments: { name: 'HTTP MCP Project', kind: 'comic-drama', aspectRatio: '16:9' },
          },
        }),
      });
      const projJson = (await projCall.json()) as JsonRpcResponse;
      assert.ok(!projJson.result?.isError);
      const projOut = JSON.parse(projJson.result.content[0].text) as {
        project: { id: string };
        canvas: { id: string; revision?: string };
      };

      const batchCall = await fetch(`${baseUrl}/mcp`, {
        method: 'POST',
        headers: mcpHeaders,
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 4,
          method: 'tools/call',
          params: {
            name: 'opentv_batch_build_workflow',
            arguments: {
              projectId: projOut.project.id,
              canvasId: projOut.canvas.id,
              nodes: [
                { key: 'script', type: 'text', label: '脚本', prompt: '长安城赛博夜市' },
                { key: 'img', type: 'image', label: '分镜图', model: 'google/nano-banana-3/text-to-image' },
              ],
              edges: [{ sourceKey: 'script', targetKey: 'img' }],
            },
          },
        }),
      });
      const batchJson = (await batchCall.json()) as JsonRpcResponse;
      assert.equal(batchJson.error, undefined);
      assert.ok(
        !batchJson.result?.isError,
        `opentv_batch_build_workflow must not return isError: ${JSON.stringify(batchJson.result)}`,
      );
      const batchOut = JSON.parse(batchJson.result.content[0].text) as {
        addedNodeCount: number;
        addedEdgeCount: number;
        canvasRevision: string;
        canvas: { nodes: Array<{ id: string }>; edges: Array<{ source: string; target: string }> };
      };
      assert.equal(batchOut.addedNodeCount, 2);
      assert.equal(batchOut.addedEdgeCount, 1);
      assert.equal(batchOut.canvas.nodes.length, 2);
      assert.equal(batchOut.canvas.edges.length, 1);
      assert.match(batchOut.canvasRevision, CANVAS_REVISION_PATTERN);

      // Verify persisted canvas & 64-char SHA-256 optimistic concurrency lock
      const getCanvasCall = await fetch(`${baseUrl}/mcp`, {
        method: 'POST',
        headers: mcpHeaders,
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 5,
          method: 'tools/call',
          params: {
            name: 'opentv_get_canvas',
            arguments: { projectId: projOut.project.id, canvasId: projOut.canvas.id },
          },
        }),
      });
      const getCanvasJson = (await getCanvasCall.json()) as JsonRpcResponse;
      assert.ok(!getCanvasJson.result?.isError);
      const canvasSnapshot = JSON.parse(getCanvasJson.result.content[0].text) as {
        canvasRevision: string;
        canvas: { nodes: unknown[]; edges: unknown[] };
      };
      assert.equal(canvasSnapshot.canvas.nodes.length, 2);
      assert.equal(canvasSnapshot.canvas.edges.length, 1);
      assert.equal(canvasSnapshot.canvasRevision, batchOut.canvasRevision);

      // Write with valid expectedRevision succeeds and advances revision
      const addWithRev = await fetch(`${baseUrl}/mcp`, {
        method: 'POST',
        headers: mcpHeaders,
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 6,
          method: 'tools/call',
          params: {
            name: 'opentv_add_node',
            arguments: {
              projectId: projOut.project.id,
              canvasId: projOut.canvas.id,
              expectedRevision: canvasSnapshot.canvasRevision,
              type: 'audio',
              label: '旁白配音',
            },
          },
        }),
      });
      const addWithRevJson = (await addWithRev.json()) as JsonRpcResponse;
      assert.ok(!addWithRevJson.result?.isError);
      const addWithRevOut = JSON.parse(addWithRevJson.result.content[0].text) as {
        canvasRevision: string;
        nodeCount: number;
      };
      assert.equal(addWithRevOut.nodeCount, 3);
      assert.notEqual(addWithRevOut.canvasRevision, canvasSnapshot.canvasRevision);

      // Write with stale expectedRevision fails cleanly with CANVAS_REVISION_CONFLICT
      const staleAdd = await fetch(`${baseUrl}/mcp`, {
        method: 'POST',
        headers: mcpHeaders,
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 7,
          method: 'tools/call',
          params: {
            name: 'opentv_add_node',
            arguments: {
              projectId: projOut.project.id,
              canvasId: projOut.canvas.id,
              expectedRevision: canvasSnapshot.canvasRevision,
              type: 'video',
              label: '冲突节点',
            },
          },
        }),
      });
      const staleAddJson = (await staleAdd.json()) as JsonRpcResponse;
      assert.equal(staleAddJson.result?.isError, true);
      assert.equal(staleAddJson.result?.structuredContent?.code, 'CANVAS_REVISION_CONFLICT');
      assert.equal(
        staleAddJson.result?.structuredContent?.currentRevision,
        addWithRevOut.canvasRevision,
      );

      // REST PUT with stale expectedRevision returns 409 Conflict
      const stalePutRes = await fetch(
        `${baseUrl}/api/projects/${projOut.project.id}/canvases/${projOut.canvas.id}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: 'Stale Rename',
            expectedRevision: canvasSnapshot.canvasRevision,
          }),
        },
      );
      assert.equal(stalePutRes.status, 409);
      const stalePutJson = (await stalePutRes.json()) as { code?: string };
      assert.equal(stalePutJson.code, 'CANVAS_REVISION_CONFLICT');

      // REST PUT with valid weak If-Match ETag header succeeds
      const weakEtagPutRes = await fetch(
        `${baseUrl}/api/projects/${projOut.project.id}/canvases/${projOut.canvas.id}`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'If-Match': `W/"${addWithRevOut.canvasRevision}"`,
          },
          body: JSON.stringify({ name: 'Renamed With Weak ETag' }),
        },
      );
      assert.equal(weakEtagPutRes.status, 200);

      // Parallel CAS race: exactly one succeeds, one gets CanvasRevisionConflictError
      const latestCanvas = await handle.store.getCanvas(projOut.project.id, projOut.canvas.id);
      const raceResults = await Promise.allSettled([
        handle.store.addNode(
          projOut.project.id,
          projOut.canvas.id,
          { type: 'text', data: { label: 'Race A' } },
          { expectedRevision: latestCanvas.revision },
        ),
        handle.store.addNode(
          projOut.project.id,
          projOut.canvas.id,
          { type: 'text', data: { label: 'Race B' } },
          { expectedRevision: latestCanvas.revision },
        ),
      ]);
      const fulfilled = raceResults.filter((r) => r.status === 'fulfilled');
      const rejected = raceResults.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];
      assert.equal(fulfilled.length, 1);
      assert.equal(rejected.length, 1);
      assert.equal((rejected[0].reason as { code?: string }).code, 'CANVAS_REVISION_CONFLICT');

      // POST /api/mcp/check SSRF & Content-Type guard
      const ssrfRes = await fetch(`${baseUrl}/api/mcp/check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'http', endpoint: 'http://169.254.169.254/mcp' }),
      });
      assert.equal(ssrfRes.status, 400);

      const nonJsonRes = await fetch(`${baseUrl}/api/mcp/check`, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ mode: 'http' }),
      });
      assert.equal(nonJsonRes.status, 415);

      // POST /api/mcp/check real handshake endpoint (HTTP + Stdio)
      const checkApiRes = await fetch(`${baseUrl}/api/mcp/check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'both' }),
      });
      assert.equal(checkApiRes.status, 200);
      const checkApiJson = (await checkApiRes.json()) as {
        ok: boolean;
        http?: { ok: boolean; toolCount?: number };
        stdio?: { ok: boolean; toolCount?: number };
      };
      assert.equal(checkApiJson.ok, true);
      assert.equal(checkApiJson.http?.ok, true);
      assert.equal(checkApiJson.stdio?.ok, true);
      assert.ok((checkApiJson.http?.toolCount ?? 0) >= 22);
      assert.ok((checkApiJson.stdio?.toolCount ?? 0) >= 22);

      // 3. Local agent discovery (`codex`, `agy`, `claude`)
      const agentsRes = await fetch(`${baseUrl}/api/agents?refresh=true`);
      assert.equal(agentsRes.status, 200);
      const agentsJson = (await agentsRes.json()) as {
        agents: Array<{ id: string; installed: boolean }>;
      };
      const agentMap = new Map(agentsJson.agents.map((a) => [a.id, a]));
      assert.equal(agentMap.get('codex')?.installed, true, 'codex should be installed');
      assert.equal(agentMap.get('agy')?.installed, true, 'agy should be installed');
      assert.equal(agentMap.get('claude')?.installed, true, 'claude should be installed');

      // 4. Upload synthetic generated media + verify HTTP /stitch endpoint produces valid MP4
      const { ffmpeg } = await resolveMediaBinaries();
      assert.ok(ffmpeg);
      const tmpMediaDir = await makeTempDir('opentv-http-media-');
      const clipPath = path.join(tmpMediaDir, 'clip.mp4');
      const wavPath = path.join(tmpMediaDir, 'voice.wav');

      await execFileAsync(ffmpeg, [
        '-y',
        '-f', 'lavfi',
        '-i', 'color=c=#203050:s=1280x720:d=1.2:r=24',
        '-c:v', 'libx264',
        '-pix_fmt', 'yuv420p',
        clipPath,
      ]);
      await execFileAsync(ffmpeg, [
        '-y',
        '-f', 'lavfi',
        '-i', 'sine=frequency=520:duration=1.2',
        wavPath,
      ]);

      const clipUploadRes = await fetch(`${baseUrl}/api/projects/${projOut.project.id}/assets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: 'shot-1.mp4',
          kind: 'video',
          category: 'video',
          dataBase64: (await readFile(clipPath)).toString('base64'),
        }),
      });
      assert.equal(clipUploadRes.status, 201);
      const uploadedClip = (await clipUploadRes.json()) as { asset: { relativePath: string } };

      const audioUploadRes = await fetch(`${baseUrl}/api/projects/${projOut.project.id}/assets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: 'vo-1.wav',
          kind: 'audio',
          category: 'audio',
          role: 'voiceover',
          dataBase64: (await readFile(wavPath)).toString('base64'),
        }),
      });
      assert.equal(audioUploadRes.status, 201);
      const uploadedAudio = (await audioUploadRes.json()) as { asset: { relativePath: string } };

      const stitchRes = await fetch(
        `${baseUrl}/api/projects/${projOut.project.id}/canvases/${projOut.canvas.id}/stitch`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            clipPaths: [uploadedClip.asset.relativePath],
            audioPaths: [uploadedAudio.asset.relativePath],
            aspectRatio: '16:9',
            outputName: 'final-stage-c.mp4',
          }),
        },
      );
      assert.equal(stitchRes.status, 200);
      const stitched = (await stitchRes.json()) as {
        asset: { relativePath: string; url: string };
      };
      assert.ok(stitched.asset.relativePath.endsWith('final-stage-c.mp4'));

      const absStitched = await handle.store.resolveAssetAbsolutePath(
        projOut.project.id,
        stitched.asset.relativePath,
      );
      assert.ok(existsSync(absStitched));
      const probed = await probeMedia(absStitched);
      assert.equal(probed.hasVideo, true);
      assert.equal(probed.hasAudio, true);
      assert.equal(probed.videoCodec, 'h264');
      assert.equal(probed.audioCodec, 'aac');
      assert.ok(probed.durationSec >= 1.0);
    } finally {
      await handle.close();
    }
  });

  it('prefers fixed sidecar port with fallback and manages runtime.json ownership', async () => {
    const blocker = net.createServer();
    const occupiedPort = await new Promise<number>((resolve, reject) => {
      blocker.once('error', reject);
      blocker.listen(0, '127.0.0.1', () => {
        const addr = blocker.address();
        if (!addr || typeof addr === 'string') {
          reject(new Error('Expected numeric port'));
          return;
        }
        resolve(addr.port);
      });
    });

    try {
      const fallback = await resolvePreferredPort('127.0.0.1', occupiedPort);
      assert.equal(fallback.usedPreferred, false);
      assert.notEqual(fallback.port, occupiedPort);
      assert.ok(fallback.port > 0);
    } finally {
      await new Promise<void>((resolve) => blocker.close(() => resolve()));
    }

    const preferred = await resolvePreferredPort('127.0.0.1', occupiedPort);
    assert.equal(preferred.usedPreferred, true);
    assert.equal(preferred.port, occupiedPort);

    const tmpRuntimeDir = await makeTempDir('opentv-runtime-');
    const runtimeFile = path.join(tmpRuntimeDir, 'runtime.json');
    await writeRuntimeState(
      {
        pid: 424242,
        port: 41730,
        host: '127.0.0.1',
        origin: 'http://127.0.0.1:41730',
        mcpUrl: 'http://127.0.0.1:41730/mcp',
        projectsDir: tmpRuntimeDir,
        version: '0.1.0',
        startedAt: new Date().toISOString(),
        managedBy: 'desktop-sidecar',
      },
      runtimeFile,
    );
    const loaded = await readRuntimeState(runtimeFile);
    assert.equal(loaded?.port, 41730);
    assert.equal(loaded?.mcpUrl, 'http://127.0.0.1:41730/mcp');
    assert.equal(await clearRuntimeStateIfOwned(999999, runtimeFile), false);
    assert.equal(existsSync(runtimeFile), true);
    assert.equal(await clearRuntimeStateIfOwned(424242, runtimeFile), true);
    assert.equal(existsSync(runtimeFile), false);
  });

  it('aligns native Agent tools and auto-mounts MCP for codex, claude, and agy CLIs', async () => {
    const toolNames = new Set(NATIVE_AGENT_TOOLS.map((t) => t.function.name));
    for (const required of [
      'delete_node',
      'disconnect_nodes',
      'batch_build_workflow',
      'extract_entities',
      'list_templates',
      'instantiate_template',
      'cancel_job',
    ]) {
      assert.ok(toolNames.has(required), `Missing native agent tool: ${required}`);
    }

    const projectsDir = await makeTempDir('opentv-native-tools-');
    const tplPath = path.join(projectsDir, '.templates.json');
    const store = new ProjectStore(projectsDir);
    const templateStore = new TemplateStore(tplPath);
    const customTpl = await templateStore.saveTemplate({
      name: 'Native Agent Custom Template',
      description: 'Test template for native agent parity',
      category: 'custom',
      aspectRatio: '9:16',
      tags: ['test'],
      nodes: [
        {
          id: 'n1',
          type: 'text',
          position: { x: 0, y: 0 },
          data: { label: 'Script', nodeType: 'text', status: 'idle', prompt: 'Test' },
        },
      ],
      edges: [],
    });

    const { project, canvas } = await store.createProject({ name: 'Native Parity Test' });
    const runtime = new AgentRuntime({ projectStore: store, templateStore });
    const session = await runtime.createSession(project.id, { canvasId: canvas.id, mode: 'auto' });

    const batchRes = (await runtime.executeNativeTool(session, 'batch_build_workflow', {
      nodes: [
        { key: 's1', type: 'text', label: 'Script', prompt: 'Opening scene' },
        { key: 'i1', type: 'image', label: 'Frame' },
      ],
      edges: [{ sourceKey: 's1', targetKey: 'i1' }],
    })) as { createdNodeIds: string[]; createdEdges: string[]; canvasRevision: string };
    assert.equal(batchRes.createdNodeIds.length, 2);
    assert.equal(batchRes.createdEdges.length, 1);
    assert.match(batchRes.canvasRevision, CANVAS_REVISION_PATTERN);

    const discRes = (await runtime.executeNativeTool(session, 'disconnect_nodes', {
      edgeId: batchRes.createdEdges[0],
    })) as { ok: boolean; edgeCount: number };
    assert.equal(discRes.ok, true);
    assert.equal(discRes.edgeCount, 0);

    const delRes = (await runtime.executeNativeTool(session, 'delete_node', {
      nodeId: batchRes.createdNodeIds[1],
    })) as { ok: boolean; nodeCount: number };
    assert.equal(delRes.ok, true);
    assert.equal(delRes.nodeCount, 1);

    const tplListRes = (await runtime.executeNativeTool(session, 'list_templates', {
      category: 'custom',
    })) as { templates: Array<{ id: string }> };
    assert.ok(tplListRes.templates.some((t) => t.id === customTpl.id));

    const instRes = (await runtime.executeNativeTool(session, 'instantiate_template', {
      templateId: customTpl.id,
      name: 'From Template',
    })) as { canvasId: string; nodeCount: number };
    assert.ok(instRes.canvasId);
    assert.equal(instRes.nodeCount, 1);

    // Plan mode blocks mutations but allows list_templates
    const planSession = { ...session, mode: 'plan' as const };
    const planBlocked = (await runtime.executeNativeTool(planSession, 'delete_node', {
      nodeId: batchRes.createdNodeIds[0],
    })) as { error?: string };
    assert.match(planBlocked.error ?? '', /plan/i);
    const planAllowed = (await runtime.executeNativeTool(planSession, 'list_templates', {})) as {
      totalCount: number;
    };
    assert.ok(planAllowed.totalCount >= 1);

    // CLI auto-MCP mounting assertions
    const mcpUrl = 'http://127.0.0.1:41730/mcp';
    const codexInv = buildLocalCliInvocation({
      agentId: 'codex',
      mode: 'auto',
      projectRootDir: project.rootDir,
      instructions: 'inst',
      latestUserMsg: 'hi',
      mcpUrl,
    });
    assert.ok(codexInv.args.includes(`mcp_servers.opentv_session.url=${JSON.stringify(mcpUrl)}`));
    assert.ok(codexInv.args.includes('mcp_servers.opentv_session.tool_timeout_sec=1200'));

    // Read-only plan mode must NOT mount mutating OpenTV MCP servers
    const codexPlan = buildLocalCliInvocation({
      agentId: 'codex',
      mode: 'plan',
      projectRootDir: project.rootDir,
      instructions: 'inst',
      latestUserMsg: 'hi',
      mcpUrl,
    });
    assert.equal(
      codexPlan.args.some((a) => a.includes('mcp_servers.opentv')),
      false,
    );

    const claudeInv = buildLocalCliInvocation({
      agentId: 'claude',
      mode: 'auto',
      projectRootDir: project.rootDir,
      instructions: 'inst',
      latestUserMsg: 'hi',
      mcpUrl,
    });
    const mcpFlagIdx = claudeInv.args.indexOf('--mcp-config');
    assert.ok(mcpFlagIdx >= 0, 'Expected claude invocation to include --mcp-config');
    const claudeMcpJson = JSON.parse(claudeInv.args[mcpFlagIdx + 1]) as {
      mcpServers: { opentv: { type: string; url: string } };
    };
    assert.equal(claudeMcpJson.mcpServers.opentv.type, 'http');
    assert.equal(claudeMcpJson.mcpServers.opentv.url, mcpUrl);

    const agyInv = buildLocalCliInvocation({
      agentId: 'agy',
      mode: 'auto',
      projectRootDir: project.rootDir,
      instructions: 'inst',
      latestUserMsg: 'hi',
      mcpUrl,
    });
    assert.equal(agyInv.requiresAgyMcpPlugin, true);
    assert.equal(agyInv.env.OPENTV_MCP_URL, mcpUrl);

    const agyPlan = buildLocalCliInvocation({
      agentId: 'agy',
      mode: 'plan',
      projectRootDir: project.rootDir,
      instructions: 'inst',
      latestUserMsg: 'hi',
      mcpUrl,
    });
    assert.equal(agyPlan.requiresAgyMcpPlugin, false);

    // linkFolder attaches a valid 64-char SHA-256 canvas revision
    const linkedDir = await makeTempDir('opentv-linked-rev-');
    const linkedRes = await store.linkFolder(linkedDir, { name: 'Linked Rev Test' });
    assert.match(linkedRes.canvas.revision ?? '', CANVAS_REVISION_PATTERN);

    // Verify agy session plugin staging & clean teardown (preserving sibling plugins)
    const userPluginDir = path.join(project.rootDir, '.agents', 'plugins', 'user-keep');
    await mkdir(userPluginDir, { recursive: true });
    await writeFile(path.join(userPluginDir, 'plugin.json'), '{"name":"user-keep"}\n', 'utf8');
    const staged = await stageAgySessionMcpPlugin(project.rootDir, mcpUrl);
    const stagedMcp = JSON.parse(
      await readFile(path.join(staged.pluginDir, 'mcp_config.json'), 'utf8'),
    ) as { mcpServers: { opentv: { url: string; timeoutSeconds?: number } } };
    assert.equal(stagedMcp.mcpServers.opentv.url, mcpUrl);
    assert.equal(stagedMcp.mcpServers.opentv.timeoutSeconds, 1200);
    await staged.cleanup();
    assert.equal(existsSync(staged.pluginDir), false);
    assert.equal(existsSync(userPluginDir), true);
  });

  it('sets up managed launcher & host configs safely and passes real doctor handshake with redaction', async () => {
    const tmpRoot = await makeTempDir('opentv-hosts-');
    const home = path.join(tmpRoot, 'opentv-home');
    const projectsDir = path.join(tmpRoot, 'projects');
    const fakeUserHome = path.join(tmpRoot, 'user-home');
    const skillsDir = path.join(tmpRoot, 'skills-out');
    const isolatedEnv: NodeJS.ProcessEnv = {
      ...process.env,
      HOME: fakeUserHome,
      USERPROFILE: fakeUserHome,
      OPENTV_HOME: home,
      CODEX_HOME: path.join(fakeUserHome, '.codex'),
      CLAUDE_CONFIG_DIR: path.join(fakeUserHome, '.claude'),
      AGY_CONFIG_DIR: path.join(fakeUserHome, '.gemini', 'config'),
      CURSOR_CONFIG_DIR: path.join(fakeUserHome, '.cursor'),
      OPENCODE_CONFIG_DIR: path.join(fakeUserHome, '.config', 'opencode'),
    };

    // Pre-populate unrelated codex & claude entries to verify preservation
    await mkdir(isolatedEnv.CODEX_HOME!, { recursive: true });
    await writeFile(
      path.join(isolatedEnv.CODEX_HOME!, 'config.toml'),
      'model = "gpt-5"\n\n[mcp_servers.other]\nurl = "http://127.0.0.1:9999/mcp"\n',
      'utf8',
    );
    await mkdir(isolatedEnv.CLAUDE_CONFIG_DIR!, { recursive: true });
    await writeFile(
      path.join(isolatedEnv.CLAUDE_CONFIG_DIR!, '.claude.json'),
      JSON.stringify({ mcpServers: { other: { type: 'http', url: 'http://127.0.0.1:8888/mcp' } } }),
      'utf8',
    );

    const codexRes = await setupMcpHost({
      host: 'codex',
      home,
      projectsDir,
      skillsDirectory: skillsDir,
      installSkills: true,
      env: isolatedEnv,
    });
    assert.equal(codexRes.ok, true);
    assert.ok(existsSync(codexRes.launcherPath));
    assert.ok(codexRes.installedSkills.includes('opentv-director'));
    const codexToml = await readFile(codexRes.configFile!, 'utf8');
    assert.ok(codexToml.includes('[mcp_servers.other]'));
    assert.ok(codexToml.includes('[mcp_servers.opentv]'));
    assert.ok(codexToml.includes('run-mcp.mjs'));
    assert.ok(codexToml.includes('tool_timeout_sec = 1200'));

    const claudeRes = await setupMcpHost({
      host: 'claude-code',
      home,
      projectsDir,
      env: isolatedEnv,
    });
    assert.equal(claudeRes.adapter, 'claude');
    const claudeJson = JSON.parse(await readFile(claudeRes.configFile!, 'utf8')) as {
      mcpServers: Record<string, any>;
    };
    assert.ok(claudeJson.mcpServers.other);
    assert.equal(claudeJson.mcpServers.opentv.type, 'stdio');
    assert.deepEqual(claudeJson.mcpServers.opentv.args, [codexRes.launcherPath]);

    const agyRes = await setupMcpHost({
      host: 'antigravity',
      home,
      projectsDir,
      env: isolatedEnv,
    });
    assert.equal(agyRes.adapter, 'agy');
    const agyJson = JSON.parse(await readFile(agyRes.configFile!, 'utf8')) as {
      mcpServers: Record<string, any>;
    };
    assert.deepEqual(agyJson.mcpServers.opentv.args, [codexRes.launcherPath]);
    assert.equal(agyJson.mcpServers.opentv.timeoutSeconds, 1200);

    const genericRes = await setupMcpHost({
      host: 'windsurf',
      home,
      projectsDir,
      env: isolatedEnv,
    });
    assert.equal(genericRes.adapter, 'generic');
    assert.equal(genericRes.registrationMode, 'agent-handoff');
    assert.equal(genericRes.agentRegistration?.serverName, 'opentv');

    // Ownership protection: foreign opentv entry must reject BEFORE mutating launcher or skills
    const foreignHome = path.join(tmpRoot, 'foreign-home');
    const foreignSkills = path.join(tmpRoot, 'foreign-skills');
    const foreignPath = path.join(tmpRoot, 'foreign-claude.json');
    await writeFile(
      foreignPath,
      JSON.stringify({ mcpServers: { opentv: { command: '/usr/local/bin/custom-tv', args: [] } } }),
      'utf8',
    );
    await assert.rejects(
      () =>
        setupMcpHost({
          host: 'claude',
          home: foreignHome,
          projectsDir,
          configFile: foreignPath,
          skillsDirectory: foreignSkills,
          installSkills: true,
          env: isolatedEnv,
        }),
      /not owned by this installation/i,
    );
    assert.equal(existsSync(path.join(foreignHome, 'run-mcp.mjs')), false);
    assert.equal(existsSync(foreignSkills), false);

    // Codex TOML edge cases: empty header before sibling section, EOF without newline, quoted header + .env cleanup
    const emptyHeaderToml = '[mcp_servers.opentv]\n[mcp_servers.other]\nurl = "http://127.0.0.1:9999/mcp"\n';
    const updatedEmpty = upsertCodexTomlSection(emptyHeaderToml, 'opentv', {
      type: 'http',
      url: 'http://127.0.0.1:41730/mcp',
    });
    assert.ok(updatedEmpty.includes('[mcp_servers.other]'));
    assert.ok(updatedEmpty.includes('url = "http://127.0.0.1:9999/mcp"'));
    assert.equal((updatedEmpty.match(/\[mcp_servers\.opentv\]/g) ?? []).length, 1);

    const eofHeaderToml = '[mcp_servers.other]\nurl = "x"\n[mcp_servers."opentv"]\ncommand = "node"\n[mcp_servers.opentv.env]\nFOO = "1"';
    const switchedHttp = upsertCodexTomlSection(eofHeaderToml, 'opentv', {
      type: 'http',
      url: 'http://127.0.0.1:41730/mcp',
    });
    assert.ok(switchedHttp.includes('[mcp_servers.other]'));
    assert.equal(switchedHttp.includes('[mcp_servers.opentv.env]'), false);
    assert.equal((switchedHttp.match(/\[mcp_servers\.opentv\]/g) ?? []).length, 1);

    // Windows path ownership matching works despite backslash escaping
    const winLauncher = 'C:\\Users\\you\\.opentv\\run-mcp.mjs';
    assert.equal(
      isOwnedEntry(
        { command: 'C:\\Program Files\\nodejs\\node.exe', args: [winLauncher] },
        undefined,
        winLauncher,
        'http://127.0.0.1:41730/mcp',
        'C:\\Users\\you\\opentv',
      ),
      true,
    );
    assert.equal(
      isOwnedEntry(
        `[mcp_servers.opentv]\ncommand = "node"\nargs = [${JSON.stringify(winLauncher)}]`,
        undefined,
        winLauncher,
        'http://127.0.0.1:41730/mcp',
        'C:\\Users\\you\\opentv',
      ),
      true,
    );

    // Electron runtime fallback includes explicit ELECTRON_RUN_AS_NODE=1 when no system node is found
    const electronFallback = resolveExternalNodeRuntime({
      isElectron: true,
      execPath: '/Applications/OpenTV.app/Contents/Frameworks/OpenTV Helper.app/Contents/MacOS/OpenTV Helper',
      env: { PATH: '/nonexistent-dir-only' },
      platform: 'win32',
    });
    assert.equal(electronFallback.env?.ELECTRON_RUN_AS_NODE, '1');

    // Real stdio handshake against the generated managed launcher!
    const probe = await checkStdioMcpTransport(codexRes.transportConfig as any);
    assert.equal(probe.ok, true, `Managed launcher handshake failed: ${probe.error}`);
    assert.equal(probe.serverName, 'opentv');
    assert.ok((probe.toolCount ?? 0) >= 22);
    assert.ok((probe.resourceCount ?? 0) >= 4);

    // Secret redaction check
    const rawErr = 'Failed with Bearer sk-secret-999 and ATLASCLOUD_API_KEY=apikey-1234567890abcdef';
    const redacted = redactSecrets(rawErr, { ATLASCLOUD_API_KEY: 'apikey-1234567890abcdef' });
    assert.ok(!redacted.includes('sk-secret-999'));
    assert.ok(!redacted.includes('apikey-1234567890abcdef'));
    assert.ok(redacted.includes('[redacted]'));

    // HTTP probe against closed port fails cleanly with redacted error
    const deadHttp = await checkHttpMcpEndpoint('http://127.0.0.1:1/mcp', { timeoutMs: 1_500 });
    assert.equal(deadHttp.ok, false);
    assert.equal(deadHttp.code, 'MCP_HTTP_UNREACHABLE');
  });
});
