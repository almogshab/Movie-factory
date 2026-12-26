// Optional Streamable HTTP transport. Every request needs the bearer token.
import { createHash, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createMcpServer } from './app';

const MAX_BODY = 1024 * 1024;
const digest = (s: string) => createHash('sha256').update(s).digest();
const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

function reply(res: ServerResponse, status: number, message: string, headers: Record<string, string> = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
  res.end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message }, id: null }));
}

async function readBody(req: IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) return null;
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export function createHttpHandler(token: string | undefined) {
  const secret = token?.trim();
  if (!secret) throw new Error('MCP_AUTH_TOKEN is required for HTTP mode');
  const expected = digest(secret);

  return async (req: IncomingMessage, res: ServerResponse) => {
    try {
      const given = /^Bearer +(\S+) *$/i.exec(req.headers.authorization ?? '')?.[1];
      if (!given || !timingSafeEqual(digest(given), expected)) return reply(res, 401, 'Unauthorized', { 'WWW-Authenticate': 'Bearer' });
      // A web page in a local browser must not be able to drive the server (DNS rebinding).
      if (req.headers.origin && !LOCAL_ORIGIN.test(req.headers.origin)) return reply(res, 403, 'Forbidden origin');
      if (new URL(req.url ?? '/', 'http://local').pathname !== '/mcp') return reply(res, 404, 'Not found');
      // Stateless: no sessions, so there is no GET stream and nothing to DELETE.
      if (req.method !== 'POST') return reply(res, 405, 'Method not allowed', { Allow: 'POST' });

      const raw = await readBody(req);
      if (raw === null) return reply(res, 413, 'Request too large', { Connection: 'close' });
      let body: unknown;
      try {
        body = JSON.parse(raw);
      } catch {
        return reply(res, 400, 'Invalid JSON');
      }

      const server = createMcpServer();
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
      res.on('close', () => void server.close());
      await server.connect(transport);
      await transport.handleRequest(req, res, body);
    } catch (e) {
      console.error('MCP HTTP request failed', e);
      if (!res.headersSent) reply(res, 500, 'Internal error');
    }
  };
}

export const createHttpServer = (token: string | undefined) => createServer(createHttpHandler(token));
