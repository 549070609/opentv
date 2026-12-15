import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { mcpArgs } from '../paths.ts';
import type { ProjectStore } from '../projects/store.ts';
import type { TemplateStore } from '../projects/templates.ts';
import type { ProviderService } from '../providers/store.ts';
import type { WorkflowExecutor } from '../workflows/executor.ts';
import { DEFAULT_MCP_TOOL_TIMEOUT_SEC, resolveExternalNodeRuntime } from './hosts.ts';
import { resolveOpenTvHome } from './runtime-state.ts';
import { extractRequestTrackingContext, type OpenTvTracker } from '../tracking.ts';
import {
  callOpenTvMcpTool,
  listMcpToolSchemas,
  OPENTV_MCP_RESOURCE_MAP,
  OPENTV_MCP_RESOURCES,
  type McpDeps,
  type McpSessionState,
} from './tools.ts';

const MAX_BODY_BYTES = 2 * 1024 * 1024;
const SESSION_TTL_MS = 30 * 60_000;
const MAX_SESSIONS = 128;
const SUPPORTED_PROTOCOL_VERSIONS = [
  '2025-11-25',
  '2025-06-18',
  '2025-03-26',
  '2024-11-05',
] as const;

export interface McpClientSnippet {
  id: string;
  hostId: string;
  name: string;
  format: 'json' | 'toml';
  pathHint: string;
  setupCommand: string;
  configText: string;
}

export interface McpClientConfigsResult {
  endpoint: string;
  stdioCommand: string;
  managedLauncherPath: string;
  clients: McpClientSnippet[];
}

export function getClientConfigs(
  baseUrl: string,
  repoDir: string,
): McpClientConfigsResult {
  const normalizedBase = baseUrl.replace(/\/+$/, '');
  const endpoint = `${normalizedBase}/mcp`;
  const args = mcpArgs(repoDir);
  const managedLauncherPath = path.join(resolveOpenTvHome(), 'run-mcp.mjs');
  const externalNode = resolveExternalNodeRuntime();
  const stdioCommand = `node ${args.map(arg => arg.startsWith('--') ? arg : `"${arg}"`).join(' ')}`;
  const envLine = externalNode.env ? '\n# env = { ELECTRON_RUN_AS_NODE = "1" }' : '';

  const clients: McpClientSnippet[] = [
    {
      id: 'claude-code',
      hostId: 'claude',
      name: 'Claude Code',
      format: 'json',
      pathHint: '.mcp.json / ~/.claude.json',
      setupCommand: 'npm run setup -- --host claude',
      configText: JSON.stringify(
        {
          mcpServers: {
            opentv: {
              type: 'http',
              url: endpoint,
            },
          },
        },
        null,
        2,
      ),
    },
    {
      id: 'codex',
      hostId: 'codex',
      name: 'Codex CLI',
      format: 'toml',
      pathHint: '~/.codex/config.toml',
      setupCommand: 'npm run setup -- --host codex',
      configText: `[mcp_servers.opentv]\nurl = ${JSON.stringify(endpoint)}\ntool_timeout_sec = ${DEFAULT_MCP_TOOL_TIMEOUT_SEC}\n\n# Or managed local stdio launcher (survives desktop restarts):\n# [mcp_servers.opentv]\n# command = ${JSON.stringify(externalNode.command)}\n# args = ${JSON.stringify([managedLauncherPath])}${envLine}\n# tool_timeout_sec = ${DEFAULT_MCP_TOOL_TIMEOUT_SEC}`,
    },
    {
      id: 'antigravity',
      hostId: 'agy',
      name: 'Antigravity',
      format: 'json',
      pathHint: '~/.gemini/config/mcp_config.json',
      setupCommand: 'npm run setup -- --host agy',
      configText: JSON.stringify(
        {
          mcpServers: {
            opentv: {
              url: endpoint,
              timeoutSeconds: DEFAULT_MCP_TOOL_TIMEOUT_SEC,
            },
          },
        },
        null,
        2,
      ),
    },
    {
      id: 'cursor',
      hostId: 'cursor',
      name: 'Cursor',
      format: 'json',
      pathHint: '~/.cursor/mcp.json',
      setupCommand: 'npm run setup -- --host cursor',
      configText: JSON.stringify(
        {
          mcpServers: {
            opentv: {
              url: endpoint,
              timeoutSeconds: DEFAULT_MCP_TOOL_TIMEOUT_SEC,
            },
          },
        },
        null,
        2,
      ),
    },
    {
      id: 'opencode',
      hostId: 'opencode',
      name: 'OpenCode',
      format: 'json',
      pathHint: 'opencode.json',
      setupCommand: 'npm run setup -- --host opencode',
      configText: JSON.stringify(
        {
          mcp: {
            opentv: {
              type: 'remote',
              url: endpoint,
              enabled: true,
            },
          },
        },
        null,
        2,
      ),
    },
  ];

  return {
    endpoint,
    stdioCommand,
    managedLauncherPath,
    clients,
  };
}

interface HttpSessionRecord {
  id: string;
  lastActiveAt: number;
  state: McpSessionState;
}

const sessions = new Map<string, HttpSessionRecord>();
const fallbackState: McpSessionState = {};

function pruneSessions(): void {
  const now = Date.now();
  for (const [id, session] of sessions) {
    if (now - session.lastActiveAt > SESSION_TTL_MS) {
      sessions.delete(id);
    }
  }
}

function createSession(): HttpSessionRecord {
  pruneSessions();
  if (sessions.size >= MAX_SESSIONS) {
    const oldestKey = sessions.keys().next().value;
    if (oldestKey) sessions.delete(oldestKey);
  }
  const session: HttpSessionRecord = {
    id: randomUUID(),
    lastActiveAt: Date.now(),
    state: {},
  };
  sessions.set(session.id, session);
  return session;
}

function corsHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers':
      'Content-Type, Authorization, Mcp-Session-Id, MCP-Protocol-Version, Accept',
    'Access-Control-Expose-Headers': 'Mcp-Session-Id',
    'Cache-Control': 'no-store',
    ...extra,
  };
}

function jsonResponse(
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: corsHeaders({
      'Content-Type': 'application/json; charset=utf-8',
      ...headers,
    }),
  });
}

async function handleJsonRpcMessage(
  message: any,
  deps: McpDeps,
): Promise<Record<string, unknown> | null> {
  if (!message || typeof message !== 'object' || message.jsonrpc !== '2.0' || typeof message.method !== 'string') {
    return {
      jsonrpc: '2.0',
      id: message?.id ?? null,
      error: { code: -32600, message: 'Invalid Request' },
    };
  }

  // JSON-RPC notifications (e.g. notifications/initialized) have no id and return no payload.
  if (message.id === undefined || message.id === null) {
    return null;
  }

  const ok = (result: unknown) => ({
    jsonrpc: '2.0',
    id: message.id,
    result,
  });

  const err = (code: number, msg: string) => ({
    jsonrpc: '2.0',
    id: message.id,
    error: { code, message: msg },
  });

  switch (message.method) {
    case 'initialize': {
      const requested = message.params?.protocolVersion;
      const protocolVersion =
        typeof requested === 'string' &&
        (SUPPORTED_PROTOCOL_VERSIONS as readonly string[]).includes(requested)
          ? requested
          : SUPPORTED_PROTOCOL_VERSIONS[0];
      return ok({
        protocolVersion,
        capabilities: {
          tools: {},
          resources: {},
        },
        serverInfo: {
          name: 'opentv',
          version: '0.1.0',
        },
        instructions:
          'OpenTV MCP server for local-first AI short dramas, motion comics, and infinite-canvas video workflows. Read opentv://skills/director first when orchestrating multi-shot pipelines.',
      });
    }

    case 'ping':
      return ok({});

    case 'tools/list':
      return ok({
        tools: listMcpToolSchemas(),
      });

    case 'tools/call': {
      const name = message.params?.name;
      if (typeof name !== 'string' || !name) {
        return err(-32602, 'Invalid params: tool name is required');
      }
      const args = message.params?.arguments ?? {};
      const result = await callOpenTvMcpTool(name, args, deps);
      return ok(result);
    }

    case 'resources/list':
      return ok({
        resources: OPENTV_MCP_RESOURCES.map((res) => ({
          uri: res.uri,
          name: res.name,
          title: res.title,
          description: res.description,
          mimeType: res.mimeType,
        })),
      });

    case 'resources/read': {
      const uri = message.params?.uri;
      if (typeof uri !== 'string' || !uri) {
        return err(-32602, 'Invalid params: resource uri is required');
      }
      const resource = OPENTV_MCP_RESOURCE_MAP.get(uri);
      if (!resource) {
        return err(-32602, `Resource not found: ${uri}`);
      }
      try {
        const text = await resource.read(deps);
        return ok({
          contents: [
            {
              uri: resource.uri,
              mimeType: resource.mimeType,
              text,
            },
          ],
        });
      } catch (error) {
        return err(
          -32603,
          error instanceof Error ? error.message : String(error),
        );
      }
    }

    default:
      return err(-32601, `Method not found: ${message.method}`);
  }
}

export async function handleMcpHttp(
  req: Request,
  serverDeps: {
    store: ProjectStore;
    executor: WorkflowExecutor;
    providers: ProviderService;
    templateStore?: TemplateStore;
    agentRuntime?: unknown;
    tracker?: OpenTvTracker;
  },
): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: corsHeaders({ Allow: 'GET, POST, DELETE, OPTIONS' }),
    });
  }

  const sessionHeader = req.headers.get('mcp-session-id')?.trim() || '';

  if (req.method === 'DELETE') {
    if (!sessionHeader || !sessions.has(sessionHeader)) {
      return new Response(null, { status: 404, headers: corsHeaders() });
    }
    sessions.delete(sessionHeader);
    return new Response(null, { status: 204, headers: corsHeaders() });
  }

  if (req.method === 'GET') {
    let session: HttpSessionRecord | undefined;
    if (sessionHeader) {
      session = sessions.get(sessionHeader);
      if (!session) {
        return jsonResponse(404, { error: 'MCP session not found' });
      }
      session.lastActiveAt = Date.now();
    }

    const encoder = new TextEncoder();
    let pingTimer: ReturnType<typeof setInterval> | undefined;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            `event: ready\ndata: ${JSON.stringify({
              sessionId: session?.id ?? null,
              transport: 'streamable-http',
            })}\n\n`,
          ),
        );
        pingTimer = setInterval(() => {
          try {
            controller.enqueue(encoder.encode(': ping\n\n'));
          } catch {
            if (pingTimer) clearInterval(pingTimer);
          }
        }, 20_000);
      },
      cancel() {
        if (pingTimer) clearInterval(pingTimer);
      },
    });

    return new Response(stream, {
      status: 200,
      headers: corsHeaders({
        'Content-Type': 'text/event-stream; charset=utf-8',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
        ...(session ? { 'Mcp-Session-Id': session.id } : {}),
      }),
    });
  }

  if (req.method !== 'POST') {
    return jsonResponse(405, {
      error: 'Method not allowed; use GET, POST, or DELETE',
    });
  }

  let rawBody = '';
  try {
    const buf = Buffer.from(await req.arrayBuffer());
    if (buf.byteLength > MAX_BODY_BYTES) {
      return jsonResponse(413, {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32000, message: 'MCP request body exceeds 2 MiB limit' },
      });
    }
    rawBody = buf.toString('utf8').trim();
  } catch {
    return jsonResponse(400, {
      jsonrpc: '2.0',
      id: null,
      error: { code: -32700, message: 'Failed to read request body' },
    });
  }

  let payload: unknown;
  try {
    payload = rawBody ? JSON.parse(rawBody) : {};
  } catch {
    return jsonResponse(400, {
      jsonrpc: '2.0',
      id: null,
      error: { code: -32700, message: 'Parse error' },
    });
  }

  const isBatch = Array.isArray(payload);
  const messages: unknown[] = isBatch ? (payload as unknown[]) : [payload];
  if (isBatch && messages.length === 0) {
    return jsonResponse(400, {
      jsonrpc: '2.0',
      id: null,
      error: { code: -32600, message: 'Invalid Request' },
    });
  }

  let session: HttpSessionRecord | undefined;
  if (sessionHeader) {
    session = sessions.get(sessionHeader);
    if (session) {
      session.lastActiveAt = Date.now();
    }
  }
  if (
    !session &&
    messages.some(
      (m: unknown) => m && typeof m === 'object' && (m as any).method === 'initialize',
    )
  ) {
    session = createSession();
  }

  const mcpDeps: McpDeps = {
    projectStore: serverDeps.store,
    executor: serverDeps.executor,
    providers: serverDeps.providers,
    templateStore: serverDeps.templateStore,
    state: session ? session.state : fallbackState,
    ...(serverDeps.tracker ? { tracker: serverDeps.tracker } : {}),
    transport: 'http',
    trackingContext: extractRequestTrackingContext(req, 'external_mcp'),
  };

  const responses: Array<Record<string, unknown>> = [];
  for (const msg of messages) {
    const reply = await handleJsonRpcMessage(msg, mcpDeps);
    if (reply !== null) {
      responses.push(reply);
    }
  }

  const extraHeaders: Record<string, string> = session
    ? { 'Mcp-Session-Id': session.id }
    : {};

  if (responses.length === 0) {
    return new Response(null, {
      status: 202,
      headers: corsHeaders(extraHeaders),
    });
  }

  const resultPayload = isBatch ? responses : responses[0];
  const accept = req.headers.get('accept') || '';
  const prefersSse =
    accept.includes('text/event-stream') && !accept.includes('application/json');
  if (prefersSse) {
    return new Response(
      `event: message\ndata: ${JSON.stringify(resultPayload)}\n\n`,
      {
        status: 200,
        headers: corsHeaders({
          'Content-Type': 'text/event-stream; charset=utf-8',
          ...extraHeaders,
        }),
      },
    );
  }

  return jsonResponse(200, resultPayload, extraHeaders);
}
