import type { Hono, Context } from 'hono';
import { cleanupLocalIntegrations } from './cleanup.ts';
import { setStartupSkillConsent, shouldAutoConnectMcpOnStartup } from './hosts.ts';

async function decision(c: Context, key: 'allow' | 'confirm') {
  try {
    return (await c.req.json<Record<string, unknown>>())?.[key];
  } catch {
    return { error: 'Invalid decision' };
  }
}

export function registerLocalIntegrationRoutes(
  api: Hono,
  desktopApp: boolean,
  ready: () => Promise<void>,
  onCleanup: (failed: string[]) => void,
) {
  api.post('/mcp/startup-skills', async (c) => {
    const allow = await decision(c, 'allow');
    if (!desktopApp || !shouldAutoConnectMcpOnStartup() || typeof allow !== 'boolean') {
      return c.json({ error: 'Desktop skill installation decision required.' }, 403);
    }
    await ready();
    await setStartupSkillConsent(allow);
    return c.json({ ok: true });
  });

  api.post('/mcp/cleanup', async (c) => {
    if (!desktopApp || await decision(c, 'confirm') !== true) {
      return c.json({ error: 'Desktop cleanup confirmation required.' }, 403);
    }
    await ready();
    const result = await cleanupLocalIntegrations();
    onCleanup(result.failedHosts);
    return c.json(result);
  });
}
