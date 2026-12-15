import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { promisify } from 'node:util';
import { createServer } from '../server/index.ts';
import { probeMedia, resolveMediaBinaries } from '../server/media/ffmpeg.ts';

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

    const handle = await createServer({
      port: 0,
      host: '127.0.0.1',
      projectsDir,
      configPath: path.join(cfgDir, 'config.json'),
      enableWatcher: false,
    });
    const info = await handle.listen(0, '127.0.0.1');
    const baseUrl = info.url;

    try {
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
      const mcpCfg = (await cfgRes.json()) as { endpoint: string; clients: Array<{ id: string }> };
      assert.equal(mcpCfg.endpoint, `${baseUrl}/mcp`);
      assert.ok(mcpCfg.clients.some((c) => c.id === 'codex'));
      assert.ok(mcpCfg.clients.some((c) => c.id === 'antigravity'));
      assert.ok(mcpCfg.clients.some((c) => c.id === 'claude-code'));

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
      const projOut = JSON.parse(((await projCall.json()) as JsonRpcResponse).result.content[0].text) as {
        project: { id: string };
        canvas: { id: string };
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
});
