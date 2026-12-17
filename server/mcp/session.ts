import type { OpenTvRuntimeState } from './runtime-state.ts';

export interface McpSession {
  endpoint: string;
  token: string;
}

export function runtimeSession(runtime: OpenTvRuntimeState | null): McpSession | undefined {
  if (runtime?.mcpToken && runtime.origin === 'http://127.0.0.1:' + runtime.port &&
      runtime.mcpUrl === runtime.origin + '/mcp') {
    return { endpoint: runtime.mcpUrl, token: runtime.mcpToken };
  }
}

export function isStudioEndpoint(raw: string | undefined) {
  const url = raw && URL.parse(raw);
  return !!url && url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) &&
    url.pathname === '/mcp' && !url.username && !url.password && !url.search && !url.hash;
}

export function authorization(endpoint: string, session?: McpSession): Record<string, string> {
  return session && session.endpoint === endpoint && isStudioEndpoint(endpoint)
    ? { Authorization: 'Bearer ' + session.token } : {};
}
