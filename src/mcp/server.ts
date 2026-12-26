// Entry point: `npm run mcp` (stdio) or `npm run mcp -- --http` (needs MCP_AUTH_TOKEN).
import { Writable } from 'node:stream';

// stdout carries the protocol. Anything else (render engine logs included) goes to stderr.
const writeStdout = process.stdout.write.bind(process.stdout);
const protocolOut = new Writable({ write: (chunk, _encoding, done) => void writeStdout(chunk, done) });
process.stdout.write = process.stderr.write.bind(process.stderr) as typeof process.stdout.write;
console.log = console.info = console.debug = console.error;

for (const file of ['.env.local', '.env']) {
  try {
    process.loadEnvFile(file); // never overrides variables that are already set
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
  }
}

// A render engine can fail outside its own promise chain (e.g. a failed browser download).
// That must fail the job, not take the whole server and its queue down.
for (const event of ['uncaughtException', 'unhandledRejection'] as const) {
  process.on(event, (e) => console.error(`Movie Factory MCP: ${event}`, e));
}

async function main() {
  const { drainRenderQueue, hasActiveRenders } = await import('@/worker');

  if (process.argv.includes('--http')) {
    const { createHttpServer } = await import('./http');
    const server = createHttpServer(process.env.MCP_AUTH_TOKEN);
    const host = process.env.MCP_HTTP_HOST || '127.0.0.1';
    const port = Number(process.env.MCP_HTTP_PORT || 3333);
    // A port that cannot be opened is fatal, despite the handlers above.
    server.on('error', (e) => {
      console.error(e.message);
      process.exit(1);
    });
    server.listen(port, host, () => console.error(`Movie Factory MCP: http://${host}:${port}/mcp`));
    return;
  }

  const { StdioServerTransport } = await import('@modelcontextprotocol/sdk/server/stdio.js');
  const { createMcpServer } = await import('./app');
  await createMcpServer().connect(new StdioServerTransport(process.stdin, protocolOut));
  console.error('Movie Factory MCP: ready on stdio');

  // The client closed the pipe: let a running render finish before leaving.
  process.stdin.once('end', () => {
    if (hasActiveRenders()) console.error('Waiting for the render queue to finish…');
    void drainRenderQueue().then(() => setTimeout(() => process.exit(0), 200));
  });
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
