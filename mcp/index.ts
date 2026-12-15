import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  createDefaultMcpDeps,
  createOpenTvMcpServer,
} from '../server/mcp/tools.ts';
import { loadLocalEnvOnce } from '../server/providers/store.ts';

async function main(): Promise<void> {
  loadLocalEnvOnce();
  const deps = createDefaultMcpDeps();
  const server = createOpenTvMcpServer(deps);
  const transport = new StdioServerTransport();

  const shutdown = async () => {
    try {
      await server.close();
    } catch {
      // Ignore close errors on exit
    }
    process.exit(0);
  };

  process.once('SIGINT', () => void shutdown());
  process.once('SIGTERM', () => void shutdown());

  await server.connect(transport);
}

main().catch((error) => {
  const message = error instanceof Error ? error.stack || error.message : String(error);
  process.stderr.write(`[opentv-mcp] fatal error: ${message}\n`);
  process.exit(1);
});
