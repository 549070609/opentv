import { desktopEnvironment } from '../../shared/api-environment.ts';
import type { OpenTvRuntimeState } from './runtime-state.ts';

export interface McpSession {
  profile?: 'stable' | 'candidate-prod' | 'candidate-test' | 'development';
  endpoint: string;
  token: string;
}

// Candidate and stable share the host installer but never the live HTTP bearer.
export function sessionProfile(session: McpSession | undefined, env: NodeJS.ProcessEnv): NonNullable<McpSession['profile']> {
  if (session?.profile) return session.profile;
  if (desktopEnvironment?.candidate || desktopEnvironment?.testChannel) {
    return desktopEnvironment.environment === 'test' ? 'candidate-test' : 'candidate-prod';
  }
  return env.OPENTV_DEV_MODE === '1' ? 'development' : 'stable';
}

export function runtimeSession(runtime: OpenTvRuntimeState | null): McpSession | undefined {
  if (runtime?.mcpToken && runtime.origin === 'http://127.0.0.1:' + runtime.port &&
      runtime.mcpUrl === runtime.origin + '/mcp') {
    return { endpoint: runtime.mcpUrl, token: runtime.mcpToken, profile: runtime.mcpProfile };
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
