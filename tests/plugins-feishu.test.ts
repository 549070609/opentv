import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createServer as createHttpServer, type Server } from 'node:http';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { createServer } from '../server/index.ts';
import { PluginError } from '../server/plugins/errors.ts';
import {
  collectLarkCliCandidates,
  parseFeishuDocInput,
  validateFeishuMediaToken,
  type ExecFileLike,
  type FeishuPluginDeps,
} from '../server/plugins/feishu-doc.ts';
import {
  extractTitleFromMarkdown,
  MAX_MARKDOWN_CHARS,
  parseStructuredShotsFromMarkdown,
  prepareMarkdownScript,
} from '../server/plugins/markdown-import.ts';
import { PluginRegistry } from '../server/plugins/registry.ts';
import { ProjectStore } from '../server/projects/store.ts';
import { ProviderService } from '../server/providers/store.ts';
import type { ProviderGatewayLike } from '../server/workflows/executor.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const WEB_DIST_DIR = path.join(REPO_ROOT, 'web', 'dist');
const CHROME_PATH =
  process.env.CHROME_PATH ||
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

// Minimal valid 1x1 PNG buffer for Feishu media download tests
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
  'base64',
);

const MOCK_WORKFLOW_PROVIDERS: ProviderGatewayLike = {
  async generateText() {
    throw new Error('Offline test provider: use deterministic fallback');
  },
  async generateImage() {
    throw new Error('Not used in plugin tests');
  },
  async generateVideo() {
    throw new Error('Not used in plugin tests');
  },
  async generateAudio() {
    throw new Error('Not used in plugin tests');
  },
};

interface MockFeishuOpenApiHandle {
  origin: string;
  requests: Array<{ method: string; path: string; auth?: string }>;
  setBlocksFail: (fail: boolean) => void;
  close: () => Promise<void>;
}

async function startMockFeishuOpenApi(opts: {
  expectedAppId: string;
  expectedAppSecret: string;
}): Promise<MockFeishuOpenApiHandle> {
  const requests: Array<{ method: string; path: string; auth?: string }> = [];
  let blocksFail = false;
  const issuedToken = 't-mock-tenant-access-token-secret-xyz';

  const server: Server = createHttpServer((req, res) => {
    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
    const auth = req.headers.authorization;
    requests.push({
      method: req.method || 'GET',
      path: `${reqUrl.pathname}${reqUrl.search}`,
      ...(auth ? { auth } : {}),
    });

    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      const sendJson = (status: number, body: unknown) => {
        res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(body));
      };

      if (req.method === 'POST' && reqUrl.pathname === '/open-apis/auth/v3/tenant_access_token/internal') {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as {
          app_id?: string;
          app_secret?: string;
        };
        if (body.app_id !== opts.expectedAppId || body.app_secret !== opts.expectedAppSecret) {
          sendJson(401, {
            code: 10003,
            msg: `Invalid app credentials for app_secret=${body.app_secret}`,
          });
          return;
        }
        sendJson(200, { code: 0, msg: 'ok', tenant_access_token: issuedToken, expire: 7200 });
        return;
      }

      if (auth !== `Bearer ${issuedToken}`) {
        sendJson(401, { code: 99991663, msg: 'Invalid tenant access token' });
        return;
      }

      if (reqUrl.pathname === '/open-apis/wiki/v2/spaces/get_node') {
        const token = reqUrl.searchParams.get('token');
        if (token === 'WikNodeToken1234567890') {
          sendJson(200, {
            code: 0,
            data: {
              node: {
                node_token: token,
                obj_type: 'docx',
                obj_token: 'DoxResolvedFromWiki1234',
                title: 'Wiki 剧本：长安霓虹夜',
              },
            },
          });
          return;
        }
        if (token === 'WikSheetToken123456789') {
          sendJson(200, {
            code: 0,
            data: {
              node: {
                node_token: token,
                obj_type: 'sheet',
                obj_token: 'Sht123456789012345',
                title: '排期表',
              },
            },
          });
          return;
        }
        sendJson(404, { code: 131005, msg: 'Wiki node not found' });
        return;
      }

      if (reqUrl.pathname === '/open-apis/docx/v1/documents/DoxResolvedFromWiki1234') {
        sendJson(200, {
          code: 0,
          data: {
            document: {
              document_id: 'DoxResolvedFromWiki1234',
              revision_id: 9,
              title: '长安霓虹夜 · 第一集',
            },
          },
        });
        return;
      }

      if (reqUrl.pathname === '/open-apis/docx/v1/documents/DoxResolvedFromWiki1234/blocks') {
        if (blocksFail) {
          sendJson(500, { code: 500, msg: 'blocks endpoint unavailable' });
          return;
        }
        sendJson(200, {
          code: 0,
          data: {
            has_more: false,
            items: [
              {
                block_type: 1,
                page: { elements: [{ text_run: { content: '长安霓虹夜 · 第一集' } }] },
              },
              {
                block_type: 4,
                heading2: { elements: [{ text_run: { content: '镜头 1 朱雀街雨夜' } }] },
              },
              {
                block_type: 12,
                bullet: { elements: [{ text_run: { content: '场景：赛博长安朱雀大街，全息灯笼倒映雨面。' } }] },
              },
              {
                block_type: 12,
                bullet: { elements: [{ text_run: { content: '台词：沈清轻声说，今晚的夜市藏着秘密。' } }] },
              },
              {
                block_type: 4,
                heading2: { elements: [{ text_run: { content: '镜头 2 玉佩异动' } }] },
              },
              {
                block_type: 2,
                text: { elements: [{ text_run: { content: '沈清取出半块荧光玉佩，镜头推进特写。' } }] },
              },
              {
                block_type: 27,
                image: { token: 'imgTokenFeishu001' },
              },
            ],
          },
        });
        return;
      }

      if (reqUrl.pathname === '/open-apis/docx/v1/documents/DoxResolvedFromWiki1234/raw_content') {
        sendJson(200, {
          code: 0,
          data: {
            content: '# 长安霓虹夜（Raw Fallback）\n\n沈清走在朱雀大街的细雨中。',
          },
        });
        return;
      }

      if (reqUrl.pathname === '/open-apis/drive/v1/medias/imgTokenFeishu001/download') {
        res.writeHead(200, { 'Content-Type': 'image/png' });
        res.end(TINY_PNG);
        return;
      }

      sendJson(404, { code: 404, msg: `Unknown mock path: ${reqUrl.pathname}` });
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as AddressInfo;

  return {
    origin: `http://127.0.0.1:${addr.port}`,
    requests,
    setBlocksFail: (fail: boolean) => {
      blocksFail = fail;
    },
    close: () =>
      new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))),
  };
}

describe('OpenTV Document Plugins (Feishu Dual-Mode & Markdown Importer)', () => {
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

  it('strictly validates Feishu URLs and tokens while rejecting SSRF, injection, and traversal payloads', () => {
    // Valid Feishu / Lark URLs and raw tokens
    const docx = parseFeishuDocInput('https://powerformer.feishu.cn/docx/Abcdef12345678901234?from=share#anchor');
    assert.equal(docx.docType, 'docx');
    assert.equal(docx.token, 'Abcdef12345678901234');
    assert.equal(docx.brand, 'feishu');
    assert.equal(docx.canonicalUrl, 'https://powerformer.feishu.cn/docx/Abcdef12345678901234');
    assert.equal(docx.cliTarget, 'https://powerformer.feishu.cn/docx/Abcdef12345678901234');

    const wiki = parseFeishuDocInput('https://team.larksuite.com/wiki/WikNodeToken1234567890/');
    assert.equal(wiki.docType, 'wiki');
    assert.equal(wiki.brand, 'lark');
    assert.equal(wiki.canonicalUrl, 'https://team.larksuite.com/wiki/WikNodeToken1234567890');

    const larkOffice = parseFeishuDocInput('https://corp.larkoffice.com/docx/LarkOfficeDoc98765432');
    assert.equal(larkOffice.docType, 'docx');
    assert.equal(larkOffice.brand, 'lark');

    const rawToken = parseFeishuDocInput('Z1FjAbCdEfGhIjKlMnOpQr');
    assert.equal(rawToken.docType, 'unknown');
    assert.equal(rawToken.token, 'Z1FjAbCdEfGhIjKlMnOpQr');
    assert.equal(rawToken.cliTarget, 'Z1FjAbCdEfGhIjKlMnOpQr');

    // Invalid / malicious inputs must be rejected
    const badInputs = [
      '',
      '   ',
      'http://powerformer.feishu.cn/docx/Abcdef12345678901234', // non-HTTPS
      'https://evil-feishu.cn/docx/Abcdef12345678901234', // suffix spoofing
      'https://feishu.cn.evil.com/docx/Abcdef12345678901234', // subdomain spoofing
      'https://127.0.0.1/docx/Abcdef12345678901234', // loopback SSRF
      'https://169.254.169.254/latest/meta-data', // metadata SSRF
      'https://user:pass@powerformer.feishu.cn/docx/Abcdef12345678901234', // credentials in URL
      'https://powerformer.feishu.cn:8443/docx/Abcdef12345678901234', // custom port
      'https://powerformer.feishu.cn/sheets/Sht12345678901234', // unsupported sheet
      'https://powerformer.feishu.cn/base/Bas12345678901234', // unsupported bitable
      'https://powerformer.feishu.cn/docx/../../etc/passwd', // path traversal
      '--doc=Abcdef12345678901234', // CLI flag injection
      'Abcdef12345678; rm -rf /', // command injection
      'file:///etc/passwd',
      'short', // too short token
    ];
    for (const input of badInputs) {
      assert.throws(
        () => parseFeishuDocInput(input),
        (err: unknown) => err instanceof PluginError && err.statusCode === 400,
        `Expected PluginError(400) for invalid input: ${input}`,
      );
    }

    assert.equal(validateFeishuMediaToken('imgToken_12345'), 'imgToken_12345');
    assert.throws(() => validateFeishuMediaToken('-flag'), PluginError);
    assert.throws(() => validateFeishuMediaToken('../etc/passwd'), PluginError);

    // Windows @larksuite/cli npm global install resolves native bin/lark-cli.exe without executing .cmd shims
    const winCandidates = collectLarkCliCandidates(
      {
        PATH: 'C:\\Users\\demo\\AppData\\Roaming\\npm;C:\\Tools',
        APPDATA: 'C:\\Users\\demo\\AppData\\Roaming',
        OPENTV_LARK_CLI_BIN: 'C:\\Users\\demo\\AppData\\Roaming\\npm\\lark-cli.cmd',
      },
      'win32',
    );
    assert.ok(
      winCandidates.includes(
        'C:\\Users\\demo\\AppData\\Roaming\\npm\\node_modules\\@larksuite\\cli\\bin\\lark-cli.exe',
      ),
      'Expected Windows npm global @larksuite/cli native .exe candidate',
    );
    assert.ok(
      !winCandidates.some((c) => c?.toLowerCase().endsWith('.cmd')),
      'Windows candidates must never include .cmd shims for shell-free execFile',
    );
  });

  it('parses Markdown titles, structured shots, and enforces empty/oversized guards', () => {
    const sample = `---
title: Frontmatter 标题
---
# 正文标题

## 镜头 1 雨夜开场
- 场景：霓虹灯下的雨夜长街
- 景别：广角推进
- 台词：故事从这里开始。
- 时长：6s

## 镜头 2 暗巷交接
- 场景：林夜接过神秘信号器
- 台词：别让任何人看到。
- 时长：4s
`;
    const prepared = prepareMarkdownScript({ markdown: sample });
    assert.equal(prepared.title, 'Frontmatter 标题');
    assert.equal(prepared.shots.length, 2);
    assert.equal(prepared.shots[0].title, '镜头 1 雨夜开场');
    assert.equal(prepared.shots[0].durationSec, 6);
    assert.equal(prepared.shots[0].dialogue, '故事从这里开始。');
    assert.equal(prepared.shots[1].durationSec, 4);

    assert.equal(
      extractTitleFromMarkdown('普通段落文本\n第二行', { filename: 'episode-02.md' }),
      'episode-02',
    );
    // Narrative without >= 2 explicit shot headings keeps shots empty so ScriptNode renders full editable text
    assert.equal(parseStructuredShotsFromMarkdown('# 故事大纲\n\n## 背景\n这是一段长文案。').length, 0);

    assert.throws(
      () => prepareMarkdownScript({ markdown: '   \n\t  ' }),
      (err: unknown) => err instanceof PluginError && err.code === 'PLUGIN_EMPTY_CONTENT',
    );
    assert.throws(
      () => prepareMarkdownScript({ markdown: 'a'.repeat(MAX_MARKDOWN_CHARS + 1) }),
      (err: unknown) => err instanceof PluginError && err.statusCode === 413,
    );
  });

  it('supports Mode A (mock lark-cli) check, fetch, image download, and project/canvas generation', async () => {
    const tmpRoot = await makeTempDir('opentv-plugin-cli-');
    const store = new ProjectStore(path.join(tmpRoot, 'projects'));
    await store.ensureRoot();
    const providers = new ProviderService(path.join(tmpRoot, 'config.json'));

    const cliCalls: Array<{ bin: string; args: readonly string[]; cwd?: string }> = [];
    const mockExecFile: ExecFileLike = async (bin, args, options) => {
      cliCalls.push({ bin, args, cwd: options?.cwd });
      if (args[0] === '--version') {
        return { stdout: 'lark-cli version 1.0.100\n', stderr: '' };
      }
      if (args[0] === 'auth' && args[1] === 'status') {
        return {
          stdout: JSON.stringify({
            brand: 'feishu',
            identity: 'user',
            identities: {
              user: {
                status: 'ready',
                available: true,
                userName: '测试导演',
                tokenStatus: 'valid',
                scope: 'docx:document:readonly docs:document.content:read',
              },
            },
          }),
          stderr: '',
        };
      }
      if (args[0] === 'docs' && args[1] === '+fetch') {
        return {
          stdout: JSON.stringify({
            ok: true,
            identity: 'user',
            data: {
              document: {
                document_id: 'Abcdef12345678901234',
                revision_id: 14,
                content:
                  '<title>星港惊魂 · 剧本</title>\n# 星港惊魂\n\n## 镜头 1 太空电梯\n- 场景：暴雨中的星港电梯，林夜凝望玻璃外。\n- 台词：电梯将在三十秒后停电。\n- 时长：5s\n\n## 镜头 2 神秘信号\n- 场景：陈墨发送加密坐标。\n- 台词：跳出去，接应船在下面。\n- 时长：5s\n\n<img token="imgCliToken001"/>',
                reference_map: {
                  image: {
                    img1: { token: 'imgCliToken001' },
                  },
                },
              },
            },
            _notice: { update: { message: 'new version available' } },
          }),
          stderr: '',
        };
      }
      if (args[0] === 'docs' && args[1] === '+media-download') {
        const outIdx = args.indexOf('--output');
        const outBase = args[outIdx + 1];
        assert.ok(options?.cwd, 'lark-cli +media-download must pass a temp cwd');
        assert.equal(
          path.isAbsolute(outBase),
          false,
          'lark-cli +media-download --output must be a relative path inside cwd',
        );
        await writeFile(path.join(options.cwd, `${outBase}.png`), TINY_PNG);
        return { stdout: JSON.stringify({ ok: true }), stderr: '' };
      }
      throw new Error(`Unexpected CLI invocation: ${args.join(' ')}`);
    };

    const registry = new PluginRegistry({
      store,
      providers,
      workflowProviders: MOCK_WORKFLOW_PROVIDERS,
      feishuDeps: {
        findLarkCli: async () => '/mock/bin/lark-cli',
        execFile: mockExecFile,
        env: {},
      },
    });

    const status = await registry.checkFeishuStatus();
    assert.equal(status.ok, true);
    assert.equal(status.recommendedMode, 'lark-cli');
    assert.equal(status.larkCli.installed, true);
    assert.equal(status.larkCli.loggedIn, true);
    assert.equal(status.larkCli.version, '1.0.100');
    assert.equal(status.larkCli.hasDocReadScope, true);

    const fetched = await registry.fetchFeishuDoc({
      docUrl: 'https://acme.feishu.cn/docx/Abcdef12345678901234?secretQuery=stripme',
    });
    assert.equal(fetched.mode, 'lark-cli');
    assert.equal(fetched.title, '星港惊魂 · 剧本');
    assert.equal(fetched.revisionId, 14);
    assert.deepEqual(fetched.imageTokens, ['imgCliToken001']);

    // Verify exact execFile argv passes --as user and strips query parameters
    const fetchCall = cliCalls.find((c) => c.args[0] === 'docs' && c.args[1] === '+fetch');
    assert.ok(fetchCall);
    assert.deepEqual(fetchCall.args, [
      'docs',
      '+fetch',
      '--as',
      'user',
      '--doc',
      'https://acme.feishu.cn/docx/Abcdef12345678901234',
      '--doc-format',
      'markdown',
      '--detail',
      'simple',
    ]);

    // End-to-end import into new project with entity extraction + image download
    const imported = await registry.importToProject({
      source: 'feishu',
      docUrl: 'https://acme.feishu.cn/docx/Abcdef12345678901234',
      target: 'new-project',
      projectKind: 'short-drama',
      aspectRatio: '9:16',
      nodeType: 'script',
      extractEntities: true,
      createCharacterNodes: true,
      downloadImages: true,
    });

    assert.equal(imported.project.name, '星港惊魂 · 剧本');
    assert.equal(imported.project.kind, 'short-drama');
    assert.equal(imported.node.type, 'script');
    assert.ok(imported.node.data.prompt?.includes('太空电梯'));
    assert.equal(imported.node.data.outputText, undefined, 'Imported node should not duplicate prompt into outputText');
    assert.equal(imported.node.data.scriptShots?.length, 2);
    assert.ok(imported.scriptAsset?.relativePath.startsWith('assets/scripts/'));
    assert.equal(imported.downloadedAssets.length, 1);
    assert.ok(imported.downloadedAssets[0].relativePath.startsWith('assets/images/'));
    assert.ok(imported.entities.length >= 2);
    assert.ok(imported.createdCharacterNodes.length >= 1);
    assert.ok(imported.canvas.nodes.some((n) => n.id === imported.node.id));

    // Verify media download also passes --as user explicitly
    const mediaCall = cliCalls.find((c) => c.args[0] === 'docs' && c.args[1] === '+media-download');
    assert.ok(mediaCall);
    assert.ok(mediaCall.args.includes('--as') && mediaCall.args.includes('user'));

    // Verify official lark-cli structured missing_scope error envelope is parsed cleanly
    const scopeErrRegistry = new PluginRegistry({
      store,
      providers,
      workflowProviders: MOCK_WORKFLOW_PROVIDERS,
      feishuDeps: {
        findLarkCli: async () => '/mock/bin/lark-cli',
        execFile: async (_bin, args) => {
          if (args[0] === 'auth') {
            return {
              stdout: JSON.stringify({
                identities: { user: { available: true, status: 'ready', tokenStatus: 'valid' } },
              }),
              stderr: '',
            };
          }
          const err = Object.assign(new Error('Command failed'), {
            stderr: JSON.stringify({
              ok: false,
              identity: 'user',
              error: {
                type: 'authorization',
                subtype: 'missing_scope',
                code: 99991679,
                message: 'Missing required scope',
                missing_scopes: ['docx:document:readonly'],
                hint: 'Run `lark-cli auth login --domain docs`',
              },
            }),
          });
          throw err;
        },
        env: {},
      },
    });
    await assert.rejects(
      () =>
        scopeErrRegistry.fetchFeishuDoc({
          docUrl: 'https://acme.feishu.cn/docx/Abcdef12345678901234',
          mode: 'lark-cli',
        }),
      (err: unknown) =>
        err instanceof PluginError &&
        err.code === 'FEISHU_CLI_MISSING_SCOPE' &&
        err.statusCode === 401 &&
        err.message.includes('docx:document:readonly') &&
        err.message.includes('lark-cli auth login --domain docs'),
    );
  });

  it('supports Mode B (mock Feishu OpenAPI), credential redaction, wiki resolution, fallback, REST API, and MCP tool', async () => {
    const tmpRoot = await makeTempDir('opentv-plugin-openapi-');
    const projectsDir = path.join(tmpRoot, 'projects');
    const configPath = path.join(tmpRoot, 'config.json');
    const templatesPath = path.join(tmpRoot, 'templates.json');

    const mockApi = await startMockFeishuOpenApi({
      expectedAppId: 'cli_test_app_123',
      expectedAppSecret: 'super-secret-feishu-key-987654',
    });

    const feishuDeps: FeishuPluginDeps = {
      findLarkCli: async () => undefined, // Simulate machine without lark-cli
      openApiOriginOverride: mockApi.origin,
      env: {},
    };

    const handle = await createServer({
      port: 0,
      host: '127.0.0.1',
      projectsDir,
      configPath,
      templatesPath,
      enableWatcher: false,
      feishuDeps,
    });

    try {
      const { url } = await handle.listen(0, '127.0.0.1');

      // 1. GET /api/plugins lists all 3 active plugins
      const listRes = await fetch(`${url}/api/plugins?check=true`);
      assert.equal(listRes.status, 200);
      const listJson = (await listRes.json()) as {
        plugins: Array<{ id: string; status: string; feishuStatus?: { ok: boolean } }>;
      };
      assert.equal(listJson.plugins.length, 3);
      for (const p of listJson.plugins) {
        assert.equal(p.status, 'active', `Expected plugin ${p.id} to be active`);
      }
      const feishuPlugin = listJson.plugins.find((p) => p.id === 'feishu-doc-importer');
      assert.equal(feishuPlugin?.feishuStatus?.ok, false);

      // 2. Save OpenAPI credentials via PUT /api/plugins/feishu/config & verify secret redaction
      const saveRes = await fetch(`${url}/api/plugins/feishu/config`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appId: 'cli_test_app_123',
          appSecret: 'super-secret-feishu-key-987654',
          apiBase: 'feishu',
          preferredMode: 'auto',
        }),
      });
      assert.equal(saveRes.status, 200);
      const saveText = await saveRes.text();
      assert.ok(!saveText.includes('super-secret-feishu-key-987654'), 'API response must never echo appSecret');
      const saveJson = JSON.parse(saveText) as {
        config: { configured: boolean; hasAppSecret: boolean; appSecretPreview?: string; appId?: string };
      };
      assert.equal(saveJson.config.configured, true);
      assert.equal(saveJson.config.hasAppSecret, true);
      assert.equal(saveJson.config.appId, 'cli_test_app_123');
      assert.ok(saveJson.config.appSecretPreview?.includes('...'));

      // Verify config file permissions are restricted (0o600) on POSIX
      if (process.platform !== 'win32') {
        const cfgStat = await stat(configPath);
        assert.equal(cfgStat.mode & 0o777, 0o600);
      }

      // 3. POST /api/plugins/feishu/check with verifyOpenApi=true succeeds without leaking secrets
      const checkRes = await fetch(`${url}/api/plugins/feishu/check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ verifyOpenApi: true }),
      });
      assert.equal(checkRes.status, 200);
      const checkText = await checkRes.text();
      assert.ok(!checkText.includes('super-secret-feishu-key-987654'));
      assert.ok(!checkText.includes('t-mock-tenant-access-token'));
      const checkJson = JSON.parse(checkText) as {
        ok: boolean;
        recommendedMode: string;
        openApi: { verified?: boolean };
      };
      assert.equal(checkJson.ok, true);
      assert.equal(checkJson.recommendedMode, 'openapi');
      assert.equal(checkJson.openApi.verified, true);

      // 4. POST /api/plugins/feishu/fetch reads /wiki/<token> via OpenAPI blocks -> Markdown
      const fetchRes = await fetch(`${url}/api/plugins/feishu/fetch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          docUrl: 'https://acme.feishu.cn/wiki/WikNodeToken1234567890',
        }),
      });
      assert.equal(fetchRes.status, 200);
      const fetchJson = (await fetchRes.json()) as {
        document: {
          mode: string;
          docType: string;
          docToken: string;
          title: string;
          markdown: string;
          imageTokens?: string[];
        };
      };
      assert.equal(fetchJson.document.mode, 'openapi');
      assert.equal(fetchJson.document.docType, 'wiki');
      assert.equal(fetchJson.document.docToken, 'DoxResolvedFromWiki1234');
      assert.equal(fetchJson.document.title, '长安霓虹夜 · 第一集');
      assert.ok(fetchJson.document.markdown.includes('## 镜头 1 朱雀街雨夜'));
      assert.deepEqual(fetchJson.document.imageTokens, ['imgTokenFeishu001']);

      // 5. Blocks failure falls back cleanly to raw_content
      mockApi.setBlocksFail(true);
      const fallbackRes = await fetch(`${url}/api/plugins/feishu/fetch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          docUrl: 'https://acme.feishu.cn/wiki/WikNodeToken1234567890',
        }),
      });
      assert.equal(fallbackRes.status, 200);
      const fallbackJson = (await fallbackRes.json()) as { document: { markdown: string } };
      assert.ok(fallbackJson.document.markdown.includes('Raw Fallback'));
      mockApi.setBlocksFail(false);

      // 6. Non-docx wiki node is rejected with 400
      const sheetRes = await fetch(`${url}/api/plugins/feishu/fetch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          docUrl: 'https://acme.feishu.cn/wiki/WikSheetToken123456789',
        }),
      });
      assert.equal(sheetRes.status, 400);

      // 7. Import via MCP tool `opentv_import_feishu_doc` into a new project
      const mcpRes = await fetch(`${url}/mcp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: randomUUID(),
          method: 'tools/call',
          params: {
            name: 'opentv_import_feishu_doc',
            arguments: {
              docUrl: 'https://acme.feishu.cn/wiki/WikNodeToken1234567890',
              projectKind: 'comic-drama',
              aspectRatio: '16:9',
              nodeType: 'script',
              downloadImages: true,
              extractEntities: false,
            },
          },
        }),
      });
      assert.equal(mcpRes.status, 200);
      const mcpBody = (await mcpRes.json()) as {
        result?: {
          isError?: boolean;
          structuredContent?: {
            ok: boolean;
            project: { id: string; name: string; kind: string };
            canvasId: string;
            node: { id: string; type: string; data: { scriptShots?: unknown[] } };
            downloadedAssetCount: number;
          };
        };
      };
      assert.notEqual(mcpBody.result?.isError, true);
      const sc = mcpBody.result!.structuredContent!;
      assert.equal(sc.ok, true);
      assert.equal(sc.project.kind, 'comic-drama');
      assert.equal(sc.node.type, 'script');
      assert.equal(sc.node.data.scriptShots?.length, 2);
      assert.equal(sc.downloadedAssetCount, 1);

      // 8. Import Markdown into the SAME existing project canvas (appends node without overwriting)
      const mdImportRes = await fetch(`${url}/api/plugins/import-to-project`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: 'markdown',
          title: '第二集补充旁白',
          markdown: '# 第二集补充旁白\n\n苏岚在天台遥望远方霓虹。',
          target: 'existing-project',
          projectId: sc.project.id,
          canvasId: sc.canvasId,
          nodeType: 'text',
          extractEntities: false,
        }),
      });
      assert.equal(mdImportRes.status, 200);
      const mdImportJson = (await mdImportRes.json()) as {
        canvas: { nodes: Array<{ id: string; type: string; position: { y: number } }> };
        node: { id: string; type: string; data: { prompt?: string; outputText?: string } };
      };
      assert.equal(mdImportJson.node.type, 'text');
      assert.equal(mdImportJson.node.data.outputText, undefined);
      assert.ok(mdImportJson.node.data.prompt?.includes('苏岚'));
      assert.equal(mdImportJson.canvas.nodes.length, 2);
      assert.ok(mdImportJson.canvas.nodes[1].position.y > mdImportJson.canvas.nodes[0].position.y);

      // 8b. Pre-fetched Feishu markdown + auto mode + downloadImages resolves OpenAPI & reuses one tenant token
      const tokenCallsBefore = mockApi.requests.filter((r) =>
        r.path.includes('/tenant_access_token/internal'),
      ).length;
      const prefetchedImport = await fetch(`${url}/api/plugins/import-to-project`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: 'feishu',
          title: '预拉取多图剧本',
          markdown: '# 预拉取多图剧本\n\n正文内容',
          feishuMode: 'auto',
          imageTokens: ['imgTokenFeishu001', 'imgTokenFeishu001'],
          downloadImages: true,
          target: 'new-project',
          extractEntities: false,
        }),
      });
      assert.equal(prefetchedImport.status, 201);
      const prefetchedJson = (await prefetchedImport.json()) as {
        downloadedAssets: unknown[];
        document: { mode: string };
      };
      assert.equal(prefetchedJson.document.mode, 'openapi');
      assert.equal(prefetchedJson.downloadedAssets.length, 2);
      const tokenCallsAfter = mockApi.requests.filter((r) =>
        r.path.includes('/tenant_access_token/internal'),
      ).length;
      assert.equal(
        tokenCallsAfter - tokenCallsBefore,
        1,
        'Multi-image OpenAPI download should acquire tenant_access_token only once per import',
      );

      // 8c. Malformed JSON / non-object bodies / wrong field types return HTTP 400 (never 500)
      for (const [endpoint, method, payload] of [
        ['/api/plugins/feishu/config', 'PUT', 'null'],
        ['/api/plugins/feishu/config', 'PUT', '[]'],
        ['/api/plugins/feishu/config', 'PUT', JSON.stringify({ appId: 12345 })],
        ['/api/plugins/feishu/config', 'PUT', JSON.stringify({ appSecret: 99999 })],
        ['/api/plugins/feishu/fetch', 'POST', 'null'],
        ['/api/plugins/feishu/fetch', 'POST', JSON.stringify({ docUrl: 123 })],
        ['/api/plugins/import-to-project', 'POST', 'null'],
        ['/api/plugins/import-to-project', 'POST', JSON.stringify({ source: 'markdown', target: 'existing-project', projectId: 123, markdown: 'hi' })],
      ] as const) {
        const badRes = await fetch(`${url}${endpoint}`, {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: payload,
        });
        assert.equal(badRes.status, 400, `Expected 400 for ${method} ${endpoint} body=${payload}`);
      }

      // 8d. Short 9–10 char appSecret must be fully masked (never leak all characters in preview)
      for (const shortSecret of ['123456789', '1234567890']) {
        const shortSave = await fetch(`${url}/api/plugins/feishu/config`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ appId: 'cli_test_app_123', appSecret: shortSecret }),
        });
        assert.equal(shortSave.status, 200);
        const shortJson = (await shortSave.json()) as { config: { appSecretPreview?: string } };
        assert.equal(shortJson.config.appSecretPreview, '••••••');
      }

      // 9. Bad secret error response redacts the bad secret
      const badSave = await fetch(`${url}/api/plugins/feishu/config`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appId: 'cli_test_app_123',
          appSecret: 'wrong-secret-never-leak-7777',
        }),
      });
      assert.equal(badSave.status, 200);
      const badCheck = await fetch(`${url}/api/plugins/feishu/check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ verifyOpenApi: true }),
      });
      const badCheckText = await badCheck.text();
      assert.ok(!badCheckText.includes('wrong-secret-never-leak-7777'));
      const badCheckJson = JSON.parse(badCheckText) as { openApi: { verified?: boolean } };
      assert.equal(badCheckJson.openApi.verified, false);

      // 10. Clear secret removes it from config.json
      const clearRes = await fetch(`${url}/api/plugins/feishu/config`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clearAppSecret: true }),
      });
      assert.equal(clearRes.status, 200);
      const clearedJson = (await clearRes.json()) as {
        config: { configured: boolean; hasAppSecret: boolean };
      };
      assert.equal(clearedJson.config.configured, false);
      assert.equal(clearedJson.config.hasAppSecret, false);
      const diskCfg = await readFile(configPath, 'utf8');
      assert.ok(!diskCfg.includes('wrong-secret-never-leak-7777'));
    } finally {
      await handle.close();
      await mockApi.close();
    }
  });

  it('auto-mode falls back from failed lark-cli to configured OpenAPI with a non-fatal warning', async () => {
    const tmpRoot = await makeTempDir('opentv-plugin-fallback-');
    const store = new ProjectStore(path.join(tmpRoot, 'projects'));
    await store.ensureRoot();
    const providers = new ProviderService(path.join(tmpRoot, 'config.json'));
    await providers.updateFeishuPluginConfig({
      appId: 'cli_fallback_app',
      appSecret: 'fallback-secret-123456',
      apiBase: 'feishu',
      preferredMode: 'auto',
    });

    const mockApi = await startMockFeishuOpenApi({
      expectedAppId: 'cli_fallback_app',
      expectedAppSecret: 'fallback-secret-123456',
    });

    try {
      const registry = new PluginRegistry({
        store,
        providers,
        workflowProviders: MOCK_WORKFLOW_PROVIDERS,
        feishuDeps: {
          findLarkCli: async () => '/mock/bin/lark-cli',
          execFile: async (_bin, args) => {
            if (args[0] === '--version') return { stdout: '1.0.100', stderr: '' };
            if (args[0] === 'auth') {
              return {
                stdout: JSON.stringify({
                  identities: { user: { available: true, status: 'ready', tokenStatus: 'valid' } },
                }),
                stderr: '',
              };
            }
            throw new Error('CLI token expired during fetch');
          },
          openApiOriginOverride: mockApi.origin,
          env: {},
        },
      });

      const doc = await registry.fetchFeishuDoc({
        docUrl: 'https://acme.feishu.cn/wiki/WikNodeToken1234567890',
      });
      assert.equal(doc.mode, 'openapi');
      assert.ok(doc.warnings?.some((w) => w.includes('fell back to OpenAPI')));

      // Verify media download failures redact secrets/tokens in warnings and paired env credentials never cross-mix
      const secretProviders = new ProviderService(path.join(tmpRoot, 'env-mix-config.json'));
      const envMap = {
        FEISHU_APP_ID: 'cli_env_app_001',
        FEISHU_APP_SECRET: 'env-only-secret-never-mix-9999',
      };
      await secretProviders.updateFeishuPluginConfig({ appId: 'cli_other_app_002' }, envMap);
      const isolated = await secretProviders.getFeishuPluginConfigInternal(envMap);
      assert.equal(isolated.appId, 'cli_other_app_002');
      assert.equal(isolated.appSecret, undefined, 'Stored appId must not mix with unrelated env appSecret');
      assert.equal(isolated.source, 'config');

      const leakRegistry = new PluginRegistry({
        store,
        providers,
        workflowProviders: MOCK_WORKFLOW_PROVIDERS,
        feishuDeps: {
          findLarkCli: async () => '/mock/bin/lark-cli',
          execFile: async (_bin, args) => {
            if (args[0] === 'docs' && args[1] === '+media-download') {
              throw new Error('download failed with Bearer tok-leak-xyz and app_secret=fallback-secret-123456');
            }
            return { stdout: '{}', stderr: '' };
          },
          env: {},
        },
      });
      const leakImport = await leakRegistry.importToProject({
        source: 'feishu',
        title: '脱敏测试剧本',
        markdown: '# 脱敏测试剧本\n\n正文',
        feishuMode: 'lark-cli',
        imageTokens: ['imgCliFailToken1'],
        downloadImages: true,
        target: 'new-project',
        extractEntities: false,
      });
      const joinedWarnings = leakImport.document.warnings.join(' ');
      assert.ok(joinedWarnings.includes('Skipped Feishu image #1'));
      assert.ok(!joinedWarnings.includes('tok-leak-xyz'));
      assert.ok(!joinedWarnings.includes('fallback-secret-123456'));
    } finally {
      await mockApi.close();
    }
  });

  it('passes headless Chrome /plugins smoke test (active cards, Feishu preview, Markdown import -> canvas)', async (t) => {
    const indexPath = path.join(WEB_DIST_DIR, 'index.html');
    if (!existsSync(indexPath) || !existsSync(CHROME_PATH)) {
      t.skip('Requires built web/dist and local Chrome binary');
      return;
    }

    const tmpRoot = await makeTempDir('opentv-plugin-e2e-');
    const handle = await createServer({
      port: 0,
      host: '127.0.0.1',
      projectsDir: path.join(tmpRoot, 'projects'),
      configPath: path.join(tmpRoot, 'config.json'),
      templatesPath: path.join(tmpRoot, 'templates.json'),
      webDistDir: WEB_DIST_DIR,
      enableWatcher: false,
      feishuDeps: {
        findLarkCli: async () => '/mock/bin/lark-cli',
        execFile: async (_bin, args) => {
          if (args[0] === '--version') return { stdout: '1.0.100', stderr: '' };
          if (args[0] === 'auth') {
            return {
              stdout: JSON.stringify({
                brand: 'feishu',
                identity: 'user',
                identities: {
                  user: {
                    available: true,
                    status: 'ready',
                    userName: 'Smoke Director',
                    tokenStatus: 'valid',
                    scope: 'docx:document:readonly',
                  },
                },
              }),
              stderr: '',
            };
          }
          if (args[0] === 'docs' && args[1] === '+fetch') {
            return {
              stdout: JSON.stringify({
                ok: true,
                data: {
                  document: {
                    document_id: 'SmokeDocToken12345678',
                    content:
                      '# 飞书实测剧本：雨夜追光\n\n## 镜头 1 霓虹天台\n- 场景：林夜站在高楼边缘俯瞰霓虹雨城。\n- 台词：时间到了。\n\n## 镜头 2 光束冲天\n- 场景：远方信号塔点亮金色光柱。\n- 台词：行动开始。',
                  },
                },
              }),
              stderr: '',
            };
          }
          return { stdout: '{}', stderr: '' };
        },
        env: {},
      },
    });

    const browser = await puppeteer.launch({
      executablePath: CHROME_PATH,
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'],
    });

    const pageErrors: string[] = [];
    const http500s: string[] = [];

    try {
      const { url } = await handle.listen(0, '127.0.0.1');
      const page = await browser.newPage();
      await page.setViewport({ width: 1366, height: 900 });
      page.on('pageerror', (err) => pageErrors.push(err instanceof Error ? err.message : String(err)));
      page.on('response', (res) => {
        if (res.status() >= 500) http500s.push(`${res.status()} ${res.url()}`);
      });

      // 1. Load /plugins and verify both document plugins are Active (no upcoming badges)
      await page.goto(`${url}/plugins`, { waitUntil: 'domcontentloaded', timeout: 20_000 });
      await page.waitForSelector('[data-testid="plugins-view"]', { timeout: 10_000 });
      await page.waitForSelector('[data-testid="plugin-importer-workbench"]', { timeout: 10_000 });

      const feishuStatusBadge = await page.$eval(
        '[data-testid="plugin-status-feishu-doc-importer"]',
        (el) => (el.textContent || '').trim(),
      );
      const mdStatusBadge = await page.$eval(
        '[data-testid="plugin-status-web-markdown-importer"]',
        (el) => (el.textContent || '').trim(),
      );
      assert.match(feishuStatusBadge, /已启用|Active/);
      assert.match(mdStatusBadge, /已启用|Active/);

      // Enforce zero raw native <button> without data-odui-component inside /plugins
      const rawButtonCount = await page.evaluate(
        () => document.querySelectorAll('[data-testid="plugins-view"] button:not([data-odui-component])').length,
      );
      assert.equal(rawButtonCount, 0, 'Expected 0 raw native <button> elements inside PluginsView');

      // 2. Fetch Feishu preview in UI
      await page.type(
        '[data-testid="feishu-doc-url-input"]',
        'https://acme.feishu.cn/docx/SmokeDocToken12345678',
      );
      await page.click('[data-testid="feishu-fetch-btn"]');
      await page.waitForSelector('[data-testid="feishu-doc-preview"]', { timeout: 10_000 });
      const previewTitle = await page.$eval(
        '[data-testid="feishu-preview-title"]',
        (el) => (el as HTMLInputElement).value,
      );
      assert.equal(previewTitle, '飞书实测剧本：雨夜追光');

      // 3. Switch to Markdown tab, load sample script, disable entity extraction (fast), import -> opens canvas!
      await page.click('[data-testid="importer-tab-markdown"]');
      await page.waitForSelector('[data-testid="markdown-importer-panel"]', { timeout: 5_000 });
      await page.click('[data-testid="markdown-sample-btn"]');
      await page.click('[data-testid="import-extract-entities-checkbox"]');
      await page.click('[data-testid="plugin-import-submit-btn"]');

      await page.waitForSelector('.react-flow__node', { timeout: 15_000 });
      const canvasPath = await page.evaluate(() => window.location.pathname);
      assert.match(canvasPath, /^\/projects\/[^/]+\/canvas\/[^/]+$/);
      const nodeText = await page.$eval('.react-flow__node', (el) => el.textContent || '');
      assert.ok(nodeText.includes('霓虹雨夜') || nodeText.includes('Neon Rain'));

      assert.equal(pageErrors.length, 0, `Uncaught page errors: ${pageErrors.join('\n')}`);
      assert.equal(http500s.length, 0, `Unexpected HTTP 500s: ${http500s.join('\n')}`);
    } finally {
      await browser.close();
      await handle.close();
    }
  });
});
